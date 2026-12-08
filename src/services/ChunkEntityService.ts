import type { EntityWorld } from '../core/EntityWorld';
import type Entity from '../entities/Entity';
import { DeclarativeEntity } from '../entities/DeclarativeEntity';
import type { EntityFactory } from './EntityFactory';
import type { WorldService } from './WorldService';
import type { WeaponRuntime } from '../items/Weapon';
import { EnemyFsmController } from '../controllers/EnemyFsmController';
import { ELITE_AFFIXES } from '../content/elites';
import { eventBus } from '../events/EventBus';

/** Сохранённая сущность чанка. */
export interface SavedChunkEntity {
	/** id определения конвейера. */
	defId: string;
	x: number;
	y: number;
	hp: number;
	maxHp: number;
	/** Элитный аффикс: восстанавливает цвет и тип, статы берутся из сейва. */
	eliteAffix?: string | null;
	speedMultiplier?: number;
	armor?: number;
	/** Бонусы урона/темпа оружия и его перезарядка. */
	weaponRuntime?: WeaponRuntime;
	/** Уникальный ключ: повторная загрузка не создаёт дубль. */
	stableKey?: string;
	/** Голова босса: восстанавливается вместе со свитой и сегментами. */
	boss?: boolean;
	/** Состояние FSM на момент выгрузки (idle/chase/...). */
	aiState?: string;
	/** Домашняя точка: поводок ИИ не должен переезжать при загрузке. */
	homeX?: number;
	homeY?: number;
}

/** Состояние чанков в сейве: заселённые чанки, сущности и погибшие NPC. */
export interface ChunkSaveData {
	/** Чанки, которые уже были заселены: «chunkX:chunkY». */
	populated: string[];
	/** Уникальные сущности, которые погибли: не возрождать после загрузки. */
	deadStableKeys: string[];
	/** Сущности по ключу чанка. */
	chunks: Record<string, SavedChunkEntity[]>;
}

/** Ключ чанка для карт и сейва. */
export function chunkKey(chunkX: number, chunkY: number): string {
	return `${chunkX}:${chunkY}`;
}

/**
 * Хранилище сущностей по чанкам.
 *
 * Пока чанк загружен, его враги и NPC живут в `EntityWorld`. При выгрузке
 * сервис снимает их состояние (HP, элиту, оружие, позицию), убирает из мира
 * и держит в памяти; при повторной загрузке возвращает на место. Заселённые
 * чанки помечаются, чтобы спавнер не наполнял их заново.
 *
 * Боссы сохраняются головой: свита и сегменты пересобираются фабрикой, а
 * раненый босс возвращается с тем же HP. Уникальные NPC имеют `stableKey`,
 * по которому система фич не создаёт дубль.
 */
export class ChunkEntityService {
	/** Радиус, в котором сохранённый чанк просыпается, в чанках. */
	private static readonly WAKE_RADIUS_CHUNKS = 2;
	/**
	 * Дальше этого радиуса живой чанк засыпает, в чанках. Больше радиуса
	 * пробуждения: чанк не должен метаться между активным и спящим на
	 * границе, а враги в глубине прогрузки остаются на своих местах.
	 */
	private static readonly SLEEP_RADIUS_CHUNKS = 6;

	private readonly stored = new Map<string, SavedChunkEntity[]>();
	private readonly storedKeys = new Set<string>();
	private readonly populated = new Set<string>();
	private readonly deadKeys = new Set<string>();
	/** Уникальные ключи живых сущностей. */
	private readonly liveKeys = new Map<string, DeclarativeEntity>();
	/** Ключи сущностей, созданных фабрикой (для stableKey и смерти). */
	private readonly registry = new WeakMap<
		DeclarativeEntity,
		{ stableKey: string | null }
	>();
	private readonly unsubscribeDead: () => void;
	private readonly unsubscribeLoad: () => void;
	private readonly unsubscribeUnload: () => void;

	/**
	 * @param entityWorld - Контейнер сущностей
	 * @param entityFactory - Конвейер для восстановления мобов
	 * @param world - Мир: координаты чанков и события загрузки/выгрузки
	 * @param getControlled - Управляемое тело: его нельзя сохранять в чанк
	 */
	constructor(
		private readonly entityWorld: EntityWorld,
		private readonly entityFactory: EntityFactory,
		private readonly world: WorldService,
		private readonly getControlled: () => Entity
	) {
		this.unsubscribeDead = eventBus.on('entityDied', ({ entity }) => {
			const key = this.keyOf(entity);
			if (key) this.deadKeys.add(key);
		});
		this.unsubscribeLoad = world.onChunkLoaded((chunkX, chunkY) => {
			this.loadChunk(chunkX, chunkY);
		});
		this.unsubscribeUnload = world.onChunkUnloaded((chunkX, chunkY) => {
			this.unloadChunk(chunkX, chunkY);
		});
	}

