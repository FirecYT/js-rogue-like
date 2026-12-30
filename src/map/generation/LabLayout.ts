import type { RegionRect } from '../../content/regions/definitions';
import type { SwitchKind } from '../../entities/Switch';
import type { DoorTileRect } from '../../entities/Door';

/**
 * Планировка лаборатории-конструкта песочницы: комнаты, коридоры, двери,
 * переключатели, записки и крыло телепортов. Общая для генератора тайлов
 * (`LabGenerator`) и наполнения сущностями (`populatePlayground`).
 *
 * Все прямоугольники — в глобальных тайловых координатах, полуинтервалы
 * `[x, x + w) × [y, y + h)`. Генератор заливает чанки лаборатории стеной и
 * вырезает пол по комнатам и коридорам, поэтому стена между ними появляется
 * сама, если прямоугольники не соприкасаются.
 */

/** Прямоугольник в тайловых координатах. */
export interface LabTileRect {
	x: number;
	y: number;
	w: number;
	h: number;
}

/** Комната лаборатории. */
export interface LabRoom {
	id: string;
	label: string;
	rect: LabTileRect;
}

/** Коридор между комнатами. */
export interface LabCorridor {
	id: string;
	rect: LabTileRect;
}

/** Дверь лаборатории (проём в тайлах + канал переключателя). */
export interface LabDoorSpec {
	key: string;
	channel: string;
	label: string;
	rect: DoorTileRect;
	defaultOpen: boolean;
}

/** Переключатель лаборатории (тайл, на котором стоит рычаг/кнопка). */
export interface LabSwitchSpec {
	key: string;
	channel: string;
	label: string;
	kind: SwitchKind;
	defaultOn: boolean;
	tileX: number;
	tileY: number;
}

/** Записка/терминал лаборатории. */
export interface LabNoteSpec {
	id: string;
	label?: string;
	tileX: number;
	tileY: number;
}

/** Центральный тайл лаборатории (Источник в песочнице стоит здесь). */
export const LAB_CENTER_TILE = { x: 0, y: 0 } as const;

/**
 * Чанки, которые занимает лаборатория: покрывают все комнаты и коридоры
 * вместе с наружными стенами. Вне этих чанков в песочнице работает
 * обычная Пустота (ровный пол).
 */
export const LAB_CHUNK_BOUNDS: RegionRect = {
	x: -4,
	y: -3,
	w: 10,
	h: 6,
};

/** Комнаты лаборатории. */
export const LAB_ROOMS: readonly LabRoom[] = [
	{
		id: 'spawn',
		label: 'Спавн-двор',
		rect: { x: -16, y: -16, w: 36, h: 36 },
	},
	{
		id: 'base',
		label: 'База',
		rect: { x: -46, y: -8, w: 25, h: 20 },
	},
	{
		id: 'armory',
		label: 'Арсенал',
		rect: { x: -46, y: 16, w: 25, h: 20 },
	},
	{
		id: 'pantry',
		label: 'Кладовая',
		rect: { x: -48, y: -44, w: 20, h: 16 },
	},
	{
		id: 'menagerie',
		label: 'Зверинец',
		rect: { x: -16, y: -44, w: 24, h: 24 },
	},
	{
		id: 'arena',
		label: 'Арена',
		rect: { x: 12, y: -44, w: 20, h: 24 },
	},
	{
		id: 'lounge',
		label: 'Комната отдыха',
		rect: { x: 36, y: -44, w: 24, h: 14 },
	},
	{
		id: 'range',
		label: 'Стрельбище',
		rect: { x: -10, y: 24, w: 36, h: 20 },
	},
	{
		id: 'regions',
		label: 'Комната регионов',
		rect: { x: 24, y: -14, w: 20, h: 22 },
	},
	{
		id: 'teleport',
		label: 'Крыло телепортов',
		rect: { x: 50, y: -20, w: 30, h: 40 },
	},
	{
		id: 'secret',
		label: 'Секретная комната',
		rect: { x: 38, y: 26, w: 14, h: 12 },
	},
	{
		id: 'mech',
		label: 'Комната механизмов',
		rect: { x: 54, y: 22, w: 28, h: 20 },
	},
	{
		id: 'mech_lever',
		label: 'Стенд: рычаг и дверь',
		rect: { x: 86, y: 22, w: 8, h: 4 },
	},
	{
		id: 'mech_or',
		label: 'Стенд: OR двух рычагов',
		rect: { x: 86, y: 28, w: 8, h: 4 },
	},
	{
		id: 'mech_pulse',
		label: 'Стенд: кнопка и импульс',
		rect: { x: 86, y: 34, w: 8, h: 4 },
	},
	{
		id: 'mech_and',
		label: 'Стенд: две двери в ряд',
		rect: { x: 86, y: 40, w: 8, h: 4 },
	},
];

