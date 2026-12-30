import type { EntityWorld } from '../../core/EntityWorld';
import type Entity from '../../entities/Entity';
import type { WorldService } from '../../services/WorldService';
import type { RegionMap } from '../../services/RegionMap';
import type { EntityFactory } from '../../services/EntityFactory';
import type { ScreenManager } from '../../ui/ScreenManager';
import type Engine from '../../components/Engine';
import type { FloatingTextSystem } from '../FloatingTextSystem';
import type { RegionEnemySpawner } from '../../services/RegionEnemySpawner';
import type { JournalService } from '../../services/JournalService';
import type { WorldStateService } from '../../services/WorldStateService';
import type { EconomyService } from '../../services/EconomyService';
import type { BunkerPowerService } from '../../services/BunkerPowerService';
import type { ChunkEntityService } from '../../services/ChunkEntityService';
import type { SafeZoneRegistry } from '../../services/SafeZoneRegistry';
import type { MarketState } from '../../content/market';
import type { RunGoal } from '../../content/goals';
import type {
	RegionDefinition,
	RegionFeatureId,
	RegionRect,
} from '../../content/regions/definitions';
import type { SeededRandom } from '@firec/map-module';
import type { Door } from '../../entities/Door';
import type { Note } from '../../entities/Note';
import type { Trader } from '../../entities/Trader';
import type { ContractBroker } from '../../entities/ContractBroker';
import type { Mechanic } from '../../entities/Mechanic';
import type { Salvager } from '../../entities/Salvager';
import type { Source } from '../../entities/Source';
import type { ScrapCache } from '../../entities/ScrapCache';
import type { DoorTileRect } from '../../entities/Door';

/** Счётчики фич регионов для отладки и смоук-тестов. */
export interface RegionFeatureStats {
	chunks: number;
	houses: number;
	traders: number;
	settlers: number;
	altars: number;
	loot: number;
	medics: number;
	scavengers: number;
	campfires: number;
	terminals: number;
	cameras: number;
	spawners: number;
	patrols: number;
	brokers: number;
	blackBoxes: number;
	caches: number;
	mechanics: number;
	salvagers: number;
	sources: number;
	doors: number;
	switches: number;
	notes: number;
}

/** Зависимости координатора фич: сервисы и настройки забега. */
export interface RegionFeatureDeps {
	entityWorld: EntityWorld;
	worldService: WorldService;
	regionMap: RegionMap;
	entityFactory: EntityFactory;
	runSeed: number;
	screenManager: ScreenManager;
	engine: Engine;
	floatingTextSystem: FloatingTextSystem;
	getControlled: () => Entity;
	economy: EconomyService;
	safeZones: SafeZoneRegistry;
	journal?: JournalService;
	worldState?: WorldStateService;
	bunkerPower?: BunkerPowerService;
	goal?: RunGoal;
	getMarketState?: () => MarketState;
	chunkEntities?: ChunkEntityService;
	regionEnemySpawner?: RegionEnemySpawner;
}

/** Полный контекст фич: зависимости координатора и общие действия. */
export interface RegionFeatureContext extends RegionFeatureDeps {
	goal: RunGoal;
	debugStats: RegionFeatureStats;
	registerDoor: (door: Door) => void;
	openNote: (note: Note) => void;
	openTrade: (trader: Trader, actor: Entity) => void;
	openContract: (broker: ContractBroker, actor: Entity) => void;
	openRepair: (mechanic: Mechanic, actor: Entity) => void;
	openSalvage: (salvager: Salvager, actor: Entity) => void;
	openSource: (source: Source, actor: Entity) => void;
	lootCache: (cache: ScrapCache, actor: Entity) => void;
}

/** Контекст обустройства одного загруженного чанка. */
export interface RegionChunkSetup {
	chunkX: number;
	chunkY: number;
	region: RegionDefinition;
	rect: RegionRect | null;
	rng: SeededRandom;
}

/** Обработчик одной фичи региона. */
export interface RegionFeatureHandler {
	readonly id: RegionFeatureId;
	setupChunk(chunk: RegionChunkSetup): void;
}

/** Параметры двери, создаваемой фичей. */
export interface FeatureDoorOptions {
	key: string;
	channel?: string;
	label?: string;
	defaultOpen?: boolean;
}

/** Тип проёма двери для фич. */
export type FeatureDoorRect = DoorTileRect;
