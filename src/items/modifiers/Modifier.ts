import type { Item } from '../Item';
import type { CastState } from '../CastState';
import type { TriggerSpec } from '../../combat/Triggers';

/**
 * Карта модификатора: устанавливается в слот модификаторов оружия и изменяет
 * поведение СОБСТВЕННОГО снаряда оружия (урон, копии, траектория, взрыв,
 * разрушение). Сам снаряд модификаторами не заменяется.
 */
export interface Modifier extends Item {
	type: 'modifier';
	/** Описание действия модификатора (для тултипов). */
	description: string;
	/**
	 * Вносит вклад в состояние каста при разрешении выстрела.
	 * @param state - Накопительное состояние каста
	 */
	applyToCast(state: CastState): void;
	/** Триггер боевого события (не влияет на снаряд). */
	trigger?: TriggerSpec;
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

/**
 * Type guard: проверяет, является ли предмет картой модификатора.
 * @param item - Предмет
 * @returns true, если item.type === 'modifier'
 */
export function isModifier(item: Item): item is Modifier {
	return item.type === 'modifier';
}
