import { describe, expect, it } from 'vitest';
import { EntityWorld } from '../src/core/EntityWorld';
import { EntityFactory } from '../src/services/EntityFactory';
import type { Pathfinder } from '../src/services/Pathfinder';
import type { WorldService } from '../src/services/WorldService';
import Player from '../src/Player';

/** Деплойер ставит вспомогательные турели в бою. */
describe('Деплойер', () => {
	it('ставит турель, увидев цель', () => {
		const world = new EntityWorld();
		const target = new Player(300, 0);
		const factory = new EntityFactory(
			world,
			{} as Pathfinder,
			() => target
		);
		const deployer = factory.spawn('rust_deployer', 0, 0);
		const sight = {
			hasLineOfSight: () => true,
		} as unknown as WorldService;

		// Первый тик — переход в погоню, второй — установка.
		deployer.controller?.update(deployer, sight);
		deployer.controller?.update(deployer, sight);

		const turret = world.all.find(
			(entity) =>
				(entity as { definition?: { id: string } }).definition?.id ===
				'rust_deployer_turret'
		);
		expect(turret).toBeTruthy();
		expect(world.count).toBe(2);
	});
});
