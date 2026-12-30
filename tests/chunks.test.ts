import { afterEach, describe, expect, it } from 'vitest';
import { EntityWorld } from '../src/core/EntityWorld';
import { EntityFactory } from '../src/services/EntityFactory';
import { ChunkEntityService } from '../src/services/ChunkEntityService';
import type { Pathfinder } from '../src/services/Pathfinder';
import type { WorldService } from '../src/services/WorldService';
import { eventBus } from '../src/events/EventBus';
import { applyRandomEliteAffix } from '../src/content/elites';
import { DeclarativeEntity } from '../src/entities/DeclarativeEntity';
import Player from '../src/Player';
import {
	EnemySpawnerSystem,
	countActiveEnemies,
} from '../src/systems/EnemySpawnerSystem';
import { RegionMap } from '../src/services/RegionMap';
import { RegionEnemySpawner } from '../src/services/RegionEnemySpawner';
import { SafeZoneRegistry } from '../src/services/SafeZoneRegistry';

interface FakeWorld extends WorldService {
	load(chunkX: number, chunkY: number): void;
	unload(chunkX: number, chunkY: number): void;
}

/** Мир с ручным управлением событиями чанков и без тайловых коллизий. */
function makeWorld(): FakeWorld {
	const loadCbs: ((chunkX: number, chunkY: number) => void)[] = [];
	const unloadCbs: ((chunkX: number, chunkY: number) => void)[] = [];
	const loaded: { x: number; y: number }[] = [];
	const world = {
		config: { chunkSize: 16, tileSize: 32 },
		worldToChunk: (x: number, y: number) => ({
			chunkX: Math.floor(x / 512),
			chunkY: Math.floor(y / 512),
		}),
		isPassable: () => true,
		getLoadedChunks: () => loaded,
		onChunkLoaded: (cb: (chunkX: number, chunkY: number) => void) => {
			loadCbs.push(cb);
			return () => loadCbs.splice(loadCbs.indexOf(cb), 1);
		},
		onChunkUnloaded: (cb: (chunkX: number, chunkY: number) => void) => {
			unloadCbs.push(cb);
			return () => unloadCbs.splice(unloadCbs.indexOf(cb), 1);
		},
		load: (chunkX: number, chunkY: number) => {
			if (!loaded.some((chunk) => chunk.x === chunkX && chunk.y === chunkY)) {
				loaded.push({ x: chunkX, y: chunkY });
			}
			for (const cb of [...loadCbs]) cb(chunkX, chunkY);
		},
		unload: (chunkX: number, chunkY: number) => {
			const index = loaded.findIndex(
				(chunk) => chunk.x === chunkX && chunk.y === chunkY
			);
			if (index !== -1) loaded.splice(index, 1);
			for (const cb of [...unloadCbs]) cb(chunkX, chunkY);
		},
	};
	return world as unknown as FakeWorld;
}

function makeService(): {
	entityWorld: EntityWorld;
	factory: EntityFactory;
	world: FakeWorld;
	service: ChunkEntityService;
	player: Player;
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
	const service = new ChunkEntityService(
		entityWorld,
		factory,
		world,
		() => player
	);
	return { entityWorld, factory, world, service, player };
}

