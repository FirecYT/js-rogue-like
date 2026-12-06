import type { ISystem } from '../core/interfaces';
import { UpdatePhase } from '../core/interfaces';
import type { EntityWorld } from '../core/EntityWorld';
import type Entity from '../entities/Entity';
import type { WorldService } from '../services/WorldService';
import type { EntityFactory } from '../services/EntityFactory';
import type { RegionMap } from '../services/RegionMap';
import type { RegionSpawnEntry } from '../content/regions/definitions';
import { getEntityDefinition } from '../content/entities/definitions';
import { DeclarativeEntity } from '../entities/DeclarativeEntity';
import { EnemyFsmController } from '../controllers/EnemyFsmController';
import type { BunkerPowerService } from '../services/BunkerPowerService';
import type { ThreatService } from '../services/ThreatService';
import { applyRandomEliteAffix } from '../content/elites';
import { applyThreatScale } from '../content/threat';
import type { ThreatScale } from '../content/threat';

/** Точка безопасной зоны (торговца): спавн врагов рядом запрещён. */
export interface SafeZone {
	x: number;
	y: number;
	radius: number;
}

/**
 * Спавнер мобов биома: периодически создаёт врагов из таблицы спавна
 * текущей зоны (конвейер сущностей) в проходимых точках кольца вокруг
 * игрока, минуя безопасные зоны торговцев.
 */
export class EnemySpawnerSystem implements ISystem {
	public readonly phase = UpdatePhase.Spawner;
	public enabled = true;

	/** Минимальная дистанция спавна от игрока. */
	private static readonly MIN_SPAWN_DISTANCE = 300;
	/** Максимальная дистанция спавна от игрока. */
	private static readonly MAX_SPAWN_DISTANCE = 500;
	/** Предел одновременных рядовых врагов (боссы не считаются). */
	private static readonly MAX_ACTIVE = 80;
	/** Дальше этого от игрока спокойный враг выгружается из мира. */
	private static readonly DESPAWN_DISTANCE = 2000;

	private spawnCooldown = 0;

	/**
	 * @param getTarget - Текущая управляемая сущность, вокруг которой спавнятся враги
	 * @param entityWorld - Контейнер сущностей для добавления новых врагов
	 * @param world - Сервис мира для проверки проходимости позиций спавна
	 * @param regionMap - Карта регионов: таблица спавна текущего региона
	 * @param entityFactory - Конвейер сущностей для создания мобов
	 * @param getSafeZones - Безопасные зоны торговцев
	 * @param threat - Кривая опасности долгого забега
	 * @param bunkerPower - Питание и тревога бункера
	 */
	constructor(
		private readonly getTarget: () => Entity,
		private readonly entityWorld: EntityWorld,
		private readonly world: WorldService,
		private readonly regionMap: RegionMap,
		private readonly entityFactory: EntityFactory,
		private readonly getSafeZones: () => readonly SafeZone[],
		private readonly threat: ThreatService,
		private readonly bunkerPower?: BunkerPowerService
	) {}

	/**
	 * Выбирает определение моба текущей зоны по весам и спавнит в кольце.
	 */
	update(): void {
		this.bunkerPower?.tick();
		this.spawnCooldown--;
		if (this.spawnCooldown > 0) return;

		const target = this.getTarget();
		// Деспавн далёких спокойных врагов: они не должны копиться вечно.
		this.cullDistant(target);

		const region = this.regionMap.regionAtWorld(target.x, target.y);
		if (region.safe) return;
		if (this.activeEnemyCount() >= EnemySpawnerSystem.MAX_ACTIVE) return;

		// Долгий забег: мир сгущается, волны приходят чаще. Глубина
		// региона добавляет шаги угрозы сверх времени.
		const scale = this.threat.getScale(region.danger ?? 0);
		this.spawnCooldown = scale.spawnInterval;

		// Бункер: тревога (от камер или отключения питания) удваивает поток;
		// после отключения питания и затухания тревоги охрана уходит.
		let spawnCount = 1;
		if (region.id === 'bunker' && this.bunkerPower) {
			if (this.bunkerPower.isAlarmActive()) {
				spawnCount = 2;
			} else if (!this.bunkerPower.powered) {
				return;
			}
		}

		for (let i = 0; i < spawnCount; i++) {
			this.spawnOne(region.spawns, target, scale);
		}
	}

