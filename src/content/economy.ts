import type { Item } from '../items/Item';

/**
 * Экономика города: единственная валюта — лом, снятый с убитых и
 * разобранных вещей. Вещи здесь не покупают за деньги: лом — это то,
 * что можно унести и переплавить, поэтому он же служит ремонтом тела.
 *
 * Все числа собраны в одном месте, чтобы цены в окнах, HUD и тестах
 * не расходились.
 */
export const SCRAP_RULES = {
	/** Опыт врага делится на это число при выдаче лома. */
	killExpDivisor: 4,
	/** Минимальная плата за любое убийство. */
	minKillReward: 1,
	/** Боссы платят за опыт в несколько раз больше. */
	bossMultiplier: 4,
	/** Лом за разбор оружия, модификатора и чипа. */
	weaponValue: 12,
	modifierValue: 6,
	chipValue: 10,
	/** Дорогие стволы боссов и тяжёлое оружие стоят больше. */
	premiumWeaponValue: 18,
	/** Доля недостающего HP, которую берут за ремонт (1 лом = 50 HP). */
	repairPerHp: 0.02,
	/** Минимальная цена ремонта, даже за одну царапину. */
	minRepairCost: 1,
	/** Базовая цена укрепления корпуса и шаг удорожания. */
	reinforceBaseCost: 25,
	reinforceStepCost: 15,
	/** Доля максимального HP, которую добавляет одно укрепление. */
	reinforceFraction: 0.05,
	/** Но не меньше этого числа HP. */
	reinforceMinHp: 10,
} as const;

/** Стволы, которые скупщик ценит выше обычного ширпотреба. */
const PREMIUM_WEAPONS = new Set([
	'boss_cannon',
	'railgun',
	'plasma_rifle',
	'rocket_launcher',
	'minigun',
]);

/** Минимум данных определения врага, нужный для награды. */
export interface KillRewardSource {
	experience?: number;
	journal?: string;
}

/**
 * Сколько лома даёт убийство: опыт делится на курс, босс — с множителем.
 * @param definition - Определение убитой сущности (может отсутствовать)
 * @returns Положительное целое число лома
 */
export function killScrap(definition?: KillRewardSource): number {
	const experience = definition?.experience ?? 0;
	if (experience <= 0) return 0;
	const base = Math.round(experience / SCRAP_RULES.killExpDivisor);
	const reward =
		definition?.journal === 'boss'
			? base * SCRAP_RULES.bossMultiplier
			: base;
	return Math.max(SCRAP_RULES.minKillReward, reward);
}

/**
 * Сколько лома даст предмет при разборе у скупщика.
 * @param item - Предмет из инвентаря
 * @returns Цена в ломе
 */
export function salvageValue(item: Item): number {
	switch (item.type) {
		case 'weapon':
			return PREMIUM_WEAPONS.has(item.id)
				? SCRAP_RULES.premiumWeaponValue
				: SCRAP_RULES.weaponValue;
		case 'modifier':
			return SCRAP_RULES.modifierValue;
		case 'chip':
			return SCRAP_RULES.chipValue;
	}
}
