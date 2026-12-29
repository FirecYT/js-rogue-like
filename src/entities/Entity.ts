import GameObject from '../components/GameObject';
import { Inventory } from '../components/Inventory';
import { eventBus } from '../events/EventBus';
import type { Team } from '../types/Team';
import type { FactionId } from '../content/factions';
import type { DamageInfo, DamageRecord } from '../combat/Damage';
import { getSimTick } from '../core/SimClock';
import {
	applyStatus as applyStatusTo,
	statusDamageTakenFactor,
	statusSpeedFactor,
	type StatusApplication,
	type StatusId,
	type StatusInstance,
} from '../combat/Status';

/**
 * Базовый класс сущности: инвентарь, получение урона, события смерти и убийства.
 */
export default abstract class Entity extends GameObject {
	public inventory: Inventory;

	/** Базовая скорость сущности (задаётся подклассами/определениями). */
	private baseSpeedValue = 2;
	/**
	 * Временный множитель скорости (рывки и подобные эффекты).
	 * Эффекты умножают и делят его попарно, поэтому не накапливается навсегда.
	 */
	public speedMultiplier = 1;

	/** Боевые статусы сущности: горение, заморозка, шок и т.д. */
	public readonly statuses = new Map<StatusId, StatusInstance>();

	/** Мутации тела, полученные при повышении уровня (id из content/mutations). */
	public readonly mutations = new Set<string>();

	/** Эффективная скорость = базовая × множитель × статусы. */
	get speed(): number {
		return (
			this.baseSpeedValue *
			this.speedMultiplier *
			statusSpeedFactor(this.statuses)
		);
	}

	set speed(value: number) {
		this.baseSpeedValue = value;
	}
	/** Ширина хитбокса в пикселях (для коллизий с тайлами). */
	public width = 8;
	/** Высота хитбокса в пикселях (для коллизий с тайлами). */
	public height = 8;
	/**
	 * Переживает ли сущность очистку мёртвых (CleanupSystem).
	 * true для сущностей, которые респавнятся сами (например, тренировочный манекен).
	 */
	public readonly persistent: boolean = false;
	/** Фракция сущности (кто её союзники и противники). */
	public team: Team = 'neutral';
	/**
	 * Клан сущности: команда задаёт «свой/чужой» для игрока, а матрица
	 * фракций — кто ещё враждует между собой (ржавые со стеклянными и т.п.).
	 */
	public faction: FactionId = 'wild';
	/** Может ли сущность быть поражена снарядами/зонами урона. */
	public targetable = true;
	/** Debug-флаг: сущность не получает урон (используется debug-сценой). */
	public invulnerable = false;
	/** Участвует ли сущность в расталкивании с другими сущностями. */
	public solid = true;
	/** Плоская броня: вычитается из каждого попадания (не ниже 1 урона). */
	public armor = 0;
	/** Точка спавна (для «поводка» ИИ и возврата домой). */
	public spawnX: number;
	/** Точка спавна (для «поводка» ИИ и возврата домой). */
	public spawnY: number;
	/** Кто нанёс последний урон (аггро FSM-врагов по атакующему). */
	public lastAttacker: Entity | null = null;
	/**
	 * Последний полученный урон: канал, атакующий и фактическая величина.
	 * Не сохраняется в сейв; нужен экрану итогов для причины смерти.
	 */
	public lastDamage: DamageRecord | null = null;

	/**
	 * @param x - Мировая координата X
	 * @param y - Мировая координата Y
	 * @param hp - Здоровье
	 */
	constructor(x: number, y: number, hp: number) {
		super(x, y, hp);
		this.inventory = new Inventory(this);
		this.spawnX = x;
		this.spawnY = y;
	}

