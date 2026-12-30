import type { EntityWorld } from '../core/EntityWorld';
import type Entity from '../entities/Entity';
import type Player from '../Player';
import type { EntityFactory } from '../services/EntityFactory';
import type { WorldService } from '../services/WorldService';
import type { WorldStateService } from '../services/WorldStateService';
import type { ScreenManager } from '../ui/ScreenManager';
import type Engine from '../components/Engine';
import {
	REGION_DEFINITIONS,
	REGION_ORDER,
	type RegionRect,
} from '../content/regions/definitions';
import { regionCenterTile } from '../map/generation/structures';
import {
	LAB_CHUNK_BOUNDS,
	LAB_DOORS,
	LAB_MECHANISM_PADS,
	LAB_NOTES,
	LAB_SPAWNERS,
	LAB_SWITCHES,
	LAB_TELEPORT_ARRIVAL,
	LAB_TELEPORT_PADS,
	labRoom,
	labTileCenter,
} from '../map/generation/LabLayout';
import { Altar } from '../entities/Altar';
import { TrainingDummy } from '../entities/TrainingDummy';
import { Medic } from '../entities/Medic';
import { Campfire } from '../entities/Campfire';
import { Door } from '../entities/Door';
import { Switch } from '../entities/Switch';
import { Note } from '../entities/Note';
import { TeleportPad } from '../entities/TeleportPad';
import { Spawner } from '../entities/Spawner';
import { ITEM_DEFINITIONS } from '../content/items/definitions';
import {
	ENTITY_DEFINITIONS,
} from '../content/entities/definitions';
import { NOTE_DEFINITIONS } from '../content/notes';
import { presentNoteWindow } from '../ui/windows/NoteWindow';
import { createPickupFromItem } from '../utils';
import { TeleportChip } from '../items/chips/TeleportChip';
import { DashChip } from '../items/chips/DashChip';
import { RebirthChip } from '../items/chips/RebirthChip';

/**
 * Полигон-конструкт (`?playground`): лаборатория в центре мира и девять
 * регионов далеко за стенами, связанные телепортами. Не является частью
 * обычного забега: production-фабрика создаёт только игрока с пистолетом.
 */

/** Размер чанка полигона в пикселях (16 тайлов × 32 px). */
const CHUNK_PX = 16 * 32;

/**
 * Дальние зоны регионов: девять прямоугольников 500×500 чанков в ряд
 * далеко от лаборатории (координаты кратны 4 чанкам). Внутри — обычные
 * генераторы региона, снаружи — периметр из стены.
 */
function createRegionRects(): Readonly<Record<string, RegionRect>> {
	const rects: Record<string, RegionRect> = {};
	REGION_ORDER.forEach((id, index) => {
		rects[id] = { x: index * 1000, y: 1000, w: 500, h: 500 };
	});
	return rects;
}
export const PLAYGROUND_REGION_RECTS: Readonly<Record<string, RegionRect>> =
	createRegionRects();

/** Прямоугольник лаборатории в чанках (совпадает с границами LabLayout). */
export const PLAYGROUND_LAB_RECT: RegionRect = { ...LAB_CHUNK_BOUNDS };

/** Регион за пределами витрины: лаборатория и пустой пол вокруг неё. */
export const PLAYGROUND_FALLBACK_REGION = 'void_core';

/** Центр зоны в мировых координатах. */
export function playgroundRegionCenter(
	id: string
): { x: number; y: number } | null {
	const rect = PLAYGROUND_REGION_RECTS[id];
	if (!rect) return null;
	return {
		x: (rect.x + rect.w / 2) * CHUNK_PX,
		y: (rect.y + rect.h / 2) * CHUNK_PX,
	};
}

/**
 * Проверяет, запрошен ли отладочный полигон через URL (?playground).
 */
export function isPlaygroundEnabled(): boolean {
	return new URLSearchParams(window.location.search).has('playground');
}

/**
 * Проверяет, нужно ли выставлять `window.__debug` для смоук-тестов UI.
 * Полигон включает хуки всегда; обычный забег — только по `?debug`.
 */
export function isDebugHooksEnabled(): boolean {
	const params = new URLSearchParams(window.location.search);
	return params.has('playground') || params.has('debug');
}

/** Зависимости наполнения полигона из GameFactory. */
export interface PlaygroundDeps {
	entityWorld: EntityWorld;
	player: Player;
	entityFactory: EntityFactory;
	worldService: WorldService;
	worldState: WorldStateService;
	screenManager: ScreenManager;
	engine: Engine;
	/** Регистрация двери для пересинхронизации тайлов при загрузке чанков. */
	registerDoor: (door: Door) => void;
	/** Мгновенно центрирует камеру на теле после телепорта. */
	snapCamera?: (actor: Entity) => void;
}