describe('ChunkEntityService', () => {
	afterEach(() => eventBus.clear());

	it('держит в симуляции чанки до радиуса сна 6 и дальше усыпляет', () => {
		const { service } = makeService();
		try {
			expect(service.willStayActive(0, 0)).toBe(true);
			expect(service.willStayActive(6, 0)).toBe(true);
			expect(service.willStayActive(7, 0)).toBe(false);
			// Пробуждение чуть раньше сна: между 5 и 6 работает гистерезис.
			expect(service.isNearChunk(5, 0)).toBe(true);
			expect(service.isNearChunk(6, 0)).toBe(false);
		} finally {
			service.dispose();
		}
	});

	it('возвращает врага с тем же HP и элитным аффиксом', () => {
		const { entityWorld, factory, world, service } = makeService();
		try {
			const enemy = factory.spawn('rust_grunt', 100, 100);
			enemy.maxHP = 60;
			applyRandomEliteAffix(enemy, () => 0.4);
			enemy.setHP(17);
			enemy.inventory.weapon!.damageMultiplier = 2.4;
			const affix = enemy.eliteAffix;
			const maxHp = enemy.maxHP;

			world.unload(0, 0);
			expect(entityWorld.count).toBe(1);
			const saved = service.snapshot().chunks['0:0'];
			expect(saved).toHaveLength(1);
			expect(saved[0].hp).toBe(17);

			world.load(0, 0);
			expect(entityWorld.count).toBe(2);
			const restored = entityWorld.all.find(
				(entity): entity is DeclarativeEntity =>
					entity instanceof DeclarativeEntity
			)!;
			expect(restored.getHP()).toBe(17);
			expect(restored.maxHP).toBe(maxHp);
			expect(restored.eliteAffix).toBe(affix);
			expect(restored.inventory.weapon?.damageMultiplier).toBeCloseTo(2.4, 5);
		} finally {
			service.dispose();
		}
	});

	it('босс восстанавливается головой вместе со свитой', () => {
		const { entityWorld, factory, world, service } = makeService();
		try {
			const boss = factory.spawnBoss('rust_worm', 100, 100);
			boss.maxHP = 400;
			boss.setHP(123);
			expect(entityWorld.count).toBe(8);

			world.unload(0, 0);
			expect(entityWorld.count).toBe(1);
			const saved = service.snapshot().chunks['0:0'];
			expect(saved).toHaveLength(1);
			expect(saved[0].boss).toBe(true);
			expect(saved[0].hp).toBe(123);

			world.load(0, 0);
			expect(entityWorld.count).toBe(8);
			const restored = entityWorld.all.find(
				(entity): entity is DeclarativeEntity =>
					entity instanceof DeclarativeEntity &&
					entity.definition.id === 'rust_worm'
			)!;
			expect(restored.getHP()).toBe(123);
			expect(
				entityWorld.all.filter(
					(entity) =>
						entity instanceof DeclarativeEntity &&
						entity.bossOwner === restored
				)
			).toHaveLength(6);
		} finally {
			service.dispose();
		}
	});

	it('уникальный ключ не создаёт дубль после загрузки', () => {
		const { entityWorld, factory, world, service } = makeService();
		const duplicateWorld = new EntityWorld();
		const duplicatePlayer = new Player(0, 0);
		duplicateWorld.spawn(duplicatePlayer);
		const duplicateFactory = new EntityFactory(
			duplicateWorld,
			{} as Pathfinder,
			() => duplicatePlayer
		);
		const duplicateWorldService = makeWorld();
		const duplicate = new ChunkEntityService(
			duplicateWorld,
			duplicateFactory,
			duplicateWorldService,
			() => duplicatePlayer
		);
		try {
			const settler = factory.spawn('settler', 120, 120);
			service.register(settler, 'settler:house:0');
			expect(service.isGone('settler:house:0')).toBe(true);

			world.unload(0, 0);
			const data = service.snapshot();
			duplicate.restore(data);
			duplicateWorldService.load(0, 0);
			expect(
				duplicateWorld.all.filter(
					(entity) =>
						entity instanceof DeclarativeEntity &&
						entity.definition.id === 'settler'
				)
			).toHaveLength(1);

			// Повторная загрузка не должна плодить второго поселенца.
			duplicateWorldService.load(0, 0);
			expect(
				duplicateWorld.all.filter(
					(entity) =>
						entity instanceof DeclarativeEntity &&
						entity.definition.id === 'settler'
				)
			).toHaveLength(1);
			expect(entityWorld.count).toBe(1);
		} finally {
			service.dispose();
			duplicate.dispose();
		}
	});

	it('помнит погибшего уникального NPC', () => {
		const { factory, service, player } = makeService();
		try {
			const scavenger = factory.spawn('scavenger', 100, 100);
			service.register(scavenger, 'scavenger:0:0');
			scavenger.setHP(1);
			scavenger.takeDamage(99, { kind: 'projectile', attacker: player });
			expect(service.isGone('scavenger:0:0')).toBe(true);
			expect(service.snapshot().deadStableKeys).toContain('scavenger:0:0');

			const restored = new ChunkEntityService(
				new EntityWorld(),
				factory,
				makeWorld(),
				() => player
			);
			restored.restore(service.snapshot());
			expect(restored.isGone('scavenger:0:0')).toBe(true);
			restored.dispose();
		} finally {
			service.dispose();
		}
	});

	it('спавнер заселяет новый чанк один раз и возвращает врагов после выгрузки', () => {
		const entityWorld = new EntityWorld();
		const player = new Player(11 * 512 + 256, 256);
		entityWorld.spawn(player);
		const factory = new EntityFactory(
			entityWorld,
			{} as Pathfinder,
			() => player
		);
		const world = makeWorld();
		const service = new ChunkEntityService(
			entityWorld,
			factory,
			world,
			() => player
		);
		const regionMap = new RegionMap(16, 32);
		const spawner = new EnemySpawnerSystem(
			() => player,
			entityWorld,
			world,
			regionMap,
			new RegionEnemySpawner(factory),
			new SafeZoneRegistry(),
			undefined,
			service,
			42
		);
		const inChunk = (): number =>
			entityWorld.all.filter(
				(entity) =>
					entity instanceof DeclarativeEntity &&
					entity.x >= 9 * 512 &&
					entity.x < 10 * 512 &&
					entity.y >= 0 &&
					entity.y < 512
			).length;
		try {
			expect(regionMap.regionAtChunk(9, 0).safe).toBeFalsy();
			world.load(9, 0);
			spawner.update();
			const first = inChunk();
			expect(first).toBeGreaterThan(0);
			expect(service.isPopulated(9, 0)).toBe(true);
			expect(countActiveEnemies(entityWorld)).toBe(first);

			// Повторный тик не должен заселять тот же чанк заново.
			spawner.update();
			expect(inChunk()).toBe(first);

			world.unload(9, 0);
			expect(inChunk()).toBe(0);
			expect(service.snapshot().chunks['9:0']).toHaveLength(first);

			world.load(9, 0);
			expect(inChunk()).toBe(first);
		} finally {
			spawner.dispose();
			service.dispose();
		}
	});

	it('чанковый спавнер не заселяет регион с enemySpawn manual (бункер)', () => {
		const entityWorld = new EntityWorld();
		const player = new Player(100 * 512 + 256, -50 * 512 + 256);
		entityWorld.spawn(player);
		const factory = new EntityFactory(
			entityWorld,
			{} as Pathfinder,
			() => player
		);
		const world = makeWorld();
		const service = new ChunkEntityService(
			entityWorld,
			factory,
			world,
			() => player
		);
		const regionMap = new RegionMap(16, 32);
		const spawner = new EnemySpawnerSystem(
			() => player,
			entityWorld,
			world,
			regionMap,
			new RegionEnemySpawner(factory),
			new SafeZoneRegistry(),
			undefined,
			service,
			42
		);
		try {
			const region = regionMap.regionAtChunk(100, -50);
			expect(region.id).toBe('bunker');
			expect(region.enemySpawn).toBe('manual');
			world.load(100, -50);
			spawner.update();
			expect(
				entityWorld.all.filter(
					(entity) => entity instanceof DeclarativeEntity
				)
			).toHaveLength(0);
		} finally {
			spawner.dispose();
			service.dispose();
		}
	});

	it('далёкий чанк заселяется в память и просыпается при подходе', () => {
		const entityWorld = new EntityWorld();
		const player = new Player(256, 256);
		entityWorld.spawn(player);
		const factory = new EntityFactory(
			entityWorld,
			{} as Pathfinder,
			() => player
		);
		const world = makeWorld();
		const service = new ChunkEntityService(
			entityWorld,
			factory,
			world,
			() => player
		);
		const regionMap = new RegionMap(16, 32);
		const spawner = new EnemySpawnerSystem(
			() => player,
			entityWorld,
			world,
			regionMap,
			new RegionEnemySpawner(factory),
			new SafeZoneRegistry(),
			undefined,
			service,
			42
		);
		const inChunk = (): number =>
			entityWorld.all.filter(
				(entity) =>
					entity instanceof DeclarativeEntity &&
					entity.x >= 9 * 512 &&
					entity.x < 10 * 512 &&
					entity.y >= 0 &&
					entity.y < 512
			).length;
		try {
			// Чанк загружен, но игрок ещё далеко: он заселяется и засыпает.
			world.load(9, 0);
			spawner.update();
			expect(service.isPopulated(9, 0)).toBe(true);
			expect(inChunk()).toBe(0);
			const stored = service.snapshot().chunks['9:0'];
			expect(stored.length).toBeGreaterThan(0);

			// Подошли к чанку: сохранённые враги возвращаются в симуляцию.
			player.x = 9 * 512 + 256;
			spawner.update();
			expect(inChunk()).toBe(stored.length);
		} finally {
			spawner.dispose();
			service.dispose();
		}
	});
});
