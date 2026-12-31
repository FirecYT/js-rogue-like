import type { ISystem } from '../core/interfaces';
import { UpdatePhase } from '../core/interfaces';
import type { EntityWorld } from '../core/EntityWorld';
import type { WorldService } from '../services/WorldService';
import type { ScreenManager } from '../ui/ScreenManager';
import type Engine from '../components/Engine';
import type { FloatingTextSystem } from './FloatingTextSystem';
import FloatingText from '../components/FloatingText';
import type Entity from '../entities/Entity';
import { MemoryCache } from '../entities/MemoryCache';
import { LevelUpWindow } from '../ui/windows/LevelUpWindow';
import {
	PRICED_UPGRADES,
	acquiredUpgradeIds,
	applyUpgrade,
	pickLevelUpOptions,
	type UpgradeOption,
} from '../content/upgrades';
import { eventBus, type Unsubscribe } from '../events/EventBus';

/** Целевой интервал между осмысленными выборами: ~2 минуты 10 секунд. */
const TARGET_INTERVAL_TICKS = 130 * 60;

/** Минимальная пауза между обломками памяти. */
const CACHE_COOLDOWN_TICKS = 45 * 60;

/** Сколько тиков обломок ждёт игрока, прежде чем рассыпаться. */
const CACHE_LIFETIME_TICKS = 120 * 60;

/** Максимум обломков за забег: страховка темпа, а не источник прокачки. */
const MAX_CACHES = 4;

/** Минимальное расстояние спавна обломка от игрока, px. */
const CACHE_MIN_DISTANCE = 96;

/** Максимальное расстояние спавна обломка от игрока, px. */
const CACHE_MAX_DISTANCE = 200;

/** Вид осмысленного выбора. */
export type ChoiceKind = 'level' | 'cache' | 'loot' | 'trade' | 'contract';

/** Сводка темпа выборов для отладки и смоук-тестов. */
export interface ChoiceGateSummary {
	/** Сколько выборов сделано за забег. */
	decisions: number;
	/** Сколько выборов ожидается к текущему моменту. */
	expected: number;
	/** Сколько обломков памяти заспавнено. */
	caches: number;
	/** Тиков с последнего выбора. */
	ticksSinceLast: number;
	/** Средний темп выборов в минуту. */
	decisionsPerMinute: number;
	/** Разбивка по источникам. */
	byKind: Record<ChoiceKind, number>;
}

/**
 * Гейт темпа: следит, чтобы за 10–15 минут игрок получил 5–6 осмысленных
 * выборов. Считает повышения уровня, подбор предметов, бартер и контракты;
 * если выборов меньше графика (~один в 2 минуты 10 секунд), рядом с игроком
 * появляется обломок памяти с тремя «программами с ценой». Обломок —
 * страховка, а не основной источник прокачки: не больше четырёх за забег.
 */
export class ChoiceGateSystem implements ISystem {
	public readonly phase = UpdatePhase.Spawner;
	public enabled = true;

	private ticks = 0;
	private decisions = 0;
	private cachesSpawned = 0;
	private lastDecisionTick = 0;
	private lastCacheTick = -CACHE_COOLDOWN_TICKS;
	private pendingCache: MemoryCache | null = null;
	private readonly unsubscribes: Unsubscribe[] = [];
	private readonly byKind: Record<ChoiceKind, number> = {
		level: 0,
		cache: 0,
		loot: 0,
		trade: 0,
		contract: 0,
	};

	/**
	 * @param entityWorld - Контейнер сущностей (спавн и удаление обломков)
	 * @param worldService - Проверка проходимости точки спавна
	 * @param screenManager - Менеджер окон (окно выбора программы)
	 * @param engine - Движок (размеры канваса для окна)
	 * @param floatingTextSystem - Всплывающие подсказки
	 * @param getControlled - Текущая управляемая сущность
	 */
	constructor(
		private readonly entityWorld: EntityWorld,
		private readonly worldService: WorldService,
		private readonly screenManager: ScreenManager,
		private readonly engine: Engine,
		private readonly floatingTextSystem: FloatingTextSystem,
		private readonly getControlled: () => Entity
	) {
		this.unsubscribes.push(
			eventBus.on('levelUpChoice', ({ source }) => this.register(source)),
			eventBus.on('itemPicked', () => this.register('loot')),
			eventBus.on('barterCompleted', () => this.register('trade')),
			eventBus.on('contractCompleted', () => this.register('contract'))
		);
	}

