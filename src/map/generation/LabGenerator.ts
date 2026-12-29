import { BaseGenerator } from '@firec/map-module';
import type { Chunk, BuildContext } from '@firec/map-module';
import { TILES } from '../Types';
import type { RegionMap } from '../../services/RegionMap';
import { isLabFloorTile } from './LabLayout';

/**
 * Генератор лаборатории-конструкта песочницы: заливает чанки стеной и
 * вырезает пол по комнатам и коридорам из `LabLayout`. Работает только в
 * режиме песочницы и только внутри границ лаборатории; регистрируется с
 * повышенным приоритетом, чтобы перекрыть fallback-генератор Пустоты.
 */
export class LabGenerator extends BaseGenerator {
	readonly id = 'lab';

	/**
	 * @param regionMap - Карта регионов: определяет режим песочницы и границы
	 */
	constructor(private readonly regionMap: RegionMap) {
		super();
	}

	canGenerate(chunkX: number, chunkY: number): boolean {
		return this.regionMap.isLabChunk(chunkX, chunkY);
	}

	protected buildChunk(chunk: Chunk, ctx: BuildContext): void {
		chunk.fill(TILES.WALL);
		const originX = ctx.chunkX * chunk.size;
		const originY = ctx.chunkY * chunk.size;
		for (let ly = 0; ly < chunk.size; ly++) {
			for (let lx = 0; lx < chunk.size; lx++) {
				const gx = originX + lx;
				const gy = originY + ly;
				if (isLabFloorTile(gx, gy)) {
					chunk.setTile(lx, ly, TILES.FLOOR);
				}
			}
		}
	}
}
