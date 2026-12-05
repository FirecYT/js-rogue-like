import type { ISystem } from '../core/interfaces';
import { UpdatePhase } from '../core/interfaces';
import type { EntityWorld } from '../core/EntityWorld';
import type Entity from '../entities/Entity';
import { eventBus, type Unsubscribe } from '../events/EventBus';
import {
	ACID_BLOOD_COOLDOWN,
	ACID_BLOOD_DURATION,
	ACID_BLOOD_RADIUS,
	ACID_BLOOD_STACKS,
	REGEN_AMOUNT,
	REGEN_DELAY,
	REGEN_INTERVAL,
} from '../content/mutations';

/**
 * Пассивные мутации тела: регенерация вне боя и ответный кислотный всплеск.
 * Мутации покупаются на level-up и живут на конкретном теле, поэтому система
 * следит только за текущей управляемой сущностью.
 */
export class MutationSystem implements ISystem {
	public readonly phase = UpdatePhase.Combat;
	public enabled = true;

	/** Тик системы: нужен для интервалов лечения и кулдауна всплеска. */
	private frame = 0;
	/** Тик последнего полученного управляемым телом урона. */
	private lastDamageFrame = Number.NEGATIVE_INFINITY;
	/** Тик, раньше которого кислотный всплеск не сработает. */
	private nextAcidFrame = 0;

	/** Отписка от шины событий. */
	private unsubscribe: Unsubscribe | null = null;

	/**
	 * @param entityWorld - Мир для поиска врагов вокруг носителя
	 * @param getControlled - Текущее управляемое тело
	 */
	constructor(
		private readonly entityWorld: EntityWorld,
		private readonly getControlled: () => Entity
	) {
		this.unsubscribe = eventBus.on('entityDamaged', (event) =>
			this.onDamaged(event.entity, event.attacker)
		);
	}

	/** Тикает регенерацию текущего тела. */
	update(): void {
		const body = this.getControlled();
		if (
			!body.isDead() &&
			body.hasMutation('regeneration') &&
			this.frame - this.lastDamageFrame >= REGEN_DELAY &&
			this.frame % REGEN_INTERVAL === 0
		) {
			body.heal(REGEN_AMOUNT);
		}
		this.frame++;
	}

	/**
	 * Реакция на урон: запоминает время удара и запускает кислотный всплеск.
	 * @param victim - Кто получил урон
	 * @param attacker - Кто ударил (может отсутствовать)
	 */
	private onDamaged(victim: Entity, attacker?: Entity): void {
		if (victim !== this.getControlled()) return;
		this.lastDamageFrame = this.frame;

		if (!victim.hasMutation('acid_blood')) return;
		if (!attacker || attacker.team === victim.team) return;
		if (this.frame < this.nextAcidFrame) return;
		this.nextAcidFrame = this.frame + ACID_BLOOD_COOLDOWN;

		for (const candidate of this.entityWorld.all) {
			if (
				candidate === victim ||
				candidate.isDead() ||
				!candidate.targetable ||
				candidate.team === victim.team
			) {
				continue;
			}
			if (
				Math.hypot(candidate.x - victim.x, candidate.y - victim.y) >
				ACID_BLOOD_RADIUS
			) {
				continue;
			}
			candidate.applyStatus(
				{
					id: 'corrosion',
					duration: ACID_BLOOD_DURATION,
					stacks: ACID_BLOOD_STACKS,
				},
				victim
			);
		}
	}

	/** Освобождение ресурсов: снимает подписку. */
	dispose(): void {
		this.unsubscribe?.();
		this.unsubscribe = null;
	}
}
