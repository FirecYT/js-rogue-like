import { describe, expect, it } from 'vitest';
import { SeededRandom } from '@firec/map-module';
import { EntityWorld } from '../src/core/EntityWorld';
import { EntityFactory } from '../src/services/EntityFactory';
import { RegionMap } from '../src/services/RegionMap';
import { SafeZoneRegistry } from '../src/services/SafeZoneRegistry';
import { WorldStateService } from '../src/services/WorldStateService';
import { RegionEnemySpawner } from '../src/services/RegionEnemySpawner';
import { RegionFeatureSystem } from '../src/systems/RegionFeatureSystem';
import { FloatingTextSystem } from '../src/systems/FloatingTextSystem';
import { housesForChunk } from '../src/map/structures/houses';
import { spawnTrader } from '../src/systems/region-features/helpers';
import type { RegionFeatureContext } from '../src/systems/region-features/types';
import {
	REGION_DEFINITIONS,
	REGION_ORDER,
	type RegionDefinition,
	type RegionFeatureId,
} from '../src/content/regions/definitions';
import { ContractBroker } from '../src/entities/ContractBroker';
import { Source } from '../src/entities/Source';
import { Door } from '../src/entities/Door';
import { Switch } from '../src/entities/Switch';
import { Spawner } from '../src/entities/Spawner';
import { MechanismSystem } from '../src/systems/MechanismSystem';
import {
	BunkerAlarm,
	BUNKER_ALARM_CHANNEL,
	BUNKER_ALARM_ON_CUT_TICKS,
	BUNKER_POWER_CHANNEL,
} from '../src/entities/BunkerAlarm';
import { PowerTerminal } from '../src/entities/PowerTerminal';
import { SecurityCamera } from '../src/entities/SecurityCamera';
import { regionCenterTile } from '../src/map/generation/structures';
import { Trader } from '../src/entities/Trader';
import { HealChip } from '../src/items/chips/HealChip';
import type { Pathfinder } from '../src/services/Pathfinder';
import type { WorldService } from '../src/services/WorldService';
import type { ScreenManager } from '../src/ui/ScreenManager';
import type { EconomyService } from '../src/services/EconomyService';
import type Engine from '../src/components/Engine';
import Player from '../src/Player';

interface FakeWorld extends WorldService {
	fireLoad(chunkX: number, chunkY: number): void;
}

/** Мир без стен: все точки проходимы, чанки грузятся вручную. */
function makeWorld(): FakeWorld {
	const loadCbs: ((chunkX: number, chunkY: number) => void)[] = [];
	const loaded: { x: number; y: number }[] = [];
	const world = {
		config: { chunkSize: 16, tileSize: 32 },
		isPassable: () => true,
		setTileAt: () => true,
		setTileAtTile: () => true,
		getLoadedChunks: () => loaded,
		worldToChunk: (x: number, y: number) => ({
			chunkX: Math.floor(x / 512),
			chunkY: Math.floor(y / 512),
		}),
		onChunkLoaded: (cb: (chunkX: number, chunkY: number) => void) => {
			loadCbs.push(cb);
			return () => {
				const index = loadCbs.indexOf(cb);
				if (index >= 0) loadCbs.splice(index, 1);
			};
		},
		onChunkUnloaded: () => () => {},
		fireLoad: (chunkX: number, chunkY: number) => {
			if (!loaded.some((c) => c.x === chunkX && c.y === chunkY)) {
				loaded.push({ x: chunkX, y: chunkY });
			}
			for (const cb of [...loadCbs]) cb(chunkX, chunkY);
		},
	};
	return world as unknown as FakeWorld;
}

/** Карта регионов-заглушек: любой чанк принадлежит одному региону. */
function makeRegionMap(region: RegionDefinition): RegionMap {
	return {
		playground: false,
		regionAtChunk: () => region,
		regionAtWorld: () => region,
		regionRect: () => region.rect,
	} as unknown as RegionMap;
}

