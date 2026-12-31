import type { Item } from '../Item';
import type { CastState } from '../CastState';
import type { PassiveEffect } from '../../passives/types';

/** Тег карты модификатора: показывается только в `ItemStats`. */
export type ModifierTag =
	| 'damage'
	| 'projectile'
	| 'trajectory'
	| 'copy'
	| 'status'
	| 'trigger'
	| 'payload'
	| 'heat'
	| 'terrain'
	| 'homing'
	| 'support';

/**
 * Цена карты — хотя бы одна строка. Тепло греет любой ствол;
 * штраф урона и разброс применяются в позиции карты.
 */
export interface ModifierPrice {
	/** Тепло за выстрел, единицы. */
	heat?: number;
	/** Штраф урона в позиции карты, доля (0.1 = −10%). */
	damagePenalty?: number;
	/** Добавочный разброс веера, радианы. */
	spread?: number;
	/** Цена без отдельной механики (например, шум или само-сплэш). */
	note?: string;
}

/**
 * Карта модификатора: устанавливается в слот модификаторов оружия и изменяет
 * поведение СОБСТВЕННОГО снаряда оружия (урон, копии, траектория, взрыв,
 * разрушение). Сам снаряд модификаторами не заменяется.
 * Операции над `CastState` применяются слева направо, поэтому порядок слотов
 * влияет на итоговый выстрел.
 */
export interface Modifier extends Item {
	type: 'modifier';
	/** Описание действия модификатора с цифрами и ценой (для тултипов). */
	description: string;
	/** Теги карты: видны только в `ItemStats`. */
	tags: ModifierTag[];
	/** Цена карты: тепло, штраф урона, разброс или особая строка. */
	price: ModifierPrice;
	/**
	 * Вносит вклад в состояние каста при разрешении выстрела.
	 * @param state - Накопительное состояние каста
	 */
	applyToCast(state: CastState): void;
	/** Пассивные эффекты и хуки боевых событий (не влияют на снаряд). */
	effects?: PassiveEffect[];
	/**
	 * Изменяемое состояние карты для сейва: count, spread, bonus, factor
	 * и подобные поля, которые админ-панель или лут могут поменять.
	 */
	snapshotState?(): ModifierState;
	/** Восстанавливает изменяемое состояние карты из сейва. */
	restoreState?(state: ModifierState | undefined): void;
}

/** Числовые поля карты, которые переживают сохранение. */
export type ModifierState = Record<string, number>;

/** Число цены без лишних нулей. */
function costNumber(value: number): string {
	return `${Math.round(value * 100) / 100}`;
}

/**
 * Текстовая строка цены карты (без префикса «Цена:»).
 * @param price - Цена карты
 */
export function formatModifierPrice(price: ModifierPrice): string {
	const parts: string[] = [];
	const heat = price.heat ?? 0;
	if (heat > 0) parts.push(`+${costNumber(heat)} тепла`);
	const damagePenalty = price.damagePenalty ?? 0;
	if (damagePenalty > 0) {
		parts.push(`−${Math.round(damagePenalty * 100)}% урона`);
	}
	const spread = price.spread ?? 0;
	if (spread > 0) parts.push(`+${costNumber(spread)} разброса`);
	if (price.note) parts.push(price.note);
	return parts.join(', ');
}

/**
 * Дописывает цену к описанию карты.
 * @param text - Описание эффекта
 * @param price - Цена карты
 */
export function withModifierPrice(text: string, price: ModifierPrice): string {
	const cost = formatModifierPrice(price);
	return cost ? `${text} Цена: ${cost}.` : text;
}

/**
 * Type guard: проверяет, является ли предмет картой модификатора.
 * @param item - Предмет
 * @returns true, если item.type === 'modifier'
 */
export function isModifier(item: Item): item is Modifier {
	return item.type === 'modifier';
}
