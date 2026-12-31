import type Entity from '../entities/Entity';
import type { DamageInfo } from '../combat/Damage';
import type { EntityWorld } from '../core/EntityWorld';
import type { ControlSwitchService } from '../services/ControlSwitchService';

/** Производные характеристики, которые считаются на лету из эффектов. */
export type StatName =
	| 'speed'
	| 'armor'
	| 'weaponDamage'
	| 'fireRate'
	| 'outgoingDamage'
	| 'incomingDamage';

/** Способ применения модификатора стата. */
export type StatMode = 'add' | 'mul';

/** Контекст мира для действий пассивных эффектов (взрывы, поиск врагов, ребёрс). */
export interface PassiveContext {
	world?: EntityWorld;
	spawnExplosion?: (
		x: number,
		y: number,
		source: Entity,
		damage: number,
		radius: number
	) => void;
	controlSwitch?: ControlSwitchService;
	/** Проверка проходимости точки мира (телепорт случайных эффектов). */
	isPassable?: (x: number, y: number) => boolean;
}

/** Контекст проверки условия и выполнения действия. */
export interface ConditionContext {
	owner: Entity;
	attacker?: Entity | null;
	target?: Entity | null;
	/** Фактический урон (damageTaken) или урон до брони (beforeDamage). */
	amount?: number;
	info?: DamageInfo;
	chipId?: string;
	context?: PassiveContext;
	tick?: number;
	/** Источник текущего эффекта (заполняется при обходе хуков). */
	source?: PassiveSource;
}

/** Условие применения модификатора или хука. */
export type Condition = (ctx: ConditionContext) => boolean;

/** Модификатор производного стата. */
export interface StatModifier {
	stat: StatName;
	mode: StatMode;
	value: number;
	when?: Condition;
}

/** События, на которые может реагировать пассивный эффект. */
export type HookEvent =
	| 'beforeDamage'
	| 'damageTaken'
	| 'hit'
	| 'kill'
	| 'death'
	| 'chipUsed'
	| 'weaponFired'
	| 'tick';

/** Контекст действия хука; `damage` и `cancelled` изменяемы в beforeDamage. */
export interface ActionContext extends ConditionContext {
	damage?: number;
	cancelled?: boolean;
}

/** Действие сработавшего хука. */
export type Action = (ctx: ActionContext) => void;

/** Привязка действия к событию с необязательным условием/кулдауном/счётчиком. */
export interface HookBinding {
	event: HookEvent;
	when?: Condition;
	/** Минимальный интервал между срабатываниями, тики. */
	cooldown?: number;
	/** Для повторяющихся событий: каждый N-й раз. */
	every?: number;
	action: Action;
}

/**
 * Пассивный эффект: статы, хуки и самоописание для ItemStats.
 * Объект может быть заморожен, но поля должны читаться на лету либо через
 * getter у источника (чип/модификатор), чтобы админка видела новые значения.
 */
export interface PassiveEffect {
	stats?: StatModifier[];
	hooks?: HookBinding[];
	describe?: () => string[];
}

/** Источник эффекта: объект (чип/модификатор) или строковый ключ (мутация/апгрейд). */
export type PassiveSource = object | string;
