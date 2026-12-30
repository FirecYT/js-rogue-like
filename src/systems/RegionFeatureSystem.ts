import type { ISystem } from '../core/interfaces';
import { UpdatePhase } from '../core/interfaces';
import { SeededRandom, createSeedFromCoords } from '@firec/map-module';
import type { EntityWorld } from '../core/EntityWorld';
import type Entity from '../entities/Entity';
import type { WorldService } from '../services/WorldService';
import type { RegionMap } from '../services/RegionMap';
import type { EntityFactory } from '../services/EntityFactory';
import type { ScreenManager } from '../ui/ScreenManager';
import type Engine from '../components/Engine';
import type { FloatingTextSystem } from './FloatingTextSystem';
import FloatingText from '../components/FloatingText';
import {
	EnemySpawnerSystem,
	countActiveEnemies,
	type SafeZone,
} from './EnemySpawnerSystem';
import type { RegionEnemySpawner } from '../services/RegionEnemySpawner';
import { Altar } from '../entities/Altar';
import { Medic } from '../entities/Medic';
import { Campfire } from '../entities/Campfire';
import { Trader } from '../entities/Trader';
import { createPickupFromItem } from '../utils';
import { TradeWindow } from '../ui/windows/TradeWindow';
import type { Unsubscribe } from '../events/EventBus';
import {
	MECHANIC_JOURNAL,
	SALVAGER_JOURNAL,
	SOURCE_JOURNAL,
	type JournalService,
} from '../services/JournalService';
import type { WorldStateService } from '../services/WorldStateService';
import type { EconomyService } from '../services/EconomyService';
import { ITEM_DEFINITIONS } from '../content/items/definitions';
import type { Item } from '../items/Item';
import { eventBus } from '../events/EventBus';
import {
	housesForChunk,
	houseInterior,
} from '../map/structures/houses';
import { regionCenterTile } from '../map/generation/structures';
import { PowerTerminal } from '../entities/PowerTerminal';
import { SecurityCamera } from '../entities/SecurityCamera';
import { ContractBroker } from '../entities/ContractBroker';
import { BlackBox } from '../entities/BlackBox';
import { Mechanic } from '../entities/Mechanic';
import { Salvager } from '../entities/Salvager';
import { Source } from '../entities/Source';
import { ScrapCache } from '../entities/ScrapCache';
import { MEMORY_GOAL, type RunGoal } from '../content/goals';
import { marketSignals, type MarketState } from '../content/market';
import { cacheChance, cacheScrap } from '../content/economy';
import { ContractWindow } from '../ui/windows/ContractWindow';
import { RepairWindow } from '../ui/windows/RepairWindow';
import { SalvageWindow } from '../ui/windows/SalvageWindow';
import {
	BLACK_BOX_CONTRACT,
	type ContractStage,
} from '../content/contracts';
import { isChip } from '../items/Chip';
import { isModifier } from '../items/modifiers/Modifier';
import type { BunkerPowerService } from '../services/BunkerPowerService';
import type { ChunkEntityService } from '../services/ChunkEntityService';
import { BunkerSpawner } from '../entities/BunkerSpawner';
import {
	BUNKER_ROOM_TILES,
	bunkerGateRects,
} from '../map/generation/BunkerGenerator';
import { Door, type DoorTileRect } from '../entities/Door';
import { Switch } from '../entities/Switch';
import { Note } from '../entities/Note';
import { NOTE_DEFINITIONS } from '../content/notes';
import { presentNoteWindow } from '../ui/windows/NoteWindow';
import { LAB_CENTER_TILE } from '../map/generation/LabLayout';

/** Радиус безопасной зоны дома (спавн врагов запрещён). */
const HOUSE_SAFE_RADIUS = 256;

/**
 * Система фич регионов: при загрузке чанка обустраивает структуры региона —
 * восстановленные дома руин с дружественными NPC (торговцы, поселенцы,
 * медики), жителей города, фиксированные алтари боссов в алтарных регионах,
 * тайники лута, костры и бродячих мусорщиков в диких регионах. Детерминирована seed'ом забега и координатами.
 * Также объявляет имя региона при входе управляемой сущности в регион.
 */
export class RegionFeatureSystem implements ISystem {
	public readonly phase = UpdatePhase.Spawner;
	public enabled = true;

