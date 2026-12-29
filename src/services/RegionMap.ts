import {
	REGION_DEFINITIONS,
	REGION_ORDER,
	type RegionDefinition,
	type RegionRect,
} from '../content/regions/definitions';
import { regionCenterTile } from '../map/generation/structures';

/** Переопределения прямоугольников регионов (чанки): null — скрыть регион. */
export type RegionRectOverrides = Readonly<
	Partial<Record<string, RegionRect | null>>
>;

/**
 * Карта регионов мира: макрораскладка прямоугольников чанков относительно
 * чанка спавна (декларативный реестр REGION_DEFINITIONS). Детерминирована
 * и стабильна: регион чанка не зависит от забега.
 *
 * Переопределения прямоугольников нужны песочнице: компактная витрина
 * регионов живёт в той же карте, а обычный забег использует реестр как есть.
 */
export class RegionMap {
	/**
	 * @param chunkSize - Размер чанка в тайлах
	 * @param tileSize - Размер тайла в пикселях
	 * @param rectOverrides - Необязательные прямоугольники регионов вместо реестра
	 * @param fallbackId - Регион для чанков вне всех прямоугольников
	 * @param playground - Режим песочницы: дальние регионы обнесены периметром
	 * @param labRect - Прямоугольник лаборатории песочницы в чанках (не периметр)
	 */
	constructor(
		private readonly chunkSize = 16,
		private readonly tileSize = 32,
		private readonly rectOverrides: RegionRectOverrides = {},
		private readonly fallbackId = 'ruins',
		public readonly playground = false,
		private readonly labRect: RegionRect | null = null
	) {}

	/** Входит ли чанк в границы лаборатории песочницы. */
	isLabChunk(chunkX: number, chunkY: number): boolean {
		if (!this.playground || !this.labRect) return false;
		return (
			chunkX >= this.labRect.x &&
			chunkX < this.labRect.x + this.labRect.w &&
			chunkY >= this.labRect.y &&
			chunkY < this.labRect.y + this.labRect.h
		);
	}

	/**
	 * Тайл лежит на внешнем периметре дальнего региона песочницы. Нужен
	 * генераторам, чтобы заключить регионы за стену; лаборатория и обычная
	 * карта периметра не получают.
	 * @param gx - Глобальная тайловая координата X
	 * @param gy - Глобальная тайловая координата Y
	 * @returns true, если тайл — граница прямоугольника региона
	 */
	isPlaygroundPerimeterTile(gx: number, gy: number): boolean {
		if (!this.playground) return false;
		const chunkX = Math.floor(gx / this.chunkSize);
		const chunkY = Math.floor(gy / this.chunkSize);
		if (this.isLabChunk(chunkX, chunkY)) return false;
		const region = this.regionAtChunk(chunkX, chunkY);
		const rect = this.regionRect(region.id);
		if (!rect) return false;
		const x0 = rect.x * this.chunkSize;
		const y0 = rect.y * this.chunkSize;
		const x1 = (rect.x + rect.w) * this.chunkSize - 1;
		const y1 = (rect.y + rect.h) * this.chunkSize - 1;
		if (gx < x0 || gx > x1 || gy < y0 || gy > y1) return false;
		return gx === x0 || gx === x1 || gy === y0 || gy === y1;
	}

	/**
	 * Действующий прямоугольник региона в чанках.
	 * @param id - Идентификатор региона
	 * @returns Прямоугольник или null, если регион без прямоугольника
	 */
	regionRect(id: string): RegionRect | null {
		if (Object.prototype.hasOwnProperty.call(this.rectOverrides, id)) {
			return this.rectOverrides[id] ?? null;
		}
		return REGION_DEFINITIONS[id]?.rect ?? null;
	}

	/** Регион чанка по его координатам (первый подходящий прямоугольник). */
	regionAtChunk(chunkX: number, chunkY: number): RegionDefinition {
		for (const id of REGION_ORDER) {
			const def = REGION_DEFINITIONS[id];
			const rect = this.regionRect(id);
			if (!rect) continue;
			if (
				chunkX >= rect.x &&
				chunkX < rect.x + rect.w &&
				chunkY >= rect.y &&
				chunkY < rect.y + rect.h
			) {
				return def;
			}
		}
		return REGION_DEFINITIONS[this.fallbackId] ?? REGION_DEFINITIONS.ruins;
	}

	/** Регион мировой позиции в пикселях. */
	regionAtWorld(worldX: number, worldY: number): RegionDefinition {
		const chunkPixel = this.tileSize * this.chunkSize;
		return this.regionAtChunk(
			Math.floor(worldX / chunkPixel),
			Math.floor(worldY / chunkPixel)
		);
	}

	/** Центр прямоугольника региона в мировых координатах (для структур). */
	regionCenterWorld(id: string): { x: number; y: number } | null {
		const rect = this.regionRect(id);
		if (!rect) return null;
		const chunkPixel = this.tileSize * this.chunkSize;
		return {
			x: (rect.x + rect.w / 2) * chunkPixel,
			y: (rect.y + rect.h / 2) * chunkPixel,
		};
	}

	/** Центр прямоугольника региона в тайлах. */
	regionCenterTile(id: string): { x: number; y: number } | null {
		const rect = this.regionRect(id);
		return rect ? regionCenterTile(rect) : null;
	}
}
