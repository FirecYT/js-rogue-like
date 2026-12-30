import type { ContractStage } from './contracts';

/**
 * Городской прилавок реагирует на события забега: торговец слышал про
 * боссов и контракт и делает выводы. Это не награда за квест, а слух.
 */
export interface MarketState {
	/** Сколько боссов уже убито. */
	bosses: number;
	/** Этап городского контракта. */
	contract: ContractStage;
}

/** Id сигнала рынка, который может закрепиться за прилавком. */
export type MarketSignalId = 'contract' | 'bosses';

/** Все допустимые id сигналов (для валидации сейва). */
export const MARKET_SIGNAL_IDS: readonly MarketSignalId[] = [
	'contract',
	'bosses',
];

/**
 * Проверяет, что строка — известный id сигнала рынка.
 * @param value - Значение из сейва или заказа
 * @returns true, если сигнал известен
 */
export function isMarketSignalId(value: unknown): value is MarketSignalId {
	return (
		typeof value === 'string' &&
		(MARKET_SIGNAL_IDS as readonly string[]).includes(value)
	);
}

/** Один заказ города: повод и предмет на прилавке. */
export interface MarketSignal {
	/** Стабильный id сигнала (для тестов и отладки). */
	id: MarketSignalId;
	/** Что именно заметил город — подпись в окне торговли. */
	label: string;
	/** id предмета из `ITEM_DEFINITIONS`. */
	itemId: string;
}

/** Пороги и пределы реакции прилавка. */
export const MARKET_RULES = {
	/** После стольких боссов на прилавок попадает трофейный модификатор. */
	bossCount: 2,
	/** Сколько заказов одновременно влезает на прилавок. */
	maxSignals: 2,
};

/**
 * Что город выставит на прилавок при текущем состоянии мира.
 * Порядок фиксирован: сначала контракт, потом боссы, — чтобы прилавок
 * не зависел от порядка проверок в системе фич.
 * @param state - Состояние забега
 * @returns Список активных заказов (не больше `MARKET_RULES.maxSignals`)
 */
export function marketSignals(state: MarketState): MarketSignal[] {
	const signals: MarketSignal[] = [];
	if (state.contract === 'completed') {
		signals.push({
			id: 'contract',
			label: 'брокер подогнал ствол',
			itemId: 'railgun',
		});
	}
	if (state.bosses >= MARKET_RULES.bossCount) {
		signals.push({
			id: 'bosses',
			label: 'трофеи с боссов в цене',
			itemId: 'siphon',
		});
	}
	return signals.slice(0, MARKET_RULES.maxSignals);
}
