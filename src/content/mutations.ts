import type Entity from '../entities/Entity';

/** Идентификатор мутации тела. */
export type MutationId = 'acid_blood' | 'regeneration' | 'chitin';

/** Радиус ответного кислотного всплеска, px. */
export const ACID_BLOOD_RADIUS = 90;
/** Сколько стаков коррозии получают враги вокруг. */
export const ACID_BLOOD_STACKS = 2;
/** Длительность коррозии от всплеска, тики. */
export const ACID_BLOOD_DURATION = 120;
/** Минимальный интервал между всплесками, тики. */
export const ACID_BLOOD_COOLDOWN = 60;

/** Интервал лечения регенерации, тики. */
export const REGEN_INTERVAL = 30;
/** Сколько HP восстанавливает один тик регенерации. */
export const REGEN_AMOUNT = 2;
/** Сколько тиков без урона нужно переждать перед регенерацией. */
export const REGEN_DELAY = 150;

/** Прибавка брони хитинового панциря. */
export const CHITIN_ARMOR = 5;
/** Множитель скорости хитинового панциря. */
export const CHITIN_SPEED = 0.88;

/**
 * Мутация тела: пассивный эффект с ценой, выдаваемый при повышении уровня.
 * В отличие от программы сознания, мутация меняет само тело и остаётся с ним.
 */
export interface MutationDefinition {
	id: MutationId;
	name: string;
	/** Короткое описание для окна выбора. */
	label: string;
	/** Полное описание механики с числами. */
	description: string;
	/** Немедленное изменение тела; пассивную часть ведёт MutationSystem. */
	apply(entity: Entity): void;
}

/** Реестр мутаций тела. */
export const MUTATIONS: Record<MutationId, MutationDefinition> = {
	acid_blood: {
		id: 'acid_blood',
		name: 'Кислотная кровь',
		label: 'Кислотная кровь: HP −15%, кислота в ответ',
		description:
			'Кровь становится едкой. Каждое попадание по носителю разбрызгивает коррозию на врагов в радиусе 90 px (2 стака, 2 с). Всплеск не чаще раза в секунду. Цена — 15% максимального HP.',
		apply(entity) {
			entity.maxHP = Math.max(30, Math.round(entity.maxHP * 0.85));
			entity.heal(0);
		},
	},
	regeneration: {
		id: 'regeneration',
		name: 'Регенерация',
		label: 'Регенерация: HP −20%, лечение вне боя',
		description:
			'Тело учится латать себя. Через 2.5 с без урона восстанавливает 2 HP каждые 0.5 с. Цена — 20% максимального HP.',
		apply(entity) {
			entity.maxHP = Math.max(30, Math.round(entity.maxHP * 0.8));
			entity.heal(0);
		},
	},
	chitin: {
		id: 'chitin',
		name: 'Хитиновый панцирь',
		label: 'Хитин: +5 брони, скорость −12%',
		description:
			'Кожа твердеет и покрывается пластинами. Даёт +5 плоской брони, но снижает скорость на 12%. Броня гасит каждое попадание, но не сводит урон ниже 1.',
		apply(entity) {
			entity.armor += CHITIN_ARMOR;
			entity.speedMultiplier *= CHITIN_SPEED;
		},
	},
};

/**
 * Выдаёт мутацию телу, если её ещё нет.
 * @param entity - Носитель
 * @param id - Идентификатор мутации
 */
export function applyMutation(entity: Entity, id: MutationId): void {
	if (entity.mutations.has(id)) return;
	entity.mutations.add(id);
	MUTATIONS[id].apply(entity);
}