/** Коридоры лаборатории. */
export const LAB_CORRIDORS: readonly LabCorridor[] = [
	{
		id: 'spawn-menagerie',
		rect: { x: -4, y: -20, w: 8, h: 4 },
	},
	{
		id: 'spawn-arena',
		rect: { x: 16, y: -20, w: 8, h: 4 },
	},
	{
		id: 'spawn-base',
		rect: { x: -21, y: -2, w: 5, h: 6 },
	},
	{
		id: 'base-armory',
		rect: { x: -36, y: 12, w: 6, h: 4 },
	},
	{
		id: 'base-pantry',
		rect: { x: -36, y: -28, w: 6, h: 20 },
	},
	{
		id: 'spawn-range',
		rect: { x: 0, y: 20, w: 8, h: 4 },
	},
	{
		id: 'spawn-regions',
		rect: { x: 20, y: -4, w: 4, h: 8 },
	},
	{
		id: 'regions-lounge',
		rect: { x: 38, y: -30, w: 6, h: 16 },
	},
	{
		id: 'regions-teleport',
		rect: { x: 44, y: -4, w: 6, h: 8 },
	},
	{
		id: 'range-secret',
		rect: { x: 26, y: 30, w: 12, h: 4 },
	},
	{
		id: 'teleport-mech',
		rect: { x: 66, y: 20, w: 4, h: 2 },
	},
	{
		id: 'mech-lever',
		rect: { x: 82, y: 23, w: 4, h: 2 },
	},
	{
		id: 'mech-or',
		rect: { x: 82, y: 29, w: 4, h: 2 },
	},
	{
		id: 'mech-pulse',
		rect: { x: 82, y: 35, w: 4, h: 2 },
	},
	{
		id: 'mech-and',
		rect: { x: 82, y: 41, w: 4, h: 2 },
	},
];

/** Двери лаборатории: закрывают проёмы, привязаны к переключателям. */
export const LAB_DOORS: readonly LabDoorSpec[] = [
	{
		key: 'lab_base',
		channel: 'lab_base',
		label: 'Ворота базы',
		rect: { tileX: -18, tileY: -2, width: 1, height: 6 },
		defaultOpen: true,
	},
	{
		key: 'lab_armory',
		channel: 'lab_armory',
		label: 'Дверь арсенала',
		rect: { tileX: -36, tileY: 14, width: 6, height: 1 },
		defaultOpen: false,
	},
	{
		key: 'lab_secret',
		channel: 'lab_secret',
		label: 'Секретная дверь',
		rect: { tileX: 32, tileY: 30, width: 1, height: 4 },
		defaultOpen: false,
	},
	{
		key: 'lab_mech_lever_door',
		channel: 'lab_mech_lever',
		label: 'Дверь стенда «Рычаг»',
		rect: { tileX: 84, tileY: 23, width: 1, height: 2 },
		defaultOpen: false,
	},
	{
		key: 'lab_mech_or_door',
		channel: 'lab_mech_or',
		label: 'Дверь стенда «OR»',
		rect: { tileX: 84, tileY: 29, width: 1, height: 2 },
		defaultOpen: false,
	},
	{
		key: 'lab_mech_pulse_door',
		channel: 'lab_mech_pulse',
		label: 'Дверь стенда «Импульс»',
		rect: { tileX: 84, tileY: 35, width: 1, height: 2 },
		defaultOpen: false,
	},
	{
		key: 'lab_mech_and_door_a',
		channel: 'lab_mech_and_a',
		label: 'Дверь стенда «AND», первая',
		rect: { tileX: 83, tileY: 41, width: 1, height: 2 },
		defaultOpen: false,
	},
	{
		key: 'lab_mech_and_door_b',
		channel: 'lab_mech_and_b',
		label: 'Дверь стенда «AND», вторая',
		rect: { tileX: 85, tileY: 41, width: 1, height: 2 },
		defaultOpen: false,
	},
];

