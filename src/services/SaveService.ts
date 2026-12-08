import type { RunStats } from './StatsService';
import type { Team } from '../types/Team';
import {
	emptyWorldState,
	type WorldStateSnapshot,
} from './WorldStateService';
import { CONTRACT_STAGES, type ContractStage } from '../content/contracts';
import { getMemoryFragment } from '../content/fragments';

/** Инвентарь управляемой сущности в снимке забега. */
export interface SavedInventory {
	weapon: string | null;
	modifiers: (string | null)[];
	chips: (string | null)[];
}

/** Управляемое тело: обычный игрок или вселённая сущность конвейера. */
export interface SavedBody {
	/** id определения для вселённого тела; null — стартовый Player. */
	definitionId: string | null;
	x: number;
	y: number;
	hp: number;
	maxHp: number;
	team: Team;
	inventory: SavedInventory;
}

/** Снимок забега в слоте сохранения. */
export interface SaveData {
	version: 2;
	/** Seed забега (мир детерминированно воссоздаётся). */
	seed: number;
	/** Момент сохранения (ISO) для списка слотов. */
	date: string;
	/** Текущее управляемое тело (после перерождения — вселённая сущность). */
	controlled: SavedBody;
	/** Уровень и опыт сознания (переживают смену тела). */
	level: number;
	experience: number;
	/** Лом забега: валюта города, переживает смену тела. */
	scrap?: number;
	/** Сколько раз корпус уже укрепляли в городе. */
	upgrades?: number;
	/** Репутация города: скидка на городские услуги. */
	reputation?: number;
	/** Данные: второй ресурс, снятый с цифровых тел и терминалов. */
	data?: number;
	/** Сколько раз брокер сбивал след (снижение угрозы). */
	calm?: number;
	/** Дельты мира: алтари, лут, прилавки. */
	world: WorldStateSnapshot;
	stats: RunStats;
}

/** Краткая информация о слоте для списка «Продолжить/Сохранить». */
export interface SlotInfo {
	exists: boolean;
	date: string;
	level: number;
	ticks: number;
}

const SLOTS = 3;
const key = (slot: number): string => `jsrl.save.${slot}`;

/**
 * Читает информацию всех слотов (для списков выбора).
 * @returns Массив по числу слотов
 */
export function listSlots(): SlotInfo[] {
	const result: SlotInfo[] = [];
	for (let slot = 1; slot <= SLOTS; slot++) {
		const data = loadSave(slot);
		result.push(
			data
				? {
						exists: true,
						date: data.date,
						level: data.level,
						ticks: data.stats.ticks,
					}
				: { exists: false, date: '', level: 0, ticks: 0 }
		);
	}
	return result;
}

/**
 * Сохраняет забег в слот.
 * @param slot - Номер слота (1..3)
 * @param data - Снимок забега
 */
export function saveSave(slot: number, data: SaveData): void {
	try {
		localStorage.setItem(key(slot), JSON.stringify(data));
	} catch {
		// Нет доступа к хранилищу: сейвы недоступны, игра продолжается
	}
}

/**
 * Читает сохранение слота (null, если слот пуст или повреждён).
 * Старые сейвы версии 1 мигрируют в текущий формат.
 * @param slot - Номер слота (1..3)
 * @returns Снимок забега или null
 */
export function loadSave(slot: number): SaveData | null {
	try {
		const raw = localStorage.getItem(key(slot));
		if (!raw) return null;
		const parsed: unknown = JSON.parse(raw);
		if (!isRecord(parsed)) return null;
		if (parsed.version === 1) return migrateV1(parsed);
		if (parsed.version !== 2) return null;
		return validateV2(parsed);
	} catch {
		return null;
	}
}

/** Проверяет, что значение — обычный объект. */
function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Проверяет конечное число. */
function isNumber(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value);
}

/** Читает неотрицательное целое (лом, укрепления). */
function readCount(value: unknown): number {
	return isNumber(value) ? Math.max(0, Math.floor(value)) : 0;
}

/**
 * Нормализует статистику забега: старые или частичные сейвы не должны
 * превращать таймер и угрозу в NaN.
 * @param value - Неизвестное значение из сейва
 */
function readStats(value: unknown): RunStats {
	const record = isRecord(value) ? value : {};
	const kills: Record<string, number> = {};
	if (isRecord(record.kills)) {
		for (const [id, count] of Object.entries(record.kills)) {
			kills[id] = readCount(count);
		}
	}
	return {
		ticks: readCount(record.ticks),
		kills,
		killsTotal: readCount(record.killsTotal),
		bosses: readCount(record.bosses),
		pickups: readCount(record.pickups),
		trades: readCount(record.trades),
	};
}

/** Приводит значение к строке или null. */
function stringOrNull(value: unknown): string | null {
	return typeof value === 'string' ? value : null;
}

