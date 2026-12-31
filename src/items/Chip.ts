import Entity from '../entities/Entity';
import type { WorldService } from '../services/WorldService';
import type { PassiveEffect } from '../passives/types';
import { Item } from './Item';

/** Контекст применения чипа: прицел и мир (для проверки точки приземления). */
export interface ChipUseContext {
	/** Мировая точка под курсором (если схема управления её знает). */
	aim?: { x: number; y: number };
	/** Сервис мира для проверки проходимости. */
	world?: WorldService;
}

/**
 * Чип: активная способность с use или пассивный эффект в слоте.
 * Временные баффы активных чипов живут в рантайме пассивных эффектов
 * и исчезают вместе с чипом или по истечении срока.
 */
export interface Chip extends Item {
	type: 'chip';
	/** Можно ли использовать способность (включён ли чип) */
	isActive: boolean;
	/** Использование способности */
	use?(entity: Entity, context?: ChipUseContext): void;
	/** Пассивные эффекты чипа (срабатывают всегда, пока чип в слоте). */
	effects?: PassiveEffect[];
	/** Активен ли временный эффект прямо сейчас (для цепочки чипов). */
	isInUse?(entity: Entity): boolean;
	/** Технические строки для ItemStats (числа и длительности). */
	statsLines?(): string[];
}

/**
 * Type guard: проверяет, является ли предмет чипом.
 * @param item - Предмет
 * @returns true, если item.type === 'chip'
 */
export function isChip(item: Item): item is Chip {
	return item.type === 'chip';
}