	/**
	 * Ведёт таймер темпа и при отставании ставит рядом обломок памяти.
	 */
	update(): void {
		this.ticks++;

		const cache = this.pendingCache;
		if (cache) {
			if (cache.isDead()) {
				this.pendingCache = null;
			} else if (this.ticks - cache.spawnTick > CACHE_LIFETIME_TICKS) {
				this.entityWorld.remove(cache);
				this.pendingCache = null;
			}
		}

		if (this.decisions >= this.expectedChoices()) return;
		if (this.pendingCache) return;
		if (this.ticks - this.lastCacheTick < CACHE_COOLDOWN_TICKS) return;
		if (this.cachesSpawned >= MAX_CACHES) return;

		this.spawnCache();
	}

	/**
	 * Сводка темпа для отладки и смоук-тестов.
	 * @returns Число выборов, ожидание, обломки и разбивка по источникам
	 */
	getSummary(): ChoiceGateSummary {
		const minutes = this.ticks / 3600;
		return {
			decisions: this.decisions,
			expected: this.expectedChoices(),
			caches: this.cachesSpawned,
			ticksSinceLast: this.ticks - this.lastDecisionTick,
			decisionsPerMinute:
				minutes > 0 ? this.decisions / minutes : 0,
			byKind: { ...this.byKind },
		};
	}

	/**
	 * Применяет выбранную программу из обломка, убирает его и сообщает
	 * о выборе шине событий. Публично для тестов и окон.
	 * @param cache - Вскрытый обломок
	 * @param option - Выбранная программа
	 * @param actor - Сущность, получившая улучшение
	 */
	applyCacheChoice(
		cache: MemoryCache,
		option: UpgradeOption,
		actor: Entity
	): void {
		if (this.pendingCache === cache) this.pendingCache = null;
		applyUpgrade(actor, option.id);
		this.entityWorld.remove(cache);
		this.floatingTextSystem.add(
			new FloatingText(actor.x, actor.y - 24, option.label, 120)
		);
		eventBus.emit('levelUpChoice', {
			entity: actor,
			upgradeId: option.id,
			label: option.label,
			source: 'cache',
		});
	}

	/** Отписывается от событий. */
	dispose(): void {
		for (const unsubscribe of this.unsubscribes) unsubscribe();
		this.unsubscribes.length = 0;
	}

	/**
	 * Записывает осмысленный выбор.
	 * @param kind - Источник выбора
	 */
	private register(kind: ChoiceKind): void {
		this.decisions++;
		this.byKind[kind]++;
		this.lastDecisionTick = this.ticks;
	}

	/**
	 * Сколько выборов ожидается к текущему моменту по целевому интервалу.
	 * @returns Ожидаемое число выборов
	 */
	private expectedChoices(): number {
		return Math.floor(this.ticks / TARGET_INTERVAL_TICKS);
	}

	/** Ищет точку рядом с игроком и ставит обломок памяти. */
	private spawnCache(): void {
		const controlled = this.getControlled();
		for (let attempt = 0; attempt < 12; attempt++) {
			const angle = Math.random() * Math.PI * 2;
			const distance =
				CACHE_MIN_DISTANCE +
				Math.random() * (CACHE_MAX_DISTANCE - CACHE_MIN_DISTANCE);
			const x = controlled.x + Math.cos(angle) * distance;
			const y = controlled.y + Math.sin(angle) * distance;
			if (!this.worldService.isPassable(x, y)) continue;
			const occupied = this.entityWorld.all.some(
				(entity) =>
					!entity.isDead() &&
					Math.hypot(entity.x - x, entity.y - y) < 40
			);
			if (occupied) continue;

			const cache = new MemoryCache(x, y);
			cache.spawnTick = this.ticks;
			cache.onOpen = (opened, actor) => this.openCache(opened, actor);
			this.entityWorld.spawn(cache);
			this.pendingCache = cache;
			this.cachesSpawned++;
			this.lastCacheTick = this.ticks;
			this.floatingTextSystem.add(
				new FloatingText(x, y - 28, 'Обломок памяти', 120)
			);
			return;
		}
	}

	/**
	 * Открывает окно выбора программ с ценой.
	 * @param cache - Вскрытый обломок
	 * @param actor - Сущность, вскрывшая обломок
	 */
	private openCache(cache: MemoryCache, actor: Entity): void {
		if (actor !== this.getControlled()) return;
		const acquired = acquiredUpgradeIds(actor);
		const options = pickLevelUpOptions(
			3,
			Math.random,
			acquired,
			PRICED_UPGRADES
		);
		if (!options.length) return;

		const win = new LevelUpWindow(
			options.map((option) => option.label),
			this.engine.canvas.width,
			this.engine.canvas.height,
			'Обломок памяти'
		);
		win.setOnChoose((choice) => {
			const option = options.find((item) => item.label === choice);
			this.screenManager.closeWindow(win);
			if (option) this.applyCacheChoice(cache, option, actor);
		});
		this.screenManager.openWindow(win);
	}
}
