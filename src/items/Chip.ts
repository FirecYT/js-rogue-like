import Entity from '../entities/Entity';
import type { WorldService } from '../services/WorldService';
import { Item } from './Item';

/** Контекст применения чипа: прицел и мир (для проверки точки приземления). */
export interface ChipUseContext {
	/** Мировая точка под курсором (если схема управления её знает). */
	aim?: { x: number; y: number };
	/** Сервис мира для проверки проходимости. */
	world?: WorldService;
}

/**
 * Чип: активная способность с use и опциональным onUpdate (например, даш).
 */
export interface Chip extends Item {
	type: 'chip';
	/** Можно ли использовать способность (включён ли чип) */
	isActive: boolean;
	/** Использование способности */
	use?(entity: Entity, context?: ChipUseContext): void;
	/** Вызывается каждый кадр при экипировке (например, для даша — изменение скорости) */
	onUpdate?(entity: Entity): void;
	/** Активен ли эффект прямо сейчас (для последовательной цепочки чипов). */
	isInUse?(): boolean;
	/** Временные множители активной фазы (для сейва и снятия перед загрузкой). */
	getTransientMultipliers?(): { speed?: number; damage?: number };
}

/**
 * Type guard: проверяет, является ли предмет чипом.
 * @param item - Предмет
 * @returns true, если item.type === 'chip'
 */
export function isChip(item: Item): item is Chip {
	return item.type === 'chip';
}