function makeFeatureSystem(
	region: RegionDefinition,
	options: { getChannelSignal?: (channel: string) => boolean } = {}
): {
	system: RegionFeatureSystem;
	world: FakeWorld;
	entityWorld: EntityWorld;
	safeZones: SafeZoneRegistry;
} {
	const entityWorld = new EntityWorld();
	const player = new Player(0, 0);
	entityWorld.spawn(player);
	const factory = new EntityFactory(
		entityWorld,
		{} as Pathfinder,
		() => player
	);
	const world = makeWorld();
	const safeZones = new SafeZoneRegistry();
	const system = new RegionFeatureSystem({
		entityWorld,
		worldService: world,
		regionMap: makeRegionMap(region),
		entityFactory: factory,
		runSeed: 12345,
		screenManager: {} as ScreenManager,
		engine: {} as Engine,
		floatingTextSystem: new FloatingTextSystem(),
		getControlled: () => player,
		economy: {} as EconomyService,
		safeZones,
		worldState: new WorldStateService(),
		getChannelSignal: options.getChannelSignal,
		regionEnemySpawner: new RegionEnemySpawner(factory),
	});
	return { system, world, entityWorld, safeZones };
}

describe('Фичи регионов по данным', () => {
	it('у каждого региона объявлены известные фичи', () => {
		const known = new Set<RegionFeatureId>([
			'houses',
			'city',
			'bunker',
			'void-source',
			'wild',
		]);
		for (const id of REGION_ORDER) {
			const region = REGION_DEFINITIONS[id];
			expect(Array.isArray(region.features), id).toBe(true);
			for (const feature of region.features) {
				expect(known.has(feature), `${id}:${feature}`).toBe(true);
			}
		}
		expect(REGION_DEFINITIONS.ruins.features).toContain('houses');
		expect(REGION_DEFINITIONS.city.features).toContain('city');
		expect(REGION_DEFINITIONS.bunker.features).toContain('bunker');
		expect(REGION_DEFINITIONS.void_core.features).toContain('void-source');
	});

	it('руины больше не притворяются алтарём червя', () => {
		expect(REGION_DEFINITIONS.ruins.bossDefId).toBeUndefined();
		expect(REGION_DEFINITIONS.worm_altar.bossDefId).toBe('rust_worm');
	});

	it('городские правила торговца заданы данными региона', () => {
		expect(REGION_DEFINITIONS.city.traderIsCity).toBe(true);
		for (const id of REGION_ORDER) {
			if (id === 'city') continue;
			expect(REGION_DEFINITIONS[id].traderIsCity).toBeFalsy();
		}
	});

	it('городская фича вызывается по объявлению региона, а не по id', () => {
		const rect = { x: 0, y: 0, w: 4, h: 4 };
		const disabledRegion: RegionDefinition = {
			...REGION_DEFINITIONS.city,
			id: 'city',
			rect,
			features: [],
		};
		const disabled = makeFeatureSystem(disabledRegion);
		disabled.world.fireLoad(2, 2);
		expect(
			disabled.entityWorld.all.some(
				(entity) => entity instanceof ContractBroker
			)
		).toBe(false);
		disabled.system.dispose();

		const enabledRegion: RegionDefinition = {
			...REGION_DEFINITIONS.city,
			id: 'custom_building',
			rect,
			features: ['city'],
		};
		const enabled = makeFeatureSystem(enabledRegion);
		enabled.world.fireLoad(2, 2);
		expect(
			enabled.entityWorld.all.some(
				(entity) => entity instanceof ContractBroker
			)
		).toBe(true);
		enabled.system.dispose();
	});

	it('Источник Пустоты ставится по объявленной фиче, а не по id', () => {
		const rect = { x: 0, y: 0, w: 4, h: 4 };
		const disabledRegion: RegionDefinition = {
			...REGION_DEFINITIONS.void_core,
			id: 'void_core',
			rect,
			features: [],
		};
		const disabled = makeFeatureSystem(disabledRegion);
		disabled.world.fireLoad(2, 2);
		expect(
			disabled.entityWorld.all.some((entity) => entity instanceof Source)
		).toBe(false);
		disabled.system.dispose();

		const enabledRegion: RegionDefinition = {
			...REGION_DEFINITIONS.void_core,
			id: 'custom_core',
			rect,
			features: ['void-source'],
		};
		const enabled = makeFeatureSystem(enabledRegion);
		enabled.world.fireLoad(2, 2);
		expect(
			enabled.entityWorld.all.some((entity) => entity instanceof Source)
		).toBe(true);
		enabled.system.dispose();
	});

	it('фича бункера ставит ворота по объявлению, а не по id региона', () => {
		const bunker = REGION_DEFINITIONS.bunker;
		const rect = bunker.rect!;
		const disabledRegion: RegionDefinition = {
			...bunker,
			id: 'bunker',
			features: [],
		};
		const disabled = makeFeatureSystem(disabledRegion);
		disabled.world.fireLoad(rect.x, rect.y);
		expect(
			disabled.entityWorld.all.some((entity) => entity instanceof Door)
		).toBe(false);
		disabled.system.dispose();

		const enabledRegion: RegionDefinition = {
			...bunker,
			id: 'custom_vault',
			features: ['bunker'],
		};
		const enabled = makeFeatureSystem(enabledRegion);
		enabled.world.fireLoad(rect.x, rect.y);
		expect(
			enabled.entityWorld.all.filter(
				(entity) => entity instanceof Door
			)
		).toHaveLength(4);
		enabled.system.dispose();
	});

	it('комнатный спавнер бункера видит каналы питания и тревоги до загрузки центра', () => {
		const bunker = REGION_DEFINITIONS.bunker;
		const rect = bunker.rect!;
		const enabled = makeFeatureSystem({
			...bunker,
			id: 'custom_vault_spawner',
			features: ['bunker'],
		});
		try {
			// Крайний чанк бункера, а не центральный: рубильник и реле уже должны быть.
			enabled.world.fireLoad(rect.x, rect.y);
			const lever = enabled.entityWorld.all.find(
				(entity): entity is Switch =>
					entity instanceof Switch &&
					entity.channel === BUNKER_POWER_CHANNEL
			);
			const alarm = enabled.entityWorld.all.find(
				(entity): entity is BunkerAlarm =>
					entity instanceof BunkerAlarm
			);
			const camera = enabled.entityWorld.all.find(
				(entity): entity is SecurityCamera =>
					entity instanceof SecurityCamera
			);
			const spawner = enabled.entityWorld.all.find(
				(entity): entity is Spawner => entity instanceof Spawner
			);
			expect(lever).toBeDefined();
			expect(alarm).toBeDefined();
			expect(camera?.requiredChannels).toContain(BUNKER_POWER_CHANNEL);
			expect(camera?.channels).toContain(BUNKER_ALARM_CHANNEL);
			expect(spawner).toBeDefined();
			expect(spawner?.channel).toBe(BUNKER_POWER_CHANNEL);
			expect(spawner?.requiredChannels).toEqual([
				BUNKER_POWER_CHANNEL,
				BUNKER_ALARM_CHANNEL,
			]);

			const mechanism = new MechanismSystem(enabled.entityWorld);
			mechanism.update();
			expect(spawner?.active).toBe(false);
			alarm!.raise(600);
			mechanism.update();
			expect(spawner?.active).toBe(true);
			lever!.interact(new Player(0, 0));
			mechanism.update();
			expect(spawner?.active).toBe(false);
			mechanism.dispose();
		} finally {
			enabled.system.dispose();
		}
	});

	it('терминал бункера гасит канал питания и поднимает тревогу', () => {
		const bunker = REGION_DEFINITIONS.bunker;
		const rect = bunker.rect!;
		const enabled = makeFeatureSystem({
			...bunker,
			id: 'custom_vault_terminal',
			features: ['bunker'],
		});
		try {
			const center = regionCenterTile(rect);
			enabled.world.fireLoad(
				Math.floor(center.x / 16),
				Math.floor(center.y / 16)
			);
			const terminal = enabled.entityWorld.all.find(
				(entity): entity is PowerTerminal =>
					entity instanceof PowerTerminal
			);
			const lever = enabled.entityWorld.all.find(
				(entity): entity is Switch =>
					entity instanceof Switch &&
					entity.channel === BUNKER_POWER_CHANNEL
			);
			const alarm = enabled.entityWorld.all.find(
				(entity): entity is BunkerAlarm =>
					entity instanceof BunkerAlarm
			);
			const mechanism = new MechanismSystem(enabled.entityWorld);
			expect(terminal).toBeDefined();
			expect(lever?.isOn()).toBe(true);
			expect(alarm?.isSignalActive()).toBe(false);

			terminal!.interact(new Player(0, 0));
			mechanism.update();
			expect(lever?.isOn()).toBe(false);
			expect(mechanism.getChannelSignal(BUNKER_POWER_CHANNEL)).toBe(false);
			expect(mechanism.getChannelSignal(BUNKER_ALARM_CHANNEL)).toBe(true);
			expect(alarm?.remainingTicks).toBe(BUNKER_ALARM_ON_CUT_TICKS);

			// Повторное взаимодействие без питания ничего не меняет.
			terminal!.interact(new Player(0, 0));
			expect(alarm?.remainingTicks).toBe(BUNKER_ALARM_ON_CUT_TICKS);

			// Рубильник возвращает питание, тревога идёт дальше своим импульсом.
			lever!.interact(new Player(0, 0));
			mechanism.update();
			expect(mechanism.getChannelSignal(BUNKER_POWER_CHANNEL)).toBe(true);
			mechanism.dispose();
		} finally {
			enabled.system.dispose();
		}
	});

	it('торговец берёт городские правила из данных региона', () => {
		const makeTrader = (region: {
			id: string;
			traderIsCity?: boolean;
		}): Trader => {
			const entityWorld = new EntityWorld();
			const ctx = {
				entityWorld,
				runSeed: 1,
				regionMap: { regionAtWorld: () => region },
				worldState: undefined,
				journal: undefined,
				debugStats: { traders: 0 },
				openTrade: () => {},
			} as unknown as RegionFeatureContext;
			spawnTrader(
				ctx,
				10,
				20,
				new SeededRandom(1),
				[() => new HealChip()]
			);
			return entityWorld.all.find(
				(entity): entity is Trader => entity instanceof Trader
			)!;
		};

		expect(
			makeTrader({ id: 'custom_market', traderIsCity: true }).isCity
		).toBe(true);
		expect(makeTrader({ id: 'city', traderIsCity: false }).isCity).toBe(
			false
		);
	});
});

