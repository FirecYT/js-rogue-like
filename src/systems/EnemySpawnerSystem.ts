import type { ISystem } from '../core/interfaces';
import { UpdatePhase } from '../core/interfaces';
import type { EntityWorld } from '../core/EntityWorld';
import type Entity from '../entities/Entity';
import type { WorldService } from '../services/WorldService';
import type { EntityFactory } from '../services/EntityFactory';
import type { RegionMap } from '../services/RegionMap';
import type { ChunkEntityService } from '../services/ChunkEntityService';
import { getEntityDefinition } from '../content/entities/definitions';
import { pickWeightedSpawn } from '../content/spawns';
import { DeclarativeEntity } from '../entities/DeclarativeEntity';
import type { BunkerPowerService } from '../services/BunkerPowerService';
import type { ThreatService } from '../services/ThreatService';
import { applyRandomEliteAffix } from '../content/elites';
import { applyThreatScale } from '../content/threat';
import type { ThreatScale } from '../content/threat';
import { SeededRandom, createSeedFromCoords } from '@firec/map-module';

/** Точка безопасной зоны (торговца): спавн врагов рядом запрещён. */
export interface SafeZone {
	x: number;
	y: number;
	radius: number;
}

/** Число живых рядовых врагов (без боссов и сегментов). */
export function countActiveEnemies(entityWorld: EntityWorld): number {
	let count = 0;
	for (const entity of entityWorld.all) {
		if (
			entity instanceof DeclarativeEntity &&
			entity.definition.ai &&
			!entity.definition.boss &&
			!entity.isDead()
		) {
			count++;
		}
	}
	return count;
}

/**
 * Заселение чанков биома: при загрузке нового чанка создаёт в нём группу
 * врагов из таблицы спавна региона. Спавн привязан к чанку, а не к кольцу
 * вокруг игрока: зачищенный чанк не наполняется заново, а выгруженные враги
 * ждут в `ChunkEntityService` до возвращения.
 *
 * Бункер наполняется не чанковым спавном, а комнатными `BunkerSpawner`,
 * которые просыпаются по тревоге камер.
 */
export class EnemySpawnerSystem implements ISystem {
	public readonly phase = UpdatePhase.Spawner;
	public enabled = true;

	/** Предел одновременных рядовых врагов (боссы не считаются). */
	public static readonly MAX_ACTIVE = 80;
	/** Минимальная дистанция спавна от игрока, px. */
	private static readonly MIN_SPAWN_DISTANCE = 300;
	/** Не больше стольких чанков заселяем за один проход. */
	private static readonly CHUNKS_PER_PASS = 3;
	/** Как часто разбираем очередь чанков, тики. */
	private static readonly POPULATE_INTERVAL = 12;
	/** Радиус очереди вокруг игрока в чанках: дальние подождут. */
	private static readonly QUEUE_RADIUS_CHUNKS = 4;
	/** Как часто проверяем уже загруженные, но ещё не заселённые чанки. */
	private static readonly SCAN_INTERVAL = 60;

	private spawnTimer = 0;
	private scanTimer = 0;
	private readonly pending: string[] = [];
	private readonly pendingSet = new Set<string>();
	private readonly unsubscribeLoad: () => void;
	private readonly unsubscribeUnload: () => void;

	/**
	 * @param getTarget - Текущая управляемая сущность
	 * @param entityWorld - Контейнер сущностей
	 * @param world - Мир: координаты чанков и проходимость
	 * @param regionMap - Карта регионов: таблица спавна региона
	 * @param entityFactory - Конвейер сущностей
	 * @param getSafeZones - Безопасные зоны торговцев и домов
	 * @param threat - Кривая опасности долгого забега
	 * @param bunkerPower - Питание и тревога бункера
	 * @param chunkEntities - Реестр заселённых чанков и сохранённых сущностей
	 * @param runSeed - Seed забега для детерминированного заселения
	 */
	constructor(
		private readonly getTarget: () => Entity,
		private readonly entityWorld: EntityWorld,
		private readonly world: WorldService,
		private readonly regionMap: RegionMap,
		private readonly entityFactory: EntityFactory,
		private readonly getSafeZones: () => readonly SafeZone[],
		private readonly threat: ThreatService,
		private readonly bunkerPower?: BunkerPowerService,
		private readonly chunkEntities?: ChunkEntityService,
		private readonly runSeed = 0
	) {
		this.unsubscribeLoad = world.onChunkLoaded((chunkX, chunkY) => {
			this.queueChunk(chunkX, chunkY);
		});
		this.unsubscribeUnload = world.onChunkUnloaded((chunkX, chunkY) => {
			this.forgetChunk(chunkX, chunkY);
		});
	}

