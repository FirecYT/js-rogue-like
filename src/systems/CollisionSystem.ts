import type { ISystem } from '../core/interfaces';
import { UpdatePhase } from '../core/interfaces';
import type { EntityWorld } from '../core/EntityWorld';
import type { WorldService } from '../services/WorldService';
import type Entity from '../entities/Entity';
import { SpatialHash } from '../world/SpatialHash';

/**
 * Система коллизий между сущностями: отталкивание при слишком малой дистанции.
 * Предотвращает наложение хитбоксов сущностей друг на друга.
 * Следует SRP: отвечает только за отталкивание сущностей, не за коллизии с тайлами.
 */
export class CollisionSystem implements ISystem {
	public readonly phase = UpdatePhase.Collision;
	public enabled = true;

	/** Минимальное расстояние между центрами сущностей в пикселях. */
	private static readonly MIN_DISTANCE = 10;
	private static readonly MIN_DISTANCE_SQ = CollisionSystem.MIN_DISTANCE * CollisionSystem.MIN_DISTANCE;

	/** Сетка соседей: проверяем только близкие пары, а не все n². */
	private readonly spatial = new SpatialHash(64);
	/** Стабильные id сущностей для дедупликации пар из соседних ячеек. */
	private readonly ids = new WeakMap<Entity, number>();
	private nextId = 0;

	/**
	 * @param entityWorld - Контейнер всех сущностей игры
	 * @param world - Сервис мира: расталкивание не должно протаскивать сущности сквозь стены
	 */
	constructor(
		private readonly entityWorld: EntityWorld,
		private readonly world: WorldService
	) {}

	/**
	 * Проверяет все пары «твёрдых» сущностей и разводит их до MIN_DISTANCE
	 * (по половине перекрытия каждой), не протаскивая сквозь стены.
	 * Пары ищутся через пространственную сетку — только соседние ячейки.
	 */
	update(): void {
		const solid = this.entityWorld.all.filter(
			(entity) => !entity.isDead() && entity.solid
		);
		this.spatial.rebuild(solid);

		for (const a of solid) {
			const neighbours = this.spatial.queryCircle(
				a.x,
				a.y,
				CollisionSystem.MIN_DISTANCE
			);
			for (const b of neighbours) {
				if (a === b || b.isDead() || !b.solid) continue;
				// Каждую пару обрабатываем один раз (id не зависят от порядка).
				if (this.idOf(a) > this.idOf(b)) continue;

				const dx = a.x - b.x;
				const dy = a.y - b.y;
				const distSq = dx * dx + dy * dy;

				if (distSq >= CollisionSystem.MIN_DISTANCE_SQ || distSq === 0) {
					continue;
				}

				const dist = Math.sqrt(distSq);
				// Ровно столько, чтобы развести центры до MIN_DISTANCE (по половине каждой)
				const push = (CollisionSystem.MIN_DISTANCE - dist) / 2;
				const ux = dx / dist;
				const uy = dy / dist;

				this.pushEntity(a, ux * push, uy * push);
				this.pushEntity(b, -ux * push, -uy * push);
			}
		}
	}

	/** Стабильный id сущности для дедупликации пар. */
	private idOf(entity: Entity): number {
		let id = this.ids.get(entity);
		if (id === undefined) {
			id = ++this.nextId;
			this.ids.set(entity, id);
		}
		return id;
	}

	/**
	 * Смещает сущность с проверкой коллизий со стенами (скольжение вдоль них).
	 */
	private pushEntity(entity: Entity, dx: number, dy: number): void {
		const next = this.world.tryMove(
			entity.x,
			entity.y,
			dx,
			dy,
			entity.width,
			entity.height
		);
		entity.x = next.x;
		entity.y = next.y;
	}

	/**
	 * Освобождение ресурсов (не требуется для этой системы).
	 */
	dispose(): void {
		// Nothing to dispose
	}
}
