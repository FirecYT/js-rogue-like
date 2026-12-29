import type { RunStats } from './StatsService';
import type { Team } from '../types/Team';
import type { WeaponRuntime } from '../items/Weapon';
import {
	emptyWorldState,
	type WorldStateSnapshot,
} from './WorldStateService';
import type {
	ChunkSaveData,
	SavedChunkEntity,
} from './ChunkEntityService';
import { CONTRACT_STAGES, type ContractStage } from '../content/contracts';
import { getMemoryFragment } from '../content/fragments';
import type { ModifierState } from '../items/modifiers/Modifier';

/** Перезарядка в снимке: длительность и оставшиеся тики. */
export interface SavedCooldown {
	duration: number;
	remaining: number;
}

/**
 * Карта модификатора в снимке: id и её изменяемое состояние.
 * Состояние хранит число копий мультикаста, разброс, бонус урона и прочие
 * поля, которые иначе терялись бы при пересоздании карты из фабрики.
 */
export interface SavedModifier {
	id: string;
	state?: ModifierState;
}

/** Инвентарь управляемой сущности в снимке забега. */
export interface SavedInventory {
	weapon: string | null;
	modifiers: (SavedModifier | null)[];
	chips: (string | null)[];
	/** Изменяемое состояние оружия: урон, темп, тепло, топливо, перезарядка. */
	weaponRuntime?: WeaponRuntime;
	/** Перезарядки чипов по слотам. */
	chipCooldowns?: (SavedCooldown | null)[];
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
	/** Мутации тела: применяются к статам один раз, в сейве — только флаги. */
	mutations?: string[];
	/** Броня и скорость с учётом мутаций и улучшений уровня. */
	armor?: number;
	speedMultiplier?: number;
	inventory: SavedInventory;
}

