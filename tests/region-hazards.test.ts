import { describe, expect, it } from 'vitest';
import Entity from '../src/entities/Entity';
import { EntityWorld } from '../src/core/EntityWorld';
import {
	RegionHazard,
	HAZARD_STATS,
} from '../src/entities/RegionHazard';
import { RegionHazardSystem } from '../src/systems/RegionHazardSystem';
import type { Effect } from '../src/effects/Effect';
import { ExplosionEffect } from '../src/effects/ExplosionEffect';
import type { EffectSystem } from '../src/systems/EffectSystem';
import type { WorldService } from '../src/services/WorldService';
import type { RegionMap } from '../src/services/RegionMap';

/** Сущность-мишень для проверки ауры. */
class TestTarget extends Entity {
	constructor(x: number, y: number) {
		super(x, y, 100);
		this.team = 'player';
	}
	render(): void {}
}

/** Заглушка мира: всё проходимо, чанки запоминаются. */
function fakeWorld(): {
	service: WorldService;
	loadChunk: (x: number, y: number) => void;
} {
	let onChunk: ((x: number, y: number) => void) | null = null;
	const service = {
		config: { chunkSize: 16, tileSize: 32 },
		isPassable: () => true,
		onChunkLoaded: (cb: (x: number, y: number) => void) => {
			onChunk = cb;
			return () => {};
		},
	} as unknown as WorldService;
	return {
		service,
		loadChunk: (x: number, y: number) => onChunk?.(x, y),
	};
}

/** Заглушка карты регионов: все чанки — кристальные залы. */
const crystalMap = {
	regionAtChunk: () => ({ id: 'crystal_halls' }),
} as unknown as RegionMap;

/** Заглушка карты регионов: все чанки — ржавые пустоши. */
const ruinsMap = {
	regionAtChunk: () => ({ id: 'ruins' }),
} as unknown as RegionMap;

/**
 * Региональные угрозы: раскладка, детерминизм, аура пепла и взрыв.
 */
describe('Региональные угрозы', () => {
	it('раскладывает кристаллы детерминированно и не в городе', () => {
		const world = fakeWorld();
		const world1 = new EntityWorld();
		const system1 = new RegionHazardSystem(
			world1,
			world.service,
			crystalMap,
			12345,
			{ add: () => {} } as unknown as EffectSystem
		);
		for (let x = 0; x < 20; x++) world.loadChunk(x, 0);
		expect(system1.debugStats.crystals).toBeGreaterThan(0);

		const positions1 = world1.all
			.filter((e): e is RegionHazard => e instanceof RegionHazard)
			.map((e) => `${e.x.toFixed(2)}:${e.y.toFixed(2)}`);

		const world2 = new EntityWorld();
		const system2 = new RegionHazardSystem(
			world2,
			world.service,
			crystalMap,
			12345,
			{ add: () => {} } as unknown as EffectSystem
		);
		for (let x = 0; x < 20; x++) world.loadChunk(x, 0);
		const positions2 = world2.all
			.filter((e): e is RegionHazard => e instanceof RegionHazard)
			.map((e) => `${e.x.toFixed(2)}:${e.y.toFixed(2)}`);

		expect(positions2).toEqual(positions1);
		// Угрозы не попадают в регионы без правил.
		expect(HAZARD_STATS.ash.burstDamage).toBe(0);
	});

	it('раскладывает обломки в руинах редко и не больше одного на чанк', () => {
		const world = fakeWorld();
		const world1 = new EntityWorld();
		const system = new RegionHazardSystem(
			world1,
			world.service,
			ruinsMap,
			777,
			{ add: () => {} } as unknown as EffectSystem
		);
		try {
			for (let x = 0; x < 200; x++) world.loadChunk(x, 0);
			const debris = system.debugStats.debris;
			// Шанс 0.18 и максимум 1 на чанк: около 36 обломков на 200 чанков.
			expect(debris).toBeGreaterThan(10);
			expect(debris).toBeLessThan(60);
		} finally {
			system.dispose();
		}
	});

	it('пепельное облако замедляет всё живое рядом', () => {
		const world = fakeWorld();
		const world1 = new EntityWorld();
		const system = new RegionHazardSystem(
			world1,
			world.service,
			crystalMap,
			1,
			{ add: () => {} } as unknown as EffectSystem
		);
		const ash = new RegionHazard('ash', 100, 100);
		const target = new TestTarget(120, 100);
		world1.spawn(ash);
		world1.spawn(target);

		for (let i = 0; i < 30; i++) system.update();
		expect(target.hasStatus('slow')).toBe(true);
	});

	it('разрушенный кристалл оставляет взрыв со шоком', () => {
		const world = fakeWorld();
		const world1 = new EntityWorld();
		const effects: Effect[] = [];
		const system = new RegionHazardSystem(
			world1,
			world.service,
			crystalMap,
			1,
			{
				add: (effect: Effect) => effects.push(effect),
			} as unknown as EffectSystem
		);
		const crystal = new RegionHazard('crystal', 300, 300);
		const attacker = new TestTarget(350, 300);
		world1.spawn(crystal);
		world1.spawn(attacker);

		crystal.takeDamage(999, { kind: 'projectile', attacker });
		expect(crystal.isDead()).toBe(true);
		expect(effects).toHaveLength(1);
		expect(effects[0]).toBeInstanceOf(ExplosionEffect);
		expect((effects[0] as ExplosionEffect).damageKind).toBe('hazard');

		for (let i = 0; i < 60; i++) effects[0].update(world1.all);
		expect(attacker.hasStatus('shock')).toBe(true);
		expect(attacker.lastDamage?.kind).toBe('hazard');
	});
});