/** Переключатели лаборатории. */
export const LAB_SWITCHES: readonly LabSwitchSpec[] = [
	{
		key: 'lab_base_switch',
		channel: 'lab_base',
		label: 'Рычаг ворот базы',
		kind: 'lever',
		defaultOn: true,
		tileX: -24,
		tileY: 0,
	},
	{
		key: 'lab_armory_lever',
		channel: 'lab_armory',
		label: 'Рычаг арсенала',
		kind: 'lever',
		defaultOn: false,
		tileX: -33,
		tileY: 8,
	},
	{
		key: 'lab_secret_lever',
		channel: 'lab_secret',
		label: 'Рычаг на стрельбище',
		kind: 'lever',
		defaultOn: false,
		tileX: 22,
		tileY: 32,
	},
	{
		key: 'lab_mech_lever',
		channel: 'lab_mech_lever',
		label: 'Рычаг стенда «Рычаг»',
		kind: 'lever',
		defaultOn: false,
		tileX: 78,
		tileY: 23,
	},
	{
		key: 'lab_mech_or_lever_a',
		channel: 'lab_mech_or',
		label: 'Рычаг A стенда «OR»',
		kind: 'lever',
		defaultOn: false,
		tileX: 78,
		tileY: 29,
	},
	{
		key: 'lab_mech_or_lever_b',
		channel: 'lab_mech_or',
		label: 'Рычаг B стенда «OR»',
		kind: 'lever',
		defaultOn: false,
		tileX: 80,
		tileY: 29,
	},
	{
		key: 'lab_mech_pulse_button',
		channel: 'lab_mech_pulse',
		label: 'Кнопка стенда «Импульс»',
		kind: 'button',
		defaultOn: false,
		tileX: 78,
		tileY: 35,
	},
	{
		key: 'lab_mech_and_lever_a',
		channel: 'lab_mech_and_a',
		label: 'Рычаг A стенда «AND»',
		kind: 'lever',
		defaultOn: false,
		tileX: 76,
		tileY: 41,
	},
	{
		key: 'lab_mech_and_lever_b',
		channel: 'lab_mech_and_b',
		label: 'Рычаг B стенда «AND»',
		kind: 'lever',
		defaultOn: false,
		tileX: 78,
		tileY: 41,
	},
	{
		key: 'lab_mech_pad_lever',
		channel: 'lab_mech_pad',
		label: 'Рычаг стенда «Плита»',
		kind: 'lever',
		defaultOn: false,
		tileX: 60,
		tileY: 32,
	},
	{
		key: 'lab_mech_spawner_lever',
		channel: 'lab_mech_spawner',
		label: 'Рычаг стенда «Спавнер»',
		kind: 'lever',
		defaultOn: false,
		tileX: 57,
		tileY: 36,
	},
];

/** Записки и терминалы лаборатории (id — ключи реестра `content/notes`). */
export const LAB_NOTES: readonly LabNoteSpec[] = [
	{ id: 'lab_terminal', label: 'Терминал базы', tileX: -42, tileY: 4 },
	{ id: 'lab_regions', label: 'Стенд регионов', tileX: 28, tileY: -8 },
	{ id: 'lab_secret', label: 'Записка', tileX: 45, tileY: 32 },
	{ id: 'lab_pantry', label: 'Журнал кладовщика', tileX: -40, tileY: -36 },
	{ id: 'lab_mech_lever', label: 'Стенд: рычаг', tileX: 75, tileY: 23 },
	{ id: 'lab_mech_or', label: 'Стенд: OR', tileX: 75, tileY: 29 },
	{ id: 'lab_mech_pulse', label: 'Стенд: импульс', tileX: 75, tileY: 35 },
	{ id: 'lab_mech_and', label: 'Стенд: две двери', tileX: 73, tileY: 41 },
	{ id: 'lab_mech_pad', label: 'Стенд: плита', tileX: 56, tileY: 30 },
	{ id: 'lab_mech_spawner', label: 'Стенд: спавнер', tileX: 55, tileY: 35 },
];

