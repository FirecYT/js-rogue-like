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
	/** Короткое объяснение для энциклопедии и подсказок. */
	description: string;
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
		description: 'Периодический урон: 3 HP каждые 0.5 с за стак.',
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
		description: 'Скорость ×0.45 за стак. Снимается от любого попадания.',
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
		description: 'Урон по носителю и цепь по 3 соседям каждые 0.75 с.',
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
		description: 'Носитель получает +12% урона за стак.',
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
		description:
			'Полностью обездвиживает носителя на время действия. Взрывы контузят всех в радиусе на 0.33 с.',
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
		description: 'Скорость ×0.75 за стак.',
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
		description: 'Носитель получает +8% урона за стак.',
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
		description: 'Скорость ×1.18 за стак.',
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

/** Форматирует тики в секунды без лишнего «.0». */
export function ticksToSeconds(ticks: number): string {
	const seconds = ticks / 60;
	return Number.isInteger(seconds)
		? `${seconds} с`
		: `${seconds.toFixed(1)} с`;
}

/**
 * Механическая расшифровка статуса для энциклопедии.
 * @param id - Идентификатор статуса
 * @returns Строка вида «3 урона каждые 0.5 с за стак»
 */
export function statusEffectSummary(id: StatusId): string {
	const definition = STATUS_DEFINITIONS[id];
	const parts: string[] = [];

	if (definition.speedFactor === 0) {
		parts.push('обездвиживание');
	} else if (definition.speedFactor < 1) {
		parts.push(`скорость ×${definition.speedFactor} за стак`);
	} else if (definition.speedFactor > 1) {
		parts.push(`скорость ×${definition.speedFactor} за стак`);
	}
	if (definition.damagePerTick > 0) {
		const interval =
			definition.tickInterval > 0
				? ` каждые ${ticksToSeconds(definition.tickInterval)}`
				: '';
		parts.push(`${definition.damagePerTick} урона${interval} за стак`);
	}
	if (definition.damageTakenBonus > 0) {
		parts.push(
			`+${Math.round(definition.damageTakenBonus * 100)}% получаемого урона за стак`
		);
	}

	return parts.join('; ') || 'эффект без числовых параметров';
}

/**
 * Полная подсказка статуса: что это, что даёт и сколько осталось.
 * @param id - Идентификатор статуса
 * @param stacks - Текущее число стаков
 * @param remaining - Остаток в тиках
 * @returns Многострочный текст для тултипа
 */
export function statusTooltip(
	id: StatusId,
	stacks?: number,
	remaining?: number
): string {
	const definition = STATUS_DEFINITIONS[id];
	const lines = [
		stacks && stacks > 1
			? `${definition.name} ×${stacks}`
			: definition.name,
		definition.description,
		`Стаки: ${stacks ?? 1}/${definition.maxStacks}`,
	];
	if (remaining !== undefined) {
		lines.push(`Осталось: ${ticksToSeconds(remaining)}`);
	}
	return lines.join('\n');
}
