import type { ISystem } from '../core/interfaces';
import { UpdatePhase } from '../core/interfaces';
import type { EntityWorld } from '../core/EntityWorld';
import { eventBus, type Unsubscribe } from '../events/EventBus';
import {
	advancePassiveTick,
	resetPassiveContext,
	setPassiveContext,
	tickTimedEffects,
} from './runtime';
import { dispatchHooks } from './dispatch';
import type { PassiveContext } from './types';

/**
 * Система пассивных эффектов: тикает время (временные эффекты и tick-хуки)
 * и раздаёт хуки по уведомлениям после факта (попадание, убийство, смерть,
 * использование чипа, выстрел). Урон и урон-хуки ведёт `DamagePipeline`.
 */
export class PassiveEffectSystem implements ISystem {
	public readonly phase = UpdatePhase.Combat;
	public enabled = true;
	private readonly unsubscribes: Unsubscribe[] = [];

	/**
	 * @param context - Мир, спавн взрывов, переключатель управления, проходимость
	 * @param world - Мир сущностей (по умолчанию берётся из context.world)
	 */
	constructor(
		context: PassiveContext,
		private readonly world?: EntityWorld
	) {
		setPassiveContext(context);
		const targetWorld = world ?? context.world;
		if (targetWorld && !world) this.world = targetWorld;
		this.unsubscribes.push(
			eventBus.on('entityHit', ({ source, target, damage }) => {
				dispatchHooks(source, 'hit', { target, amount: damage });
			}),
			eventBus.on('entityKilled', ({ killer, victim }) => {
				dispatchHooks(killer, 'kill', { target: victim });
			}),
			eventBus.on('weaponFired', ({ source }) => {
				dispatchHooks(source, 'weaponFired');
			}),
			eventBus.on('chipUsed', ({ entity, chipId }) => {
				dispatchHooks(entity, 'chipUsed', { chipId });
			})
		);
	}

	update(): void {
		advancePassiveTick();
		if (!this.world) return;
		const entities = this.world.all;
		tickTimedEffects(entities);
		for (const entity of entities) {
			if (!entity.isDead()) dispatchHooks(entity, 'tick');
		}
	}

	dispose(): void {
		for (const unsubscribe of this.unsubscribes) unsubscribe();
		this.unsubscribes.length = 0;
		resetPassiveContext();
	}
}
