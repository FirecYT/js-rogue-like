import { describe, expect, it } from 'vitest';
import {
	MARKET_RULES,
	marketSignals,
	type MarketState,
} from '../src/content/market';
import { WorldStateService } from '../src/services/WorldStateService';

/** Базовое состояние: тихий забег без заслуг. */
function state(overrides: Partial<MarketState> = {}): MarketState {
	return {
		bosses: 0,
		contract: 'available',
		...overrides,
	};
}

/**
 * Городской прилавок: заказы появляются по событиям забега, а не по уровню
 * игрока, и не повторяются после выдачи.
 */
describe('Заказы города', () => {
	it('на спокойном забеге витрина не меняется', () => {
		expect(marketSignals(state())).toEqual([]);
	});

	it('сданный контракт приносит ствол от брокера', () => {
		const signals = marketSignals(state({ contract: 'completed' }));
		expect(signals).toEqual([
			{
				id: 'contract',
				label: 'брокер подогнал ствол',
				itemId: 'railgun',
			},
		]);
	});

	it('два босса делают трофеи ходовым товаром', () => {
		expect(marketSignals(state({ bosses: 1 }))).toEqual([]);
		expect(
			marketSignals(state({ bosses: MARKET_RULES.bossCount })).map(
				(signal) => signal.id
			)
		).toEqual(['bosses']);
	});

	it('держит не больше двух заказов в фиксированном порядке', () => {
		const signals = marketSignals(
			state({
				contract: 'completed',
				bosses: 4,
			})
		);
		expect(signals.map((signal) => signal.id)).toEqual([
			'contract',
			'bosses',
		]);
		expect(signals).toHaveLength(MARKET_RULES.maxSignals);
	});
});

/** Выданные заказы должны переживать выгрузку чанка и загрузку сейва. */
describe('WorldStateService: заказы города', () => {
	it('помнит выданные заказы по ключу торговца', () => {
		const world = new WorldStateService();
		const key = 'trader:10:20';
		expect(world.countMarketOrders(key)).toBe(0);
		expect(world.hasMarketOrder(key, 'contract')).toBe(false);

		world.markMarketOrder(key, 'contract');
		world.markMarketOrder(key, 'contract');
		world.markMarketOrder(key, 'bosses');

		expect(world.countMarketOrders(key)).toBe(2);
		expect(world.hasMarketOrder(key, 'contract')).toBe(true);
		expect(world.snapshot().marketOrders?.[key]).toEqual([
			'contract',
			'bosses',
		]);
	});

	it('отбрасывает неизвестные заказы из старого снимка', () => {
		const restored = new WorldStateService();
		const snapshot = new WorldStateService().snapshot();
		snapshot.marketOrders = {
			'trader:1:2': ['contract', 'threat', 'bosses'],
			'trader:3:4': ['threat'],
		} as unknown as typeof snapshot.marketOrders;
		restored.restore(snapshot);

		expect(restored.snapshot().marketOrders?.['trader:1:2']).toEqual([
			'contract',
			'bosses',
		]);
		expect(restored.snapshot().marketOrders?.['trader:3:4']).toBeUndefined();
	});

	it('восстанавливает заказы из снимка', () => {
		const source = new WorldStateService();
		source.markMarketOrder('trader:1:2', 'bosses');

		const restored = new WorldStateService();
		restored.restore(source.snapshot());

		expect(restored.countMarketOrders('trader:1:2')).toBe(1);
		expect(restored.hasMarketOrder('trader:1:2', 'bosses')).toBe(true);
		expect(restored.countMarketOrders('trader:9:9')).toBe(0);
	});
});
