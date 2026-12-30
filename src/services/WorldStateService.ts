/**
 * Дельты состояния мира относительно детерминированной генерации по seed.
 *
 * Мир воссоздаётся из seed, поэтому сохранять нужно только то, что игрок
 * изменил: использованные алтари, подобранные тайники и прилавки торговцев.
 * Сервис — единственный владелец этих дельт; системы читают и пишут через него.
 */
import {
	CONTRACT_STAGES,
	type ContractStage,
} from '../content/contracts';
import {
	isMarketSignalId,
	type MarketSignalId,
} from '../content/market';
import {
	TOTAL_FRAGMENTS,
	getMemoryFragment,
} from '../content/fragments';

export interface WorldStateSnapshot {
	/** id регионов, в которых алтарь уже пробуждён. */
	altars: string[];
	/** Ключи подобранных тайников вида `chunkX:chunkY:loot`. */
	looted: string[];
	/** Прилавки торговцев по стабильному ключу: id предметов или null. */
	traders: Record<string, (string | null)[]>;
	/** Выданные городом заказы по ключу торговца: id сигналов рынка. */
	marketOrders?: Record<string, MarketSignalId[]>;
	/** Изменённые тайлы (сломанные стены): `tileX:tileY` → id тайла. */
	tiles?: Record<string, number>;
	/** Питание бункера: false — канал `bunker_power` погашен. */
	bunkerPowered?: boolean;
	/** Остаток тревоги бункера (`bunker_alarm`), тики. */
	bunkerAlarmTicks?: number;
	/** Этап городского контракта на чёрный ящик. */
	contract?: ContractStage;
	/** id собранных фрагментов памяти. */
	fragments?: string[];
	/** Состояние дверей по стабильному ключу: true — открыта. */
	doors?: Record<string, boolean>;
	/** Состояние переключателей по стабильному ключу: true — включён. */
	switches?: Record<string, boolean>;
	/** id прочитанных записок. */
	readNotes?: string[];
}

/** Пустой снимок мира (новый забег). */
export function emptyWorldState(): WorldStateSnapshot {
	return {
		altars: [],
		looted: [],
		traders: {},
		marketOrders: {},
		tiles: {},
		bunkerPowered: true,
		bunkerAlarmTicks: 0,
		contract: 'available',
		fragments: [],
		doors: {},
		switches: {},
		readNotes: [],
	};
}

/**
 * Хранилище дельт мира: алтари, лут, прилавки.
 * Не знает о сущностях и предметах — работает с id и ключами.
 */
export class WorldStateService {
	private readonly usedAltars = new Set<string>();
	private readonly looted = new Set<string>();
	private readonly traderOffers = new Map<string, (string | null)[]>();
	private readonly marketOrders = new Map<string, MarketSignalId[]>();
	private readonly tileDeltas = new Map<string, number>();
	private bunkerPowered = true;
	private bunkerAlarmTicks = 0;
	private contract: ContractStage = 'available';
	private readonly fragments = new Set<string>();
	private readonly doorStates = new Map<string, boolean>();
	private readonly switchStates = new Map<string, boolean>();
	private readonly readNotes = new Set<string>();

	/**
	 * Восстанавливает состояние из сохранения. Вызывается до генерации чанков,
	 * чтобы системы фич сразу видели дельты.
	 * @param snapshot - Снимок мира из сейва
	 */
	restore(snapshot: WorldStateSnapshot): void {
		this.usedAltars.clear();
		this.looted.clear();
		this.traderOffers.clear();
		this.marketOrders.clear();
		this.tileDeltas.clear();
		this.fragments.clear();
		this.doorStates.clear();
		this.switchStates.clear();
		this.readNotes.clear();
		this.bunkerPowered = snapshot.bunkerPowered !== false;
		this.bunkerAlarmTicks = normalizeTicks(snapshot.bunkerAlarmTicks);
		this.contract = CONTRACT_STAGES.includes(snapshot.contract as ContractStage)
			? (snapshot.contract as ContractStage)
			: 'available';
		for (const id of snapshot.altars) this.usedAltars.add(id);
		for (const key of snapshot.looted) this.looted.add(key);
		for (const id of snapshot.fragments ?? []) {
			if (getMemoryFragment(id)) this.fragments.add(id);
		}
		for (const [key, offers] of Object.entries(snapshot.traders)) {
			this.traderOffers.set(key, [...offers]);
		}
		for (const [key, orders] of Object.entries(
			snapshot.marketOrders ?? {}
		)) {
			const known = orders.filter(isMarketSignalId);
			if (known.length > 0) this.marketOrders.set(key, [...new Set(known)]);
		}
		for (const [key, tile] of Object.entries(snapshot.tiles ?? {})) {
			if (Number.isFinite(tile)) this.tileDeltas.set(key, tile);
		}
		for (const [key, open] of Object.entries(snapshot.doors ?? {})) {
			if (typeof open === 'boolean') this.doorStates.set(key, open);
		}
		for (const [key, on] of Object.entries(snapshot.switches ?? {})) {
			if (typeof on === 'boolean') this.switchStates.set(key, on);
		}
		for (const id of snapshot.readNotes ?? []) {
			if (typeof id === 'string' && id.length > 0) this.readNotes.add(id);
		}
	}

