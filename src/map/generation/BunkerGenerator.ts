import {
	BaseGenerator,
	createSeedFromCoords,
	SeededRandom,
} from '@firec/map-module';
import type { Chunk, BuildContext } from '@firec/map-module';
import { TILES } from '../Types';
import type { RegionMap } from '../../services/RegionMap';
import type { RegionRect } from '../../content/regions/definitions';
import { bunkerArenaTerrain, regionCenterTile } from './structures';

/** Шаг сетки комнат бункера в тайлах. */
export const BUNKER_ROOM_TILES = 32;
/** Ширина дверного проёма. */
export const BUNKER_DOOR_WIDTH = 4;
/** Полуширина ворот во внешней стене. */
const GATE_HALF = 4;

/** Ворота внешнего контура бункера. */
export interface BunkerGate {
	side: 'north' | 'south' | 'west' | 'east';
	rect: { tileX: number; tileY: number; width: number; height: number };
}

/**
 * Проёмы внешних ворот бункера в тайловых координатах: по одним воротам
 * в центре каждой стороны. Совпадают с проёмами `bunkerWallAt`.
 * @param rect - Прямоугольник региона в чанках
 * @returns Четыре проёма: север, юг, запад, восток
 */
export function bunkerGateRects(rect: RegionRect): BunkerGate[] {
	const x0 = rect.x * 16;
	const y0 = rect.y * 16;
	const x1 = (rect.x + rect.w) * 16 - 1;
	const y1 = (rect.y + rect.h) * 16 - 1;
	const cx = (x0 + x1) / 2;
	const cy = (y0 + y1) / 2;
	const xs: number[] = [];
	for (let gx = Math.floor(cx - GATE_HALF - 1); gx <= Math.ceil(cx + GATE_HALF + 1); gx++) {
		if (Math.abs(gx - cx) < GATE_HALF) xs.push(gx);
	}
	const ys: number[] = [];
	for (let gy = Math.floor(cy - GATE_HALF - 1); gy <= Math.ceil(cy + GATE_HALF + 1); gy++) {
		if (Math.abs(gy - cy) < GATE_HALF) ys.push(gy);
	}
	const width = xs.length;
	const height = ys.length;
	return [
		{
			side: 'north',
			rect: { tileX: xs[0], tileY: y0, width, height: 1 },
		},
		{
			side: 'south',
			rect: { tileX: xs[0], tileY: y1, width, height: 1 },
		},
		{
			side: 'west',
			rect: { tileX: x0, tileY: ys[0], width: 1, height },
		},
		{
			side: 'east',
			rect: { tileX: x1, tileY: ys[0], width: 1, height },
		},
	];
}

/**
 * Детерминированный проём комнаты: смещение двери от северной и западной
 * стены ячейки. Один и тот же для генератора и систем, закрывающих двери.
 * @param cellX - Индекс ячейки комнатной сетки X
 * @param cellY - Индекс ячейки комнатной сетки Y
 */
export function bunkerDoorGap(
	cellX: number,
	cellY: number
): { gapX: number; gapY: number } {
	const rng = new SeededRandom(createSeedFromCoords(cellX, cellY, 0xb0b1));
	return {
		gapX: rng.nextInt(6, BUNKER_ROOM_TILES - 10),
		gapY: rng.nextInt(6, BUNKER_ROOM_TILES - 10),
	};
}

/**
 * Генератор бункера: замкнутый контур внешних стен с воротами по центрам
 * сторон и внутренняя сетка комнат 32×32 тайла с дверными проёмами.
 * Стены считаются по глобальным координатам — стыки чанков бесшовны.
 * Прямоугольник берётся из региона текущего тайла, поэтому класс служит
 * базой всем «комнатным» регионам (бункер, кристальные залы).
 */
export class BunkerGenerator extends BaseGenerator {
	readonly id: string = 'bunker';

	/**
	 * @param regionMap - Карта регионов: комнатный регион занимает свой прямоугольник
	 */
	constructor(protected readonly regionMap: RegionMap) {
		super();
	}

	canGenerate(chunkX: number, chunkY: number): boolean {
		return this.regionMap.regionAtChunk(chunkX, chunkY).generator === this.id;
	}

	protected buildChunk(chunk: Chunk, ctx: BuildContext): void {
		chunk.fill(TILES.FLOOR);
		// Зал Смотрителя: вырубаем арену с колоннами, иначе алтарь босса
		// оказывается на стыке комнатных стен и турель бьёт в стену.
		const region = this.regionMap.regionAtChunk(ctx.chunkX, ctx.chunkY);
		const regionRect = this.regionMap.regionRect(region.id);
		const arena =
			region.bossDefId === 'bunker_warden' && regionRect
				? regionCenterTile(regionRect)
				: null;
		for (let ly = 0; ly < chunk.size; ly++) {
			for (let lx = 0; lx < chunk.size; lx++) {
				const gx = ctx.chunkX * chunk.size + lx;
				const gy = ctx.chunkY * chunk.size + ly;
				let wall = this.bunkerWallAt(gx, gy);
				if (arena) {
					const terrain = bunkerArenaTerrain(
						gx,
						gy,
						arena.x,
						arena.y
					);
					if (terrain === 'floor') wall = false;
					else if (terrain === 'pillar') wall = true;
				}
				if (wall) {
					chunk.setTile(lx, ly, TILES.WALL);
				}
			}
		}
	}

	/** Тайл стены комнатного региона по глобальным координатам. */
	protected bunkerWallAt(gx: number, gy: number): boolean {
		const region = this.regionMap.regionAtChunk(
			Math.floor(gx / 16),
			Math.floor(gy / 16)
		);
		const rect = this.regionMap.regionRect(region.id);
		if (!rect) return false;
		const x0 = rect.x * 16;
		const y0 = rect.y * 16;
		const x1 = (rect.x + rect.w) * 16 - 1;
		const y1 = (rect.y + rect.h) * 16 - 1;
		const cx = (x0 + x1) / 2;
		const cy = (y0 + y1) / 2;

		// Внешний контур с воротами по центрам сторон
		if (gy === y0 || gy === y1) {
			return Math.abs(gx - cx) >= GATE_HALF;
		}
		if (gx === x0 || gx === x1) {
			return Math.abs(gy - cy) >= GATE_HALF;
		}
		if (gx < x0 || gx > x1 || gy < y0 || gy > y1) return false;

		// Внутренняя сетка комнат с проёмами
		const cellX = Math.floor(gx / BUNKER_ROOM_TILES);
		const cellY = Math.floor(gy / BUNKER_ROOM_TILES);
		const { gapX, gapY } = bunkerDoorGap(cellX, cellY);
		const ox = gx - cellX * BUNKER_ROOM_TILES;
		const oy = gy - cellY * BUNKER_ROOM_TILES;
		if (oy === 0) return !(ox >= gapX && ox < gapX + BUNKER_DOOR_WIDTH);
		if (ox === 0) return !(oy >= gapY && oy < gapY + BUNKER_DOOR_WIDTH);
		return false;
	}
}
