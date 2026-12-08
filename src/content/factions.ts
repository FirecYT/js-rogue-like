import type { Team } from '../types/Team';

/**
 * Фракции мира: не «все бьют всех», а несколько кланов со своей враждой.
 * Матрица симметрична и задана данными: новый клан добавляется записью в
 * `FACTIONS`, а системы читают вражду через `areFactionsHostile`.
 */
export type FactionId =
	/** Игрок и его сознание. */
	| 'player'
	/** Город выживших: поселенцы и мусорщики. Не воюет первыми. */
	| 'town'
	/** Без знамени: нейтральные объекты и неразмеченные враги. */
	| 'wild'
	/** Клан ржавых: бункер, алтарь червя, ржавые пустоши. */
	| 'rust'
	/** Кристальный хор: залы и их часовые. */
	| 'crystal'
	/** Стеклянные: равнина, осколки и блики. */
	| 'glass'
	/** Иней: ледяные поля и их мать. */
	| 'frost'
	/** Пепельные: пустоши, ползуны и зольки. */
	| 'ash'
	/** Скрепь: мусорные псы и Скрепный тиран. */
	| 'scrap';

/** Описание фракции для журнала, отладки и подсказок. */
export interface FactionDefinition {
	id: FactionId;
	name: string;
	/** Кому клан объявляет вражду. Матрица симметрична. */
	enemies: readonly FactionId[];
}

/**
 * Матрица вражды. Достаточно указать пару с одной стороны: проверка
 * смотрит обе записи, поэтому забытая обратная ссылка не делает клан
 * неуязвимым.
 */
export const FACTIONS: Record<FactionId, FactionDefinition> = {
	player: {
		id: 'player',
		name: 'Странник',
		enemies: ['wild', 'rust', 'crystal', 'glass', 'frost', 'ash', 'scrap'],
	},
	town: {
		id: 'town',
		name: 'Город',
		enemies: [],
	},
	wild: {
		id: 'wild',
		name: 'Без знамени',
		enemies: ['player'],
	},
	rust: {
		id: 'rust',
		name: 'Клан ржавых',
		enemies: ['player', 'crystal', 'scrap'],
	},
	crystal: {
		id: 'crystal',
		name: 'Кристальный хор',
		enemies: ['player', 'rust', 'glass'],
	},
	glass: {
		id: 'glass',
		name: 'Стеклянные',
		enemies: ['player', 'crystal', 'ash'],
	},
	frost: {
		id: 'frost',
		name: 'Иней',
		enemies: ['player', 'ash'],
	},
	ash: {
		id: 'ash',
		name: 'Пепельные',
		enemies: ['player', 'frost', 'glass', 'scrap'],
	},
	scrap: {
		id: 'scrap',
		name: 'Скрепь',
		enemies: ['player', 'rust', 'ash'],
	},
};

/**
 * Враждуют ли два клана. Один и тот же клан не бьёт своих; матрица
 * проверяется в обе стороны.
 * @param a - Первая фракция
 * @param b - Вторая фракция
 */
export function areFactionsHostile(a: FactionId, b: FactionId): boolean {
	if (a === b) return false;
	return (
		FACTIONS[a].enemies.includes(b) || FACTIONS[b].enemies.includes(a)
	);
}

/**
 * Название фракции для журнала и отладочных панелей.
 * @param id - Идентификатор фракции
 */
export function factionName(id: FactionId): string {
	return FACTIONS[id].name;
}

/**
 * Фракция по умолчанию для сущности без явной метки: союзники игрока —
 * город, враги — без знамени (враждебны игроку), остальные — нейтральны.
 * @param team - Команда сущности
 */
export function defaultFaction(team: Team): FactionId {
	if (team === 'player') return 'town';
	return 'wild';
}
