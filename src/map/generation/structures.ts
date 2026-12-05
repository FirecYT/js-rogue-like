import type { RegionRect } from '../../content/regions/definitions';

/**
 * Кольцо алтарной платформы: квадратная стена вокруг центра региона.
 * @param gx - Глобальный тайл X
 * @param gy - Глобальный тайл Y
 * @param cx - Центр платформы X
 * @param cy - Центр платформы Y
 * @param radius - Полуширина кольца (Chebyshev)
 * @returns true, если тайл — стена кольца
 */
export function platformWallAt(
	gx: number,
	gy: number,
	cx: number,
	cy: number,
	radius = 5
): boolean {
	const dx = Math.abs(gx - cx);
	const dy = Math.abs(gy - cy);
	if (Math.max(dx, dy) !== radius) return false;
	// Вход с юга: три тайла без стены
	if (dy === radius && dx <= 1) return false;
	return true;
}

/**
 * Центр прямоугольника региона в тайлах.
 * @param rect - Прямоугольник региона в чанках
 * @returns Координаты центрального тайла
 */
export function regionCenterTile(rect: RegionRect): { x: number; y: number } {
	return {
		x: Math.floor((rect.x + rect.w / 2) * 16),
		y: Math.floor((rect.y + rect.h / 2) * 16),
	};
}

/** Полуширина открытой арены бункера вокруг алтаря Смотрителя, тайлы. */
export const BUNKER_ARENA_HALF = 10;
/** Внутренняя граница квадратных колонн-укрытий, тайлы от центра. */
export const BUNKER_PILLAR_INNER = 5;
/** Внешняя граница квадратных колонн-укрытий, тайлы от центра. */
export const BUNKER_PILLAR_OUTER = 6;

/**
 * Рельеф арены босса бункера: в центре вырублен зал, по диагоналям —
 * четыре колонны 2×2 тайла. Колонны ломают линию огня пилонов.
 * @param gx - Глобальный тайл X
 * @param gy - Глобальный тайл Y
 * @param cx - Центр арены X
 * @param cy - Центр арены Y
 * @returns 'floor' — расчистить, 'pillar' — колонна, null — вне арены
 */
export function bunkerArenaTerrain(
	gx: number,
	gy: number,
	cx: number,
	cy: number
): 'floor' | 'pillar' | null {
	const dx = Math.abs(gx - cx);
	const dy = Math.abs(gy - cy);
	if (dx > BUNKER_ARENA_HALF || dy > BUNKER_ARENA_HALF) return null;
	const onPillarX = dx >= BUNKER_PILLAR_INNER && dx <= BUNKER_PILLAR_OUTER;
	const onPillarY = dy >= BUNKER_PILLAR_INNER && dy <= BUNKER_PILLAR_OUTER;
	return onPillarX && onPillarY ? 'pillar' : 'floor';
}
