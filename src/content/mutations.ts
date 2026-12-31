import type Entity from '../entities/Entity';
import type { PassiveEffect } from '../passives/types';
import {
	applyStatusToNearbyEnemies,
	attackerHostile,
	markDamaged,
	regenerate,
} from '../passives/actions';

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
	/**
	 * Разовая цена мутации (HP-штраф). Пассивная часть живёт в `effects`
	 * и считается на лету; при загрузке `apply` повторно не вызывается.
	 */
	apply(entity: Entity): void;
	/** Пассивные эффекты мутации (статы и хуки). */
	effects: PassiveEffect[];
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
		effects: [
			{
				hooks: [
					{
						event: 'damageTaken',
						when: attackerHostile(),
						cooldown: ACID_BLOOD_COOLDOWN,
						action: applyStatusToNearbyEnemies(
							{
								id: 'corrosion',
								duration: ACID_BLOOD_DURATION,
								stacks: ACID_BLOOD_STACKS,
							},
							ACID_BLOOD_RADIUS
						),
					},
				],
				describe: () => [
					`Получение урона: Коррозия ×${ACID_BLOOD_STACKS} (${ACID_BLOOD_DURATION / 60} с) врагам в радиусе ${ACID_BLOOD_RADIUS} px, не чаще ${ACID_BLOOD_COOLDOWN / 60} с`,
				],
			},
		],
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
		effects: [
			{
				hooks: [
					{
						event: 'damageTaken',
						action: markDamaged(),
					},
					{
						event: 'tick',
						action: regenerate(
							REGEN_AMOUNT,
							REGEN_DELAY,
							REGEN_INTERVAL
						),
					},
				],
				describe: () => [
					`Вне боя: лечение ${REGEN_AMOUNT} HP каждые ${REGEN_INTERVAL / 60} с через ${REGEN_DELAY / 60} с без урона`,
				],
			},
		],
	},
	chitin: {
		id: 'chitin',
		name: 'Хитиновый панцирь',
		label: 'Хитин: +5 брони, скорость −12%',
		description:
			'Кожа твердеет и покрывается пластинами. Даёт +5 плоской брони, но снижает скорость на 12%. Броня гасит каждое попадание, но не сводит урон ниже 1.',
		apply() {
			// Эффекты брони и скорости считаются на лету через effects.
		},
		effects: [
			{
				stats: [
					{ stat: 'armor', mode: 'add', value: CHITIN_ARMOR },
					{ stat: 'speed', mode: 'mul', value: CHITIN_SPEED },
				],
				describe: () => [
					`Броня: +${CHITIN_ARMOR}`,
					`Скорость: −${Math.round((1 - CHITIN_SPEED) * 100)}%`,
				],
			},
		],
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

/** Эффекты мутации по id (для сбора пассивных эффектов). */
export function getMutationEffects(id: MutationId): PassiveEffect[] | undefined {
	return MUTATIONS[id]?.effects;
}
