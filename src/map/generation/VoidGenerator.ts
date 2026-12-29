import { BaseGenerator } from '@firec/map-module';
import type { Chunk, BuildContext } from '@firec/map-module';
import { TILES } from '../Types';
import type { RegionMap } from '../../services/RegionMap';

export class VoidGenerator extends BaseGenerator {
	readonly id = 'void';

	/**
	 * @param regionMap - Карта регионов: пустота занимает свой прямоугольник
	 */
	constructor(private readonly regionMap: RegionMap) {
		super();
	}

	canGenerate(chunkX: number, chunkY: number): boolean {
		return this.regionMap.regionAtChunk(chunkX, chunkY).generator === this.id;
	}

	/**
	 * Заполняет весь чанк ровным полом: ядро пустоты — безопасная плоскость
	 * в центре мира без структур и спавнов.
	 */
	protected buildChunk(chunk: Chunk, ctx: BuildContext): void {
		chunk.fill(TILES.FLOOR);
		if (!this.regionMap.playground) return;
		const originX = ctx.chunkX * chunk.size;
		const originY = ctx.chunkY * chunk.size;
		for (let ly = 0; ly < chunk.size; ly++) {
			for (let lx = 0; lx < chunk.size; lx++) {
				if (
					this.regionMap.isPlaygroundPerimeterTile(
						originX + lx,
						originY + ly
					)
				) {
					chunk.setTile(lx, ly, TILES.WALL);
				}
			}
		}
	}
}
