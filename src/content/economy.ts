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
	/** Репутация города: предел, прибавки и скидка. */
	maxReputation: 50,
	reputationPerContract: 4,
	reputationPerBoss: 2,
	/** 1% скидки за очко репутации, но не больше 25%. */
	discountPerReputation: 0.01,
	maxDiscount: 0.25,
	/** Каждые столько очков репутации городской торговец ставит ещё одно место. */
	reputationSlotStep: 20,
	/** Больше двух дополнительных мест прилавок не выдержит. */
	maxReputationSlots: 2,
} as const;

/**
 * Данные — второй ресурс, не валюта металла. Лом снимают с тел и плавят,
 * данные вычитывают из цифровых тел, терминалов и чёрных ящиков. Тратится
 * только у городского брокера: он умеет сбивать автоматику со следа и
 * откатывать шаг угрозы.
 */
export const DATA_RULES = {
	/** Данные за сданный чёрный ящик. */
	contractReward: 10,
	/** Данные за отключение питания бункера: память терминала. */
	terminalReward: 6,
	/** Цена одной «тишины» у брокера. */
	calmCost: 8,
	/** Больше трёх раз за забег автоматику не обмануть. */
	maxCalm: 3,
} as const;

/** Минимум определения врага, нужный для данных. */
export interface DataRewardSource {
	dataYield?: number;
}

/**
 * Сколько данных оставляет убитое тело. Данные задаются в определении
 * сущности (`dataYield`), а не считаются от опыта: цифровое тело и
 * мусорный пёс — не одно и то же.
 * @param definition - Определение убитой сущности (может отсутствовать)
 * @returns Неотрицательное целое число данных
 */
export function killData(definition?: DataRewardSource): number {
	const value = definition?.dataYield ?? 0;
	return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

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

/**
 * Множитель городских цен по репутации: каждая единица даёт процент
 * скидки, но не больше четверти счёта.
 * @param reputation - Накопленная репутация города
 * @returns Множитель 0.75..1
 */
export function reputationPriceFactor(reputation: number): number {
	const safe = Number.isFinite(reputation) ? Math.max(0, reputation) : 0;
	const discount = Math.min(
		SCRAP_RULES.maxDiscount,
		safe * SCRAP_RULES.discountPerReputation
	);
	return 1 - discount;
}

/**
 * Городская пошлина за бартер: город — единственное место, где обмен
 * стоит лома. Руины по-прежнему меняют вещь на вещь без доплаты.
 *
 * Цена растёт с шагом угрозы: чем громче забег, тем дороже городу
 * содержать прилавок и ремонтников. Это и есть цена риска.
 */
export const CITY_FEE_RULES = {
	/** Базовая пошлина по типу вещи. */
	weapon: 16,
	premiumWeapon: 22,
	chip: 12,
	modifier: 7,
	/** Военный сбор за шаг угрозы: +2.5%, но не больше 30%. */
	riskPerThreatStep: 0.025,
	maxRisk: 0.3,
} as const;

/**
 * Множитель «военного сбора» городских цен по шагу угрозы.
 * @param threat - Шаг угрозы забега (0..12+)
 * @returns Множитель 1..1.3
 */
export function riskPriceFactor(threat: number): number {
	const safe = Number.isFinite(threat) ? Math.max(0, Math.floor(threat)) : 0;
	return (
		1 +
		Math.min(CITY_FEE_RULES.maxRisk, safe * CITY_FEE_RULES.riskPerThreatStep)
	);
}

/**
 * Пошлина города за бартер: база по типу, военный сбор по угрозе и
 * репутационная скидка. Округляется вверх, чтобы бесплатных обменов не было.
 * @param item - Предмет с прилавка
 * @param reputation - Репутация города
 * @param threat - Шаг угрозы забега
 * @returns Цена в ломе, минимум 1
 */
export function cityBarterFee(
	item: Item,
	reputation: number,
	threat: number
): number {
	let base: number;
	switch (item.type) {
		case 'weapon':
			base = PREMIUM_WEAPONS.has(item.id)
				? CITY_FEE_RULES.premiumWeapon
				: CITY_FEE_RULES.weapon;
			break;
		case 'chip':
			base = CITY_FEE_RULES.chip;
			break;
		case 'modifier':
			base = CITY_FEE_RULES.modifier;
			break;
		default:
			return 0;
	}
	return Math.max(
		1,
		Math.ceil(base * riskPriceFactor(threat) * reputationPriceFactor(reputation))
	);
}

/**
 * Схроны глубины: чем опаснее регион, тем больше шанс найти запас лома.
 * Числа держим рядом с экономикой, чтобы награда за глубину не разошлась
 * с ценами ремонта и скупки.
 */
export const CACHE_RULES = {
	/** С какого danger схроны вообще появляются. */
	minDanger: 0.5,
	/** Шанс схрона на чанк = danger × это число. */
	chancePerDanger: 0.06,
	/** Базовый и максимальный лом в схроне. */
	baseScrap: 8,
	scrapPerDanger: 24,
	/** Ниже этого схрон не опускается. */
	minScrap: 10,
} as const;

/**
 * Шанс схрона на чанк в регионе заданной глубины.
 * @param danger - Глубина региона 0..1
 */
export function cacheChance(danger: number): number {
	const safe = Number.isFinite(danger) ? Math.max(0, Math.min(1, danger)) : 0;
	return safe < CACHE_RULES.minDanger
		? 0
		: safe * CACHE_RULES.chancePerDanger;
}

/**
 * Сколько лома лежит в схроне глубины.
 * @param danger - Глубина региона 0..1
 */
export function cacheScrap(danger: number): number {
	const safe = Number.isFinite(danger) ? Math.max(0, Math.min(1, danger)) : 0;
	return Math.max(
		CACHE_RULES.minScrap,
		Math.round(CACHE_RULES.baseScrap + safe * CACHE_RULES.scrapPerDanger)
	);
}

/**
 * Сколько дополнительных мест городской торговец выставляет по репутации:
 * каждые 20 очков — ещё одно, максимум два. Руинные торговцы живут по
 * старым правилам и дополнительных мест не получают.
 * @param reputation - Накопленная репутация города
 * @returns 0..2 дополнительных места
 */
export function traderBonusSlots(reputation: number): number {
	const safe = Number.isFinite(reputation) ? Math.max(0, reputation) : 0;
	return Math.min(
		SCRAP_RULES.maxReputationSlots,
		Math.floor(safe / SCRAP_RULES.reputationSlotStep)
	);
}
