import type { StatusApplication } from '../combat/Status';

/** Предел числа копий снаряда за один выстрел. */
export const MAX_CAST_COPIES = 128;

/**
 * Состояние каста: накапливается модификаторами оружия в порядке слотов
 * и применяется к собственному снаряду оружия при выстреле. Снаряд нельзя
 * заменить — можно изменить только его поведение (урон, копии, траектория,
 * взрыв…).
 */
export interface CastState {
	/** Текущий урон снаряда: каждая карта меняет его по очереди. */
	damage: number;
	/** Снаряд проходит сквозь цели. */
	pierce: boolean;
	/** Параметры синусоидального смещения траектории (null — без волны). */
	wave: { amplitude: number; frequency: number } | null;
	/** Множитель числа копий снаряда (мультикаст). */
	copies: number;
	/** Добавочный разброс копий веером, радианы. */
	spread: number;
	/** Взрыв при пронзании цели и в конце полёта. */
	explodeOnHit: boolean;
	/** Снаряд разрушает непроходимые тайлы на своём пути. */
	destruct: boolean;
	/** Снаряд доворачивает курс к ближайшей враждебной цели. */
	homing: boolean;
	/** Статусы, накладываемые снарядом при попадании. */
	statuses: StatusApplication[];
	/** Накопленное тепло от карт сегмента (цена выстрела). */
	heat: number;
}

/**
 * Создаёт состояние каста с заданным начальным уроном (обычно baseDamage
 * ствола; для расчёта вклада одной карты — 1 или 0).
 * @param baseDamage - Начальный урон снаряда
 */
export function freshCastState(baseDamage = 0): CastState {
	return {
		damage: baseDamage,
		pierce: false,
		wave: null,
		copies: 1,
		spread: 0,
		explodeOnHit: false,
		destruct: false,
		homing: false,
		statuses: [],
		heat: 0,
	};
}

/**
 * Спецификация снаряда: единственный контракт между разрешением выстрела
 * (Weapon) и материализацией эффектов (EffectSystem).
 */
export interface ProjectileSpec {
	/** Идентификатор снаряда оружия ('bullet', 'laser', 'rocket', 'fire_zone'). */
	projectileId: string;
	/** Угол полёта в радианах. */
	angle: number;
	/** Итоговый урон. */
	damage: number;
	/** Пронзание целей. */
	pierce: boolean;
	/** Синусоидальное смещение траектории (null — прямая). */
	wave: { amplitude: number; frequency: number } | null;
	/** Взрыв при пронзании и в конце полёта. */
	explodeOnHit: boolean;
	/** Разрушение тайлов на пути. */
	destruct: boolean;
	/** Самонаведение на ближайшую враждебную цель. */
	homing: boolean;
	/** Статусы, накладываемые снарядом при попадании. */
	statuses?: StatusApplication[];
	/** Радиус поражения (для снаряда-взрыва 'explosion'). */
	radius?: number;
	/** Вложенный выстрел глубины 1 (payload «Детонатора»), без вложенности. */
	payload?: ProjectileSpec[];
	/** Условие запуска payload. */
	payloadTrigger?: 'onHit';
}
