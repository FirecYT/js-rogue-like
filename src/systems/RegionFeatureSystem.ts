import type { ISystem } from '../core/interfaces';
import { UpdatePhase } from '../core/interfaces';
import { SeededRandom } from '@firec/map-module';
import {
	REGION_DEFINITIONS,
	REGION_ORDER,
	type RegionFeatureId,
	type RegionRect,
} from '../content/regions/definitions';
import type Entity from '../entities/Entity';
import FloatingText from '../components/FloatingText';
import { Altar } from '../entities/Altar';
import { Medic } from '../entities/Medic';
import { createPickupFromItem } from '../utils';
import type { Unsubscribe } from '../events/EventBus';
import { eventBus } from '../events/EventBus';
import { MEMORY_GOAL } from '../content/goals';
import { regionCenterTile } from '../map/generation/structures';
import { BlackBox } from '../entities/BlackBox';
import { ITEM_DEFINITIONS } from '../content/items/definitions';
import type { Item } from '../items/Item';
import { isChip } from '../items/Chip';
import { isModifier } from '../items/modifiers/Modifier';
import {
	BLACK_BOX_CONTRACT,
	type ContractStage,
} from '../content/contracts';
import { RegionFeatureInteractions } from './region-features/RegionFeatureInteractions';
import { findPassableNear } from './region-features/helpers';
import { HousesFeature } from './region-features/HousesFeature';
import { CityFeature } from './region-features/CityFeature';
import { BunkerFeature } from './region-features/BunkerFeature';
import { VoidSourceFeature } from './region-features/VoidSourceFeature';
import { WildFeature } from './region-features/WildFeature';
import type {
	RegionChunkSetup,
	RegionFeatureContext,
	RegionFeatureDeps,
	RegionFeatureHandler,
	RegionFeatureStats,
} from './region-features/types';
import type { Door } from '../entities/Door';

/**
 * Координатор фич регионов: при загрузке чанка обустраивает его фичами,
 * объявленными у региона (`features`), ставит алтарь по `bossDefId`, ведёт
 * журнал встреч и метку региона, а также контракт с чёрным ящиком.
 * Сами фичи живут в `./region-features/` и получают объект зависимостей.
 */
export class RegionFeatureSystem implements ISystem {
	public readonly phase = UpdatePhase.Spawner;
	public enabled = true;

	private readonly processed = new Set<string>();
	private readonly altars = new Set<string>();
	/** Двери по чанкам: пересинхронизация тайлов при повторной загрузке. */
	private readonly chunkDoors = new Map<string, Door[]>();
	/** Счётчики для отладки и смоук-тестов. */
	public debugStats: RegionFeatureStats = {
		chunks: 0,
		houses: 0,
		traders: 0,
		settlers: 0,
		altars: 0,
		loot: 0,
		medics: 0,
		scavengers: 0,
		campfires: 0,
		terminals: 0,
		cameras: 0,
		spawners: 0,
		patrols: 0,
		brokers: 0,
		blackBoxes: 0,
		caches: 0,
		mechanics: 0,
		salvagers: 0,
		sources: 0,
		doors: 0,
		switches: 0,
		notes: 0,
	};
	private readonly ctx: RegionFeatureContext;
	private readonly interactions: RegionFeatureInteractions;
	private readonly features: Map<RegionFeatureId, RegionFeatureHandler>;
	private journalScanCooldown = 0;
	private unsubscribe: Unsubscribe | null = null;
	private lootUnsubscribe: Unsubscribe | null = null;
	private lastRegionId = '';
	private onZoneChange: ((name: string, color: string) => void) | null = null;