describe('SafeZoneRegistry', () => {
	it('хранит зоны и отвечает на попадание точки с запасом', () => {
		const registry = new SafeZoneRegistry();
		registry.add({ x: 100, y: 100, radius: 50 });
		expect(registry.contains(100, 100)).toBe(true);
		expect(registry.contains(140, 100)).toBe(true);
		expect(registry.contains(160, 100)).toBe(false);
		expect(registry.contains(160, 100, 20)).toBe(true);
		registry.clear();
		expect(registry.getSafeZones()).toHaveLength(0);
	});

	it('дом руин добавляет безопасную зону в общий реестр', () => {
		const entityWorld = new EntityWorld();
		const player = new Player(0, 0);
		entityWorld.spawn(player);
		const factory = new EntityFactory(
			entityWorld,
			{} as Pathfinder,
			() => player
		);
		const world = makeWorld();
		const regionMap = new RegionMap(16, 32);
		const safeZones = new SafeZoneRegistry();
		const seed = 12345;
		let houseChunk: { x: number; y: number } | null = null;
		for (let cy = -20; cy < 20 && !houseChunk; cy++) {
			for (let cx = 8; cx < 48 && !houseChunk; cx++) {
				if (
					regionMap.regionAtChunk(cx, cy).id === 'ruins' &&
					housesForChunk(cx, cy, seed).length > 0
				) {
					houseChunk = { x: cx, y: cy };
				}
			}
		}
		expect(houseChunk).not.toBeNull();
		const system = new RegionFeatureSystem({
			entityWorld,
			worldService: world,
			regionMap,
			entityFactory: factory,
			runSeed: seed,
			screenManager: {} as ScreenManager,
			engine: {} as Engine,
			floatingTextSystem: new FloatingTextSystem(),
			getControlled: () => player,
			economy: {} as EconomyService,
			safeZones,
			worldState: new WorldStateService(),
		});
		try {
			world.fireLoad(houseChunk!.x, houseChunk!.y);
			expect(safeZones.getSafeZones().length).toBeGreaterThan(0);
		} finally {
			system.dispose();
		}
	});
});