	/**
	 * Спавнит одного врага из таблицы региона в проходимой точке кольца.
	 * @param spawns - Таблица спавна региона
	 * @param target - Точка, вокруг которой спавним
	 * @param scale - Множители угрозы для этого региона
	 */
	private spawnOne(
		spawns: readonly RegionSpawnEntry[],
		target: Entity,
		scale: ThreatScale
	): void {
		const defId = this.pickSpawn(spawns);
		if (!defId) return;
		// FSM-враги блуждают в покое: держим спавн дальше от безопасных зон,
		// чтобы патруль не заходил в дома торговцев
		const safeMargin = getEntityDefinition(defId).ai?.kind === 'enemy' ? 240 : 0;

		for (let attempt = 0; attempt < 6; attempt++) {
			const angle = Math.random() * Math.PI * 2;
			const distance =
				EnemySpawnerSystem.MIN_SPAWN_DISTANCE +
				Math.random() *
					(EnemySpawnerSystem.MAX_SPAWN_DISTANCE -
						EnemySpawnerSystem.MIN_SPAWN_DISTANCE);
			const x = target.x + Math.cos(angle) * distance;
			const y = target.y + Math.sin(angle) * distance;

			if (!this.world.isPassable(x, y)) continue;
			if (this.inSafeZone(x, y, safeMargin)) continue;

			const spawned = this.entityFactory.spawn(defId, x, y);
			// Сначала угроза забега, потом элита: аффиксы умножаются поверх
			// базовых характеристик волны, а не наоборот.
			applyThreatScale(spawned, scale);
			if (Math.random() < scale.eliteChance) {
				applyRandomEliteAffix(spawned);
			}
			return;
		}
	}

	/**
	 * Выгружает далёких рядовых врагов, которые не втянуты в бой.
	 * Боссы, сегменты и управляемое тело не трогаем.
	 * @param target - Текущая управляемая сущность
	 */
	private cullDistant(target: Entity): void {
		for (const entity of [...this.entityWorld.all]) {
			if (!(entity instanceof DeclarativeEntity)) continue;
			if (entity === target || entity.isDead()) continue;
			if (entity.definition.boss || !entity.definition.ai) continue;
			// Агрессивных не выгружаем: игрок может вернуться в бой.
			if (
				entity.controller instanceof EnemyFsmController &&
				entity.controller.state !== 'idle' &&
				entity.controller.state !== 'return'
			) {
				continue;
			}
			if (
				Math.hypot(entity.x - target.x, entity.y - target.y) >
				EnemySpawnerSystem.DESPAWN_DISTANCE
			) {
				this.entityWorld.remove(entity);
			}
		}
	}

	/** Число живых рядовых врагов (без боссов и сегментов). */
	private activeEnemyCount(): number {
		let count = 0;
		for (const entity of this.entityWorld.all) {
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
	 * Взвешенный выбор определения моба из таблицы биома.
	 * @param spawns - Таблица спавна биома
	 * @returns id определения или null (пустая таблица)
	 */
	private pickSpawn(spawns: readonly RegionSpawnEntry[]): string | null {
		const total = spawns.reduce((sum, entry) => sum + entry.weight, 0);
		if (total <= 0) return null;
		let roll = Math.random() * total;
		for (const entry of spawns) {
			roll -= entry.weight;
			if (roll <= 0) return entry.defId;
		}
		return spawns[spawns.length - 1].defId;
	}

	/**
	 * Проверяет попадание точки в безопасную зону торговца.
	 * @param x - Координата X
	 * @param y - Координата Y
	 * @param margin - Дополнительный отступ (радиус блуждания FSM-врагов в покое)
	 * @returns true, если спавн здесь запрещён
	 */
	private inSafeZone(x: number, y: number, margin = 0): boolean {
		for (const zone of this.getSafeZones()) {
			if (Math.hypot(zone.x - x, zone.y - y) < zone.radius + margin) return true;
		}
		return false;
	}

	/**
	 * Освобождение ресурсов (не требуется).
	 */
	dispose(): void {
		// Nothing to dispose
	}
}