	/**
	 * @param deps - Объект зависимостей координатора и фич регионов
	 */
	constructor(deps: RegionFeatureDeps) {
		const goal = deps.goal ?? MEMORY_GOAL;
		this.interactions = new RegionFeatureInteractions({
			...deps,
			goal,
			contractAction: (stage, actor) =>
				this.contractAction(stage, actor),
		});
		this.ctx = {
			...deps,
			goal,
			debugStats: this.debugStats,
			registerDoor: (door) => this.registerDoor(door),
			openNote: (note) => this.interactions.openNote(note),
			openTrade: (trader, actor) =>
				this.interactions.openTrade(trader, actor),
			openContract: (broker, actor) =>
				this.interactions.openContract(broker, actor),
			openRepair: (mechanic, actor) =>
				this.interactions.openRepair(mechanic, actor),
			openSalvage: (salvager, actor) =>
				this.interactions.openSalvage(salvager, actor),
			openSource: (source, actor) =>
				this.interactions.openSource(source, actor),
			lootCache: (cache, actor) =>
				this.interactions.lootCache(cache, actor),
		};
		this.features = new Map<RegionFeatureId, RegionFeatureHandler>([
			['houses', new HousesFeature(this.ctx)],
			['city', new CityFeature(this.ctx)],
			['bunker', new BunkerFeature(this.ctx)],
			['void-source', new VoidSourceFeature(this.ctx)],
			['wild', new WildFeature(this.ctx)],
		]);
		this.unsubscribe = deps.worldService.onChunkLoaded((chunkX, chunkY) => {
			this.processChunk(chunkX, chunkY);
			// Закрытые двери не должны «открываться» после перегенерации чанка.
			this.syncChunkDoors(chunkX, chunkY);
			// Ящик проверяется на каждой загрузке чанка, а не только при
			// первом обустройстве: чанк мог быть посещён до контракта.
			this.ensureBlackBox();
		}) as Unsubscribe;
		// Запоминаем подобранные тайники, чтобы они не возрождались после загрузки.
		this.lootUnsubscribe = eventBus.on('lootPicked', ({ key }) => {
			this.ctx.worldState?.markLooted(key);
		});
	}

	/**
	 * Регистрирует обработчик смены региона (метка в HUD).
	 * @param callback - Обработчик с именем региона и цветом метки
	 */
	setOnZoneChange(callback: (name: string, color: string) => void): void {
		this.onZoneChange = callback;
	}

	/**
	 * Следит за сменой региона управляемой сущностью: объявляет название и
	 * открывает запись региона в журнале. Периодически сканирует окружение:
	 * встреча с любой сущностью из журнала (включая поселенцев, которые
	 * спавнятся вместе с домами вдалеке от игрока) открывает её запись.
	 */
	update(): void {
		const controlled = this.ctx.getControlled();
		const region = this.ctx.regionMap.regionAtWorld(
			controlled.x,
			controlled.y
		);
		if (region.id !== this.lastRegionId) {
			this.lastRegionId = region.id;
			this.ctx.journal?.unlockRegion(region.id);

			this.ctx.floatingTextSystem.add(
				new FloatingText(
					controlled.x,
					controlled.y - 40,
					region.name,
					150
				)
			);
			this.onZoneChange?.(region.name, region.palette.fog);
		}

		// Журнал встреч: сканирование раз в 30 кадров (не каждый тик)
		this.journalScanCooldown--;
		if (this.ctx.journal && this.journalScanCooldown <= 0) {
			this.journalScanCooldown = 30;
			for (const entity of this.ctx.entityWorld.all) {
				const near =
					Math.hypot(
						entity.x - controlled.x,
						entity.y - controlled.y
					) <= 900;
				if (!near) continue;
				// Медик — не сущность конвейера: journal открывается встречей или лечением
				if (entity instanceof Medic) {
					this.ctx.journal.unlock('n:medic');
					continue;
				}
				const def = (
					entity as { definition?: { id: string; journal?: string } }
				).definition;
				if (!def?.journal) continue;
				this.ctx.journal.unlockEntity(def.id);
			}
		}
	}

	/**
	 * Обустраивает свежезагруженный чанк (однократно): алтарь по данным
	 * региона и только те фичи, что объявлены у региона.
	 * @param chunkX - Координата чанка X
	 * @param chunkY - Координата чанка Y
	 */
	private processChunk(chunkX: number, chunkY: number): void {
		const key = `${chunkX}:${chunkY}`;
		if (this.processed.has(key)) return;
		this.processed.add(key);
		this.debugStats.chunks++;

		const region = this.ctx.regionMap.regionAtChunk(chunkX, chunkY);
		const rect = this.ctx.regionMap.regionRect(region.id);
		const rng = new SeededRandom(
			(this.ctx.runSeed ^
				Math.imul(chunkX, 0x27d4eb2f) ^
				Math.imul(chunkY, 0x1656681)) >>>
				0
		);

		this.placeAltar(region.bossDefId, region.id, rect, chunkX, chunkY);

		const chunk: RegionChunkSetup = {
			chunkX,
			chunkY,
			region,
			rect,
			rng,
		};
		for (const featureId of region.features) {
			this.features.get(featureId)?.setupChunk(chunk);
		}

		// Чёрный ящик: появляется в зале Смотрителя, только если контракт взят.
		// Проверка вынесена в `ensureBlackBox()` и вызывается на каждой
		// загрузке чанка, потому что `processed` помнит уже обустроенные
		// чанки и не пускает сюда повторно.
	}

