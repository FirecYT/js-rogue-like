import type Entity from '../entities/Entity';
import type {
	ActionContext,
	ConditionContext,
	HookBinding,
	HookEvent,
} from './types';
import { collectEffects } from './collect';
import { getPassiveTick, sourceState } from './runtime';

/** Начальные данные события для хуков. */
export interface HookInit {
	attacker?: Entity | null;
	target?: Entity | null;
	amount?: number;
	info?: ActionContext['info'];
	chipId?: string;
	damage?: number;
	cancelled?: boolean;
}

/**
 * Запускает все хуки данного события у сущности по порядку собранных эффектов.
 * Возвращает общий изменяемый контекст (beforeDamage может поменять damage).
 * Мёртвый владелец не получает хуки, кроме смерти.
 */
export function dispatchHooks(
	entity: Entity,
	event: HookEvent,
	init: HookInit = {}
): ActionContext {
	const ctx: ActionContext = {
		owner: entity,
		attacker: init.attacker ?? null,
		target: init.target ?? null,
		amount: init.amount,
		info: init.info,
		chipId: init.chipId,
		damage: init.damage,
		cancelled: init.cancelled ?? false,
		tick: getPassiveTick(),
	};
	if (event !== 'death' && entity.isDead()) return ctx;

	const tick = getPassiveTick();
	for (const { source, effect } of collectEffects(entity)) {
		if (!effect.hooks) continue;
		let index = 0;
		for (const hook of effect.hooks) {
			const hookIndex = index++;
			if (hook.event !== event) continue;
			ctx.source = source;
			if (!matches(hook, ctx)) continue;
			const state = sourceState(entity, source);
			if (hook.every && hook.every > 1) {
				const key = `${event}:${hookIndex}`;
				const count = (state.counters.get(key) ?? 0) + 1;
				state.counters.set(key, count);
				if (count % Math.floor(hook.every) !== 0) continue;
			}
			if (hook.cooldown && hook.cooldown > 0) {
				const key = `${event}:${hookIndex}`;
				const readyAt = state.readyAt.get(key) ?? Number.NEGATIVE_INFINITY;
				if (tick < readyAt) continue;
				state.readyAt.set(key, tick + hook.cooldown);
			}
			hook.action(ctx);
		}
	}
	ctx.source = undefined;
	return ctx;
}

/** Проверяет условие хука с текущим контекстом. */
function matches(hook: HookBinding, ctx: ConditionContext): boolean {
	if (!hook.when) return true;
	return hook.when(ctx);
}