/** Читает массив id предметов (строки/дырки). */
function readItemIds(value: unknown): (string | null)[] {
	if (!Array.isArray(value)) return [];
	return value.map((entry) => stringOrNull(entry));
}

/** Читает инвентарь из неизвестного значения. */
function readInventory(value: unknown): SavedInventory {
	const record = isRecord(value) ? value : {};
	return {
		weapon: stringOrNull(record.weapon),
		modifiers: readItemIds(record.modifiers),
		chips: readItemIds(record.chips),
	};
}

/** Проверяет и нормализует снимок мира. */
function readWorld(value: unknown): WorldStateSnapshot {
	const record = isRecord(value) ? value : {};
	const altars = Array.isArray(record.altars)
		? record.altars.filter((id): id is string => typeof id === 'string')
		: [];
	const looted = Array.isArray(record.looted)
		? record.looted.filter((id): id is string => typeof id === 'string')
		: [];
	const traders: Record<string, (string | null)[]> = {};
	if (isRecord(record.traders)) {
		for (const [traderKey, offers] of Object.entries(record.traders)) {
			traders[traderKey] = readItemIds(offers);
		}
	}
	const marketOrders: Record<string, string[]> = {};
	if (isRecord(record.marketOrders)) {
		for (const [traderKey, orders] of Object.entries(record.marketOrders)) {
			marketOrders[traderKey] = readItemIds(orders).filter(
				(id): id is string => id !== null
			);
		}
	}
	const fragments = Array.isArray(record.fragments)
		? record.fragments.filter(
				(id): id is string => typeof id === 'string' && !!getMemoryFragment(id)
			)
		: [];
	return {
		altars,
		looted,
		traders,
		marketOrders,
		bunkerPowered: record.bunkerPowered !== false,
		contract: CONTRACT_STAGES.includes(record.contract as ContractStage)
			? (record.contract as ContractStage)
			: 'available',
		fragments,
	};
}

/** Проверяет команду тела. */
function readTeam(value: unknown): Team {
	return value === 'enemy' || value === 'neutral' ? value : 'player';
}

/**
 * Мигрирует сейв версии 1 (только стартовый игрок, без дельт мира).
 * @param data - Разобранный старый сейв
 */
function migrateV1(data: Record<string, unknown>): SaveData | null {
	if (!isNumber(data.seed)) return null;
	const player = isRecord(data.player) ? data.player : null;
	if (!player || !isNumber(player.x) || !isNumber(player.y)) return null;
	return {
		version: 2,
		seed: data.seed,
		date: typeof data.date === 'string' ? data.date : new Date().toISOString(),
		controlled: {
			definitionId: null,
			x: player.x,
			y: player.y,
			hp: isNumber(player.hp) ? player.hp : 1000,
			maxHp: 1000,
			team: 'player',
			inventory: readInventory(data.inventory),
		},
		level: isNumber(player.level) ? player.level : 1,
		experience: isNumber(player.experience) ? player.experience : 0,
		scrap: 0,
		upgrades: 0,
		reputation: 0,
		data: 0,
		calm: 0,
		world: emptyWorldState(),
		stats: readStats(data.stats),
	};
}

/** Проверяет и нормализует сейв версии 2. */
function validateV2(data: Record<string, unknown>): SaveData | null {
	if (!isNumber(data.seed)) return null;
		const controlled = isRecord(data.controlled) ? data.controlled : null;
	if (
		!controlled ||
		!isNumber(controlled.x) ||
		!isNumber(controlled.y)
	) {
		return null;
	}
	const definitionId = stringOrNull(controlled.definitionId);
	const hp = isNumber(controlled.hp) ? controlled.hp : 1;
	// Стартовый Player живёт на 1000 HP; у вселённых тел максимум берём из
	// сейва, но не ниже текущего HP. Иначе битый maxHp убивает загрузку.
	const maxHp = isNumber(controlled.maxHp)
		? Math.max(controlled.maxHp, hp)
		: definitionId
			? Math.max(1, hp)
			: 1000;
	return {
		version: 2,
		seed: data.seed,
		date: typeof data.date === 'string' ? data.date : new Date().toISOString(),
		controlled: {
			definitionId,
			x: controlled.x,
			y: controlled.y,
			hp,
			maxHp,
			team: readTeam(controlled.team),
			inventory: readInventory(controlled.inventory),
		},
		level: isNumber(data.level) ? data.level : 1,
		experience: isNumber(data.experience) ? data.experience : 0,
		scrap: readCount(data.scrap),
		upgrades: readCount(data.upgrades),
		reputation: readCount(data.reputation),
		data: readCount(data.data),
		calm: readCount(data.calm),
		world: readWorld(data.world),
		stats: readStats(data.stats),
	};
}
