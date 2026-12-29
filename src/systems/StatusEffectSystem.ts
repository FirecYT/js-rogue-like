import type { ISystem } from '../core/interfaces';
import { UpdatePhase } from '../core/interfaces';
import type { EntityWorld } from '../core/EntityWorld';
import type Entity from '../entities/Entity';
import { STATUS_DEFINITIONS, type StatusId } from '../combat/Status';
import { SpatialHash } from '../world/SpatialHash';

/** Радиус цепной молнии шока. */
const SHOCK_CHAIN_RADIUS = 130;
/** Максимум дополнительных целей цепи. */
const SHOCK_CHAIN_TARGETS = 3;

/**
 * Система боевых статусов: тикает длительности, периодический урон горения,
 * цепные разряды шока. Замедление/заморозка/метка/коррозия работают через
 * геттеры сущности и не требуют отдельного шага.
 */
export class StatusEffectSystem implements ISystem {
	public readonly phase = UpdatePhase.Combat;
	public enabled = true;

	/** Сетка для цепных эффектов (шок). */
	private readonly spatial = new SpatialHash(128);

	constructor(private readonly entityWorld: EntityWorld) {}

	update(): void {
		const entities = this.entityWorld.all;
		this.spatial.rebuild(
			entities.filter((entity) => !entity.isDead() && entity.targetable)
		);

		for (const entity of entities) {
			if (entity.isDead() || entity.statuses.size === 0) continue;
			this.updateEntity(entity);
		}
	}

	/**
	 * Тикает статусы одной сущности.
	 * @param entity - Носитель статусов
	 */
	private updateEntity(entity: Entity): void {
		for (const [id, instance] of [...entity.statuses]) {
			if (entity.isDead()) return;

			instance.remaining--;
			if (instance.remaining <= 0) {
				entity.statuses.delete(id);
				continue;
			}

			const definition = STATUS_DEFINITIONS[id];
			if (definition.tickInterval <= 0) continue;

			instance.tick--;
			if (instance.tick > 0) continue;
			instance.tick = definition.tickInterval;

			if (id === 'burn') {
				entity.takeDamage(
					definition.damagePerTick * instance.stacks * instance.power,
					{
						kind: 'status',
						statusId: id,
						attacker: instance.source,
					}
				);
			} else if (id === 'shock') {
				this.applyShock(entity, id, instance.stacks);
			}
		}
	}

	/**
	 * Разряд шока: урон носителю и цепь по ближайшим врагам.
	 * @param entity - Носитель шока
	 * @param id - id статуса (для множителя урона)
	 * @param stacks - Число стаков
	 */
	private applyShock(
		entity: Entity,
		id: StatusId,
		stacks: number
	): void {
		const definition = STATUS_DEFINITIONS[id];
		const source = entity.statuses.get(id)?.source ?? entity;
		const damage = definition.damagePerTick * stacks;
		entity.takeDamage(damage, {
			kind: 'status',
			statusId: id,
			attacker: source,
		});

		const targets = this.spatial
			.queryCircle(entity.x, entity.y, SHOCK_CHAIN_RADIUS)
			.filter(
				(candidate) =>
					candidate !== entity &&
					!candidate.isDead() &&
					candidate.targetable &&
					candidate.team !== entity.team
			)
			.slice(0, SHOCK_CHAIN_TARGETS);

		for (const target of targets) {
			// Цепь слабее источника и не накладывает шок рекурсивно.
			target.takeDamage(damage * 0.5, {
				kind: 'status',
				statusId: id,
				attacker: source,
			});
		}
	}

	/**
	 * Освобождение ресурсов (не требуется).
	 */
	dispose(): void {
		// Nothing to dispose
	}
}
