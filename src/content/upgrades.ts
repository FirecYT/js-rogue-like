import type Entity from '../entities/Entity';
import type { StatModifier } from '../passives/types';
import { applyMutation, type MutationId } from './mutations';

/**
 * Вариант улучшения, предлагаемый при повышении уровня.
 * Контент отделён от систем: новые улучшения добавляются сюда данными.
 */
export interface UpgradeOption {
	/** Стабильный идентификатор (для сохранений/статистики в будущем). */
	id: string;
	/** Текст кнопки в окне повышения уровня. */
	label: string;
	/** Если улучшение выдаёт мутацию — её id (для защиты от повторов). */
	mutation?: MutationId;
	/**
	 * Улучшение с ценой: даёт заметный бонус, но чем-то платит.
	 * Только такие программы предлагает обломок памяти.
	 */
	tradeoff?: boolean;
	/**
	 * Пассивные эффекты-множители за каждое получение (статы считаются на лету).
	 * Разовые изменения базы (HP, оружие) делает `apply`.
	 */
	effects?: StatModifier[];
	/** Применяет разовую часть улучшения к сущности. */
	apply(entity: Entity): void;
}

/** Изменяет множитель урона оружия, если оружие есть. */
function scaleDamage(entity: Entity, factor: number): void {
	const weapon = entity.inventory.weapon;
	if (weapon) weapon.damageMultiplier *= factor;
}

/** Изменяет темп стрельбы (меньше кадров — быстрее), не ниже 3. */
function scaleFireRate(entity: Entity, factor: number): void {
	const weapon = entity.inventory.weapon;
	if (!weapon) return;
	weapon.fireRate = Math.max(3, Math.round(weapon.fireRate * factor));
	weapon.cooldown.setDuration(weapon.fireRate);
}

/**
 * Пул улучшений уровня: программы сознания и мутации тела с ценой.
 * Каждый уровень предлагает 4 случайных варианта из пула.
 */
export const LEVEL_UP_UPGRADES: readonly UpgradeOption[] = [
	{
		id: 'weapon_damage',
		label: 'Калибровка: урон +20%',
		apply: (entity) => scaleDamage(entity, 1.2),
	},
	{
		id: 'weapon_speed',
		label: 'Смазка: перезарядка −12%',
		apply: (entity) => scaleFireRate(entity, 0.88),
	},
	{
		id: 'max_health',
		label: 'Запас прочности: HP +60',
		apply: (entity) => {
			entity.maxHP += 60;
			entity.heal(60);
		},
	},
	{
		id: 'move_speed',
		label: 'Лёгкие ноги: скорость +15%',
		effects: [{ stat: 'speed', mode: 'mul', value: 1.15 }],
		apply: () => {
			// Эффект-множитель считается на лету.
		},
	},
	{
		id: 'glass_cannon',
		label: 'Стеклянная пушка: урон +35%, HP −60',
		tradeoff: true,
		apply: (entity) => {
			scaleDamage(entity, 1.35);
			entity.maxHP = Math.max(30, entity.maxHP - 60);
			entity.heal(0);
		},
	},
	{
		id: 'berserk',
		label: 'Ярость: урон +20%, HP −30',
		tradeoff: true,
		apply: (entity) => {
			scaleDamage(entity, 1.2);
			entity.maxHP = Math.max(30, entity.maxHP - 30);
			entity.heal(0);
		},
	},
	{
		id: 'plating',
		label: 'Пластины: HP +30, скорость −8%',
		tradeoff: true,
		effects: [{ stat: 'speed', mode: 'mul', value: 0.92 }],
		apply: (entity) => {
			entity.maxHP += 30;
			entity.heal(30);
		},
	},
	{
		id: 'overclock',
		label: 'Разгон: перезарядка −20%, урон −10%',
		tradeoff: true,
		apply: (entity) => {
			scaleFireRate(entity, 0.8);
			scaleDamage(entity, 0.9);
		},
	},
	{
		id: 'mutation_acid_blood',
		label: 'Кислотная кровь: HP −15%, кислота в ответ',
		mutation: 'acid_blood',
		tradeoff: true,
		apply: (entity) => applyMutation(entity, 'acid_blood'),
	},
	{
		id: 'mutation_regeneration',
		label: 'Регенерация: HP −20%, лечение вне боя',
		mutation: 'regeneration',
		tradeoff: true,
		apply: (entity) => applyMutation(entity, 'regeneration'),
	},
	{
		id: 'mutation_chitin',
		label: 'Хитин: +5 брони, скорость −12%',
		mutation: 'chitin',
		tradeoff: true,
		apply: (entity) => applyMutation(entity, 'chitin'),
	},
];

/**
 * Применяет улучшение к сущности: мутации уходят в набор мутаций,
 * остальные — в счётчик полученных апгрейдов и разовую часть `apply`.
 * Стат-эффекты (`effects`) считаются на лету по счётчику.
 * @param entity - Носитель
 * @param id - Идентификатор улучшения
 * @returns Применённый вариант или undefined
 */
export function applyUpgrade(
	entity: Entity,
	id: string
): UpgradeOption | undefined {
	const option = LEVEL_UP_UPGRADES.find((entry) => entry.id === id);
	if (!option) return undefined;
	if (option.mutation) {
		applyMutation(entity, option.mutation);
		return option;
	}
	entity.upgrades.set(id, (entity.upgrades.get(id) ?? 0) + 1);
	option.apply(entity);
	return option;
}

/** Эффекты улучшения (один набор на каждое получение). */
export function getUpgradeEffects(id: string): StatModifier[] | undefined {
	return LEVEL_UP_UPGRADES.find((entry) => entry.id === id)?.effects;
}

/**
 * Программы с ценой: их предлагает обломок памяти как страховка темпа.
 * Обычное повышение уровня по-прежнему может выдать любую программу пула.
 */
export const PRICED_UPGRADES: readonly UpgradeOption[] = LEVEL_UP_UPGRADES.filter(
	(option) => option.tradeoff
);

/**
 * Выбирает до `count` уникальных улучшений из пула.
 * @param count - Сколько вариантов предложить
 * @param rng - Источник случайности (для тестов)
 * @param exclude - id уже полученных улучшений (мутации не предлагаются дважды)
 * @param pool - Пул, из которого выбирать (по умолчанию все программы уровня)
 */
export function pickLevelUpOptions(
	count = 4,
	rng: () => number = Math.random,
	exclude: ReadonlySet<string> = new Set(),
	pool: readonly UpgradeOption[] = LEVEL_UP_UPGRADES
): UpgradeOption[] {
	const candidates = pool.filter((option) => !exclude.has(option.id));
	const picked: UpgradeOption[] = [];
	while (picked.length < Math.min(count, candidates.length)) {
		const index = Math.floor(rng() * candidates.length);
		const [option] = candidates.splice(index, 1);
		picked.push(option);
	}
	return picked;
}

/**
 * Идентификаторы уже полученных улучшений сущности (апгрейды и мутации)
 * для исключения из повторного выбора.
 */
export function acquiredUpgradeIds(entity: Entity): Set<string> {
	return new Set([
		...entity.upgrades.keys(),
		...[...entity.mutations].map((id) => `mutation_${id}`),
	]);
}
