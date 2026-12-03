import type Entity from '../entities/Entity';

/** Идентификаторы боевых статусов. */
export type StatusId =
	| 'burn'
	| 'freeze'
	| 'shock'
	| 'corrosion'
	| 'stun'
	| 'slow'
	| 'mark'
	| 'haste';

/** Заявка на наложение статуса (от снаряда, модификатора или чипа). */
export interface StatusApplication {
	id: StatusId;
	/** Длительность в тиках. */
	duration: number;
	/** Сила: урон в тик, множитель замедления и т.п. */
	power?: number;
	/** Сколько стаков добавить (по умолчанию 1). */
	stacks?: number;
}

/** Текущий статус на сущности. */
export interface StatusInstance {
	stacks: number;
	remaining: number;
	power: number;
	/** Тики до следующего периодического эффекта. */
	tick: number;
	/** Источник наложения (для атрибуции убийств). */
	source: Entity | null;
}

/** Описание статуса: предел стаков, длительность и периодика. */
export interface StatusDefinition {
	name: string;
	maxStacks: number;
	defaultDuration: number;
	/** Интервал периодического эффекта в тиках (0 — нет). */
	tickInterval: number;
	/** Урон за тик при одном стаке. */
	damagePerTick: number;
	/** Множитель скорости при одном стаке. */
	speedFactor: number;
	/** Множитель получаемого урона при одном стаке (сверх 1). */
	damageTakenBonus: number;
	color: string;
}

/** Таблица статусов: единые правила для оружия, врагов и UI. */
export const STATUS_DEFINITIONS: Record<StatusId, StatusDefinition> = {
	burn: {
		name: 'Горение',
		maxStacks: 5,
		defaultDuration: 180,
		tickInterval: 30,
		damagePerTick: 3,
		speedFactor: 1,
		damageTakenBonus: 0,
		color: '#fb923c',
	},
	freeze: {
		name: 'Заморозка',
		maxStacks: 3,
		defaultDuration: 120,
		tickInterval: 0,
		damagePerTick: 0,
		speedFactor: 0.45,
		damageTakenBonus: 0,
		color: '#67e8f9',
	},
	shock: {
		name: 'Шок',
		maxStacks: 3,
		defaultDuration: 90,
		tickInterval: 45,
		damagePerTick: 6,
		speedFactor: 0.9,
		damageTakenBonus: 0,
		color: '#a78bfa',
	},
	corrosion: {
		name: 'Коррозия',
		maxStacks: 5,
		defaultDuration: 240,
		tickInterval: 0,
		damagePerTick: 0,
		speedFactor: 1,
		damageTakenBonus: 0.12,
		color: '#84cc16',
	},
	stun: {
		name: 'Оглушение',
		maxStacks: 1,
		defaultDuration: 45,
		tickInterval: 0,
		damagePerTick: 0,
		speedFactor: 0,
		damageTakenBonus: 0,
		color: '#facc15',
	},
	slow: {
		name: 'Замедление',
		maxStacks: 3,
		defaultDuration: 120,
		tickInterval: 0,
		damagePerTick: 0,
		speedFactor: 0.75,
		damageTakenBonus: 0,
		color: '#93c5fd',
	},
	mark: {
		name: 'Метка',
		maxStacks: 5,
		defaultDuration: 240,
		tickInterval: 0,
		damagePerTick: 0,
		speedFactor: 1,
		damageTakenBonus: 0.08,
		color: '#f472b6',
	},
	haste: {
		name: 'Разгон',
		maxStacks: 3,
		defaultDuration: 120,
		tickInterval: 0,
		damagePerTick: 0,
		speedFactor: 1.18,
		damageTakenBonus: 0,
		color: '#4ade80',
	},
};

/**
 * Накладывает статус на сущность с учётом предела стаков.
 * Возвращает итоговый экземпляр статуса.
 * @param target - Сущность
 * @param application - Заявка на статус
 * @param source - Источник (для атрибуции)
 */
export function applyStatus(
	target: Entity,
	application: StatusApplication,
	source: Entity | null = null
): StatusInstance {
	const definition = STATUS_DEFINITIONS[application.id];
	const current = target.statuses.get(application.id);
	const stacks = Math.min(
		definition.maxStacks,
		(current?.stacks ?? 0) + (application.stacks ?? 1)
	);
	const instance: StatusInstance = {
		stacks,
		remaining: Math.max(
			current?.remaining ?? 0,
			application.duration || definition.defaultDuration
		),
		power: application.power ?? current?.power ?? 1,
		tick: current?.tick ?? definition.tickInterval,
		source: source ?? current?.source ?? null,
	};
	target.statuses.set(application.id, instance);
	return instance;
}

/**
 * Множитель скорости от статусов (замедление, заморозка, оглушение).
 * @param statuses - Карта статусов сущности
 */
export function statusSpeedFactor(
	statuses: ReadonlyMap<StatusId, StatusInstance>
): number {
	let factor = 1;
	for (const [id, instance] of statuses) {
		const definition = STATUS_DEFINITIONS[id];
		factor *= definition.speedFactor ** instance.stacks;
	}
	return factor;
}

/**
 * Множитель получаемого урона от статусов (метка, коррозия).
 * @param statuses - Карта статусов сущности
 */
export function statusDamageTakenFactor(
	statuses: ReadonlyMap<StatusId, StatusInstance>
): number {
	let factor = 1;
	for (const [id, instance] of statuses) {
		const definition = STATUS_DEFINITIONS[id];
		factor *= 1 + definition.damageTakenBonus * instance.stacks;
	}
	return factor;
}