	/**
	 * Регистрирует уникальную сущность под стабильным ключом.
	 * @param entity - Живая сущность чанка
	 * @param stableKey - Ключ дедупликации (`trader:...`, `settler:...`)
	 */
	register(entity: DeclarativeEntity, stableKey: string): void {
		this.registry.set(entity, { stableKey });
		this.liveKeys.set(stableKey, entity);
	}

	/**
	 * Уникальная сущность уже существует (жива, сохранена или погибла).
	 * Нужна системе фич, чтобы не создавать дубль после загрузки.
	 * @param stableKey - Ключ дедупликации
	 */
	isGone(stableKey: string): boolean {
		if (this.deadKeys.has(stableKey)) return true;
		if (this.storedKeys.has(stableKey)) return true;
		return this.hasLive(stableKey);
	}

	/** @param stableKey - Ключ дедупликации */
	hasLive(stableKey: string): boolean {
		const entity = this.liveKeys.get(stableKey);
		if (entity) {
			if (!entity.isDead() && this.entityWorld.all.includes(entity)) {
				return true;
			}
			this.liveKeys.delete(stableKey);
		}
		// Босс, призванный алтарём, не проходил через register: ищем по
		// домашней точке, чтобы не вернуть второго такого же после загрузки.
		if (stableKey.startsWith('boss:')) {
			for (const other of this.entityWorld.all) {
				if (
					other instanceof DeclarativeEntity &&
					!other.isDead() &&
					this.bossKey(other) === stableKey
				) {
					return true;
				}
			}
		}
		return false;
	}

	/** @param chunkX - Координата чанка X @param chunkY - Координата чанка Y */
	isPopulated(chunkX: number, chunkY: number): boolean {
		return this.populated.has(chunkKey(chunkX, chunkY));
	}

	/** @param chunkX - Координата чанка X @param chunkY - Координата чанка Y */
	markPopulated(chunkX: number, chunkY: number): void {
		this.populated.add(chunkKey(chunkX, chunkY));
	}

	/**
	 * Состояние чанков для сейва: сохранённые и живые сущности.
	 * @returns Снимок чанков
	 */
	snapshot(): ChunkSaveData {
		const chunks: Record<string, SavedChunkEntity[]> = {};
		for (const [key, list] of this.stored) {
			chunks[key] = list.map((entry) => ({ ...entry }));
		}
		const seen = new Set<string>();
		for (const entity of this.entityWorld.all) {
			if (!this.isPersistable(entity)) continue;
			if (entity.bossOwner) continue;
			const key = this.chunkKeyOf(entity);
			const entry = this.serialize(entity);
			if (!entry) continue;
			if (entry.stableKey) {
				if (seen.has(entry.stableKey)) continue;
				seen.add(entry.stableKey);
			}
			const list = chunks[key] ?? [];
			list.push(entry);
			chunks[key] = list;
		}
		return {
			populated: [...this.populated],
			deadStableKeys: [...this.deadKeys],
			chunks,
		};
	}

	/**
	 * Восстанавливает сохранённые чанки. Сущности вернутся в мир при
	 * загрузке соответствующего чанка.
	 * @param data - Снимок чанков из сейва
	 */
	restore(data: ChunkSaveData | undefined): void {
		this.stored.clear();
		this.storedKeys.clear();
		this.populated.clear();
		this.deadKeys.clear();
		this.liveKeys.clear();
		if (!data) return;
		for (const key of data.populated) {
			if (this.isChunkKey(key)) this.populated.add(key);
		}
		for (const key of data.deadStableKeys) this.deadKeys.add(key);
		for (const [key, list] of Object.entries(data.chunks)) {
			if (!this.isChunkKey(key)) continue;
			const entries = list.filter((entry) => this.isValidEntry(entry));
			if (entries.length === 0) continue;
			this.stored.set(key, entries);
			for (const entry of entries) {
				if (entry.stableKey) this.storedKeys.add(entry.stableKey);
			}
		}
	}

	/**
	 * Восстанавливает сущностей загруженного чанка, если он рядом с игроком.
	 * Далёкие чанки остаются в памяти и проснутся через `stream()`.
	 */
	private loadChunk(chunkX: number, chunkY: number): void {
		if (!this.isNearChunk(chunkX, chunkY)) return;
		this.spawnStoredChunk(chunkX, chunkY);
	}