	/**
	 * Ставит алтарь босса в центре региона, если у региона есть `bossDefId`
	 * и алтарь ещё не использован.
	 */
	private placeAltar(
		bossDefId: string | undefined,
		regionId: string,
		rect: RegionRect | null,
		chunkX: number,
		chunkY: number
	): void {
		if (
			!bossDefId ||
			!rect ||
			this.altars.has(regionId) ||
			this.ctx.worldState?.isAltarUsed(regionId)
		) {
			return;
		}
		const center = regionCenterTile(rect);
		const ccx = Math.floor(center.x / 16);
		const ccy = Math.floor(center.y / 16);
		if (ccx !== chunkX || ccy !== chunkY) return;
		this.altars.add(regionId);
		const altar = new Altar(
			center.x * 32 + 16,
			center.y * 32 + 16,
			bossDefId,
			this.ctx.entityFactory
		);
		altar.onSummon = () => this.ctx.worldState?.markAltarUsed(regionId);
		this.ctx.entityWorld.spawn(altar);
		this.debugStats.altars++;
	}

	/**
	 * Запоминает дверь в чанках, которые пересекает её проём, чтобы при
	 * загрузке чанка вернуть закрытой двери стену.
	 * @param door - Дверь мира
	 */
	public registerDoor(door: Door): void {
		const chunkSize = this.ctx.worldService.config.chunkSize;
		const width = Math.max(1, Math.floor(door.rect.width));
		const height = Math.max(1, Math.floor(door.rect.height));
		const minCX = Math.floor(door.rect.tileX / chunkSize);
		const maxCX = Math.floor(
			(door.rect.tileX + width - 1) / chunkSize
		);
		const minCY = Math.floor(door.rect.tileY / chunkSize);
		const maxCY = Math.floor(
			(door.rect.tileY + height - 1) / chunkSize
		);
		for (let cy = minCY; cy <= maxCY; cy++) {
			for (let cx = minCX; cx <= maxCX; cx++) {
				const key = `${cx}:${cy}`;
				const list = this.chunkDoors.get(key) ?? [];
				if (!list.includes(door)) list.push(door);
				this.chunkDoors.set(key, list);
			}
		}
	}

	/** Повторно применяет состояние дверей, пересекающих загруженный чанк. */
	private syncChunkDoors(chunkX: number, chunkY: number): void {
		const doors = this.chunkDoors.get(`${chunkX}:${chunkY}`);
		if (!doors) return;
		for (const door of doors) door.syncTiles();
	}

	/**
	 * Действие главной кнопки окна контракта для текущего этапа.
	 * @param stage - Этап контракта
	 * @param actor - Управляемая сущность
	 */
	private contractAction(
		stage: ContractStage,
		actor: Entity
	): (() => void) | null {
		if (stage === 'available') {
			return () => {
				if (!this.ctx.worldState?.acceptContract()) return;
				// Если бункер уже посещён, чанк зала больше не загрузится
				// впервые — ящик нужно поставить сразу после взятия заказа.
				this.ensureBlackBox();
				this.ctx.floatingTextSystem.add(
					new FloatingText(
						actor.x,
						actor.y - 40,
						'Контракт взят: чёрный ящик в бункере',
						160
					)
				);
			};
		}
		if (stage === 'box_taken') {
			return () => this.turnInContract(actor);
		}
		return null;
	}

	/**
	 * Регион с фичей бункера: его зал хранит чёрный ящик. Ищется по данным,
	 * а не по строковому id.
	 */
	private bunkerRegionId(): string | null {
		for (const id of REGION_ORDER) {
			if (REGION_DEFINITIONS[id]?.features.includes('bunker')) {
				return id;
			}
		}
		return null;
	}

