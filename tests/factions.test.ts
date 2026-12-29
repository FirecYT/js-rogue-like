import { describe, expect, it } from 'vitest';
import Entity from '../src/entities/Entity';
import Player from '../src/Player';
import { EntityWorld } from '../src/core/EntityWorld';
import { EntityFactory } from '../src/services/EntityFactory';
import type { Pathfinder } from '../src/services/Pathfinder';
import type { WorldService } from '../src/services/WorldService';
import { ExplosionEffect } from '../src/effects/ExplosionEffect';
import { EnemyFsmController } from '../src/controllers/EnemyFsmController';
import {
	areFactionsHostile,
	factionName,
	type FactionId,
} from '../src/content/factions';
import type { Team } from '../src/types/Team';

/** Тело-заглушка без рендера: команда и клан задаются вручную. */
class TestBody extends Entity {
	constructor(team: Team, faction: FactionId) {
		super(0, 0, 100);
		this.team = team;
		this.faction = faction;
	}
	render(): void {}
}

/** Мир без тайлов: хватает видимости и свободного хода. */
function stubWorld(): WorldService {
	return {
		hasLineOfSight: () => true,
		tryMove: (x: number, y: number, nx: number, ny: number) => ({
			x: x + nx,
			y: y + ny,
		}),
	} as unknown as WorldService;
}

/**
 * Фракции: матрица вражды, дружественный огонь между кланами и выбор
 * цели врагом, который видит чужой клан рядом с игроком.
 */
describe('Фракции и матрица враждебности', () => {
	it('вражда симметрична, свои не бьют своих, город не воюет', () => {
		expect(areFactionsHostile('rust', 'crystal')).toBe(true);
		expect(areFactionsHostile('crystal', 'rust')).toBe(true);
		expect(areFactionsHostile('frost', 'ash')).toBe(true);
		expect(areFactionsHostile('ash', 'frost')).toBe(true);
		expect(areFactionsHostile('rust', 'rust')).toBe(false);
		expect(areFactionsHostile('town', 'rust')).toBe(false);
		expect(areFactionsHostile('town', 'player')).toBe(false);
		expect(areFactionsHostile('player', 'rust')).toBe(true);
		expect(areFactionsHostile('wild', 'player')).toBe(true);
		expect(factionName('rust')).toBe('Клан ржавых');
	});

	it('снаряды врагов задевают только враждебный клан', () => {
		const rust = new TestBody('enemy', 'rust');
		const crystal = new TestBody('enemy', 'crystal');
		const ally = new TestBody('enemy', 'rust');
		const town = new TestBody('player', 'town');
		const neutral = new TestBody('neutral', 'wild');
		const explosion = new ExplosionEffect(0, 0, rust, 10, 60);

		expect(explosion.canHit(crystal)).toBe(true);
		expect(explosion.canHit(ally)).toBe(false);
		expect(explosion.canHit(town)).toBe(true);
		expect(explosion.canHit(neutral)).toBe(true);
	});

	it('игрок и угрозы регионов сохраняют старые правила', () => {
		const player = new Player(0, 0);
		const enemy = new TestBody('enemy', 'rust');
		const hazard = new TestBody('neutral', 'wild');
		const playerShot = new ExplosionEffect(0, 0, player, 10, 60);
		const hazardBurst = new ExplosionEffect(0, 0, hazard, 10, 60);

		expect(playerShot.canHit(enemy)).toBe(true);
		expect(playerShot.canHit(hazard)).toBe(true);
		expect(hazardBurst.canHit(player)).toBe(true);
		expect(hazardBurst.canHit(enemy)).toBe(true);
		expect(hazardBurst.canHit(hazard)).toBe(false);
	});

	it('определения сущностей получают клан из реестра', () => {
		const world = new EntityWorld();
		const target = new Player(0, 0);
		const factory = new EntityFactory(
			world,
			{ findPath: () => [] } as unknown as Pathfinder,
			() => target
		);

		expect(factory.spawn('rust_grunt', 0, 0).faction).toBe('rust');
		expect(factory.spawn('crystal_sentinel', 40, 0).faction).toBe('crystal');
		expect(factory.spawn('settler', 80, 0).faction).toBe('town');
	});

	it('враг выбирает чужой клан, если тот ближе игрока', () => {
		const world = new EntityWorld();
		const target = new Player(400, 0);
		const factory = new EntityFactory(
			world,
			{ findPath: () => [] } as unknown as Pathfinder,
			() => target
		);
		const grunt = factory.spawn('rust_grunt', 0, 0);
		const crystal = factory.spawn('crystal_sentinel', 60, 0);
		world.spawn(target);

		const controller = grunt.controller as EnemyFsmController;
		controller.update(grunt, stubWorld());

		expect(controller.targetEntity).toBe(crystal);
	});

	it('удар чужого клана становится личной обидой', () => {
		const world = new EntityWorld();
		const target = new Player(400, 0);
		const factory = new EntityFactory(
			world,
			{ findPath: () => [] } as unknown as Pathfinder,
			() => target
		);
		const grunt = factory.spawn('rust_grunt', 0, 0);
		const crystal = factory.spawn('crystal_sentinel', 60, 0);
		const scrap = factory.spawn('scrap_hound', 20, 0);
		world.spawn(target);

		const controller = grunt.controller as EnemyFsmController;
		grunt.takeDamage(1, { kind: 'projectile', attacker: scrap });
		controller.update(grunt, stubWorld());

		expect(controller.targetEntity).toBe(scrap);
		expect(controller.targetEntity).not.toBe(crystal);
	});
});