	/**
	 * Собирает текущие дельты для сохранения.
	 * @returns Снимок мира
	 */
	snapshot(): WorldStateSnapshot {
		return {
			altars: [...this.usedAltars],
			looted: [...this.looted],
			traders: Object.fromEntries(
				[...this.traderOffers].map(([key, offers]) => [key, [...offers]])
			),
			marketOrders: Object.fromEntries(
				[...this.marketOrders].map(([key, orders]) => [key, [...orders]])
			),
			tiles: Object.fromEntries(this.tileDeltas),
			bunkerPowered: this.bunkerPowered,
			bunkerAlarmTicks: this.bunkerAlarmTicks,
			contract: this.contract,
			fragments: [...this.fragments],
			doors: Object.fromEntries(this.doorStates),
			switches: Object.fromEntries(this.switchStates),
			readNotes: [...this.readNotes],
		};
	}

	/** @param regionId - id региона с алтарём */
	markAltarUsed(regionId: string): void {
		this.usedAltars.add(regionId);
	}

	/** @param regionId - id региона с алтарём */
	isAltarUsed(regionId: string): boolean {
		return this.usedAltars.has(regionId);
	}

	/** @param key - Ключ тайника `chunkX:chunkY:loot` */
	markLooted(key: string): void {
		this.looted.add(key);
	}

	/** @param key - Ключ тайника `chunkX:chunkY:loot` */
	isLooted(key: string): boolean {
		return this.looted.has(key);
	}

	/**
	 * Запоминает прилавок торговца (или обновляет его).
	 * @param key - Стабильный ключ торговца
	 * @param offers - id предметов прилавка
	 */
	setTraderOffers(key: string, offers: (string | null)[]): void {
		this.traderOffers.set(key, [...offers]);
	}

	/**
	 * Возвращает сохранённый прилавок торговца.
	 * @param key - Стабильный ключ торговца
	 */
	getTraderOffers(key: string): (string | null)[] | undefined {
		return this.traderOffers.get(key);
	}

	/**
	 * Отмечает, что городской заказ уже выдан на прилавок. Повторно тот же
	 * заказ не появляется, даже если игрок обменял его.
	 * @param key - Стабильный ключ торговца
	 * @param signalId - id сигнала рынка (`MarketSignal.id`)
	 */
	markMarketOrder(key: string, signalId: MarketSignalId): void {
		const orders = this.marketOrders.get(key);
		if (!orders) {
			this.marketOrders.set(key, [signalId]);
			return;
		}
		if (!orders.includes(signalId)) orders.push(signalId);
	}

	/** @param key - Стабильный ключ торговца @param signalId - id сигнала рынка */
	hasMarketOrder(key: string, signalId: MarketSignalId): boolean {
		return this.marketOrders.get(key)?.includes(signalId) ?? false;
	}

	/** Сколько городских заказов уже заняло места на прилавке. */
	countMarketOrders(key: string): number {
		return this.marketOrders.get(key)?.length ?? 0;
	}

	/**
	 * Запоминает изменение тайла (сломанная стена). Пол на месте стены —
	 * это дельта мира, которую нельзя восстановить из seed.
	 * @param tileX - Глобальная тайловая координата X
	 * @param tileY - Глобальная тайловая координата Y
	 * @param tile - Новый id тайла
	 */
	setTile(tileX: number, tileY: number, tile: number): void {
		this.tileDeltas.set(`${tileX}:${tileY}`, tile);
	}