	/**
	 * Проверяет, находится ли чанк в радиусе пробуждения от игрока.
	 * @param chunkX - Координата чанка X
	 * @param chunkY - Координата чанка Y
	 * @param radius - Радиус в чанках
	 */
	isNearChunk(
		chunkX: number,
		chunkY: number,
		radius = ChunkEntityService.WAKE_RADIUS_CHUNKS
	): boolean {
		return this.chunkDistance(chunkX, chunkY) <= radius;
	}

	/**
	 * Останется ли чанк в активной симуляции: он ближе радиуса сна.
	 * Спавнер использует это, чтобы лимит активных врагов действовал ровно
	 * на те чанки, чьи сущности не будут усыплены в этом же проходе.
	 * @param chunkX - Координата чанка X
	 * @param chunkY - Координата чанка Y
	 */
	willStayActive(chunkX: number, chunkY: number): boolean {
		return (
			this.chunkDistance(chunkX, chunkY) <=
			ChunkEntityService.SLEEP_RADIUS_CHUNKS
		);
	}

	/**
	 * Усыпляет только что заселённый далёкий чанк: сущности остаются в
	 * памяти, но уходят из симуляции. Рядом с игроком чанк остаётся живым.
	 */
	settleChunk(chunkX: number, chunkY: number): void {
		if (this.willStayActive(chunkX, chunkY)) {
			return;
		}
		this.unloadChunk(chunkX, chunkY);
	}

	/**
	 * Стриминг активных/спящих чанков: будит сохранённые чанки у игрока и
	 * усыпляет живые, которые остались далеко. Вызывается каждый тик.
	 */
	stream(): void {
		const target = this.getControlled();
		const { chunkX, chunkY } = this.world.worldToChunk(target.x, target.y);
		for (const key of [...this.stored.keys()]) {
			const [x, y] = key.split(':').map(Number);
			if (
				Math.hypot(x - chunkX, y - chunkY) <=
				ChunkEntityService.WAKE_RADIUS_CHUNKS
			) {
				this.spawnStoredChunk(x, y);
			}
		}

		const far = new Set<string>();
		for (const entity of this.entityWorld.all) {
			if (!this.isPersistable(entity)) continue;
			if (entity.bossOwner) continue;
			const key = this.chunkKeyOf(entity);
			const [x, y] = key.split(':').map(Number);
			if (
				Math.hypot(x - chunkX, y - chunkY) >
				ChunkEntityService.SLEEP_RADIUS_CHUNKS
			) {
				far.add(key);
			}
		}
		for (const key of far) {
			const [x, y] = key.split(':').map(Number);
			this.unloadChunk(x, y);
		}
	}

	/** Восстанавливает сущностей конкретного сохранённого чанка. */
	private spawnStoredChunk(chunkX: number, chunkY: number): void {
		const key = chunkKey(chunkX, chunkY);
		const entries = this.stored.get(key);
		if (!entries) return;
		this.stored.delete(key);
		for (const entry of entries) {
			if (entry.stableKey) this.storedKeys.delete(entry.stableKey);
			if (entry.stableKey && this.hasLive(entry.stableKey)) continue;
			this.spawnEntry(entry);
		}
	}

	/** Сохраняет и убирает сущностей выгружаемого чанка. */
	private unloadChunk(chunkX: number, chunkY: number): void {
		const key = chunkKey(chunkX, chunkY);
		const entries: SavedChunkEntity[] = [];
		const remove: Entity[] = [];
		for (const entity of [...this.entityWorld.all]) {
			if (!(entity instanceof DeclarativeEntity)) continue;
			// Сегменты и охрана уезжают вместе с головой босса.
			if (entity.bossOwner) continue;
			if (!this.isPersistable(entity)) continue;
			if (this.chunkKeyOf(entity) !== key) continue;
			const entry = this.serialize(entity);
			if (entry) entries.push(entry);
			remove.push(entity);
			if (entity.definition.boss) {
				for (const owned of this.entityWorld.all) {
					if (
						owned instanceof DeclarativeEntity &&
						owned.bossOwner === entity
					) {
						remove.push(owned);
					}
				}
			}
		}
		const unique = new Set(remove);
		for (const entity of unique) this.forgetLive(entity);
		for (const entity of unique) this.entityWorld.remove(entity);
		if (entries.length > 0) {
			this.stored.set(key, entries);
			for (const entry of entries) {
				if (entry.stableKey) this.storedKeys.add(entry.stableKey);
			}
		} else {
			this.stored.delete(key);
		}
	}

