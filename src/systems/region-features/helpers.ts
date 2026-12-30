import { SeededRandom } from '@firec/map-module';
import type { WorldService } from '../../services/WorldService';
import type { LootFactory } from '../../content/regions/definitions';
import { Door } from '../../entities/Door';
import { Note } from '../../entities/Note';
import { NOTE_DEFINITIONS } from '../../content/notes';
import { Medic } from '../../entities/Medic';
import { Trader } from '../../entities/Trader';
import { ITEM_DEFINITIONS } from '../../content/items/definitions';
import type { Item } from '../../items/Item';
import {
	EnemySpawnerSystem,
	countActiveEnemies,
} from '../EnemySpawnerSystem';
import type {
	FeatureDoorOptions,
	FeatureDoorRect,
	RegionFeatureContext,
} from './types';

/** Мировое начало чанка в пикселях. */
export function chunkOrigin(
	worldService: WorldService,
	chunkX: number,
	chunkY: number
): { x: number; y: number } {
	const size = worldService.config.chunkSize * worldService.config.tileSize;
	return { x: chunkX * size, y: chunkY * size };
}

/**
 * Ищет проходимую точку внутри чанка (несколько случайных попыток).
 * @param worldService - Сервис мира
 * @param rng - Детерминированный генератор чанка
 * @param originX - Мировая координата начала чанка
 * @param originY - Мировая координата начала чанка
 * @returns Точка или null
 */
export function findSpot(
	worldService: WorldService,
	rng: SeededRandom,
	originX: number,
	originY: number
): { x: number; y: number } | null {
	const size =
		worldService.config.chunkSize * worldService.config.tileSize;
	for (let attempt = 0; attempt < 10; attempt++) {
		const x = originX + rng.next() * size;
		const y = originY + rng.next() * size;
		if (worldService.isPassable(x, y)) return { x, y };
	}
	return null;
}

/**
 * Ищет проходимую точку в кольцах вокруг заданного центра.
 * @param worldService - Сервис мира
 * @param cx - Центр поиска X
 * @param cy - Центр поиска Y
 * @param rng - Детерминированный генератор
 * @param radiusTiles - Максимальный радиус поиска в тайлах
 * @returns Точка или null
 */
export function findPassableNear(
	worldService: WorldService,
	cx: number,
	cy: number,
	rng: SeededRandom,
	radiusTiles: number
): { x: number; y: number } | null {
	const tile = worldService.config.tileSize;
	if (worldService.isPassable(cx, cy)) return { x: cx, y: cy };
	for (let radius = 1; radius <= radiusTiles; radius++) {
		for (let attempt = 0; attempt < 12; attempt++) {
			const angle = rng.next() * Math.PI * 2;
			const x = cx + Math.cos(angle) * radius * tile;
			const y = cy + Math.sin(angle) * radius * tile;
			if (worldService.isPassable(x, y)) return { x, y };
		}
	}
	return null;
}

/**
 * Создаёт дверь и регистрирует её для пересинхронизации тайлов при
 * повторной загрузке чанков.
 * @param ctx - Контекст фич региона
 * @param rect - Проём в тайловых координатах
 * @param options - Ключ, канал, подпись и состояние по умолчанию
 * @returns Созданная дверь
 */
export function spawnDoor(
	ctx: RegionFeatureContext,
	rect: FeatureDoorRect,
	options: FeatureDoorOptions
): Door {
	const door = new Door(rect, {
		...options,
		worldService: ctx.worldService,
		worldState: ctx.worldState,
		occupants: () => ctx.entityWorld.all,
	});
	ctx.registerDoor(door);
	ctx.entityWorld.spawn(door);
	ctx.debugStats.doors++;
	return door;
}

/**
 * Создаёт записку из реестра текстов и привязывает окно чтения.
 * @param ctx - Контекст фич региона
 * @param registryId - Id текста в NOTE_DEFINITIONS
 * @param noteId - Стабильный id записки
 * @param x - Мировая координата X
 * @param y - Мировая координата Y
 * @param label - Подпись взаимодействия
 * @returns Созданная записка или null
 */
export function spawnNote(
	ctx: RegionFeatureContext,
	registryId: string,
	noteId: string,
	x: number,
	y: number,
	label?: string
): Note | null {
	const def = NOTE_DEFINITIONS[registryId];
	if (!def) return null;
	const note = new Note(x, y, {
		id: noteId,
		title: def.title,
		text: def.text,
		label,
		worldState: ctx.worldState,
	});
	note.onRead = (source) => ctx.openNote(source);
	ctx.entityWorld.spawn(note);
	ctx.debugStats.notes++;
	return note;
}

/**
 * Полевой медик: лечит обратившихся; первый приём открывает запись
 * журнала (медик — не сущность конвейера, журнал открывается колбэком).
 */
export function spawnMedic(
	ctx: RegionFeatureContext,
	x: number,
	y: number
): void {
	const medic = new Medic(x, y);
	medic.onHeal = () => ctx.journal?.unlock('n:medic');
	ctx.entityWorld.spawn(medic);
	ctx.debugStats.medics++;
}

/** Торговец с прилавком из пула лута региона. */
export function spawnTrader(
	ctx: RegionFeatureContext,
	x: number,
	y: number,
	rng: SeededRandom,
	loot: LootFactory[]
): void {
	const key = `trader:${Math.round(x)}:${Math.round(y)}`;
	const saved = ctx.worldState?.getTraderOffers(key);
	const offers: (Item | null)[] = saved
		? saved.map((id) =>
				id && ITEM_DEFINITIONS[id]
					? ITEM_DEFINITIONS[id].factory()
					: null
			)
		: [0, 1, 2].map(() => loot[Math.floor(rng.next() * loot.length)]());
	const trader = new Trader(x, y, offers);
	trader.worldKey = key;
	// Городские правила торговли задаются данными региона.
	const region = ctx.regionMap.regionAtWorld(x, y);
	trader.isCity = region.traderIsCity === true;
	// Новые места прилавка (репутация) добираются детерминированно:
	// прилавок не должен зависеть от того, в каком порядке чанки грузились.
	let restockSeed = ctx.runSeed >>> 0;
	for (let i = 0; i < key.length; i++) {
		restockSeed = (Math.imul(restockSeed, 31) + key.charCodeAt(i)) >>> 0;
	}
	trader.restock = (index: number) => {
		const restockRng = new SeededRandom(
			(restockSeed + Math.imul(index + 1, 0x9e3779b1)) >>> 0
		);
		return loot[Math.floor(restockRng.next() * loot.length)]();
	};
	trader.onTrade = (merchant, actor) => ctx.openTrade(merchant, actor);
	ctx.entityWorld.spawn(trader);
	ctx.debugStats.traders++;
}

/**
 * Создаёт охранника региона в точке через общий спавн врагов.
 * @param ctx - Контекст фич региона
 * @param x - Мировая координата X
 * @param y - Мировая координата Y
 * @param ignoreLimit - Не проверять общий лимит активных (патрульный комнаты)
 * @returns true, если враг создан
 */
export function spawnRegionGuard(
	ctx: RegionFeatureContext,
	x: number,
	y: number,
	ignoreLimit = false
): boolean {
	if (!ctx.regionEnemySpawner) return false;
	if (
		!ignoreLimit &&
		countActiveEnemies(ctx.entityWorld) >= EnemySpawnerSystem.MAX_ACTIVE
	) {
		return false;
	}
	const region = ctx.regionMap.regionAtWorld(x, y);
	return ctx.regionEnemySpawner.spawn(region, x, y) !== null;
}
