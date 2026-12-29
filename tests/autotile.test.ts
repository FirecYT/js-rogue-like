import { describe, expect, it } from 'vitest';
import {
	AUTOTILE_BITS,
	autotileAtlasSize,
	autotileCell,
	canonicalAutotileMask,
	getAutotileLayout,
	getAutotileLayouts,
	isAutotileLayout,
	sampleAutotileMask,
} from '../src/map/autotile';

const BIT_N = 1 << 0;
const BIT_NE = 1 << 1;
const BIT_E = 1 << 2;
const BIT_S = 1 << 4;
const BIT_W = 1 << 6;

describe('автотайлы', () => {
	it('содержит раскладки edge16 и blob47 с ожидаемой сеткой', () => {
		expect(AUTOTILE_BITS).toEqual([
			'N',
			'NE',
			'E',
			'SE',
			'S',
			'SW',
			'W',
			'NW',
		]);
		expect(isAutotileLayout('edge16')).toBe(true);
		expect(isAutotileLayout('blob47')).toBe(true);
		expect(isAutotileLayout('unknown')).toBe(false);
		expect(getAutotileLayouts().map((layout) => layout.id)).toEqual([
			'edge16',
			'blob47',
		]);

		const edge16 = getAutotileLayout('edge16');
		expect(edge16).toMatchObject({
			columns: 4,
			rows: 4,
			usesCorners: false,
		});
		expect(edge16.cellByMask.size).toBe(16);
		expect(autotileAtlasSize(edge16, 32, 1)).toEqual({
			width: 131,
			height: 131,
		});

		const blob47 = getAutotileLayout('blob47');
		expect(blob47).toMatchObject({
			columns: 8,
			rows: 6,
			usesCorners: true,
		});
		expect(blob47.cells).toHaveLength(48);
		expect(blob47.cells.filter((mask) => mask === null)).toHaveLength(1);
		expect(blob47.cells[13]).toBeNull();
		expect(blob47.cellByMask.size).toBe(47);
		expect(autotileAtlasSize(blob47, 32, 1)).toEqual({
			width: 263,
			height: 197,
		});
	});

	it('edge16 сохраняет старую нумерацию 4×4 по сторонам', () => {
		const edge16 = getAutotileLayout('edge16');
		for (let legacyIndex = 0; legacyIndex < 16; legacyIndex++) {
			const mask =
				(legacyIndex & 1 ? BIT_N : 0) |
				(legacyIndex & 2 ? BIT_E : 0) |
				(legacyIndex & 4 ? BIT_S : 0) |
				(legacyIndex & 8 ? BIT_W : 0);
			expect(autotileCell(edge16, mask)).toEqual({
				column: legacyIndex % 4,
				row: Math.floor(legacyIndex / 4),
			});
		}
		// Углы в edge16 игнорируются.
		expect(
			autotileCell(edge16, BIT_N | BIT_E | BIT_NE)
		).toEqual(autotileCell(edge16, BIT_N | BIT_E));
		const calls: number[] = [];
		const mask = sampleAutotileMask(edge16, (dx, dy) => {
			calls.push(dx * 10 + dy);
			return (dx === 0 && dy === -1) || (dx === 1 && dy === 0);
		});
		expect(calls).toHaveLength(4);
		expect(mask).toBe(BIT_N | BIT_E);
	});

	it('blob47 покрывает все 256 масок соседей ровно 47 ячейками', () => {
		const blob47 = getAutotileLayout('blob47');
		const canonical = new Set<number>();
		for (let mask = 0; mask < 256; mask++) {
			const normalized = canonicalAutotileMask(blob47, mask);
			expect(blob47.cellByMask.has(normalized)).toBe(true);
			canonical.add(normalized);
			const cell = autotileCell(blob47, mask);
			expect(cell.column).toBeGreaterThanOrEqual(0);
			expect(cell.column).toBeLessThan(blob47.columns);
			expect(cell.row).toBeGreaterThanOrEqual(0);
			expect(cell.row).toBeLessThan(blob47.rows);
		}
		expect(canonical.size).toBe(47);
		expect(canonical.size).toBe(blob47.cellByMask.size);
	});

	it('blob47 учитывает угол только при обеих прилегающих сторонах', () => {
		const blob47 = getAutotileLayout('blob47');
		expect(canonicalAutotileMask(blob47, BIT_N | BIT_NE)).toBe(BIT_N);
		expect(canonicalAutotileMask(blob47, BIT_N | BIT_E | BIT_NE)).toBe(
			BIT_N | BIT_E | BIT_NE
		);
		expect(autotileCell(blob47, BIT_N | BIT_E)).not.toEqual(
			autotileCell(blob47, BIT_N | BIT_E | BIT_NE)
		);
	});

	it('blob47 выбирает ячейки по 8 соседям и канонической маске', () => {
		const blob47 = getAutotileLayout('blob47');
		const sampled: string[] = [];
		const full = sampleAutotileMask(blob47, (dx, dy) => {
			sampled.push(`${dx}:${dy}`);
			return true;
		});
		expect(sampled).toHaveLength(8);
		expect(full).toBe(255);
		expect(autotileCell(blob47, full)).toEqual({ column: 5, row: 4 });
		expect(autotileCell(blob47, 0)).toEqual({ column: 0, row: 5 });

		const northEast = sampleAutotileMask(
			blob47,
			(dx, dy) => (dx === 0 && dy === -1) || (dx === 1 && dy === 0)
		);
		expect(northEast).toBe(BIT_N | BIT_E);
		expect(autotileCell(blob47, northEast)).toEqual({
			column: 0,
			row: 4,
		});

		const withInnerCorner = sampleAutotileMask(
			blob47,
			(dx, dy) =>
				(dx === 0 && dy === -1) ||
				(dx === 1 && dy === -1) ||
				(dx === 1 && dy === 0)
		);
		expect(withInnerCorner).toBe(BIT_N | BIT_NE | BIT_E);
		expect(autotileCell(blob47, withInnerCorner)).toEqual({
			column: 4,
			row: 5,
		});

		// Одинокий диагональный сосед не создаёт соединения.
		const diagonalOnly = sampleAutotileMask(
			blob47,
			(dx, dy) => dx === 1 && dy === -1
		);
		expect(diagonalOnly).toBe(0);
		expect(autotileCell(blob47, diagonalOnly)).toEqual({
			column: 0,
			row: 5,
		});
	});
});
