import type Entity from '../../entities/Entity';
import type { Trader } from '../../entities/Trader';
import type { ContractBroker } from '../../entities/ContractBroker';
import type { Mechanic } from '../../entities/Mechanic';
import type { Salvager } from '../../entities/Salvager';
import type { Source } from '../../entities/Source';
import type { ScrapCache } from '../../entities/ScrapCache';
import type { Note } from '../../entities/Note';
import type { RunGoal } from '../../content/goals';
import type { ContractStage } from '../../content/contracts';
import { BLACK_BOX_CONTRACT } from '../../content/contracts';
import { marketSignals } from '../../content/market';
import { ITEM_DEFINITIONS } from '../../content/items/definitions';
import FloatingText from '../../components/FloatingText';
import { presentNoteWindow } from '../../ui/windows/NoteWindow';
import { TradeWindow } from '../../ui/windows/TradeWindow';
import { ContractWindow } from '../../ui/windows/ContractWindow';
import { RepairWindow } from '../../ui/windows/RepairWindow';
import { SalvageWindow } from '../../ui/windows/SalvageWindow';
import { MECHANIC_JOURNAL, SALVAGER_JOURNAL } from '../../services/JournalService';
import { eventBus } from '../../events/EventBus';
import type { RegionFeatureDeps } from './types';

/** Зависимости интерактивных обработчиков фич. */
export interface RegionInteractionDeps extends RegionFeatureDeps {
	goal: RunGoal;
	contractAction: (
		stage: ContractStage,
		actor: Entity
	) => (() => void) | null;
}

/**
 * Интерактивные окна и награды фич регионов: записки, бартер, контракт,
 * ремонт, скупка, Источник и схроны. Вынесены из координатора, чтобы он
 * занимался только обустройством чанков и меткой региона.
 */
export class RegionFeatureInteractions {
	constructor(private readonly deps: RegionInteractionDeps) {}

	/** Открывает окно записки/терминала в существующем ScreenManager. */
	openNote(note: Note): void {
		if (!note.hasText()) return;
		presentNoteWindow(
			this.deps.screenManager,
			{ title: note.noteTitle, text: note.text },
			this.deps.engine.canvas.width,
			this.deps.engine.canvas.height
		);
	}

	/**
	 * Открывает окно бартера торговца.
	 * @param trader - Торговец
	 * @param actor - Покупатель
	 */
	openTrade(trader: Trader, actor: Entity): void {
		this.deps.journal?.unlock('n:trader');
		// Город помнит заслуги: с ростом репутации прилавок расширяется,
		// даже если торговец был обойдён раньше. Руины живут по старым правилам.
		const region = this.deps.regionMap.regionAtWorld(trader.x, trader.y);
		trader.isCity = region.traderIsCity === true;
		trader.bonusSlots = trader.isCity
			? this.deps.economy.getTraderBonusSlots()
			: 0;
		// Городские заказы: прилавок отвечает на контракт и боссов.
		// В руинах слухи не ходят — там только случайный лут.
		const market =
			trader.isCity && this.deps.getMarketState
				? this.deps.getMarketState()
				: null;
		const signals = market ? marketSignals(market) : [];
		trader.marketNote = signals.length
			? signals.map((signal) => signal.label).join('; ')
			: null;
		// Сначала добираем места по репутации, потом докладываем заказы:
		// прилавок только растёт, а выданный заказ живёт на нём как обычный
		// товар и повторно не появляется даже после бартера.
		const worldState = this.deps.worldState;
		const marketCount = trader.worldKey
			? (worldState?.countMarketOrders(trader.worldKey) ?? 0)
			: 0;
		trader.ensureOffers(3 + trader.bonusSlots + marketCount);
		if (trader.isCity && trader.worldKey && worldState) {
			for (const signal of signals) {
				if (worldState.hasMarketOrder(trader.worldKey, signal.id)) {
					continue;
				}
				const def = ITEM_DEFINITIONS[signal.itemId];
				if (!def) continue;
				trader.offers.push(def.factory());
				worldState.markMarketOrder(trader.worldKey, signal.id);
			}
			// Прилавок фиксируем сразу: выданный заказ не должен потеряться,
			// если игрок закроет игру, не закрыв окно бартера.
			worldState.setTraderOffers(
				trader.worldKey,
				trader.offers.map((offer) => offer?.id ?? null)
			);
		}
		const win = new TradeWindow(
			trader,
			actor,
			this.deps.engine.canvas.width,
			this.deps.engine.canvas.height,
			this.deps.economy
		);
		win.setOnClose(() => {
			// Прилавок мог измениться бартером — фиксируем его для сейва.
			if (trader.worldKey) {
				this.deps.worldState?.setTraderOffers(
					trader.worldKey,
					trader.offers.map((offer) => offer?.id ?? null)
				);
			}
			this.deps.screenManager.closeWindow(win);
		});
		this.deps.screenManager.openWindow(win);
	}

