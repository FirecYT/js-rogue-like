import { afterEach, describe, expect, it } from 'vitest';
import { EntityWorld } from '../src/core/EntityWorld';
import { EntityFactory } from '../src/services/EntityFactory';
import type { Pathfinder } from '../src/services/Pathfinder';
import type { WorldService } from '../src/services/WorldService';
import { TurretController } from '../src/controllers/TurretController';
import { eventBus } from '../src/events/EventBus';
import Player from '../src/Player';

/** Сборка боссов конвейером: тело, сегменты и пилоны охраны. */
describe('Сборка боссов', () => {
	afterEach(() => eventBus.clear());

	function makeFactory(): { factory: EntityFactory; world: EntityWorld } {
		const world = new EntityWorld();
		const target = new Player(0, 0);
		const factory = new EntityFactory(
			world,
			{} as Pathfinder,
			() => target
		);
		return { factory, world };
	}

	it('Смотритель приходит с четырьмя пилонами', () => {
		const { factory, world } = makeFactory();

		const boss = factory.spawnBoss('bunker_warden', 0, 0);

		expect(boss.definition.id).toBe('bunker_warden');
		expect(world.count).toBe(5);
		const pylons = world.all.filter(
			(entity) =>
				(entity as { definition?: { id: string } }).definition?.id ===
				'bunker_pylon'
		);
		expect(pylons).toHaveLength(4);
	});

	it('червь по-прежнему собирает сегменты', () => {
		const { factory, world } = makeFactory();

		const boss = factory.spawnBoss('rust_worm', 0, 0);

		expect(boss.definition.boss?.segments).toBe(6);
		expect(world.count).toBe(7);
	});

	it('Иней-мать приходит с тремя ледяными осколками', () => {
		const { factory, world } = makeFactory();

		const boss = factory.spawnBoss('frost_matriarch', 0, 0);

		expect(boss.definition.id).toBe('frost_matriarch');
		expect(boss.definition.ai?.behavior).toBe('kiter');
		expect(world.count).toBe(4);
		const shards = world.all.filter(
			(entity) =>
				(entity as { definition?: { id: string } }).definition?.id ===
				'ice_shard'
		);
		expect(shards).toHaveLength(3);
	});

	it('Смотритель открывает окно уязвимости по циклу', () => {
		const { factory } = makeFactory();
		const boss = factory.spawnBoss('bunker_warden', 0, 0);
		const controller = boss.controller as TurretController;
		const window = boss.definition.ai?.vulnerabilityWindow;
		expect(window).toBeDefined();
		const world = {
			hasLineOfSight: () => false,
		} as unknown as WorldService;
		const stages: string[] = [];
		eventBus.on('bossWindow', ({ stage }) => stages.push(stage));

		// Закрытая фаза: неуязвим и молчит.
		for (let i = 0; i < window!.closedTicks; i++) {
			controller.update(boss, world);
		}
		expect(stages).toEqual(['telegraph']);
		expect(controller.isVulnerable).toBe(false);

		// Телеграф: всё ещё неуязвим, но уже не стреляет.
		for (let i = 0; i < window!.telegraphTicks; i++) {
			controller.update(boss, world);
		}
		expect(stages).toEqual(['telegraph', 'open']);
		expect(controller.isVulnerable).toBe(true);
		expect(boss.invulnerable).toBe(false);

		// Открытое окно закрывается обратно.
		for (let i = 0; i < window!.openTicks; i++) {
			controller.update(boss, world);
		}
		expect(stages).toEqual(['telegraph', 'open', 'closed']);
		expect(controller.isVulnerable).toBe(false);
		expect(boss.invulnerable).toBe(true);
	});
});
