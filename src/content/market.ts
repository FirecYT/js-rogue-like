import type { ContractStage } from './contracts';

/**
 * Городской прилавок реагирует на события забега: чем громче игрок себя вёл,
 * тем охотнее город подкидывает на витрину нужное. Это не награда за квест, а
 * слух: торговец слышал про боссов, видел тревогу на стенах и делает выводы.
 */
export interface MarketState {
	/** Текущий шаг угрозы забега (0..12). */
	threat: number;
	/** Сколько боссов уже убито. */
	bosses: number;
	/** Этап городского контракта. */
	contract: ContractStage;
	/** Сколько фрагментов памяти собрано. */
	fragments: number;
}

/** Один заказ города: повод и предмет на прилавке. */
export interface MarketSignal {
	/** Стабильный id сигнала (для тестов и отладки). */
	id: string;
	/** Что именно заметил город — подпись в окне торговли. */
	label: string;
	/** id предмета из `ITEM_DEFINITIONS`. */
	itemId: string;
}

/** Пороги и пределы реакции прилавка. */
export const MARKET_RULES = {
	/** С этого шага угрозы город начинает готовиться к осаде. */
	threatStep: 6,
	/** После стольких боссов на прилавок попадает трофейный модификатор. */
	bossCount: 2,
	/** Сколько заказов одновременно влезает на прилавок. */
	maxSignals: 2,
};

/**
 * Что город выставит на прилавок при текущем состоянии мира.
 * Порядок фиксирован: сначала контракт, потом угроза, потом боссы, — чтобы
 * прилавок не зависел от порядка проверок в системе фич.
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
	if (state.threat >= MARKET_RULES.threatStep) {
		signals.push({
			id: 'threat',
			label: 'город готовится к осаде',
			itemId: 'fortify',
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