	/** Наполняет очередь ближайшие к игроку загруженные чанки. */
	update(): void {
		this.bunkerPower?.tick();
		this.scanTimer--;
		if (this.scanTimer <= 0) {
			this.scanTimer = EnemySpawnerSystem.SCAN_INTERVAL;
			this.queueNearbyChunks();
		}
		this.spawnTimer--;
		if (this.spawnTimer > 0) return;
		this.spawnTimer = EnemySpawnerSystem.POPULATE_INTERVAL;

		const target = this.getTarget();
		const region = this.regionMap.regionAtWorld(target.x, target.y);
		if (region.safe) return;
		if (countActiveEnemies(this.entityWorld) >= EnemySpawnerSystem.MAX_ACTIVE) {
			return;
		}
		this.populatePending(target);
	}

	/** Ставит в очередь загруженные чанки в радиусе вокруг игрока. */
	private queueNearbyChunks(): void {
		if (!this.chunkEntities) return;
		for (const chunk of this.world.getLoadedChunks()) {
			this.queueChunk(chunk.x, chunk.y);
		}
	}

	/** Ставит загруженный чанк в очередь, если он ещё не заселён. */
	private queueChunk(chunkX: number, chunkY: number): void {
		if (!this.chunkEntities) return;
		if (this.chunkEntities.isPopulated(chunkX, chunkY)) return;
		const region = this.regionMap.regionAtChunk(chunkX, chunkY);
		if (region.safe) return;
		const target = this.getTarget();
		const chunkPixels = this.world.config.chunkSize * this.world.config.tileSize;
		const centerX = chunkX * chunkPixels + chunkPixels / 2;
		const centerY = chunkY * chunkPixels + chunkPixels / 2;
		const maxDistance =
			chunkPixels * EnemySpawnerSystem.QUEUE_RADIUS_CHUNKS;
		if (Math.hypot(centerX - target.x, centerY - target.y) > maxDistance) {
			return;
		}
		const key = `${chunkX}:${chunkY}`;
		if (this.pendingSet.has(key)) return;
		this.pendingSet.add(key);
		this.pending.push(key);
	}

	/** Убирает выгруженный чанк из очереди: заселим при новой загрузке. */
	private forgetChunk(chunkX: number, chunkY: number): void {
		const key = `${chunkX}:${chunkY}`;
		if (!this.pendingSet.delete(key)) return;
		const index = this.pending.indexOf(key);
		if (index !== -1) this.pending.splice(index, 1);
	}

	/** Заселяет до нескольких ближайших чанков из очереди. */
	private populatePending(target: Entity): void {
		const chunkPixels = this.world.config.chunkSize * this.world.config.tileSize;
		const rank = (key: string): number => {
			const [chunkX, chunkY] = key.split(':').map(Number);
			const centerX = chunkX * chunkPixels + chunkPixels / 2;
			const centerY = chunkY * chunkPixels + chunkPixels / 2;
			return Math.hypot(centerX - target.x, centerY - target.y);
		};
		this.pending.sort((a, b) => rank(a) - rank(b));

		for (let processed = 0; processed < EnemySpawnerSystem.CHUNKS_PER_PASS; ) {
			const key = this.pending[0];
			if (!key) return;
			if (countActiveEnemies(this.entityWorld) >= EnemySpawnerSystem.MAX_ACTIVE) {
				return;
			}
			this.pending.shift();
			this.pendingSet.delete(key);
			const [chunkX, chunkY] = key.split(':').map(Number);
			const done = this.populateChunk(chunkX, chunkY, target);
			if (!done) {
				// Не хватило места/лимита: вернём в очередь и попробуем позже.
				this.pendingSet.add(key);
				this.pending.push(key);
			}
			processed++;
		}
	}