	/**
	 * Ставит чёрный ящик в зале Смотрителя, если контракт взят. Идемпотентно:
	 * проверяет живого ящика в мире, а не флаг региона. Ящик не входит в
	 * чанковый сейв (это не `DeclarativeEntity`), поэтому при возврате в
	 * бункер после выгрузки он ставится заново — но только пока контракт
	 * не сдан.
	 */
	private ensureBlackBox(): void {
		if (this.ctx.worldState?.getContractStage() !== 'accepted') return;
		if (
			this.ctx.entityWorld.all.some(
				(entity) => entity instanceof BlackBox && !entity.isDead()
			)
		) {
			return;
		}
		const regionId = this.bunkerRegionId();
		if (!regionId) return;
		const center = this.ctx.regionMap.regionCenterWorld(regionId);
		if (!center) return;
		// Далеко от игрока чанк зала ещё не сгенерирован: ставить ящик в
		// пустоту нельзя. Он появится при загрузке чанка.
		const chunk = this.ctx.worldService.worldToChunk(center.x, center.y);
		const loaded = this.ctx.worldService
			.getLoadedChunks()
			.some(
				(entry) =>
					entry.x === chunk.chunkX && entry.y === chunk.chunkY
			);
		if (!loaded) return;
		const size = this.ctx.worldService.config.tileSize;
		const baseX = center.x + 8 * size;
		const baseY = center.y;
		const rng = new SeededRandom((this.ctx.runSeed ^ 0x5b1a) >>> 0);
		const spot =
			findPassableNear(
				this.ctx.worldService,
				baseX,
				baseY,
				rng,
				3
			) ?? {
				x: baseX,
				y: baseY,
			};
		const box = new BlackBox(spot.x, spot.y);
		box.onTake = (taken, actor) => this.takeBlackBox(taken, actor);
		this.ctx.entityWorld.spawn(box);
		this.debugStats.blackBoxes++;
	}

	/**
	 * Игрок забрал чёрный ящик из зала бункера.
	 * @param box - Ящик
	 * @param actor - Управляемая сущность
	 */
	private takeBlackBox(box: BlackBox, actor: Entity): void {
		if (!this.ctx.worldState?.takeBlackBox()) return;
		this.ctx.entityWorld.remove(box);
		this.ctx.floatingTextSystem.add(
			new FloatingText(
				actor.x,
				actor.y - 40,
				'Чёрный ящик вынесен',
				140
			)
		);
	}

	/**
	 * Сдача ящика брокеру: закрывает контракт и выдаёт награду.
	 * @param actor - Управляемая сущность
	 */
	private turnInContract(actor: Entity): void {
		if (!this.ctx.worldState?.completeContract()) return;
		const rewards = BLACK_BOX_CONTRACT.rewards;
		const rewardId =
			rewards[Math.floor(Math.random() * rewards.length)] ?? null;
		if (rewardId) {
			const item = ITEM_DEFINITIONS[rewardId]?.factory();
			if (item) this.giveItem(item, actor);
		}
		this.ctx.journal?.unlock(BLACK_BOX_CONTRACT.journal.id);
		eventBus.emit('contractCompleted', { rewardId });
		this.ctx.floatingTextSystem.add(
			new FloatingText(actor.x, actor.y - 40, 'Контракт закрыт', 140)
		);
	}

	/**
	 * Кладёт награду в подходящий слот инвентаря или выбрасывает рядом.
	 * @param item - Предмет награды
	 * @param actor - Получатель
	 */
	private giveItem(item: Item, actor: Entity): void {
		const inventory = actor.inventory;
		if (isChip(item)) {
			const leftover = inventory.addChip(item);
			if (leftover) this.dropItem(leftover, actor);
		} else if (isModifier(item)) {
			const slots = inventory.weapon?.modifierSlots;
			const index = slots?.findIndex((slot) => !slot) ?? -1;
			if (slots && index >= 0) {
				inventory.installModifier(item, index);
			} else {
				this.dropItem(item, actor);
			}
		} else {
			this.dropItem(item, actor);
		}
		eventBus.emit('itemPicked', { item, by: actor });
	}

	/**
	 * Выбрасывает предмет рядом с сущностью.
	 * @param item - Предмет
	 * @param from - Сущность, рядом с которой появляется пикап
	 */
	private dropItem(item: Item, from: Entity): void {
		const pickup = createPickupFromItem(item, from.x, from.y);
		this.ctx.entityWorld.spawn(pickup);
	}

	/**
	 * Освобождение ресурсов: отписка от событий чанков.
	 */
	dispose(): void {
		this.unsubscribe?.();
		this.unsubscribe = null;
		this.lootUnsubscribe?.();
		this.lootUnsubscribe = null;
	}
}