/** Выброшенный в мир предмет (не сгенерированный seed'ом лут). */
export interface SavedDrop {
	x: number;
	y: number;
	/** id предмета из `ITEM_DEFINITIONS`. */
	itemId: string;
	/** Установленные модификаторы оружия по слотам. */
	modifiers?: (SavedModifier | null)[];
	/** Состояние оружия: урон, темп, тепло, топливо, перезарядка. */
	weaponRuntime?: WeaponRuntime;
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
	/** Выброшенные/потерянные предметы, лежащие в мире. */
	drops?: SavedDrop[];
	/** Заселённые чанки и сохранённые в них враги, боссы и NPC. */
	chunks?: ChunkSaveData;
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

/** Читает состояние карты: только конечные числа. */
function readModifierState(value: unknown): ModifierState | undefined {
	if (!isRecord(value)) return undefined;
	const state: ModifierState = {};
	for (const [key, entry] of Object.entries(value)) {
		if (typeof entry === 'number' && Number.isFinite(entry)) {
			state[key] = entry;
		}
	}
	return Object.keys(state).length > 0 ? state : undefined;
}

/**
 * Читает карты модификаторов. Старые сейвы хранили только строку id —
 * такие записи принимаются как карта без состояния.
 */
function readModifiers(value: unknown): (SavedModifier | null)[] {
	if (!Array.isArray(value)) return [];
	return value.map((entry) => {
		if (typeof entry === 'string') return { id: entry };
		if (!isRecord(entry) || typeof entry.id !== 'string') return null;
		return { id: entry.id, state: readModifierState(entry.state) };
	});
}

/** Читает перезарядку из сейва; битое значение становится null. */
function readCooldown(value: unknown): SavedCooldown | null {
	if (!isRecord(value)) return null;
	if (!isNumber(value.duration) || !isNumber(value.remaining)) return null;
	const duration = Math.max(0, value.duration);
	return {
		duration,
		remaining: Math.max(0, Math.min(value.remaining, duration)),
	};
}

/**
 * Читает состояние оружия. Без базовых полей возвращает undefined:
 * новое оружие из фабрики останется со своими заводскими настройками.
 */
function readWeaponRuntime(value: unknown): WeaponRuntime | undefined {
	if (!isRecord(value)) return undefined;
	if (!isNumber(value.fireRate) || !isNumber(value.damageMultiplier)) {
		return undefined;
	}
	const cooldown = readCooldown(value.cooldown) ?? {
		duration: 0,
		remaining: 0,
	};
	const clamp01 = (input: unknown): number =>
		isNumber(input) ? Math.max(0, Math.min(1, input)) : 0;
	return {
		fireRate: Math.max(1, value.fireRate),
		damageMultiplier: Math.max(0, value.damageMultiplier),
		heat: isNumber(value.heat) ? Math.max(0, value.heat) : 0,
		overheated: value.overheated === true,
		spin: clamp01(value.spin),
		idleTicks: readCount(value.idleTicks),
		lastShotTicks: readCount(value.lastShotTicks),
		fuel: isNumber(value.fuel) ? Math.max(0, value.fuel) : 0,
		fuelLocked: value.fuelLocked === true,
		cooldown,
	};
}

/** Читает инвентарь из неизвестного значения. */
function readInventory(value: unknown): SavedInventory {
	const record = isRecord(value) ? value : {};
	const chips = readItemIds(record.chips);
	const savedCooldowns = Array.isArray(record.chipCooldowns)
		? record.chipCooldowns
		: null;
	return {
		weapon: stringOrNull(record.weapon),
		modifiers: readModifiers(record.modifiers),
		chips,
		weaponRuntime: readWeaponRuntime(record.weaponRuntime),
		chipCooldowns: savedCooldowns
			? chips.map((_, index) => readCooldown(savedCooldowns[index]))
			: undefined,
	};
}

/** Читает мутации тела: только строки, порядок сохраняется. */
function readMutations(value: unknown): string[] {
	return Array.isArray(value)
		? value.filter((id): id is string => typeof id === 'string')
		: [];
}

/** Читает лежащие в мире предметы, отбрасывая битые записи. */
function readDrops(value: unknown): SavedDrop[] {
	if (!Array.isArray(value)) return [];
	const drops: SavedDrop[] = [];
	for (const entry of value) {
		if (!isRecord(entry)) continue;
		if (
			!isNumber(entry.x) ||
			!isNumber(entry.y) ||
			typeof entry.itemId !== 'string'
		) {
			continue;
		}
		drops.push({
			x: entry.x,
			y: entry.y,
			itemId: entry.itemId,
			modifiers: Array.isArray(entry.modifiers)
				? readModifiers(entry.modifiers)
				: undefined,
			weaponRuntime: readWeaponRuntime(entry.weaponRuntime),
		});
	}
	return drops;
}

/** Читает одну сущность чанка; битые записи отбрасываются. */
function readChunkEntity(value: unknown): SavedChunkEntity | null {
	if (!isRecord(value)) return null;
	if (
		typeof value.defId !== 'string' ||
		value.defId.length === 0 ||
		!isNumber(value.x) ||
		!isNumber(value.y) ||
		!isNumber(value.hp) ||
		!isNumber(value.maxHp)
	) {
		return null;
	}
	const maxHp = Math.max(1, value.maxHp);
	const entity: SavedChunkEntity = {
		defId: value.defId,
		x: value.x,
		y: value.y,
		hp: Math.max(0, Math.min(value.hp, maxHp)),
		maxHp,
		eliteAffix: stringOrNull(value.eliteAffix),
		speedMultiplier:
			isNumber(value.speedMultiplier) && value.speedMultiplier > 0
				? value.speedMultiplier
				: undefined,
		armor: isNumber(value.armor) ? Math.max(0, value.armor) : undefined,
		weaponRuntime: readWeaponRuntime(value.weaponRuntime),
		stableKey: stringOrNull(value.stableKey) ?? undefined,
		boss: value.boss === true,
		aiState: stringOrNull(value.aiState) ?? undefined,
		homeX: isNumber(value.homeX) ? value.homeX : undefined,
		homeY: isNumber(value.homeY) ? value.homeY : undefined,
	};
	return entity;
}

/** Читает состояние чанков; отсутствие данных — нормальный старый сейв. */
function readChunks(value: unknown): ChunkSaveData | undefined {
	if (!isRecord(value)) return undefined;
	const populated = Array.isArray(value.populated)
		? value.populated.filter(
				(key): key is string =>
					typeof key === 'string' && /^-?\d+:-?\d+$/.test(key)
			)
		: [];
	const deadStableKeys = Array.isArray(value.deadStableKeys)
		? value.deadStableKeys.filter(
				(key): key is string => typeof key === 'string'
			)
		: [];
	const chunks: Record<string, SavedChunkEntity[]> = {};
	if (isRecord(value.chunks)) {
		for (const [key, list] of Object.entries(value.chunks)) {
			if (!/^-?\d+:-?\d+$/.test(key) || !Array.isArray(list)) continue;
			const entities: SavedChunkEntity[] = [];
			for (const entry of list) {
				const parsed = readChunkEntity(entry);
				if (parsed) entities.push(parsed);
			}
			if (entities.length > 0) chunks[key] = entities;
		}
	}
	return { populated, deadStableKeys, chunks };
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
	const tiles: Record<string, number> = {};
	if (isRecord(record.tiles)) {
		for (const [tileKey, tile] of Object.entries(record.tiles)) {
			if (/^-?\d+:-?\d+$/.test(tileKey) && isNumber(tile)) {
				tiles[tileKey] = Math.floor(tile);
			}
		}
	}
	const fragments = Array.isArray(record.fragments)
		? record.fragments.filter(
				(id): id is string => typeof id === 'string' && !!getMemoryFragment(id)
			)
		: [];
	const world: WorldStateSnapshot = {
		altars,
		looted,
		traders,
		marketOrders,
		tiles,
		bunkerPowered: record.bunkerPowered !== false,
		contract: CONTRACT_STAGES.includes(record.contract as ContractStage)
			? (record.contract as ContractStage)
			: 'available',
		fragments,
	};
	if (isRecord(record.doors)) {
		const doors: Record<string, boolean> = {};
		for (const [key, open] of Object.entries(record.doors)) {
			if (typeof open === 'boolean') doors[key] = open;
		}
		world.doors = doors;
	}
	if (isRecord(record.switches)) {
		const switches: Record<string, boolean> = {};
		for (const [key, on] of Object.entries(record.switches)) {
			if (typeof on === 'boolean') switches[key] = on;
		}
		world.switches = switches;
	}
	if (Array.isArray(record.readNotes)) {
		world.readNotes = record.readNotes.filter(
			(id): id is string => typeof id === 'string' && id.length > 0
		);
	}
	return world;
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
			mutations: [],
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
		drops: [],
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
	const chunks = readChunks(data.chunks);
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
			mutations: readMutations(controlled.mutations),
			armor: isNumber(controlled.armor)
				? Math.max(0, controlled.armor)
				: undefined,
			speedMultiplier:
				isNumber(controlled.speedMultiplier) && controlled.speedMultiplier > 0
					? controlled.speedMultiplier
					: undefined,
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
		drops: readDrops(data.drops),
		...(chunks ? { chunks } : {}),
		stats: readStats(data.stats),
	};
}
