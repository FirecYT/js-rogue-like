import { describe, expect, it, vi } from 'vitest';
import { EntityWorld } from '../src/core/EntityWorld';
import { EntityFactory } from '../src/services/EntityFactory';
import { RegionEnemySpawner } from '../src/services/RegionEnemySpawner';
import {
	REGION_DEFINITIONS,
	REGION_ORDER,
} from '../src/content/regions/definitions';
import type { Pathfinder } from '../src/services/Pathfinder';
import Player from '../src/Player';

/** Последовательный источник случайности для детерминированных проверок. */
function sequence(values: number[]): () => number {
	let index = 0;
	return () => values[Math.min(index++, values.length - 1)] ?? 0;
}

function makeSpawner(): {
	entityWorld: EntityWorld;
	spawner: RegionEnemySpawner;
} {
	const entityWorld = new EntityWorld();
	const player = new Player(0, 0);
	entityWorld.spawn(player);
	const factory = new EntityFactory(
		entityWorld,
		{} as Pathfinder,
		() => player
	);
	return {
		entityWorld,
		spawner: new RegionEnemySpawner(factory),
	};
}

describe('Элиты регионов', () => {
	it('у каждого региона явный шанс элиты и режим заселения', () => {
		for (const id of REGION_ORDER) {
			const region = REGION_DEFINITIONS[id];
			expect(region.eliteChance, id).toBeGreaterThanOrEqual(0);
			expect(region.eliteChance, id).toBeLessThanOrEqual(1);
			expect(['chunks', 'manual'], id).toContain(region.enemySpawn);
		}
		expect(REGION_DEFINITIONS.void_core.eliteChance).toBe(0);
		expect(REGION_DEFINITIONS.city.eliteChance).toBe(0);
		expect(REGION_DEFINITIONS.ruins.eliteChance).toBeLessThan(
			REGION_DEFINITIONS.bunker.eliteChance
		);
		expect(REGION_DEFINITIONS.bunker.enemySpawn).toBe('manual');
		expect(REGION_DEFINITIONS.ruins.enemySpawn).toBe('chunks');
	});

	it('шанс элиты берётся из региона: стартовый реже бункера', () => {
		const { spawner } = makeSpawner();
		// Первый бросок — выбор определения, второй — шанс элиты.
		const ruins = spawner.spawn(
			REGION_DEFINITIONS.ruins,
			0,
			0,
			sequence([0, 0.1])
		);
		expect(ruins).not.toBeNull();
		expect(ruins!.eliteAffix).toBeNull();

		const bunker = spawner.spawn(
			REGION_DEFINITIONS.bunker,
			0,
			0,
			sequence([0, 0.1, 0])
		);
		expect(bunker).not.toBeNull();
		expect(bunker!.eliteAffix).toBe('armored');
	});

	it('характеристики врага не зависят от времени', () => {
		vi.useFakeTimers();
		try {
			const { spawner } = makeSpawner();
			const first = spawner.spawn(
				REGION_DEFINITIONS.ruins,
				0,
				0,
				sequence([0, 0.99])
			)!;
			vi.setSystemTime(new Date('2030-01-01T00:00:00.000Z'));
			vi.advanceTimersByTime(10 * 60 * 1000);
			const later = spawner.spawn(
				REGION_DEFINITIONS.ruins,
				0,
				0,
				sequence([0, 0.99])
			)!;
			expect(later.maxHP).toBe(first.maxHP);
			expect(later.armor).toBe(first.armor);
			expect(later.speedMultiplier).toBe(first.speedMultiplier);
			expect(later.eliteAffix).toBeNull();
		} finally {
			vi.useRealTimers();
		}
	});
});
