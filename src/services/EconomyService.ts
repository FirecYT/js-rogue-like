import type Entity from '../entities/Entity';
import type { SlotRef } from '../components/Inventory';
import type { Item } from '../items/Item';
import { PistolWeapon } from '../items/weapons/PistolWeapon';
import {
	SCRAP_RULES,
	DATA_RULES,
	reputationPriceFactor,
	riskPriceFactor,
	cityBarterFee,
	salvageValue,
	traderBonusSlots,
} from '../content/economy';

/** Сохраняемая часть экономики забега. */
export interface EconomySnapshot {
	scrap: number;
	/** Сколько раз корпус уже укрепляли (влияет на цену). */
	upgrades: number;
	/** Репутация города: скидка на ремонт и укрепление. */
	reputation: number;
	/** Данные: второй ресурс, снятый с цифровых тел и терминалов. */
	data: number;
	/** Сколько раз брокер уже сбивал след (снижение угрозы). */
	calm: number;
}

/** Приводит значение к неотрицательному целому. */
function readAmount(value: unknown): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
	return Math.max(0, Math.floor(value));
}

/**
 * Экономика забега: лом и укрепления корпуса. Сервис не знает об окнах и
 * сущностях мира — только о числах, ценах и инвентаре управляемого тела.
 *
 * Лом переживает смену тела: это не карман, а счёт у города, поэтому
 * после перерождения ремонт и скупка остаются доступны.
 */
export class EconomyService {
	private scrapAmount: number;
	private upgradeCount: number;
	private reputationAmount: number;
	private dataAmount: number;
	private calmCount: number;

	/**
	 * @param scrap - Стартовый запас лома
	 * @param upgrades - Число уже купленных укреплений
	 * @param reputation - Накопленная репутация города
	 * @param data - Стартовый запас данных
	 * @param calm - Сколько раз брокер уже сбивал след
	 */
	constructor(
		scrap = 0,
		upgrades = 0,
		reputation = 0,
		data = 0,
		calm = 0
	) {
		this.scrapAmount = readAmount(scrap);
		this.upgradeCount = readAmount(upgrades);
		this.reputationAmount = Math.min(
			SCRAP_RULES.maxReputation,
			readAmount(reputation)
		);
		this.dataAmount = readAmount(data);
		this.calmCount = Math.min(DATA_RULES.maxCalm, readAmount(calm));
	}

	/** Текущий запас лома. */
	getScrap(): number {
		return this.scrapAmount;
	}

	/** Сколько укреплений корпуса уже куплено. */
	getUpgrades(): number {
		return this.upgradeCount;
	}

	/** Накопленная репутация города. */
	getReputation(): number {
		return this.reputationAmount;
	}

	/** Скидка города (0..0.25) для окон. */
	getDiscount(): number {
		return 1 - reputationPriceFactor(this.reputationAmount);
	}

	/**
	 * Военный сбор города за шаг угрозы (0..0.3) для подписей в окнах.
	 * @param threat - Текущий шаг угрозы
	 */
	getThreatSurcharge(threat: number): number {
		return riskPriceFactor(threat) - 1;
	}

	/**
	 * Пошлина города за бартер с учётом угрозы и репутации.
	 * @param item - Предмет с прилавка
	 * @param threat - Текущий шаг угрозы
	 */
	barterFee(item: Item, threat: number): number {
		return cityBarterFee(item, this.reputationAmount, threat);
	}

	/** Дополнительные места на прилавке городского торговца (0..2). */
	getTraderBonusSlots(): number {
		return traderBonusSlots(this.reputationAmount);
	}

	/** Текущий запас данных: чужая память и телеметрия. */
	getData(): number {
		return this.dataAmount;
	}

	/**
	 * Начисляет данные (цифровые тела, терминалы, боссы, чёрный ящик).
	 * @param amount - Сколько данных добавить
	 * @returns Фактически добавленное количество
	 */
	addData(amount: number): number {
		const added = readAmount(amount);
		this.dataAmount += added;
		return added;
	}

	/**
	 * Списывает данные, если их хватает.
	 * @param amount - Сколько данных нужно
	 * @returns true, если списание прошло
	 */
	spendData(amount: number): boolean {
		const cost = readAmount(amount);
		if (cost > this.dataAmount) return false;
		this.dataAmount -= cost;
		return true;
	}

	/** Сколько раз брокер уже сбивал след. */
	getCalm(): number {
		return this.calmCount;
	}

	/** Цена следующей «тишины» у брокера. */
	calmCost(): number {
		return DATA_RULES.calmCost;
	}

	/** Сколько шагов угрозы уже отменено покупками тишины. */
	getThreatRelief(): number {
		return this.calmCount;
	}

	/**
	 * Покупает «тишину»: брокер сбивает автоматику со следа и откатывает
	 * один шаг угрозы до конца забега. Больше трёх раз автоматику не
	 * обмануть, и каждая покупка стоит данных.
	 * @returns true, если покупка прошла
	 */
	buyCalm(): boolean {
		if (this.calmCount >= DATA_RULES.maxCalm) return false;
		if (!this.spendData(this.calmCost())) return false;
		this.calmCount++;
		return true;
	}