/** Телепорт-плита лаборатории с каналом сети механизмов. */
export interface LabMechanismPadSpec {
	channel: string;
	label: string;
	tileX: number;
	tileY: number;
	targetTileX: number;
	targetTileY: number;
}

/** Плиты-стенды механизмов: работают только при сигнале своего канала. */
export const LAB_MECHANISM_PADS: readonly LabMechanismPadSpec[] = [
	{
		channel: 'lab_mech_pad',
		label: 'Телепорт: стенд механизмов',
		tileX: 58,
		tileY: 32,
		targetTileX: 72,
		targetTileY: 38,
	},
];

/** Активный спавнер лаборатории: враг и канал, включающий спавн. */
export interface LabSpawnerSpec {
	channel: string;
	enemyDefId: string;
	tileX: number;
	tileY: number;
}

/** Спавнеры-стенды: выпускают врагов только при сигнале своего канала. */
export const LAB_SPAWNERS: readonly LabSpawnerSpec[] = [
	{
		channel: 'lab_mech_spawner',
		enemyDefId: 'rust_grunt',
		tileX: 63,
		tileY: 36,
	},
];

/** Плита прибытия из дальних регионов (в крыле телепортов). */
export const LAB_TELEPORT_ARRIVAL = { tileX: 65, tileY: -4 } as const;

/**
 * Сетка плит-порталов в крыле телепортов: id региона и тайл плиты.
 * Порядок соответствует `REGION_ORDER` (9 регионов, 3×3).
 */
export const LAB_TELEPORT_PADS: readonly {
	regionId: string;
	tileX: number;
	tileY: number;
}[] = [
	{ regionId: 'void_core', tileX: 57, tileY: -12 },
	{ regionId: 'city', tileX: 65, tileY: -12 },
	{ regionId: 'bunker', tileX: 73, tileY: -12 },
	{ regionId: 'crystal_halls', tileX: 57, tileY: 0 },
	{ regionId: 'worm_altar', tileX: 65, tileY: 0 },
	{ regionId: 'iced_fields', tileX: 73, tileY: 0 },
	{ regionId: 'glass_plain', tileX: 57, tileY: 12 },
	{ regionId: 'ash_wastes', tileX: 65, tileY: 12 },
	{ regionId: 'ruins', tileX: 73, tileY: 12 },
];

/** Центр тайла в мировых пикселях. */
export function labTileCenter(tileX: number, tileY: number): {
	x: number;
	y: number;
} {
	return { x: tileX * 32 + 16, y: tileY * 32 + 16 };
}

/** Входит ли чанк в границы лаборатории. */
export function isLabChunk(chunkX: number, chunkY: number): boolean {
	return (
		chunkX >= LAB_CHUNK_BOUNDS.x &&
		chunkX < LAB_CHUNK_BOUNDS.x + LAB_CHUNK_BOUNDS.w &&
		chunkY >= LAB_CHUNK_BOUNDS.y &&
		chunkY < LAB_CHUNK_BOUNDS.y + LAB_CHUNK_BOUNDS.h
	);
}

/** Лежит ли тайл внутри комнаты или коридора лаборатории (пол). */
export function isLabFloorTile(gx: number, gy: number): boolean {
	for (const room of LAB_ROOMS) {
		const r = room.rect;
		if (gx >= r.x && gx < r.x + r.w && gy >= r.y && gy < r.y + r.h) {
			return true;
		}
	}
	for (const corridor of LAB_CORRIDORS) {
		const r = corridor.rect;
		if (gx >= r.x && gx < r.x + r.w && gy >= r.y && gy < r.y + r.h) {
			return true;
		}
	}
	return false;
}

/** Комната по id (для тестов и наполнения). */
export function labRoom(id: string): LabRoom {
	const room = LAB_ROOMS.find((entry) => entry.id === id);
	if (!room) throw new Error(`Unknown lab room: ${id}`);
	return room;
}
