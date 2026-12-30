import { describe, expect, it } from 'vitest';
import { EntityWorld } from '../src/core/EntityWorld';
import { EntityFactory } from '../src/services/EntityFactory';
import { RegionMap } from '../src/services/RegionMap';
import { WorldStateService } from '../src/services/WorldStateService';
import { RegionFeatureSystem } from '../src/systems/RegionFeatureSystem';
import { SafeZoneRegistry } from '../src/services/SafeZoneRegistry';
import { FloatingTextSystem } from '../src/systems/FloatingTextSystem';
import type { Pathfinder } from '../src/services/Pathfinder';
import type { WorldService } from '../src/services/WorldService';
import type { EconomyService } from '../src/services/EconomyService';
import type Engine from '../src/components/Engine';
import type { ScreenManager } from '../src/ui/ScreenManager';
import Player from '../src/Player';
import { BlackBox } from '../src/entities/BlackBox';

interface FakeWorld extends WorldService {
	loaded: { x: number; y: number }[];
	fireLoad(chunkX: number, chunkY: number): void;
}

/** Мир без стен: все точки проходимы, чанки грузятся вручную. */
function makeWorld(): FakeWorld {
	let loadCallback: ((chunkX: number, chunkY: number) => void) | null = null;
	const loaded: { x: number; y: number }[] = [];
	return {
		config: { chunkSize: 16, tileSize: 32 },
		loaded,
		isPassable: () => true,
		setTileAtTile: () => true,
		getLoadedChunks: () => loaded,
		worldToChunk: (x: number, y: number) => ({
			chunkX: Math.floor(x / 512),
			chunkY: Math.floor(y / 512),
		}),
		onChunkLoaded: (cb: (chunkX: number, chunkY: number) => void) => {
			loadCallback = cb;
			return () => (loadCallback = null);
		},
		onChunkUnloaded: () => () => {},
		fireLoad: (chunkX: number, chunkY: number) => {
			if (!loaded.some((c) => c.x === chunkX && c.y === chunkY)) {
				loaded.push({ x: chunkX, y: chunkY });
			}
			loadCallback?.(chunkX, chunkY);
		},
	} as unknown as FakeWorld;
}

/** Система фич с минимальными заглушками окон и экономики. */
function makeSystem(): {
	entityWorld: EntityWorld;
	world: FakeWorld;
	state: WorldStateService;
	player: Player;
	boxes: () => BlackBox[];
} {
	const entityWorld = new EntityWorld();
	const player = new Player(51200 + 256, -25600 + 256);
	entityWorld.spawn(player);
	const factory = new EntityFactory(
		entityWorld,
		{} as Pathfinder,
		() => player
	);
	const world = makeWorld();
	const state = new WorldStateService();
	new RegionFeatureSystem({
		entityWorld,
		worldService: world,
		regionMap: new RegionMap(16, 32),
		entityFactory: factory,
		runSeed: 12345,
		screenManager: {} as ScreenManager,
		engine: {} as Engine,
		floatingTextSystem: new FloatingTextSystem(),
		getControlled: () => player,
		economy: {} as EconomyService,
		safeZones: new SafeZoneRegistry(),
		worldState: state,
	});
	return {
		entityWorld,
		world,
		state,
		player,
		boxes: () =>
			entityWorld.all.filter(
				(entity): entity is BlackBox => entity instanceof BlackBox
			),
	};
}

/** Чёрный ящик появляется при возврате в уже посещённый бункер. */
describe('Чёрный ящик и контракт', () => {
	it('ставится после контракта, даже если чанк бункера уже обустроен', () => {
		const { world, state, player, boxes } = makeSystem();

		// Прошли бункер до контракта: чанк обустроен, ящика нет.
		world.fireLoad(100, -50);
		expect(state.getContractStage()).toBe('available');
		expect(boxes()).toHaveLength(0);

		// Контракт взяли позже; чанк выгрузили и загрузили снова.
		expect(state.acceptContract()).toBe(true);
		world.loaded.length = 0;
		world.fireLoad(100, -50);
		expect(boxes()).toHaveLength(1);

		// Повторная загрузка не плодит дубли.
		world.fireLoad(100, -50);
		expect(boxes()).toHaveLength(1);

		// После забора ящик не возвращается.
		boxes()[0].interact(player);
		expect(state.getContractStage()).toBe('box_taken');
		expect(boxes()).toHaveLength(0);
		world.fireLoad(100, -50);
		expect(boxes()).toHaveLength(0);
	});
});