	/**
	 * Повышает репутацию города (контракты и боссы).
	 * @param amount - Сколько очков добавить
	 * @returns Фактически добавленные очки
	 */
	addReputation(amount: number): number {
		const before = this.reputationAmount;
		this.reputationAmount = Math.min(
			SCRAP_RULES.maxReputation,
			before + readAmount(amount)
		);
		return this.reputationAmount - before;
	}

	/**
	 * Начисляет лом (убийства, разбор вещей, награды).
	 * @param amount - Сколько лома добавить
	 * @returns Фактически добавленное количество
	 */
	addScrap(amount: number): number {
		const added = readAmount(amount);
		this.scrapAmount += added;
		return added;
	}

	/**
	 * Списывает лом, если его хватает.
	 * @param amount - Сколько лома нужно
	 * @returns true, если списание прошло
	 */
	spendScrap(amount: number): boolean {
		const cost = readAmount(amount);
		if (cost > this.scrapAmount) return false;
		this.scrapAmount -= cost;
		return true;
	}

	/**
	 * Цена ремонта недостающего здоровья с военным сбором за угрозу.
	 * @param missingHp - Сколько HP не хватает
	 * @param threat - Текущий шаг угрозы (0 — без сбора)
	 * @returns Цена в ломе (0, если ремонт не нужен)
	 */
	repairCost(missingHp: number, threat = 0): number {
		if (missingHp <= 0) return 0;
		return Math.max(
			SCRAP_RULES.minRepairCost,
			Math.ceil(
				missingHp *
					SCRAP_RULES.repairPerHp *
					riskPriceFactor(threat) *
					reputationPriceFactor(this.reputationAmount)
			)
		);
	}

	/**
	 * Полностью ремонтирует тело за лом.
	 * @param actor - Управляемое тело
	 * @param threat - Текущий шаг угрозы (влияет на цену)
	 * @returns Потраченный лом (0 — ремонт не понадобился или не хватило)
	 */
	repair(actor: Entity, threat = 0): number {
		if (actor.isDead()) return 0;
		const missing = actor.maxHP - actor.getHP();
		const cost = this.repairCost(missing, threat);
		if (cost <= 0 || !this.spendScrap(cost)) return 0;
		actor.heal(missing);
		return cost;
	}

	/** Сколько HP добавит следующее укрепление корпуса. */
	reinforceGain(actor: Entity): number {
		return Math.max(
			SCRAP_RULES.reinforceMinHp,
			Math.round(actor.maxHP * SCRAP_RULES.reinforceFraction)
		);
	}

	/**
	 * Цена следующего укрепления корпуса.
	 * @param threat - Текущий шаг угрозы (влияет на цену)
	 */
	reinforceCost(threat = 0): number {
		return Math.round(
			(SCRAP_RULES.reinforceBaseCost +
				SCRAP_RULES.reinforceStepCost * this.upgradeCount) *
				riskPriceFactor(threat) *
				reputationPriceFactor(this.reputationAmount)
		);
	}

	/**
	 * Укрепляет корпус: постоянный прирост максимального HP за лом.
	 * Цена растёт с каждым купленным укреплением.
	 * @param actor - Управляемое тело
	 * @param threat - Текущий шаг угрозы (влияет на цену)
	 * @returns Потраченный лом (0 — не хватило)
	 */
	reinforce(actor: Entity, threat = 0): number {
		if (actor.isDead()) return 0;
		const cost = this.reinforceCost(threat);
		if (!this.spendScrap(cost)) return 0;
		const gain = this.reinforceGain(actor);
		actor.maxHP += gain;
		actor.heal(gain);
		this.upgradeCount++;
		return cost;
	}

	/**
	 * Разбирает предмет из инвентаря и начисляет лом. Если продан последний
	 * ствол, скупщик оставляет табельный пистолет — без оружия игрок не
	 * должен оставаться в открытом мире.
	 * @param actor - Владелец инвентаря
	 * @param ref - Слот инвентаря
	 * @returns Проданный предмет и цена или null
	 */
	sellFromInventory(
		actor: Entity,
		ref: SlotRef
	): { item: Item; value: number } | null {
		const item = actor.inventory.getAt(ref);
		if (!item) return null;
		const value = salvageValue(item);
		if (value <= 0) return null;
		actor.inventory.removeAt(ref);
		this.addScrap(value);
		if (!actor.inventory.weapon) {
			actor.inventory.setWeapon(new PistolWeapon());
		}
		return { item, value };
	}

	/** Снимок для сейва. */
	snapshot(): EconomySnapshot {
		return {
			scrap: this.scrapAmount,
			upgrades: this.upgradeCount,
			reputation: this.reputationAmount,
			data: this.dataAmount,
			calm: this.calmCount,
		};
	}

	/**
	 * Восстанавливает экономику из сейва.
	 * @param snapshot - Снимок экономики
	 */
	restore(snapshot: Partial<EconomySnapshot> | undefined): void {
		this.scrapAmount = readAmount(snapshot?.scrap);
		this.upgradeCount = readAmount(snapshot?.upgrades);
		this.reputationAmount = Math.min(
			SCRAP_RULES.maxReputation,
			readAmount(snapshot?.reputation)
		);
		this.dataAmount = readAmount(snapshot?.data);
		this.calmCount = Math.min(
			DATA_RULES.maxCalm,
			readAmount(snapshot?.calm)
		);
	}
}
