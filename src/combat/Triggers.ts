import type { StatusApplication } from './Status';

/** События, на которые может реагировать предмет. */
export type TriggerKind =
	| 'onHit'
	| 'onKill'
	| 'onDash'
	| 'onChipUse'
	| 'everyNthShot';

/** Что делает сработавший триггер. */
export type TriggerEffectKind =
	| 'heal'
	| 'explosion'
	| 'applyStatus'
	/** Наложить статус на самого носителя (бафф). */
	| 'selfStatus';

/**
 * Декларация триггера предмета: условие + эффект.
 * Модификаторы с триггером не меняют снаряд, а подписываются на бой.
 */
export interface TriggerSpec {
	kind: TriggerKind;
	/** Для everyNthShot: каждый N-й выстрел. */
	every?: number;
	effect: TriggerEffectKind;
	/** Лечение/урон взрыва. */
	amount?: number;
	/** Радиус взрыва. */
	radius?: number;
	/** Статус для effect = applyStatus. */
	status?: StatusApplication;
	/** Минимальный интервал между срабатываниями в тиках. */
	cooldown?: number;
}
