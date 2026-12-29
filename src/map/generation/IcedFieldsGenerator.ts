import { BaseGenerator, SeededRandom } from '@firec/map-module';
import type { Chunk, BuildContext } from '@firec/map-module';
import { TILES } from '../Types';
import type { RegionMap } from '../../services/RegionMap';

/**
 * Генератор открытых полей: ровный пол с детерминированными скоплениями
 * обломков. Базовый класс для ледяных и стеклянных равнин.
 */
export abstract class OpenFieldGenerator extends BaseGenerator {
	/** Минимальное и максимальное число скоплений на чанк. */
	protected abstract readonly clusterRange: [number, number];

	/**
	 * @param regionMap - Карта регионов: в песочнице поля получают периметр
	 */
	constructor(protected readonly regionMap: RegionMap) {
		super();
	}

	protected buildChunk(chunk: Chunk, ctx: BuildContext): void {
		chunk.fill(TILES.FLOOR);
		const rng = new SeededRandom(chunk.seed);
		const [minC, maxC] = this.clusterRange;
		const clusters = rng.nextInt(minC, maxC + 1);
		for (let i = 0; i < clusters; i++) {
			const cx = rng.nextInt(0, chunk.size);
			const cy = rng.nextInt(0, chunk.size);
			const r = rng.nextInt(1, 4);
			for (let dy = -r; dy <= r; dy++) {
				for (let dx = -r; dx <= r; dx++) {
					if (dx * dx + dy * dy > r * r) continue;
					const lx = cx + dx;
					const ly = cy + dy;
					if (lx < 0 || ly < 0 || lx >= chunk.size || ly >= chunk.size) {
						continue;
					}
					if (rng.next() < 0.7) chunk.setTile(lx, ly, TILES.ROCK);
				}
			}
		}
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

/** Ледяные поля: снег, лёд и редкие торосы. */
export class IcedFieldsGenerator extends OpenFieldGenerator {
	readonly id = 'iced';
	protected readonly clusterRange: [number, number] = [0, 3];

	canGenerate(chunkX: number, chunkY: number): boolean {
		return this.regionMap.regionAtChunk(chunkX, chunkY).generator === this.id;
	}
}