	/**
	 * Открывает окно городского контракта. Доступное действие зависит от
	 * этапа: взять контракт, сдать ящик или просто закрыть.
	 * @param broker - Городской брокер
	 * @param actor - Управляемая сущность
	 */
	openContract(broker: ContractBroker, actor: Entity): void {
		void broker;
		this.deps.journal?.unlock(BLACK_BOX_CONTRACT.journal.id);
		const stage = this.deps.worldState?.getContractStage() ?? 'available';
		const action = this.deps.contractAction(stage, actor);
		const win = new ContractWindow(
			stage,
			this.deps.engine.canvas.width,
			this.deps.engine.canvas.height,
			action
		);
		win.setOnClose(() => this.deps.screenManager.closeWindow(win));
		this.deps.screenManager.openWindow(win);
	}

	/**
	 * Открывает окно ремонта тела у городского ремонтника.
	 * @param mechanic - Ремонтник
	 * @param actor - Управляемая сущность
	 */
	openRepair(mechanic: Mechanic, actor: Entity): void {
		void mechanic;
		this.deps.journal?.unlock(MECHANIC_JOURNAL.id);
		const win = new RepairWindow(
			actor,
			this.deps.economy,
			this.deps.engine.canvas.width,
			this.deps.engine.canvas.height
		);
		win.setOnClose(() => this.deps.screenManager.closeWindow(win));
		this.deps.screenManager.openWindow(win);
	}

	/**
	 * Открывает окно скупки добычи у городского скупщика.
	 * @param salvager - Скупщик
	 * @param actor - Управляемая сущность
	 */
	openSalvage(salvager: Salvager, actor: Entity): void {
		void salvager;
		this.deps.journal?.unlock(SALVAGER_JOURNAL.id);
		const win = new SalvageWindow(
			actor,
			this.deps.economy,
			this.deps.engine.canvas.width,
			this.deps.engine.canvas.height
		);
		win.setOnClose(() => this.deps.screenManager.closeWindow(win));
		this.deps.screenManager.openWindow(win);
	}

	/**
	 * Вскрывает схрон глубины: лом сразу на счёт города, ключ — в состоянии
	 * мира, чтобы схрон не вернулся после загрузки.
	 * @param cache - Схрон
	 * @param actor - Управляемая сущность
	 */
	lootCache(cache: ScrapCache, actor: Entity): void {
		this.deps.economy.addScrap(cache.amount);
		this.deps.floatingTextSystem.add(
			new FloatingText(
				actor.x,
				actor.y - 40,
				`Схрон: +${cache.amount} лома`,
				150
			)
		);
		if (cache.worldKey) this.deps.worldState?.markLooted(cache.worldKey);
		this.deps.entityWorld.remove(cache);
	}

	/**
	 * Взаимодействие с Источником: без всех фрагментов он только молчит,
	 * с полным набором — открывается и завершает забег победой.
	 * @param source - Источник в центре Пустоты
	 * @param actor - Управляемая сущность
	 */
	openSource(source: Source, actor: Entity): void {
		void source;
		const worldState = this.deps.worldState;
		if (!worldState) return;
		if (!this.deps.goal.isReady(worldState)) {
			this.deps.floatingTextSystem.add(
				new FloatingText(
					actor.x,
					actor.y - 40,
					this.deps.goal.waitingLabel(worldState),
					160
				)
			);
			return;
		}
		this.deps.floatingTextSystem.add(
			new FloatingText(
				actor.x,
				actor.y - 48,
				this.deps.goal.openedLabel,
				200
			)
		);
		eventBus.emit('runVictory', {});
	}
}