/** Раскладывает предметы реестра в сетку на полу. */
function spawnItems(
	entityWorld: EntityWorld,
	x: number,
	y: number,
	ids: readonly string[],
	columns: number,
	spacing: number
): void {
	ids.forEach((id, index) => {
		const def = ITEM_DEFINITIONS[id];
		if (!def) return;
		const px = x + (index % columns) * spacing;
		const py = y + Math.floor(index / columns) * spacing;
		entityWorld.spawn(createPickupFromItem(def.factory(), px, py));
	});
}

/**
 * Наполняет мир конструктом песочницы: лаборатория с комнатами, дверями,
 * кнопками, записками, арсеналом, зверинцем, ареной, стрельбищем и
 * телепортами в девять дальних регионов. Никаких таймеров и катсцен —
 * мир готов сразу.
 */
export function populatePlayground(deps: PlaygroundDeps): void {
	const {
		entityWorld,
		player,
		entityFactory,
		worldService,
		worldState,
		screenManager,
		engine,
		registerDoor,
		snapCamera,
	} = deps;

	// Ближайшая проходимая точка к указанной (спираль до 8 колец по 16 px).
	const findSpot = (x: number, y: number): { x: number; y: number } => {
		if (worldService.isPassable(x, y)) return { x, y };
		for (let ring = 1; ring <= 8; ring++) {
			const r = ring * 16;
			for (let a = 0; a < 8; a++) {
				const angle = (a / 8) * Math.PI * 2;
				const sx = x + Math.cos(angle) * r;
				const sy = y + Math.sin(angle) * r;
				if (worldService.isPassable(sx, sy)) return { x: sx, y: sy };
			}
		}
		return { x, y };
	};

	// Стартовый набор: без него из песочницы не выбраться и не проверить смерть.
	player.inventory.addChip(new TeleportChip());
	player.inventory.addChip(new DashChip());
	player.inventory.addChip(new RebirthChip());

	// Арсенал: все стволы, модификаторы и чипы реестра.
	const itemIds = Object.keys(ITEM_DEFINITIONS);
	const weapons = itemIds.filter((id) => ITEM_DEFINITIONS[id].kind === 'weapon');
	const modifiers = itemIds.filter(
		(id) => ITEM_DEFINITIONS[id].kind === 'modifier'
	);
	const chips = itemIds.filter((id) => ITEM_DEFINITIONS[id].kind === 'chip');
	const armory = labRoom('armory').rect;
	const armoryX = armory.x * 32 + 48;
	const armoryY = armory.y * 32 + 48;
	spawnItems(entityWorld, armoryX, armoryY, weapons, 6, 48);
	spawnItems(entityWorld, armoryX, armoryY + 144, modifiers, 9, 48);
	spawnItems(entityWorld, armoryX, armoryY + 336, chips, 9, 48);

	// Спавн-двор и комната отдыха: костёр и медик.
	const spawnCamp = labTileCenter(-8, 6);
	const spawnMedic = labTileCenter(-8, 12);
	entityWorld.spawn(new Campfire(spawnCamp.x, spawnCamp.y, entityWorld));
	entityWorld.spawn(new Medic(spawnMedic.x, spawnMedic.y));
	const loungeCamp = labTileCenter(46, -38);
	const loungeMedic = labTileCenter(50, -38);
	entityWorld.spawn(new Campfire(loungeCamp.x, loungeCamp.y, entityWorld));
	entityWorld.spawn(new Medic(loungeMedic.x, loungeMedic.y));

	// Зверинец: все рядовые враги реестра сеткой.
	const menagerie = labRoom('menagerie').rect;
	const enemyDefs = Object.values(ENTITY_DEFINITIONS).filter(
		(def) => def.journal === 'enemy'
	);
	const mLeft = menagerie.x * 32;
	const mTop = menagerie.y * 32;
	enemyDefs.forEach((def, index) => {
		const x = mLeft + 96 + (index % 5) * 112;
		const y = mTop + 96 + Math.floor(index / 5) * 112;
		const spot = findSpot(x, y);
		entityFactory.spawn(def.id, spot.x, spot.y);
	});

	// Арена: алтари всех боссов реестра.
	const arena = labRoom('arena').rect;
	const bossDefs = Object.values(ENTITY_DEFINITIONS).filter(
		(def) => def.journal === 'boss'
	);
	bossDefs.forEach((def, index) => {
		const x = arena.x * 32 + 110 + (index % 3) * 180;
		const y = arena.y * 32 + 140 + Math.floor(index / 3) * 260;
		const spot = findSpot(x, y);
		entityWorld.spawn(new Altar(spot.x, spot.y, def.id, entityFactory));
	});

	// Стрельбище: манекены с разным запасом HP.
	const range = labRoom('range').rect;
	const dummyHp = [50, 100, 200, 500];
	dummyHp.forEach((hp, index) => {
		const spot = findSpot(
			(range.x + 6 + index * 6) * 32 + 16,
			(range.y + 14) * 32 + 16
		);
		entityWorld.spawn(new TrainingDummy(spot.x, spot.y, hp));
	});

	// Двери лаборатории и регистрация для пересинхронизации при загрузке.
	for (const spec of LAB_DOORS) {
		const door = new Door(spec.rect, {
			key: spec.key,
			channel: spec.channel,
			label: spec.label,
			defaultOpen: spec.defaultOpen,
			worldService,
			worldState,
			occupants: () => entityWorld.all,
		});
		registerDoor(door);
		entityWorld.spawn(door);
	}

	// Кнопки и рычаги лаборатории (связываются с дверями MechanismSystem).
	for (const spec of LAB_SWITCHES) {
		const pos = labTileCenter(spec.tileX, spec.tileY);
		entityWorld.spawn(
			new Switch(pos.x, pos.y, {
				key: spec.key,
				channel: spec.channel,
				label: spec.label,
				kind: spec.kind,
				defaultOn: spec.defaultOn,
				worldState,
			})
		);
	}

	// Плиты-стенды механизмов: активны только при сигнале канала.
	for (const spec of LAB_MECHANISM_PADS) {
		const pos = labTileCenter(spec.tileX, spec.tileY);
		const target = labTileCenter(spec.targetTileX, spec.targetTileY);
		const pad = new TeleportPad(pos.x, pos.y, {
			label: spec.label,
			channel: spec.channel,
			targetLabel: 'Стенд механизмов',
			targetX: target.x,
			targetY: target.y,
			color: '#f59e0b',
			worldService,
		});
		pad.onTeleport = (actor) => snapCamera?.(actor);
		entityWorld.spawn(pad);
	}

	// Спавнеры-стенды: выпускают врагов только при сигнале канала.
	for (const spec of LAB_SPAWNERS) {
		const pos = labTileCenter(spec.tileX, spec.tileY);
		entityWorld.spawn(
			new Spawner(pos.x, pos.y, {
				channel: spec.channel,
				world: worldService,
				getTarget: () => player,
				spawnEnemy: (x, y) => {
					entityFactory.spawn(spec.enemyDefId, x, y);
					return true;
				},
				getEntities: () => entityWorld.all,
			})
		);
	}

	// Записки и терминалы: окно с прокруткой поверх игры.
	for (const spec of LAB_NOTES) {
		const def = NOTE_DEFINITIONS[spec.id];
		if (!def) continue;
		const pos = labTileCenter(spec.tileX, spec.tileY);
		const note = new Note(pos.x, pos.y, {
			id: spec.id,
			title: def.title,
			text: def.text,
			label: spec.label ?? 'Прочитать',
			worldState,
		});
		note.onRead = (source) => {
			presentNoteWindow(
				screenManager,
				{ title: source.noteTitle, text: source.text },
				engine.canvas.width,
				engine.canvas.height
			);
		};
		entityWorld.spawn(note);
	}

	// Крыло телепортов: порталы в девять регионов и обратные плиты в зонах.
	const arrival = labTileCenter(
		LAB_TELEPORT_ARRIVAL.tileX,
		LAB_TELEPORT_ARRIVAL.tileY
	);
	for (const pad of LAB_TELEPORT_PADS) {
		const regionDef = REGION_DEFINITIONS[pad.regionId];
		const rect = PLAYGROUND_REGION_RECTS[pad.regionId];
		if (!regionDef || !rect) continue;
		const center = regionCenterTile(rect);
		// Точка приземления и обратная плита стартуют в одном месте; если
		// там стена/камень, обе безопасно сдвигаются на ближний пол.
		const zoneAnchor = labTileCenter(center.x + 2, center.y + 2);
		const wingPos = labTileCenter(pad.tileX, pad.tileY);

		const wingPad = new TeleportPad(wingPos.x, wingPos.y, {
			label: `Телепорт: ${regionDef.name}`,
			targetLabel: regionDef.name,
			targetX: zoneAnchor.x,
			targetY: zoneAnchor.y,
			color: regionDef.palette.fog,
			worldService,
		});
		wingPad.onTeleport = (actor) => snapCamera?.(actor);
		entityWorld.spawn(wingPad);
		const returnPad = new TeleportPad(zoneAnchor.x, zoneAnchor.y, {
			label: 'Телепорт: лаборатория',
			targetLabel: 'Лаборатория',
			targetX: arrival.x,
			targetY: arrival.y,
			color: '#38bdf8',
			worldService,
		});
		returnPad.onTeleport = (actor) => snapCamera?.(actor);
		entityWorld.spawn(returnPad);
	}
}
