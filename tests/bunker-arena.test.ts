import { describe, expect, it } from 'vitest';
import {
	BUNKER_ARENA_HALF,
	bunkerArenaTerrain,
} from '../src/map/generation/structures';

/** Арена Смотрителя: расчищенный зал и четыре колонны-укрытия. */
describe('Арена бункера', () => {
	it('центр зала расчищен, пилоны не стоят в камне', () => {
		expect(bunkerArenaTerrain(0, 0, 0, 0)).toBe('floor');
		// Пилоны босса стоят на ±140 px, то есть внутри 5 тайлов.
		for (const [x, y] of [
			[4, 4],
			[-4, 4],
			[4, -4],
			[-4, -4],
		]) {
			expect(bunkerArenaTerrain(x, y, 0, 0)).toBe('floor');
		}
	});

	it('по диагоналям стоят четыре колонны 2×2', () => {
		for (const sx of [-1, 1]) {
			for (const sy of [-1, 1]) {
				expect(bunkerArenaTerrain(sx * 5, sy * 5, 0, 0)).toBe('pillar');
				expect(bunkerArenaTerrain(sx * 6, sy * 6, 0, 0)).toBe('pillar');
				expect(bunkerArenaTerrain(sx * 5, sy * 6, 0, 0)).toBe('pillar');
			}
		}
		// Осевые проходы к центру остаются свободными.
		expect(bunkerArenaTerrain(6, 0, 0, 0)).toBe('floor');
		expect(bunkerArenaTerrain(0, -6, 0, 0)).toBe('floor');
	});

	it('за пределами арены рельеф не трогается', () => {
		expect(
			bunkerArenaTerrain(BUNKER_ARENA_HALF + 1, 0, 0, 0)
		).toBeNull();
		expect(
			bunkerArenaTerrain(0, -BUNKER_ARENA_HALF - 1, 0, 0)
		).toBeNull();
	});
});