	/** Создаёт сущность из снимка и возвращает ей состояние. */
	private spawnEntry(entry: SavedChunkEntity): void {
		let entity: DeclarativeEntity;
		try {
			entity = entry.boss
				? this.entityFactory.spawnBoss(entry.defId, entry.x, entry.y)
				: this.entityFactory.spawn(entry.defId, entry.x, entry.y);
		} catch {
			// Определение исчезло из контента: старый сейв не должен падать.
			return;
		}
		entity.maxHP = Math.max(1, entry.maxHp);
		entity.setHP(entry.hp);
		if (entry.speedMultiplier && entry.speedMultiplier > 0) {
			entity.speedMultiplier = entry.speedMultiplier;
		}
		if (entry.armor !== undefined) entity.armor = Math.max(0, entry.armor);
		if (entry.eliteAffix) {
			entity.eliteAffix = entry.eliteAffix;
			entity.colorOverride =
				ELITE_AFFIXES.find((affix) => affix.id === entry.eliteAffix)?.color ??
				entity.colorOverride;
		}
		entity.spawnX = entry.homeX ?? entry.x;
		entity.spawnY = entry.homeY ?? entry.y;
		const weapon = entity.inventory.weapon;
		if (weapon && entry.weaponRuntime) {
			weapon.restoreRuntime(entry.weaponRuntime);
		}
		if (entry.aiState && entity.controller instanceof EnemyFsmController) {
			entity.controller.state = entry.aiState as EnemyFsmController['state'];
		}
		if (entry.stableKey) this.register(entity, entry.stableKey);
	}

	/** Собирает снимок живой сущности. */
	private serialize(entity: DeclarativeEntity): SavedChunkEntity | null {
		if (!entity.definition?.id) return null;
		const weapon = entity.inventory.weapon;
		return {
			defId: entity.definition.id,
			x: entity.x,
			y: entity.y,
			hp: Math.max(0, entity.getHP()),
			maxHp: Math.max(1, entity.maxHP),
			eliteAffix: entity.eliteAffix ?? undefined,
			speedMultiplier: entity.speedMultiplier,
			armor: entity.armor,
			weaponRuntime: weapon?.snapshotRuntime(),
			stableKey: this.keyOf(entity) ?? undefined,
			boss: entity.definition.boss ? true : undefined,
			aiState:
				entity.controller instanceof EnemyFsmController
					? entity.controller.state
					: undefined,
			homeX: entity.spawnX,
			homeY: entity.spawnY,
		};
	}

	/** Подходит ли сущность для чанкового сейва. */
	private isPersistable(entity: Entity): entity is DeclarativeEntity {
		if (!(entity instanceof DeclarativeEntity)) return false;
		if (entity === this.getControlled()) return false;
		if (entity.isDead()) return false;
		return Boolean(entity.definition?.id);
	}

	/** Стабильный ключ сущности (регистрация или уникальный босс). */
	private keyOf(entity: Entity): string | null {
		if (entity instanceof DeclarativeEntity) {
			const registered = this.registry.get(entity);
			if (registered?.stableKey) return registered.stableKey;
			if (entity.definition.boss) return this.bossKey(entity);
		}
		return null;
	}

	/** Ключ босса по определению и домашней точке. */
	private bossKey(entity: DeclarativeEntity): string {
		return `boss:${entity.definition.id}:${Math.round(entity.spawnX)}:${Math.round(entity.spawnY)}`;
	}

	private chunkKeyOf(entity: Entity): string {
		const { chunkX, chunkY } = this.world.worldToChunk(entity.x, entity.y);
		return chunkKey(chunkX, chunkY);
	}

	/** Расстояние от чанка до текущего чанка игрока, в чанках. */
	private chunkDistance(chunkX: number, chunkY: number): number {
		const target = this.getControlled();
		const player = this.world.worldToChunk(target.x, target.y);
		return Math.hypot(chunkX - player.chunkX, chunkY - player.chunkY);
	}

	private forgetLive(entity: Entity): void {
		if (!(entity instanceof DeclarativeEntity)) return;
		const key = this.keyOf(entity);
		if (key && this.liveKeys.get(key) === entity) this.liveKeys.delete(key);
	}

	private isChunkKey(key: string): boolean {
		return /^-?\d+:-?\d+$/.test(key);
	}

	private isValidEntry(entry: SavedChunkEntity): boolean {
		return (
			typeof entry?.defId === 'string' &&
			entry.defId.length > 0 &&
			Number.isFinite(entry.x) &&
			Number.isFinite(entry.y) &&
			Number.isFinite(entry.hp) &&
			Number.isFinite(entry.maxHp)
		);
	}

	/** Освобождение ресурсов: отписки от событий. */
	dispose(): void {
		this.unsubscribeDead();
		this.unsubscribeLoad();
		this.unsubscribeUnload();
	}
}
