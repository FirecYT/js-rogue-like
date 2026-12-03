import { describe, expect, it } from 'vitest';
import { EntityWorld } from '../src/core/EntityWorld';
import { EntityFactory } from '../src/services/EntityFactory';
import type { Pathfinder } from '../src/services/Pathfinder';
import Player from '../src/Player';

/** Сборка боссов конвейером: тело, сегменты и пилоны охраны. */
describe('Сборка боссов', () => {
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
});