	/**
	 * Наносит урон сущности; при смерти испускает entityKilled (если есть атакующий) и entityDied.
	 * Канал урона обязателен и пишется в `lastDamage` вместе с фактическим уроном.
	 * @param damage - Количество урона
	 * @param info - Канал урона и необязательный атакующий
	 */
	takeDamage(damage: number, info: DamageInfo): void {
		if (this.isDead() || this.invulnerable) return;
		const attacker = info.attacker ?? null;
		if (attacker) this.lastAttacker = attacker;
		const nonFinite = !Number.isFinite(damage);
		const safeDamage = Entity.normalizeDamage(damage);
		// Лёд разбивается от попадания: заморозка снимается до расчёта урона.
		if (safeDamage > 0 && this.statuses.has('freeze')) {
			this.statuses.delete('freeze');
		}
		const scaled = safeDamage * statusDamageTakenFactor(this.statuses);
		// Броня гасит каждое попадание, но не может свести урон к нулю.
		const mitigated =
			safeDamage > 0 ? Math.max(1, scaled - this.armor) : 0;
		if (safeDamage > 0) {
			this.hp -= mitigated;
			this.lastDamage = Entity.createDamageRecord(
				mitigated,
				attacker,
				info
			);
			eventBus.emit('entityDamaged', {
				entity: this,
				damage: mitigated,
				attacker: attacker ?? undefined,
			});
		} else if (nonFinite) {
			// NaN/-Infinity не меняют HP, но причину фиксируем: смерть не без правила.
			this.lastDamage = Entity.createDamageRecord(0, attacker, info);
		}
		if (this.hp <= 0) {
			if (attacker) {
				eventBus.emit('entityKilled', {
					killer: attacker,
					victim: this,
				});
			}
			eventBus.emit('entityDied', { entity: this });
		}
	}

	/**
	 * Приводит урон к конечному неотрицательному числу до расчёта брони.
	 * NaN и -Infinity дают 0, +Infinity — конечный смертельный удар.
	 * @param damage - Сырое значение урона
	 */
	private static normalizeDamage(damage: number): number {
		if (Number.isNaN(damage) || damage === -Infinity) return 0;
		if (damage === Infinity) return Number.MAX_SAFE_INTEGER;
		return Math.max(0, damage);
	}

	/**
	 * Собирает запись последнего урона с текущим тиком симуляции.
	 * @param amount - Фактический урон после брони и множителей
	 * @param attacker - Атакующий или null
	 * @param info - Исходный канал урона
	 */
	private static createDamageRecord(
		amount: number,
		attacker: Entity | null,
		info: DamageInfo
	): DamageRecord {
		const record: DamageRecord = {
			amount,
			attacker,
			kind: info.kind,
			tick: getSimTick(),
		};
		if (info.kind === 'status') record.statusId = info.statusId;
		return record;
	}

	/**
	 * Устанавливает здоровье напрямую (загрузка сохранений).
	 * @param value - Новое значение HP (ограничивается максимумом)
	 */
	setHP(value: number): void {
		this.hp = Math.max(0, Math.min(value, this.maxHP));
	}

	/**
	 * Накладывает боевой статус.
	 * @param application - Заявка на статус
	 * @param source - Источник наложения
	 */
	applyStatus(application: StatusApplication, source?: Entity | null): void {
		applyStatusTo(this, application, source ?? null);
	}

	/**
	 * Снимает статус (например, заморозку при разбитии).
	 * @param id - Идентификатор статуса
	 */
	removeStatus(id: StatusId): void {
		this.statuses.delete(id);
	}

	/** @param id - Идентификатор статуса */
	hasStatus(id: StatusId): boolean {
		return this.statuses.has(id);
	}

	/** @param id - Идентификатор мутации тела */
	hasMutation(id: string): boolean {
		return this.mutations.has(id);
	}

	/** Оглушённая сущность не действует, но перезарядки идут. */
	isStunned(): boolean {
		return this.statuses.has('stun');
	}

	/**
	 * Восстанавливает здоровье, не превышая максимум.
	 * @param amount - Количество восстановления
	 */
	heal(amount: number): void {
		this.hp = Math.min(this.maxHP, this.hp + amount);
	}

	/**
	 * Собирает данные о текущих перезарядках (чипы и оружие) для отображения.
	 * @returns Массив { name, val } (val — прогресс перезарядки 0..1)
	 */
	getCooldowns(): { name: string; val: number }[] {
		const cooldowns: { name: string; val: number }[] = [];
		for (const chip of this.inventory.chips) {
			if (chip && chip.cooldown && !chip.cooldown.isReady()) {
				cooldowns.push({
					name: chip.name,
					val: chip.cooldown.progress(),
				});
			}
		}
		if (
			this.inventory.weapon?.cooldown &&
			!this.inventory.weapon.cooldown.isReady()
		) {
			cooldowns.push({
				name: 'fire',
				val: this.inventory.weapon.cooldown.progress(),
			});
		}
		return cooldowns;
	}

	/**
	 * Опциональный метод обновления логики сущности (переопределяется в подклассах).
	 * По умолчанию ничего не делает.
	 */
	update(): void {
		// Override in subclasses
	}
}
