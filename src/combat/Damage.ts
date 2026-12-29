import type Entity from '../entities/Entity';
import type { StatusId } from './Status';

/** Канал урона без статуса: его можно передать эффектом напрямую. */
export type EffectDamageKind = 'projectile' | 'explosion' | 'hazard' | 'debug';

/** Канал урона, который не является статусом. */
export type DirectDamageKind = EffectDamageKind | 'selfDestruct';

/** Все каналы урона: от снаряда и взрыва до статуса и отладки. */
export type DamageKind = DirectDamageKind | 'status';

/**
 * Явное описание источника урона. Канал обязателен: тихого дефолта
 * «снаряд» нет, иначе новый вызов легко теряет причину смерти.
 */
export type DamageInfo =
	| {
			kind: DirectDamageKind;
			attacker?: Entity | null;
	  }
	| {
			kind: 'status';
			statusId: StatusId;
			attacker?: Entity | null;
	  };

/**
 * Последний полученный урон на теле. Не сохраняется в сейв: запись
 * нужна только для экрана итогов текущего забега.
 */
export interface DamageRecord {
	/** Фактический урон после брони и множителей статусов. */
	amount: number;
	/** Кто нанёс: сущность или null (статус без источника, среда). */
	attacker: Entity | null;
	/** Канал урона. */
	kind: DamageKind;
	/** id статуса для kind = 'status'. */
	statusId?: StatusId;
	/** Тик симуляции, на котором получен урон. */
	tick: number;
}