	/**
	 * Применяет сохранённые изменения тайлов к загруженным чанкам.
	 * Вызывается на каждую загрузку чанка: незагруженные тайлы модуль
	 * игнорирует, а при повторной загрузке дельта применится снова.
	 * @param apply - Функция установки тайла
	 */
	applyTiles(apply: (tileX: number, tileY: number, tile: number) => void): void {
		for (const [key, tile] of this.tileDeltas) {
			const [x, y] = key.split(':').map(Number);
			if (Number.isFinite(x) && Number.isFinite(y)) apply(x, y, tile);
		}
	}

	/** Есть ли питание в бункере. */
	isBunkerPowered(): boolean {
		return this.bunkerPowered;
	}

	/** Запоминает состояние питания бункера. */
	setBunkerPowered(powered: boolean): void {
		this.bunkerPowered = powered;
	}

	/** Остаток тревоги бункера в тиках. */
	getBunkerAlarmTicks(): number {
		return this.bunkerAlarmTicks;
	}

	/**
	 * Запоминает остаток тревоги бункера.
	 * @param ticks - Остаток в тиках (неотрицательное целое)
	 */
	setBunkerAlarmTicks(ticks: number): void {
		this.bunkerAlarmTicks = normalizeTicks(ticks);
	}

	/** Текущий этап контракта на чёрный ящик. */
	getContractStage(): ContractStage {
		return this.contract;
	}

	/**
	 * Берёт контракт у городского брокера.
	 * @returns true, если контракт был доступен и теперь взят
	 */
	acceptContract(): boolean {
		if (this.contract !== 'available') return false;
		this.contract = 'accepted';
		return true;
	}

	/**
	 * Игрок вынес чёрный ящик из бункера.
	 * @returns true, если контракт был взят и ящик ещё не забран
	 */
	takeBlackBox(): boolean {
		if (this.contract !== 'accepted') return false;
		this.contract = 'box_taken';
		return true;
	}

	/**
	 * Сдаёт чёрный ящик брокеру.
	 * @returns true, если контракт закрыт именно этим вызовом
	 */
	completeContract(): boolean {
		if (this.contract !== 'box_taken') return false;
		this.contract = 'completed';
		return true;
	}

	/** Сброс контракта (новый забег пересоздаёт сервис, метод — для тестов). */
	resetContract(): void {
		this.contract = 'available';
	}

	/**
	 * Забирает фрагмент памяти у босса.
	 * @param id - id фрагмента
	 * @returns true, если фрагмент новый и теперь собран
	 */
	collectFragment(id: string): boolean {
		if (!getMemoryFragment(id) || this.fragments.has(id)) return false;
		this.fragments.add(id);
		return true;
	}

	/** @param id - id фрагмента */
	hasFragment(id: string): boolean {
		return this.fragments.has(id);
	}

	/** Сколько фрагментов уже собрано. */
	fragmentCount(): number {
		return this.fragments.size;
	}

	/** Собранные фрагменты (снимок для HUD и отладки). */
	getFragments(): string[] {
		return [...this.fragments];
	}

	/** Все фрагменты на месте — Источник готов открыться. */
	isSourceReady(): boolean {
		return this.fragments.size >= TOTAL_FRAGMENTS;
	}

	/**
	 * Состояние двери по ключу.
	 * @param key - Стабильный ключ двери
	 * @returns true — открыта, false — закрыта, undefined — не записано
	 */
	getDoorOpen(key: string): boolean | undefined {
		return this.doorStates.get(key);
	}

	/**
	 * Запоминает состояние двери.
	 * @param key - Стабильный ключ двери
	 * @param open - true — открыта, false — закрыта
	 */
	setDoorOpen(key: string, open: boolean): void {
		this.doorStates.set(key, open);
	}

	/**
	 * Состояние переключателя по ключу.
	 * @param key - Стабильный ключ переключателя
	 * @returns true — включён, false — выключен, undefined — не записано
	 */
	getSwitchState(key: string): boolean | undefined {
		return this.switchStates.get(key);
	}

	/**
	 * Запоминает состояние переключателя.
	 * @param key - Стабильный ключ переключателя
	 * @param on - true — включён, false — выключен
	 */
	setSwitchState(key: string, on: boolean): void {
		this.switchStates.set(key, on);
	}

	/**
	 * Отмечает записку прочитанной.
	 * @param id - id записки
	 */
	markNoteRead(id: string): void {
		this.readNotes.add(id);
	}

	/** @param id - id записки */
	isNoteRead(id: string): boolean {
		return this.readNotes.has(id);
	}
}

/** Нормализует остаток тревоги: конечное неотрицательное целое. */
function normalizeTicks(value: unknown): number {
	if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
		return 0;
	}
	return Math.floor(value);
}
