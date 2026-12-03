/**
 * Дельты состояния мира относительно детерминированной генерации по seed.
 *
 * Мир воссоздаётся из seed, поэтому сохранять нужно только то, что игрок
 * изменил: использованные алтари, подобранные тайники и прилавки торговцев.
 * Сервис — единственный владелец этих дельт; системы читают и пишут через него.
 */
export interface WorldStateSnapshot {
	/** id регионов, в которых алтарь уже пробуждён. */
	altars: string[];
	/** Ключи подобранных тайников вида `chunkX:chunkY:loot`. */
	looted: string[];
	/** Прилавки торговцев по стабильному ключу: id предметов или null. */
	traders: Record<string, (string | null)[]>;
	/** Питание бункера: false — терминал уже выключен. */
	bunkerPowered?: boolean;
}

/** Пустой снимок мира (новый забег). */
export function emptyWorldState(): WorldStateSnapshot {
	return { altars: [], looted: [], traders: {}, bunkerPowered: true };
}

/**
 * Хранилище дельт мира: алтари, лут, прилавки.
 * Не знает о сущностях и предметах — работает с id и ключами.
 */
export class WorldStateService {
	private readonly usedAltars = new Set<string>();
	private readonly looted = new Set<string>();
	private readonly traderOffers = new Map<string, (string | null)[]>();
	private bunkerPowered = true;

	/**
	 * Восстанавливает состояние из сохранения. Вызывается до генерации чанков,
	 * чтобы системы фич сразу видели дельты.
	 * @param snapshot - Снимок мира из сейва
	 */
	restore(snapshot: WorldStateSnapshot): void {
		this.usedAltars.clear();
		this.looted.clear();
		this.traderOffers.clear();
		this.bunkerPowered = snapshot.bunkerPowered !== false;
		for (const id of snapshot.altars) this.usedAltars.add(id);
		for (const key of snapshot.looted) this.looted.add(key);
		for (const [key, offers] of Object.entries(snapshot.traders)) {
			this.traderOffers.set(key, [...offers]);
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
			bunkerPowered: this.bunkerPowered,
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

	/** Есть ли питание в бункере. */
	isBunkerPowered(): boolean {
		return this.bunkerPowered;
	}

	/** Запоминает, что питание бункера отключено. */
	markBunkerUnpowered(): void {
		this.bunkerPowered = false;
	}
}
