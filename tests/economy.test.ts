import { describe, expect, it } from 'vitest';
import Entity from '../src/entities/Entity';
import { EconomyService } from '../src/services/EconomyService';
import { killScrap, killData, cacheChance, cacheScrap, traderBonusSlots, DATA_RULES, riskPriceFactor, cityBarterFee } from '../src/content/economy';
import { Trader } from '../src/entities/Trader';
import { ScrapCache } from '../src/entities/ScrapCache';
import type { Item } from '../src/items/Item';
import { PistolWeapon } from '../src/items/weapons/PistolWeapon';
import { DamagePlusModifier } from '../src/items/modifiers/catalog';
import { HealChip } from '../src/items/chips/HealChip';

/** Тело-заглушка без рендера: только HP и инвентарь. */
class TestBody extends Entity {
	constructor(hp = 100) {
		super(0, 0, hp);
		this.team = 'player';
	}
	render(): void {}
}

/**
 * Экономика города: лом за убийства, ремонт тела, укрепление корпуса
 * и скупка добычи.
 */
describe('Экономика лома', () => {
	it('платит за убийство по опыту и больше за боссов', () => {
		expect(killScrap(undefined)).toBe(0);
		expect(killScrap({ experience: 4 })).toBe(1);
		expect(killScrap({ experience: 65 })).toBe(16);
		expect(killScrap({ experience: 140, journal: 'boss' })).toBe(140);
	});

	it('начисляет и списывает лом без ухода в минус', () => {
		const economy = new EconomyService();
		expect(economy.getScrap()).toBe(0);

		economy.addScrap(10);
		expect(economy.spendScrap(4)).toBe(true);
		expect(economy.getScrap()).toBe(6);

		expect(economy.spendScrap(7)).toBe(false);
		expect(economy.getScrap()).toBe(6);
	});

	it('ремонт берёт лом за недостающие HP', () => {
		const economy = new EconomyService(10);
		const body = new TestBody(100);
		body.takeDamage(60, { kind: 'projectile' });

		expect(economy.repairCost(60)).toBe(2);
		expect(economy.repair(body)).toBe(2);
		expect(body.getHP()).toBe(100);
		expect(economy.getScrap()).toBe(8);

		// Корпус цел — повторный ремонт бесплатен и ничего не делает.
		expect(economy.repair(body)).toBe(0);
	});

	it('ремонт не проходит без лома и не поднимает мёртвых', () => {
		const economy = new EconomyService(1);
		const body = new TestBody(100);
		body.takeDamage(90, { kind: 'projectile' });

		expect(economy.repair(body)).toBe(0);
		expect(body.getHP()).toBe(10);

		const corpse = new TestBody(100);
		corpse.takeDamage(100, { kind: 'projectile' });
		economy.addScrap(100);
		expect(economy.repair(corpse)).toBe(0);
		expect(corpse.isDead()).toBe(true);
	});

	it('укрепление добавляет max HP и дорожает с каждым разом', () => {
		const economy = new EconomyService(100);
		const body = new TestBody(100);

		expect(economy.reinforceGain(body)).toBe(10);
		expect(economy.reinforceCost()).toBe(25);
		expect(economy.reinforce(body)).toBe(25);
		expect(body.maxHP).toBe(110);
		expect(body.getHP()).toBe(110);
		expect(economy.getUpgrades()).toBe(1);
		expect(economy.reinforceCost()).toBe(40);
	});

	it('скупщик платит за вещи и не оставляет без оружия', () => {
		const economy = new EconomyService();
		const body = new TestBody();
		body.inventory.setWeapon(new PistolWeapon());
		body.inventory.addChip(new HealChip());
		body.inventory.installModifier(new DamagePlusModifier(), 0);

		const modifierSale = economy.sellFromInventory(body, {
			type: 'modifier',
			index: 0,
		});
		expect(modifierSale?.value).toBe(6);
		expect(body.inventory.weapon?.modifierSlots[0]).toBeNull();

		const chipSale = economy.sellFromInventory(body, {
			type: 'chip',
			index: 0,
		});
		expect(chipSale?.value).toBe(10);
		expect(body.inventory.chips[0]).toBeNull();

		const weaponSale = economy.sellFromInventory(body, {
			type: 'weapon',
			index: 0,
		});
		expect(weaponSale?.value).toBe(12);
		expect(body.inventory.weapon?.id).toBe('pistol');
		expect(economy.getScrap()).toBe(28);
	});

	it('репутация даёт скидку и упирается в предел', () => {
		const economy = new EconomyService(100, 0, 20);
		expect(economy.getReputation()).toBe(20);
		expect(economy.getDiscount()).toBeCloseTo(0.2);

		// 500 HP × 0.02 = 10 лома, минус 20% → 8.
		expect(economy.repairCost(500)).toBe(8);
		// 25 × 0.8 = 20.
		expect(economy.reinforceCost()).toBe(20);

		expect(economy.addReputation(100)).toBe(30);
		expect(economy.getReputation()).toBe(50);
		expect(economy.getDiscount()).toBeCloseTo(0.25);

		// Выше предела репутация не растёт.
		expect(economy.addReputation(10)).toBe(0);
		expect(economy.getDiscount()).toBeCloseTo(0.25);
	});

	it('репутация расширяет прилавок городского торговца', () => {
		expect(traderBonusSlots(0)).toBe(0);
		expect(traderBonusSlots(19)).toBe(0);
		expect(traderBonusSlots(20)).toBe(1);
		expect(traderBonusSlots(39)).toBe(1);
		expect(traderBonusSlots(40)).toBe(2);
		expect(traderBonusSlots(500)).toBe(2);
		expect(traderBonusSlots(Number.NaN)).toBe(0);

		expect(new EconomyService(0, 0, 40).getTraderBonusSlots()).toBe(2);

		const item = (id: string): Item => ({ id, name: id, type: 'modifier' });
		const trader = new Trader(0, 0, [item('a'), item('b'), item('c')]);
		trader.restock = (index) => item(`extra-${index}`);
		expect(trader.ensureOffers(3)).toBe(false);
		expect(trader.ensureOffers(5)).toBe(true);
		expect(trader.offers.map((offer) => offer?.id)).toEqual([
			'a',
			'b',
			'c',
			'extra-3',
			'extra-4',
		]);
		// Повторный вызов не добавляет лишних мест.
		expect(trader.ensureOffers(5)).toBe(false);
	});

	it('схрон глубины растёт с опасностью региона', () => {
		// Мягкие регионы схронов не получают вовсе.
		expect(cacheChance(0)).toBe(0);
		expect(cacheChance(0.35)).toBe(0);
		expect(cacheChance(0.5)).toBeCloseTo(0.03);
		expect(cacheChance(1)).toBeCloseTo(0.06);
		// Битые значения не ломают раскладку.
		expect(cacheChance(Number.NaN)).toBe(0);
		expect(cacheChance(5)).toBeCloseTo(0.06);

		expect(cacheScrap(0.5)).toBe(20);
		expect(cacheScrap(0.75)).toBe(26);
		expect(cacheScrap(1)).toBe(32);
		expect(cacheScrap(Number.NaN)).toBe(10);

		const cache = new ScrapCache(0, 0, 26);
		expect(cache.interactLabel).toBe('Вскрыть схрон (+26 лома)');
		let looted = 0;
		cache.onLoot = (opened) => {
			looted = opened.amount;
		};
		cache.interact(new TestBody());
		expect(looted).toBe(26);
	});

	it('данные капают с цифровых тел и тратятся на тишину', () => {
		expect(killData(undefined)).toBe(0);
		expect(killData({ dataYield: 4 })).toBe(4);
		expect(killData({ dataYield: -2 })).toBe(0);
		expect(killData({ dataYield: Number.NaN })).toBe(0);

		const economy = new EconomyService(0, 0, 0, 16, 0);
		expect(economy.getData()).toBe(16);
		expect(economy.spendData(6)).toBe(true);
		expect(economy.getData()).toBe(10);
		expect(economy.spendData(11)).toBe(false);
		expect(economy.getData()).toBe(10);

		expect(economy.calmCost()).toBe(DATA_RULES.calmCost);
		expect(economy.getThreatRelief()).toBe(0);
		expect(economy.buyCalm()).toBe(true);
		expect(economy.getData()).toBe(10 - DATA_RULES.calmCost);
		expect(economy.getCalm()).toBe(1);
		expect(economy.getThreatRelief()).toBe(1);

		// Три покупки — предел, дальше брокер не помогает.
		const rich = new EconomyService(0, 0, 0, 100, 0);
		expect(rich.buyCalm()).toBe(true);
		expect(rich.buyCalm()).toBe(true);
		expect(rich.buyCalm()).toBe(true);
		expect(rich.buyCalm()).toBe(false);
		expect(rich.getCalm()).toBe(DATA_RULES.maxCalm);

		// Без данных покупка не проходит.
		expect(new EconomyService(0, 0, 0, 1, 0).buyCalm()).toBe(false);
	});

	it('угроза поднимает цены города, но упирается в предел', () => {
		expect(riskPriceFactor(0)).toBe(1);
		expect(riskPriceFactor(4)).toBeCloseTo(1.1);
		expect(riskPriceFactor(8)).toBeCloseTo(1.2);
		expect(riskPriceFactor(12)).toBeCloseTo(1.3);
		expect(riskPriceFactor(99)).toBeCloseTo(1.3);
		// Битые и отрицательные значения не ломают витрину.
		expect(riskPriceFactor(Number.NaN)).toBe(1);
		expect(riskPriceFactor(-4)).toBe(1);

		const pistol: Item = { id: 'pistol', name: 'Пистолет', type: 'weapon' };
		const railgun: Item = { id: 'railgun', name: 'Рельса', type: 'weapon' };
		const chip: Item = { id: 'chip', name: 'Чип', type: 'chip' };
		const modifier: Item = { id: 'mod', name: 'Мод', type: 'modifier' };

		// Спокойный город: базовая пошлина.
		expect(cityBarterFee(pistol, 0, 0)).toBe(16);
		// Осада: +30%, но не больше.
		expect(cityBarterFee(pistol, 0, 12)).toBe(21);
		expect(cityBarterFee(pistol, 0, 99)).toBe(21);
		expect(cityBarterFee(railgun, 0, 12)).toBe(29);
		expect(cityBarterFee(chip, 0, 12)).toBe(16);
		expect(cityBarterFee(modifier, 0, 12)).toBe(10);
		// Репутация смягчает военный сбор.
		expect(cityBarterFee(pistol, 20, 12)).toBe(17);

		// Ремонт и укрепление считают сбор так же, как пошлину.
		const economy = new EconomyService(100, 0, 20);
		expect(economy.getThreatSurcharge(12)).toBeCloseTo(0.3);
		expect(economy.barterFee(pistol, 12)).toBe(17);
		expect(economy.repairCost(500, 12)).toBe(11);
		expect(economy.reinforceCost(12)).toBe(26);

		const body = new TestBody(600);
		body.takeDamage(500, { kind: 'projectile' });
		expect(economy.repair(body, 12)).toBe(11);
		expect(body.getHP()).toBe(600);

		const calm = new EconomyService(100);
		expect(calm.repairCost(500)).toBe(10);
		expect(calm.reinforceCost(12)).toBe(33);
	});

	it('снимок экономики переживает сохранение и загрузку', () => {
		const economy = new EconomyService(37, 2, 12, 21, 2);
		const restored = new EconomyService();
		restored.restore(economy.snapshot());

		expect(restored.getScrap()).toBe(37);
		expect(restored.getUpgrades()).toBe(2);
		expect(restored.getReputation()).toBe(12);
		expect(restored.getData()).toBe(21);
		expect(restored.getCalm()).toBe(2);
		expect(restored.getThreatRelief()).toBe(2);
		expect(restored.reinforceCost()).toBe(48);

		// Битые данные не должны давать отрицательный баланс.
		restored.restore({
			scrap: -5,
			upgrades: Number.NaN,
			reputation: -1,
			data: -4,
			calm: Number.NaN,
		});
		expect(restored.getScrap()).toBe(0);
		expect(restored.getUpgrades()).toBe(0);
		expect(restored.getReputation()).toBe(0);
		expect(restored.getData()).toBe(0);
		expect(restored.getCalm()).toBe(0);

		// Тишина выше предела тоже клампится при загрузке.
		restored.restore({ calm: 99 });
		expect(restored.getCalm()).toBe(DATA_RULES.maxCalm);
	});
});
