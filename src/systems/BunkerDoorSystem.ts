import type { ISystem } from '../core/interfaces';
import { UpdatePhase } from '../core/interfaces';
import type { EntityWorld } from '../core/EntityWorld';
import type Entity from '../entities/Entity';
import type { WorldService } from '../services/WorldService';
import type { RegionMap } from '../services/RegionMap';
import type { BunkerPowerService } from '../services/BunkerPowerService';
import { TILES } from '../map/Types';
import {
	BUNKER_ARENA_HALF,
	regionCenterTile,
} from '../map/generation/structures';
import {
	BUNKER_DOOR_WIDTH,
	BUNKER_ROOM_TILES,
	bunkerDoorGap,
} from '../map/generation/BunkerGenerator';

/** Насколько близко сущность должна стоять к тайлу, чтобы дверь не закрылась. */
const OCCUPANCY_RADIUS = 14;

/**
 * Гермодвери бункера: во время тревоги внутренние проёмы комнат закрываются,
 * отрезая игрока от соседних помещений. Когда тревога стихает, двери снова
 * открываются. Вне тревоги бункер остаётся проходимым.
 *
 * Двери не трогают внешний контур, арену Смотрителя и тайлы, занятые
 * сущностями, поэтому игрока и врагов нельзя замуровать в стене.
 */
export class BunkerDoorSystem implements ISystem {
	public readonly phase = UpdatePhase.Spawner;
	public enabled = true;

	/** Идёт ли тревога на прошлом тике. */
	private alarm = false;
	/** Чанки, которые система видела (для повторного закрытия на тревоге). */
	private readonly chunks = new Set<string>();
	/** Ключи `gx:gy` тайлов, закрытых именно этой системой. */
	private readonly sealed = new Set<string>();
	private unsubscribe: (() => void) | null = null;

	/**
	 * @param world - Сервис мира для чтения и замены тайлов
	 * @param regionMap - Карта регионов: система работает только в бункере
	 * @param power - Питание и тревога бункера
	 * @param entityWorld - Сущности для проверки занятости тайла
	 * @param getControlled - Текущее управляемое тело
	 */
	constructor(
		private readonly world: WorldService,
		private readonly regionMap: RegionMap,
		private readonly power: BunkerPowerService,
		private readonly entityWorld: EntityWorld,
		private readonly getControlled: () => Entity
	) {
		for (const chunk of world.getLoadedChunks()) {
			this.chunks.add(`${chunk.x}:${chunk.y}`);
		}
		this.unsubscribe = world.onChunkLoaded((chunkX, chunkY) => {
			this.chunks.add(`${chunkX}:${chunkY}`);
			if (this.alarm) this.sealChunk(chunkX, chunkY);
		});
	}

	/** Закрывает/открывает двери на смене состояния тревоги. */
	update(): void {
		const alarm = this.power.isAlarmActive();
		if (alarm === this.alarm) return;
		this.alarm = alarm;

		if (alarm) {
			for (const key of this.chunks) {
				const [chunkX, chunkY] = key.split(':').map(Number);
				this.sealChunk(chunkX, chunkY);
			}
		} else {
			this.openAll();
		}
	}

	/**
	 * Закрывает все внутренние проёмы комнат в чанке.
	 * @param chunkX - Координата чанка X
	 * @param chunkY - Координата чанка Y
	 */
	private sealChunk(chunkX: number, chunkY: number): void {
		const region = this.regionMap.regionAtChunk(chunkX, chunkY);
		const rect = this.regionMap.regionRect(region.id);
		if (!region.features.includes('bunker') || !rect) return;

		const x0 = rect.x * 16;
		const y0 = rect.y * 16;
		const x1 = (rect.x + rect.w) * 16 - 1;
		const y1 = (rect.y + rect.h) * 16 - 1;
		const arena = regionCenterTile(rect);

		const minTx = chunkX * 16;
		const maxTx = minTx + 15;
		const minTy = chunkY * 16;
		const maxTy = minTy + 15;

		const firstCellX = Math.floor(minTx / BUNKER_ROOM_TILES);
		const lastCellX = Math.floor(maxTx / BUNKER_ROOM_TILES);
		const firstCellY = Math.floor(minTy / BUNKER_ROOM_TILES);
		const lastCellY = Math.floor(maxTy / BUNKER_ROOM_TILES);

		for (let cellX = firstCellX; cellX <= lastCellX; cellX++) {
			for (let cellY = firstCellY; cellY <= lastCellY; cellY++) {
				const { gapX, gapY } = bunkerDoorGap(cellX, cellY);
				const originX = cellX * BUNKER_ROOM_TILES;
				const originY = cellY * BUNKER_ROOM_TILES;

				for (let i = 0; i < BUNKER_DOOR_WIDTH; i++) {
					this.sealTile(
						originX + gapX + i,
						originY,
						minTx,
						maxTx,
						minTy,
						maxTy,
						x0,
						y0,
						x1,
						y1,
						arena
					);
					this.sealTile(
						originX,
						originY + gapY + i,
						minTx,
						maxTx,
						minTy,
						maxTy,
						x0,
						y0,
						x1,
						y1,
						arena
					);
				}
			}
		}
	}

	/**
	 * Закрывает один тайл проёма, если он проходим, не занят и не на арене.
	 */
	private sealTile(
		gx: number,
		gy: number,
		minTx: number,
		maxTx: number,
		minTy: number,
		maxTy: number,
		x0: number,
		y0: number,
		x1: number,
		y1: number,
		arena: { x: number; y: number }
	): void {
		if (gx < minTx || gx > maxTx || gy < minTy || gy > maxTy) return;
		// Внешние стены и ворота не трогаем — только внутренние проёмы.
		if (gx <= x0 || gx >= x1 || gy <= y0 || gy >= y1) return;
		if (
			Math.abs(gx - arena.x) <= BUNKER_ARENA_HALF &&
			Math.abs(gy - arena.y) <= BUNKER_ARENA_HALF
		) {
			return;
		}

		const key = `${gx}:${gy}`;
		if (this.sealed.has(key)) return;

		const size = this.world.config.tileSize;
		const wx = gx * size + size / 2;
		const wy = gy * size + size / 2;
		if (!this.world.isPassable(wx, wy)) return;

		const body = this.getControlled();
		if (
			Math.abs(body.x - wx) < OCCUPANCY_RADIUS &&
			Math.abs(body.y - wy) < OCCUPANCY_RADIUS
		) {
			return;
		}
		for (const entity of this.entityWorld.all) {
			if (entity === body || entity.isDead()) continue;
			if (
				Math.abs(entity.x - wx) < OCCUPANCY_RADIUS &&
				Math.abs(entity.y - wy) < OCCUPANCY_RADIUS
			) {
				return;
			}
		}

		if (this.world.setTileAt(wx, wy, TILES.WALL)) {
			this.sealed.add(key);
		}
	}

	/** Открывает все тайлы, закрытые системой. */
	private openAll(): void {
		const size = this.world.config.tileSize;
		for (const key of this.sealed) {
			const [gx, gy] = key.split(':').map(Number);
			this.world.setTileAt(
				gx * size + size / 2,
				gy * size + size / 2,
				TILES.FLOOR
			);
		}
		this.sealed.clear();
	}

	/** Освобождение ресурсов: снимает подписку на загрузку чанков. */
	dispose(): void {
		this.unsubscribe?.();
		this.unsubscribe = null;
	}
}