	/**
	 * Заселяет один чанк по детерминированному seed'у.
	 * @returns true, если чанк можно пометить заселённым
	 */
	private populateChunk(
		chunkX: number,
		chunkY: number,
		target: Entity
	): boolean {
		const marker = this.chunkEntities;
		if (!marker) return true;
		if (marker.isPopulated(chunkX, chunkY)) return true;

		const region = this.regionMap.regionAtChunk(chunkX, chunkY);
		if (region.safe || region.spawns.length === 0) {
			marker.markPopulated(chunkX, chunkY);
			return true;
		}
		// Бункер: охрану поднимают комнатные спавнеры по тревоге камер.
		if (region.id === 'bunker') {
			marker.markPopulated(chunkX, chunkY);
			return true;
		}

		const danger = region.danger ?? 0;
		const scale = this.threat.getScale(danger);
		const rng = new SeededRandom(
			createSeedFromCoords(chunkX, chunkY, this.runSeed)
		);
		const count = Math.max(
			1,
			Math.min(5, Math.round(1 + danger * 2 + rng.next()))
		);
		const chunkPixels = this.world.config.chunkSize * this.world.config.tileSize;
		const originX = chunkX * chunkPixels;
		const originY = chunkY * chunkPixels;
		const pad = 48;
		let spawned = 0;

		for (let i = 0; i < count; i++) {
			if (
				countActiveEnemies(this.entityWorld) >=
				EnemySpawnerSystem.MAX_ACTIVE
			) {
				break;
			}
			const defId = pickWeightedSpawn(region.spawns, () => rng.next());
			if (!defId) break;
			if (this.spawnInChunk(defId, originX, originY, chunkPixels, pad, target, scale, rng)) {
				spawned++;
			}
		}

		if (spawned === 0 && region.spawns.length > 0) {
			// Чанк может быть застроен стенами: не крутим его в очереди вечно.
			const passable = this.world.isPassable(
				originX + chunkPixels / 2,
				originY + chunkPixels / 2
			);
			if (!passable) {
				marker.markPopulated(chunkX, chunkY);
				return true;
			}
		}
		marker.markPopulated(chunkX, chunkY);
		return true;
	}

	/** Пытается поставить врага в проходимую точку внутри чанка. */
	private spawnInChunk(
		defId: string,
		originX: number,
		originY: number,
		chunkPixels: number,
		pad: number,
		target: Entity,
		scale: ThreatScale,
		rng: SeededRandom
	): boolean {
		const safeMargin = getEntityDefinition(defId).ai?.kind === 'enemy' ? 240 : 0;
		for (let attempt = 0; attempt < 8; attempt++) {
			const x = originX + pad + rng.next() * (chunkPixels - pad * 2);
			const y = originY + pad + rng.next() * (chunkPixels - pad * 2);
			if (!this.world.isPassable(x, y)) continue;
			if (
				Math.hypot(x - target.x, y - target.y) <
				EnemySpawnerSystem.MIN_SPAWN_DISTANCE
			) {
				continue;
			}
			if (this.inSafeZone(x, y, safeMargin)) continue;

			const spawned = this.entityFactory.spawn(defId, x, y);
			applyThreatScale(spawned, scale);
			if (rng.next() < scale.eliteChance) {
				applyRandomEliteAffix(spawned, () => rng.next());
			}
			return true;
		}
		return false;
	}

	/**
	 * Проверяет попадание точки в безопасную зону торговца.
	 * @param x - Координата X
	 * @param y - Координата Y
	 * @param margin - Дополнительный отступ (радиус блуждания FSM-врагов)
	 * @returns true, если спавн здесь запрещён
	 */
	private inSafeZone(x: number, y: number, margin = 0): boolean {
		for (const zone of this.getSafeZones()) {
			if (Math.hypot(zone.x - x, zone.y - y) < zone.radius + margin) return true;
		}
		return false;
	}

	/** Освобождает подписки на чанки. */
	dispose(): void {
		this.unsubscribeLoad();
		this.unsubscribeUnload();
	}
}