	private readonly processed = new Set<string>();
	private readonly houses = new Set<string>();
	private readonly altars = new Set<string>();
	private readonly bunkerTerminals = new Set<string>();
	/** Регионы, где брокер уже поставлен (один на город). */
	private readonly brokerRegions = new Set<string>();
	/** Регионы, где Источник уже поставлен (один на Пустоту). */
	private readonly sourceRegions = new Set<string>();
	/** Регионы, где внешние ворота бункера уже поставлены. */
	private readonly bunkerGates = new Set<string>();
	/** Двери по чанкам: пересинхронизация тайлов при повторной загрузке. */
	private readonly chunkDoors = new Map<string, Door[]>();
	/** Счётчики для отладки и смоук-тестов. */
	public debugStats = {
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
	private readonly safeZones: SafeZone[] = [];
	private journalScanCooldown = 0;
	private unsubscribe: Unsubscribe | null = null;
	private lootUnsubscribe: Unsubscribe | null = null;
	private lastRegionId = '';
	private onZoneChange: ((name: string, color: string) => void) | null = null;

	/**
	 * @param entityWorld - Контейнер сущностей для спавна фич
	 * @param worldService - Сервис мира (проходимость, события чанков)
	 * @param regionMap - Карта регионов мира
	 * @param entityFactory - Конвейер сущностей
	 * @param runSeed - Seed забега для детерминированной раскладки
	 * @param screenManager - Менеджер окон (окно бартера)
	 * @param engine - Движок (размеры канваса для окон)
	 * @param floatingTextSystem - Система всплывающих текстов (имя региона)
	 * @param getControlled - Функция получения управляемой сущности
	 * @param economy - Экономика города
	 * @param journal - Журнал встреч
	 * @param worldState - Дельты мира
	 * @param bunkerPower - Питание и тревога бункера
	 * @param goal - Цель забега
	 * @param getMarketState - Сигналы рынка для городских заказов
	 * @param chunkEntities - Реестр сущностей чанков (дедупликация NPC)
	 * @param regionEnemySpawner - Общий спавн врагов региона (охрана бункера)
	 */
	constructor(
		private readonly entityWorld: EntityWorld,
		private readonly worldService: WorldService,
		private readonly regionMap: RegionMap,
		private readonly entityFactory: EntityFactory,
		private readonly runSeed: number,
		private readonly screenManager: ScreenManager,
		private readonly engine: Engine,
		private readonly floatingTextSystem: FloatingTextSystem,
		private readonly getControlled: () => Entity,
		private readonly economy: EconomyService,
		private readonly journal?: JournalService,
		private readonly worldState?: WorldStateService,
		private readonly bunkerPower?: BunkerPowerService,
		private readonly goal: RunGoal = MEMORY_GOAL,
		private readonly getMarketState?: () => MarketState,
		private readonly chunkEntities?: ChunkEntityService,
		private readonly regionEnemySpawner?: RegionEnemySpawner
	) {
		this.unsubscribe = worldService.onChunkLoaded((chunkX, chunkY) => {
			this.processChunk(chunkX, chunkY);
			// Закрытые двери не должны «открываться» после перегенерации чанка.
			this.syncChunkDoors(chunkX, chunkY);
			// Ящик проверяется на каждой загрузке чанка, а не только при
			// первом обустройстве: чанк мог быть посещён до контракта.
			this.ensureBlackBox();
		}) as Unsubscribe;
		// Запоминаем подобранные тайники, чтобы они не возрождались после загрузки.
		this.lootUnsubscribe = eventBus.on('lootPicked', ({ key }) => {
			this.worldState?.markLooted(key);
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
	 * Безопасные зоны структур (для спавнера мобов).
	 * @returns Список безопасных зон
	 */
	getSafeZones(): readonly SafeZone[] {
		return this.safeZones;
	}

	/**
	 * Следит за сменой региона управляемой сущностью: объявляет название и
	 * открывает запись региона в журнале. Периодически сканирует окружение:
	 * встреча с любой сущностью из журнала (включая поселенцев, которые
	 * спавнятся вместе с домами вдалеке от игрока) открывает её запись.
	 */
	update(): void {
		const controlled = this.getControlled();
		const region = this.regionMap.regionAtWorld(controlled.x, controlled.y);
		if (region.id !== this.lastRegionId) {
			this.lastRegionId = region.id;
			this.journal?.unlockRegion(region.id);

			this.floatingTextSystem.add(
				new FloatingText(controlled.x, controlled.y - 40, region.name, 150)
			);
			this.onZoneChange?.(region.name, region.palette.fog);
		}

		// Журнал встреч: сканирование раз в 30 кадров (не каждый тик)
		this.journalScanCooldown--;
		if (this.journal && this.journalScanCooldown <= 0) {
			this.journalScanCooldown = 30;
			for (const entity of this.entityWorld.all) {
				const near =
					Math.hypot(entity.x - controlled.x, entity.y - controlled.y) <= 900;
				if (!near) continue;
				// Медик — не сущность конвейера: journal открывается встречей или лечением
				if (entity instanceof Medic) {
					this.journal.unlock('n:medic');
					continue;
				}
				const def = (entity as { definition?: { id: string; journal?: string } })
					.definition;
				if (!def?.journal) continue;
				this.journal.unlockEntity(def.id);
			}
		}
	}

	/**
	 * Обустраивает свежезагруженный чанк (однократно): дома и NPC руин,
	 * жители города, алтари алтарных регионов, тайники лута.
	 * @param chunkX - Координата чанка X
	 * @param chunkY - Координата чанка Y
	 */
	private processChunk(chunkX: number, chunkY: number): void {
		const key = `${chunkX}:${chunkY}`;
		if (this.processed.has(key)) return;
		this.processed.add(key);
		this.debugStats.chunks++;

		const region = this.regionMap.regionAtChunk(chunkX, chunkY);
		const rect = this.regionMap.regionRect(region.id);
		const rng = new SeededRandom(
			(this.runSeed ^
				Math.imul(chunkX, 0x27d4eb2f) ^
				Math.imul(chunkY, 0x1656681)) >>>
				0
		);

		if (region.id === 'ruins') {
			this.processHouses(chunkX, chunkY, rng, region.loot);
		} else if (region.id === 'city') {
			this.processCityCell(chunkX, chunkY, rng, region.loot);
		}

		if (region.bossDefId && rect && region.id !== 'ruins') {
			const center = regionCenterTile(rect);
			const ccx = Math.floor(center.x / 16);
			const ccy = Math.floor(center.y / 16);
			if (
				ccx === chunkX &&
				ccy === chunkY &&
				!this.altars.has(region.id) &&
				!this.worldState?.isAltarUsed(region.id)
			) {
				this.altars.add(region.id);
				const altar = new Altar(
					center.x * 32 + 16,
					center.y * 32 + 16,
					region.bossDefId,
					this.entityFactory
				);
				altar.onSummon = () => this.worldState?.markAltarUsed(region.id);
				this.entityWorld.spawn(altar);
				this.debugStats.altars++;
			}
		}

		// Терминал питания бункера: один на регион, в центре.
		if (
			region.id === 'bunker' &&
			rect &&
			this.bunkerPower &&
			!this.bunkerTerminals.has(region.id)
		) {
			const center = regionCenterTile(rect);
			const ccx = Math.floor(center.x / 16);
			const ccy = Math.floor(center.y / 16);
			if (ccx === chunkX && ccy === chunkY) {
				this.bunkerTerminals.add(region.id);
				const baseX = center.x * 32 + 16;
				const baseY = center.y * 32 + 16;
				// Отодвигаем терминал от алтаря босса, если рядом есть проход.
				const offsetX = baseX + 96;
				const x = this.worldService.isPassable(offsetX, baseY)
					? offsetX
					: baseX;
				this.entityWorld.spawn(
					new PowerTerminal(x, baseY, this.bunkerPower)
				);
				this.debugStats.terminals++;

				// Рубильник питания рядом с терминалом и памятка смены.
				const propRng = new SeededRandom(
					(this.runSeed ^ 0x60a7 ^ Math.imul(chunkX, 0x51ed) ^ Math.imul(chunkY, 0x2f1b)) >>> 0
				);
				const leverSpot =
					this.findPassableNear(baseX - 32, baseY + 32, propRng, 3) ?? {
						x: baseX - 32,
						y: baseY + 32,
					};
				const lever = new Switch(leverSpot.x, leverSpot.y, {
					key: 'bunker_power_lever',
					channel: 'bunker_power',
					label: 'Рубильник питания',
					kind: 'lever',
					defaultOn: this.bunkerPower.powered,
					worldState: this.worldState,
				});
				lever.onChange = (on) => {
					if (!on) this.bunkerPower?.cutPower();
				};
				this.entityWorld.spawn(lever);
				this.debugStats.switches++;

				const noteSpot =
					this.findPassableNear(baseX + 32, baseY - 32, propRng, 3) ?? {
						x: baseX + 32,
						y: baseY - 32,
					};
				this.spawnNote(
					'bunker_memo',
					'bunker_memo',
					noteSpot.x,
					noteSpot.y,
					'Прочитать памятку'
				);
			}
		}

		// Внешние ворота бункера: по одним на сторону, закрыты по умолчанию.
		if (region.id === 'bunker' && rect && !this.bunkerGates.has(region.id)) {
			this.bunkerGates.add(region.id);
			const gateNames: Record<string, string> = {
				north: 'Северные ворота бункера',
				south: 'Южные ворота бункера',
				west: 'Западные ворота бункера',
				east: 'Восточные ворота бункера',
			};
			for (const gate of bunkerGateRects(rect)) {
				this.spawnDoor(gate.rect, {
					key: `bunker_gate_${gate.side}`,
					label: gateNames[gate.side] ?? 'Ворота бункера',
					defaultOpen: false,
				});
			}
		}

		// Камеры охраны: по одной в центре чанка бункера, пока есть питание.
		if (
			region.id === 'bunker' &&
			rect &&
			this.bunkerPower?.isCameraActive()
		) {
			const x = chunkX * 16 * 32 + 8 * 32 + 16;
			const y = chunkY * 16 * 32 + 8 * 32 + 16;
			if (this.worldService.isPassable(x, y)) {
				this.entityWorld.spawn(
					new SecurityCamera(
						x,
						y,
						rng.next() * Math.PI * 2,
						this.bunkerPower,
						this.worldService,
						this.getControlled
					)
				);
				this.debugStats.cameras++;
			}
		}

		// Комнатные спавнеры бункера: по одному на комнату (2×2 чанка).
		// Тревога камер запирает двери, а спавнер наполняет комнату охраной.
		if (
			region.enemySpawn === 'manual' &&
			rect &&
			this.bunkerPower &&
			this.regionEnemySpawner &&
			chunkX % 2 === 0 &&
			chunkY % 2 === 0
		) {
			const arena = regionCenterTile(rect);
			const arenaCellX = Math.floor(arena.x / BUNKER_ROOM_TILES);
			const arenaCellY = Math.floor(arena.y / BUNKER_ROOM_TILES);
			const cellX = Math.floor((chunkX * 16) / BUNKER_ROOM_TILES);
			const cellY = Math.floor((chunkY * 16) / BUNKER_ROOM_TILES);
			if (cellX !== arenaCellX || cellY !== arenaCellY) {
				const size = this.worldService.config.tileSize;
				const centerX =
					(cellX * BUNKER_ROOM_TILES + BUNKER_ROOM_TILES / 2) * size +
					size / 2;
				const centerY =
					(cellY * BUNKER_ROOM_TILES + BUNKER_ROOM_TILES / 2) * size +
					size / 2;
				const spot = this.findPassableNear(centerX, centerY, rng, 6);
				if (spot) {
					this.entityWorld.spawn(
						new BunkerSpawner(
							spot.x,
							spot.y,
							this.bunkerPower,
							this.worldService,
							this.getControlled,
							(x, y) => this.spawnRegionGuard(x, y),
							() => this.entityWorld.all
						)
					);
					this.debugStats.spawners++;

					// Патрульный на комнату: ходит по залу с самого заселения
					// чанка, поэтому камеры нельзя обойти, не встретив охрану.
					// Берётся из таблицы спавна региона, как и прочие враги.
					// Лимит активных не применяем: патрульный — часть комнаты.
					const patrolSpot =
						this.findPassableNear(spot.x + 100, spot.y, rng, 5) ??
						spot;
					if (
						this.spawnRegionGuard(patrolSpot.x, patrolSpot.y, true)
					) {
						this.debugStats.patrols++;
					}
				}
			}
		}

		// Городской брокер: один на город, в центральном чанке.
		if (
			region.id === 'city' &&
			rect &&
			!this.brokerRegions.has(region.id)
		) {
			const center = regionCenterTile(rect);
			const ccx = Math.floor(center.x / 16);
			const ccy = Math.floor(center.y / 16);
			if (ccx === chunkX && ccy === chunkY) {
				const spot = this.findPassableNear(
					center.x * 32 + 16,
					center.y * 32 + 16,
					rng,
					8
				);
				if (spot) {
					this.brokerRegions.add(region.id);
					const broker = new ContractBroker(spot.x, spot.y);
					broker.onOpen = (opened, actor) =>
						this.openContract(opened, actor);
					this.entityWorld.spawn(broker);
					this.debugStats.brokers++;

					// Городские службы вокруг брокера: ремонт тела и скупка
					// добычи. Лом — единственная валюта, поэтому обе стоят
					// рядом с контрактом, чтобы игрок не искал их по карте.
					const mechanicSpot =
						this.findPassableNear(spot.x - 96, spot.y, rng, 6) ?? spot;
					const mechanic = new Mechanic(mechanicSpot.x, mechanicSpot.y);
					mechanic.onOpen = (shop, actor) =>
						this.openRepair(shop, actor);
					this.entityWorld.spawn(mechanic);
					this.debugStats.mechanics++;

					const salvagerSpot =
						this.findPassableNear(spot.x + 96, spot.y, rng, 6) ?? spot;
					const salvager = new Salvager(salvagerSpot.x, salvagerSpot.y);
					salvager.onOpen = (shop, actor) =>
						this.openSalvage(shop, actor);
					this.entityWorld.spawn(salvager);
					this.debugStats.salvagers++;
				}
			}
		}

		// Источник в центре Пустоты: туда нужно вернуться с фрагментами.
		if (
			region.id === 'void_core' &&
			rect &&
			!this.sourceRegions.has(region.id)
		) {
			// В песочнице Источник стоит в центре лаборатории, а не в дальнем
			// прямоугольнике Пустоты.
			const center = this.regionMap.playground
				? { x: LAB_CENTER_TILE.x, y: LAB_CENTER_TILE.y }
				: regionCenterTile(rect);
			const ccx = Math.floor(center.x / 16);
			const ccy = Math.floor(center.y / 16);
			if (ccx === chunkX && ccy === chunkY) {
				const spot = this.findPassableNear(
					center.x * 32 + 16,
					center.y * 32 + 16,
					rng,
					6
				);
				if (spot) {
					this.sourceRegions.add(region.id);
					this.journal?.unlock(SOURCE_JOURNAL.id);
					const source = new Source(
						spot.x,
						spot.y,
						() => this.worldState?.isSourceReady() ?? false,
						this.goal.readyLabel,
						this.worldState
							? this.goal.waitingLabel(this.worldState)
							: undefined
					);
					source.onOpen = (opened, actor) =>
						this.openSource(opened, actor);
					this.entityWorld.spawn(source);
					this.debugStats.sources++;
				}
			}
		}

		// Чёрный ящик: появляется в зале Смотрителя, только если контракт взят.
		// Проверка вынесена в `ensureBlackBox()` и вызывается на каждой
		// загрузке чанка, потому что `processed` помнит уже обустроенные
		// чанки и не пускает сюда повторно.

		// Тайники лута: во всех регионах с непустым пулом и шансом спавна
		// (раньше шаг жил только в ветке руин — остальные регионы оставались без лута)
		const lootKey = `${chunkX}:${chunkY}:loot`;
		if (
			!region.safe &&
			region.loot.length &&
			rng.next() < (region.lootChance ?? 0) &&
			!this.worldState?.isLooted(lootKey)
		) {
			const origin = this.chunkOrigin(chunkX, chunkY);
			const spot = this.findSpot(rng, origin.x, origin.y);
			if (spot) {
				const item =
					region.loot[Math.floor(rng.next() * region.loot.length)]();
				const pickup = createPickupFromItem(item, spot.x, spot.y);
				pickup.worldKey = lootKey;
				this.entityWorld.spawn(pickup);
				this.debugStats.loot++;
			}
		}

		// Схроны глубины: награда за то, что игрок лезет в опасный регион,
		// а не сидит на мягкой окраине. Ключ живёт в том же наборе, что и
		// тайники, поэтому вскрытый схрон не возвращается после загрузки.
		const cacheKey = `${chunkX}:${chunkY}:cache`;
		const danger = region.danger ?? 0;
		if (
			!region.safe &&
			rng.next() < cacheChance(danger) &&
			!this.worldState?.isLooted(cacheKey)
		) {
			const origin = this.chunkOrigin(chunkX, chunkY);
			const spot = this.findSpot(rng, origin.x, origin.y);
			if (spot) {
				const cache = new ScrapCache(spot.x, spot.y, cacheScrap(danger));
				cache.worldKey = cacheKey;
				cache.onLoot = (looted, actor) => this.lootCache(looted, actor);
				this.entityWorld.spawn(cache);
				this.debugStats.caches++;
			}
		}

		// Мусорщики: бродячие NPC в диких регионах (вне домов и города)
		if (
			!region.safe &&
			(region.scavengerChance ?? 0) > 0 &&
			rng.next() < (region.scavengerChance ?? 0)
		) {
			const origin = this.chunkOrigin(chunkX, chunkY);
			const spot = this.findSpot(rng, origin.x, origin.y);
			if (spot) {
				const key = `scavenger:${chunkX}:${chunkY}`;
				if (!this.chunkEntities?.isGone(key)) {
					const scavenger = this.entityFactory.spawn(
						'scavenger',
						spot.x,
						spot.y
					);
					this.chunkEntities?.register(scavenger, key);
					this.debugStats.scavengers++;
				}
			}
		}

		// Костры: точки отдыха в диких регионах
		if (
			!region.safe &&
			(region.campfireChance ?? 0) > 0 &&
			rng.next() < (region.campfireChance ?? 0)
		) {
			const origin = this.chunkOrigin(chunkX, chunkY);
			const spot = this.findSpot(rng, origin.x, origin.y);
			if (spot) {
				this.entityWorld.spawn(
					new Campfire(spot.x, spot.y, this.entityWorld)
				);
				this.debugStats.campfires++;
			}
		}
	}

	/**
	 * Создаёт дверь и регистрирует её для пересинхронизации тайлов при
	 * повторной загрузке чанков.
	 * @param rect - Проём в тайловых координатах
	 * @param options - Ключ, канал, подпись и состояние по умолчанию
	 * @returns Созданная дверь
	 */
	private spawnDoor(
		rect: DoorTileRect,
		options: {
			key: string;
			channel?: string;
			label?: string;
			defaultOpen?: boolean;
		}
	): Door {
		const door = new Door(rect, {
			...options,
			worldService: this.worldService,
			worldState: this.worldState,
			occupants: () => this.entityWorld.all,
		});
		this.registerDoor(door);
		this.entityWorld.spawn(door);
		this.debugStats.doors++;
		return door;
	}

	/**
	 * Запоминает дверь в чанках, которые пересекает её проём, чтобы при
	 * загрузке чанка вернуть закрытой двери стену.
	 * @param door - Дверь мира
	 */
	public registerDoor(door: Door): void {
		const chunkSize = this.worldService.config.chunkSize;
		const width = Math.max(1, Math.floor(door.rect.width));
		const height = Math.max(1, Math.floor(door.rect.height));
		const minCX = Math.floor(door.rect.tileX / chunkSize);
		const maxCX = Math.floor((door.rect.tileX + width - 1) / chunkSize);
		const minCY = Math.floor(door.rect.tileY / chunkSize);
		const maxCY = Math.floor((door.rect.tileY + height - 1) / chunkSize);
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

	/** Создаёт записку из реестра текстов и привязывает окно чтения. */
	private spawnNote(
		registryId: string,
		noteId: string,
		x: number,
		y: number,
		label?: string
	): Note | null {
		const def = NOTE_DEFINITIONS[registryId];
		if (!def) return null;
		const note = new Note(x, y, {
			id: noteId,
			title: def.title,
			text: def.text,
			label,
			worldState: this.worldState,
		});
		note.onRead = (source) => this.openNote(source);
		this.entityWorld.spawn(note);
		this.debugStats.notes++;
		return note;
	}

	/** Открывает окно записки/терминала в существующем ScreenManager. */
	private openNote(note: Note): void {
		if (!note.hasText()) return;
		presentNoteWindow(
			this.screenManager,
			{ title: note.noteTitle, text: note.text },
			this.engine.canvas.width,
			this.engine.canvas.height
		);
	}

	/**
	 * Дома руин, пересекающие чанк: безопасная зона и NPC в доме,
	 * центр которого пришёл на этот чанк.
	 */
	private processHouses(
		chunkX: number,
		chunkY: number,
		rng: SeededRandom,
		loot: RegionLoot
	): void {
		for (const house of housesForChunk(chunkX, chunkY, this.runSeed)) {
			const hkey = `${house.x}:${house.y}`;
			if (this.houses.has(hkey)) continue;
			this.houses.add(hkey);

			const interior = houseInterior(house);
			const cxTile = interior.x + interior.w / 2;
			const cyTile = interior.y + interior.h / 2;
			const wx = cxTile * 32;
			const wy = cyTile * 32;
			this.safeZones.push({ x: wx, y: wy, radius: HOUSE_SAFE_RADIUS });
			this.debugStats.houses++;

			// NPC заселяются один раз — при регистрации дома
			const settlers = 1 + (rng.next() < 0.5 ? 1 : 0);
			for (let i = 0; i < settlers; i++) {
				// Позиция тянется из rng всегда: пропуск погибшего NPC не
				// должен сдвигать раскладку торговца и медика.
				const x = wx + (rng.next() - 0.5) * 96;
				const y = wy + (rng.next() - 0.5) * 64;
				const key = `settler:${hkey}:${i}`;
				if (this.chunkEntities?.isGone(key)) continue;
				const settler = this.entityFactory.spawn('settler', x, y);
				this.chunkEntities?.register(settler, key);
				this.debugStats.settlers++;
			}
			if (rng.next() < 0.6 && loot.length) {
				this.spawnTrader(wx + 32, wy, rng, loot);
			}
			if (rng.next() < 0.35) {
				this.spawnMedic(wx - 40, wy + 20);
			}

			// Дверь в южном проёме и записка внутри дома.
			const doorX = house.x + Math.floor(house.w / 2);
			this.spawnDoor(
				{
					tileX: doorX - 1,
					tileY: house.y + house.h - 1,
					width: 2,
					height: 1,
				},
				{
					key: `ruins_door_${house.x}_${house.y}`,
					label: 'Дверь дома',
					defaultOpen: true,
				}
			);
			this.spawnNote(
				'ruins_house',
				`ruins_note_${house.x}_${house.y}`,
				(interior.x + 1) * 32 + 16,
				(interior.y + 1) * 32 + 16,
				'Прочитать записку'
			);
		}
	}

	/** Якорный чанк ячейки города (1,1): жители и торговец здания. */
	private processCityCell(
		chunkX: number,
		chunkY: number,
		rng: SeededRandom,
		loot: RegionLoot
	): void {
		const cellX = Math.floor(chunkX / 4);
		const cellY = Math.floor(chunkY / 4);
		if (chunkX - cellX * 4 !== 1 || chunkY - cellY * 4 !== 1) return;

		const cellRng = new SeededRandom(createSeedFromCoords(cellX, cellY, 0xc17a));
		const isBuilding = cellRng.next() < 0.55;
		if (!isBuilding) return;
		// Та же последовательность, что у CityGenerator: topGap — проём в
		// верхней стене ячейки (CELL_TILES = 64, отступ 8..52).
		const topGap = cellRng.nextInt(8, 64 - 12);

		const wx = (cellX * 4 + 2) * 512;
		const wy = (cellY * 4 + 2) * 512;
		const settlers = 1 + (rng.next() < 0.6 ? 1 : 0);
		for (let i = 0; i < settlers; i++) {
			const x = wx + (rng.next() - 0.5) * 256;
			const y = wy + (rng.next() - 0.5) * 256;
			const key = `settler:city:${cellX}:${cellY}:${i}`;
			if (this.chunkEntities?.isGone(key)) continue;
			const settler = this.entityFactory.spawn('settler', x, y);
			this.chunkEntities?.register(settler, key);
			this.debugStats.settlers++;
		}
		if (rng.next() < 0.5 && loot.length) {
			this.spawnTrader(wx + 48, wy, rng, loot);
		}
		if (rng.next() < 0.25) {
			this.spawnMedic(wx - 48, wy + 24);
		}

		// Дверь в верхней стене здания, кнопка у входа и объявление снаружи.
		const channel = `city_door_${cellX}_${cellY}`;
		this.spawnDoor(
			{
				tileX: cellX * 64 + topGap,
				tileY: cellY * 64,
				width: 4,
				height: 1,
			},
			{
				key: channel,
				channel,
				label: 'Дверь здания',
				defaultOpen: true,
			}
		);
		const propRng = new SeededRandom(
			createSeedFromCoords(cellX, cellY, 0x0d00)
		);
		const buttonBaseX = (cellX * 64 + topGap) * 32 + 16;
		const buttonBaseY = (cellY * 64 + 2) * 32 + 16;
		const buttonSpot =
			this.findPassableNear(buttonBaseX, buttonBaseY, propRng, 2) ?? {
				x: buttonBaseX,
				y: buttonBaseY,
			};
		const button = new Switch(buttonSpot.x, buttonSpot.y, {
			key: `city_switch_${cellX}_${cellY}`,
			channel,
			label: 'Кнопка двери',
			kind: 'button',
			defaultOn: true,
			worldState: this.worldState,
		});
		this.entityWorld.spawn(button);
		this.debugStats.switches++;

		const noteBaseX = (cellX * 64 + topGap + 2) * 32 + 16;
		const noteBaseY = (cellY * 64 - 1) * 32 + 16;
		const noteSpot =
			this.findPassableNear(noteBaseX, noteBaseY, propRng, 2) ?? {
				x: noteBaseX,
				y: noteBaseY,
			};
		this.spawnNote(
			'city_notice',
			`city_note_${cellX}_${cellY}`,
			noteSpot.x,
			noteSpot.y,
			'Прочитать объявление'
		);
	}

	/**
	 * Полевой медик: лечит обратившихся; первый приём открывает запись
	 * журнала (медик — не сущность конвейера, журнал открывается колбэком).
	 */
	private spawnMedic(x: number, y: number): void {
		const medic = new Medic(x, y);
		medic.onHeal = () => this.journal?.unlock('n:medic');
		this.entityWorld.spawn(medic);
		this.debugStats.medics++;
	}

	/** Торговец с прилавком из пула лута региона. */
	private spawnTrader(
		x: number,
		y: number,
		rng: SeededRandom,
		loot: RegionLoot
	): void {
		const key = `trader:${Math.round(x)}:${Math.round(y)}`;
		const saved = this.worldState?.getTraderOffers(key);
		const offers: (Item | null)[] = saved
			? saved.map((id) =>
					id && ITEM_DEFINITIONS[id]
						? ITEM_DEFINITIONS[id].factory()
						: null
				)
			: [0, 1, 2].map(
					() => loot[Math.floor(rng.next() * loot.length)]()
				);
		const trader = new Trader(x, y, offers);
		trader.worldKey = key;
		// Новые места прилавка (репутация) добираются детерминированно:
		// прилавок не должен зависеть от того, в каком порядке чанки грузились.
		let restockSeed = this.runSeed >>> 0;
		for (let i = 0; i < key.length; i++) {
			restockSeed = (Math.imul(restockSeed, 31) + key.charCodeAt(i)) >>> 0;
		}
		trader.restock = (index: number) => {
			const restockRng = new SeededRandom(
				(restockSeed + Math.imul(index + 1, 0x9e3779b1)) >>> 0
			);
			return loot[Math.floor(restockRng.next() * loot.length)]();
		};
		trader.onTrade = (merchant, actor) => this.openTrade(merchant, actor);
		this.entityWorld.spawn(trader);
		this.debugStats.traders++;
	}

	/**
	 * Открывает окно бартера торговца.
	 * @param trader - Торговец
	 * @param actor - Покупатель
	 */
	private openTrade(trader: Trader, actor: Entity): void {
		this.journal?.unlock('n:trader');
		// Город помнит заслуги: с ростом репутации прилавок расширяется,
		// даже если торговец был обойдён раньше. Руины живут по старым правилам.
		const region = this.regionMap.regionAtWorld(trader.x, trader.y);
		trader.isCity = region.id === 'city';
		trader.bonusSlots = trader.isCity
			? this.economy.getTraderBonusSlots()
			: 0;
		// Городские заказы: прилавок отвечает на контракт и боссов.
		// В руинах слухи не ходят — там только случайный лут.
		const market =
			trader.isCity && this.getMarketState
				? this.getMarketState()
				: null;
		const signals = market ? marketSignals(market) : [];
		trader.marketNote = signals.length
			? signals.map((signal) => signal.label).join('; ')
			: null;
		// Сначала добираем места по репутации, потом докладываем заказы:
		// прилавок только растёт, а выданный заказ живёт на нём как обычный
		// товар и повторно не появляется даже после бартера.
		const marketCount = trader.worldKey
			? (this.worldState?.countMarketOrders(trader.worldKey) ?? 0)
			: 0;
		trader.ensureOffers(3 + trader.bonusSlots + marketCount);
		if (trader.isCity && trader.worldKey && this.worldState) {
			for (const signal of signals) {
				if (this.worldState.hasMarketOrder(trader.worldKey, signal.id)) {
					continue;
				}
				const def = ITEM_DEFINITIONS[signal.itemId];
				if (!def) continue;
				trader.offers.push(def.factory());
				this.worldState.markMarketOrder(trader.worldKey, signal.id);
			}
			// Прилавок фиксируем сразу: выданный заказ не должен потеряться,
			// если игрок закроет игру, не закрыв окно бартера.
			this.worldState.setTraderOffers(
				trader.worldKey,
				trader.offers.map((offer) => offer?.id ?? null)
			);
		}
		const win = new TradeWindow(
			trader,
			actor,
			this.engine.canvas.width,
			this.engine.canvas.height,
			this.economy
		);
		win.setOnClose(() => {
			// Прилавок мог измениться бартером — фиксируем его для сейва.
			if (trader.worldKey) {
				this.worldState?.setTraderOffers(
					trader.worldKey,
					trader.offers.map((offer) => offer?.id ?? null)
				);
			}
			this.screenManager.closeWindow(win);
		});
		this.screenManager.openWindow(win);
	}

	/**
	 * Открывает окно городского контракта. Доступное действие зависит от
	 * этапа: взять контракт, сдать ящик или просто закрыть.
	 * @param broker - Городской брокер
	 * @param actor - Управляемая сущность
	 */
	private openContract(broker: ContractBroker, actor: Entity): void {
		this.journal?.unlock(BLACK_BOX_CONTRACT.journal.id);
		const stage = this.worldState?.getContractStage() ?? 'available';
		const action = this.contractAction(stage, actor);
		const win = new ContractWindow(
			stage,
			this.engine.canvas.width,
			this.engine.canvas.height,
			action
		);
		win.setOnClose(() => this.screenManager.closeWindow(win));
		this.screenManager.openWindow(win);
	}

	/**
	 * Открывает окно ремонта тела у городского ремонтника.
	 * @param mechanic - Ремонтник
	 * @param actor - Управляемая сущность
	 */
	private openRepair(mechanic: Mechanic, actor: Entity): void {
		void mechanic;
		this.journal?.unlock(MECHANIC_JOURNAL.id);
		const win = new RepairWindow(
			actor,
			this.economy,
			this.engine.canvas.width,
			this.engine.canvas.height
		);
		win.setOnClose(() => this.screenManager.closeWindow(win));
		this.screenManager.openWindow(win);
	}

	/**
	 * Открывает окно скупки добычи у городского скупщика.
	 * @param salvager - Скупщик
	 * @param actor - Управляемая сущность
	 */
	private openSalvage(salvager: Salvager, actor: Entity): void {
		void salvager;
		this.journal?.unlock(SALVAGER_JOURNAL.id);
		const win = new SalvageWindow(
			actor,
			this.economy,
			this.engine.canvas.width,
			this.engine.canvas.height
		);
		win.setOnClose(() => this.screenManager.closeWindow(win));
		this.screenManager.openWindow(win);
	}

	/**
	 * Вскрывает схрон глубины: лом сразу на счёт города, ключ — в состоянии
	 * мира, чтобы схрон не вернулся после загрузки.
	 * @param cache - Схрон
	 * @param actor - Управляемая сущность
	 */
	private lootCache(cache: ScrapCache, actor: Entity): void {
		this.economy.addScrap(cache.amount);
		this.floatingTextSystem.add(
			new FloatingText(
				actor.x,
				actor.y - 40,
				`Схрон: +${cache.amount} лома`,
				150
			)
		);
		if (cache.worldKey) this.worldState?.markLooted(cache.worldKey);
		this.entityWorld.remove(cache);
	}

	/**
	 * Взаимодействие с Источником: без всех фрагментов он только молчит,
	 * с полным набором — открывается и завершает забег победой.
	 * @param source - Источник в центре Пустоты
	 * @param actor - Управляемая сущность
	 */
	private openSource(source: Source, actor: Entity): void {
		void source;
		if (!this.worldState) return;
		if (!this.goal.isReady(this.worldState)) {
			this.floatingTextSystem.add(
				new FloatingText(
					actor.x,
					actor.y - 40,
					this.goal.waitingLabel(this.worldState),
					160
				)
			);
			return;
		}
		this.floatingTextSystem.add(
			new FloatingText(
				actor.x,
				actor.y - 48,
				this.goal.openedLabel,
				200
			)
		);
		eventBus.emit('runVictory', {});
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
				if (!this.worldState?.acceptContract()) return;
				// Если бункер уже посещён, чанк зала больше не загрузится
				// впервые — ящик нужно поставить сразу после взятия заказа.
				this.ensureBlackBox();
				this.floatingTextSystem.add(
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
	 * Ставит чёрный ящик в зале Смотрителя, если контракт взят. Идемпотентно:
	 * проверяет живого ящика в мире, а не флаг региона. Ящик не входит в
	 * чанковый сейв (это не `DeclarativeEntity`), поэтому при возврате в
	 * бункер после выгрузки он ставится заново — но только пока контракт
	 * не сдан.
	 */
	private ensureBlackBox(): void {
		if (this.worldState?.getContractStage() !== 'accepted') return;
		if (
			this.entityWorld.all.some(
				(entity) => entity instanceof BlackBox && !entity.isDead()
			)
		) {
			return;
		}
		const center = this.regionMap.regionCenterWorld('bunker');
		if (!center) return;
		// Далеко от игрока чанк зала ещё не сгенерирован: ставить ящик в
		// пустоту нельзя. Он появится при загрузке чанка.
		const chunk = this.worldService.worldToChunk(center.x, center.y);
		const loaded = this.worldService
			.getLoadedChunks()
			.some(
				(entry) =>
					entry.x === chunk.chunkX && entry.y === chunk.chunkY
			);
		if (!loaded) return;
		const size = this.worldService.config.tileSize;
		const baseX = center.x + 8 * size;
		const baseY = center.y;
		const rng = new SeededRandom((this.runSeed ^ 0x5b1a) >>> 0);
		const spot = this.findPassableNear(baseX, baseY, rng, 3) ?? {
			x: baseX,
			y: baseY,
		};
		const box = new BlackBox(spot.x, spot.y);
		box.onTake = (taken, actor) => this.takeBlackBox(taken, actor);
		this.entityWorld.spawn(box);
		this.debugStats.blackBoxes++;
	}

	/**
	 * Игрок забрал чёрный ящик из зала бункера.
	 * @param box - Ящик
	 * @param actor - Управляемая сущность
	 */
	private takeBlackBox(box: BlackBox, actor: Entity): void {
		if (!this.worldState?.takeBlackBox()) return;
		this.entityWorld.remove(box);
		this.floatingTextSystem.add(
			new FloatingText(actor.x, actor.y - 40, 'Чёрный ящик вынесен', 140)
		);
	}

	/**
	 * Сдача ящика брокеру: закрывает контракт и выдаёт награду.
	 * @param actor - Управляемая сущность
	 */
	private turnInContract(actor: Entity): void {
		if (!this.worldState?.completeContract()) return;
		const rewards = BLACK_BOX_CONTRACT.rewards;
		const rewardId =
			rewards[Math.floor(Math.random() * rewards.length)] ?? null;
		if (rewardId) {
			const item = ITEM_DEFINITIONS[rewardId]?.factory();
			if (item) this.giveItem(item, actor);
		}
		this.journal?.unlock(BLACK_BOX_CONTRACT.journal.id);
		eventBus.emit('contractCompleted', { rewardId });
		this.floatingTextSystem.add(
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
		this.entityWorld.spawn(pickup);
	}

	/** Мировое начало чанка в пикселях. */
	private chunkOrigin(
		chunkX: number,
		chunkY: number
	): { x: number; y: number } {
		const size =
			this.worldService.config.chunkSize * this.worldService.config.tileSize;
		return { x: chunkX * size, y: chunkY * size };
	}

	/**
	 * Ищет проходимую точку внутри чанка (несколько случайных попыток).
	 * @param rng - Детерминированный генератор чанка
	 * @param originX - Мировая координата начала чанка
	 * @param originY - Мировая координата начала чанка
	 * @returns Точка или null
	 */
	private findSpot(
		rng: SeededRandom,
		originX: number,
		originY: number
	): { x: number; y: number } | null {
		const size =
			this.worldService.config.chunkSize * this.worldService.config.tileSize;
		for (let attempt = 0; attempt < 10; attempt++) {
			const x = originX + rng.next() * size;
			const y = originY + rng.next() * size;
			if (this.worldService.isPassable(x, y)) return { x, y };
		}
		return null;
	}

	/**
	 * Создаёт охранника региона в точке через общий спавн врагов.
	 * @param x - Мировая координата X
	 * @param y - Мировая координата Y
	 * @param ignoreLimit - Не проверять общий лимит активных (патрульный комнаты)
	 * @returns true, если враг создан
	 */
	private spawnRegionGuard(x: number, y: number, ignoreLimit = false): boolean {
		if (!this.regionEnemySpawner) return false;
		if (
			!ignoreLimit &&
			countActiveEnemies(this.entityWorld) >= EnemySpawnerSystem.MAX_ACTIVE
		) {
			return false;
		}
		const region = this.regionMap.regionAtWorld(x, y);
		return this.regionEnemySpawner.spawn(region, x, y) !== null;
	}

	/**
	 * Ищет проходимую точку в кольцах вокруг заданного центра.
	 * @param cx - Центр поиска X
	 * @param cy - Центр поиска Y
	 * @param rng - Детерминированный генератор
	 * @param radiusTiles - Максимальный радиус поиска в тайлах
	 * @returns Точка или null
	 */
	private findPassableNear(
		cx: number,
		cy: number,
		rng: SeededRandom,
		radiusTiles: number
	): { x: number; y: number } | null {
		const tile = this.worldService.config.tileSize;
		if (this.worldService.isPassable(cx, cy)) return { x: cx, y: cy };
		for (let radius = 1; radius <= radiusTiles; radius++) {
			for (let attempt = 0; attempt < 12; attempt++) {
				const angle = rng.next() * Math.PI * 2;
				const x = cx + Math.cos(angle) * radius * tile;
				const y = cy + Math.sin(angle) * radius * tile;
				if (this.worldService.isPassable(x, y)) return { x, y };
			}
		}
		return null;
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

/** Пул лута региона (фабрики предметов). */
type RegionLoot = import('../content/regions/definitions').LootFactory[];
