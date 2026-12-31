import type Entity from '../entities/Entity';
import { STATUS_DEFINITIONS, type StatusId } from '../combat/Status';
import { areHostile } from '../types/Team';
import type { Action, Condition, PassiveEffect } from './types';
import {
	addTimedEffect,
	getPassiveContext,
	getPassiveTick,
	sourceState,
} from './runtime';
import { isControllable } from '../types/EntityTraits';
import type { Controllable } from '../types/EntityTraits';

/** Условие: доля HP строго ниже указанной (0.3 = 30%). */
export function hpBelow(fraction: number): Condition {
	return (ctx) => {
		const owner = ctx.owner;
		if (!(owner.maxHP > 0)) return false;
		return owner.getHP() / owner.maxHP < fraction;
	};
}

/** Условие: у владельца есть статус. */
export function hasStatus(id: StatusId): Condition {
	return (ctx) => ctx.owner.hasStatus(id);
}

/** Условие: урон нанесён враждебным атакующим (команда отличается). */
export function attackerHostile(): Condition {
	return (ctx) =>
		ctx.attacker !== null &&
		ctx.attacker !== undefined &&
		areHostile(ctx.attacker.team, ctx.owner.team);
}

/** Условие: использован чип с другим id (не собственный). */
export function usedOtherThan(chipId: string): Condition {
	return (ctx) => ctx.chipId !== undefined && ctx.chipId !== chipId;
}

/** Лечение владельца. */
export function heal(amount: number): Action {
	return (ctx) => {
		ctx.owner.heal(amount);
	};
}

/** Наложить статус на владельца. */
export function applySelfStatus(status: {
	id: StatusId;
	duration: number;
	power?: number;
	stacks?: number;
}): Action {
	return (ctx) => {
		ctx.owner.applyStatus(status, ctx.owner);
	};
}

/** Наложить статус на цель события (hit). */
export function applyStatusToTarget(status: {
	id: StatusId;
	duration: number;
	power?: number;
	stacks?: number;
}): Action {
	return (ctx) => {
		if (ctx.target) ctx.target.applyStatus(status, ctx.owner);
	};
}

/** Враги рядом с владельцем (для кислотного всплеска). */
export function nearbyEnemies(owner: Entity, radius: number): Entity[] {
	const world = getPassiveContext().world;
	if (!world) return [];
	const result: Entity[] = [];
	for (const candidate of world.all) {
		if (
			candidate === owner ||
			candidate.isDead() ||
			!candidate.targetable ||
			!areHostile(candidate.team, owner.team)
		) {
			continue;
		}
		if (
			Math.hypot(candidate.x - owner.x, candidate.y - owner.y) <= radius
		) {
			result.push(candidate);
		}
	}
	return result;
}

/** Наложить статус на всех врагов в радиусе вокруг владельца. */
export function applyStatusToNearbyEnemies(
	status: { id: StatusId; duration: number; power?: number; stacks?: number },
	radius: number
): Action {
	return (ctx) => {
		for (const target of nearbyEnemies(ctx.owner, radius)) {
			target.applyStatus(status, ctx.owner);
		}
	};
}

/** Взрыв вокруг владельца через сервис взрывов. */
export function explode(damage: number, radius: number): Action {
	return (ctx) => {
		const spawn = getPassiveContext().spawnExplosion;
		if (!spawn) return;
		spawn(ctx.owner.x, ctx.owner.y, ctx.owner, damage, radius);
	};
}

/** Запомнить тик последнего урона в состоянии источника (для регенерации). */
export function markDamaged(): Action {
	return (ctx) => {
		if (!ctx.source) return;
		sourceState(ctx.owner, ctx.source).lastDamagedTick = getPassiveTick();
	};
}

/**
 * Таймер без урона: состояние `lastDamagedTick` не двигается, но регенерация
 * проверяет его через условие.
 */
export function damagedRecently(ticks: number): Condition {
	return (ctx) => {
		if (!ctx.source) return false;
		const state = sourceState(ctx.owner, ctx.source);
		return getPassiveTick() - state.lastDamagedTick < ticks;
	};
}

/** Условие: с последнего урона прошло не меньше `ticks` тиков. */
export function safeFor(ticks: number): Condition {
	return (ctx) => {
		if (!ctx.source) return false;
		const state = sourceState(ctx.owner, ctx.source);
		return getPassiveTick() - state.lastDamagedTick >= ticks;
	};
}

/**
 * Регенерация: лечение по `interval` тиков, если с последнего урона прошло
 * не меньше `delay` тиков (хук tick).
 */
export function regenerate(
	amount: number,
	delay: number,
	interval: number
): Action {
	return (ctx) => {
		if (!ctx.source) return;
		const state = sourceState(ctx.owner, ctx.source);
		const now = getPassiveTick();
		if (now - state.lastDamagedTick < delay) return;
		if (now % Math.max(1, interval) !== 0) return;
		if (!ctx.owner.isDead()) ctx.owner.heal(amount);
	};
}

/** Отменяет урон (щит): устанавливает cancelled и обнуляет damage. */
export function cancelDamage(): Action {
	return (ctx) => {
		ctx.cancelled = true;
		ctx.damage = 0;
	};
}

/** Добавляет временный эффект к владельцу от текущего источника. */
export function addTimed(
	effect: PassiveEffect,
	duration: number,
	key = 'main'
): Action {
	return (ctx) => {
		if (!ctx.source) return;
		addTimedEffect(ctx.owner, ctx.source, effect, duration, key);
	};
}

/** Сдвигает владельца на смещение (телепорт при событии). */
export function teleportBy(dx: number, dy: number): Action {
	return (ctx) => {
		ctx.owner.x += dx;
		ctx.owner.y += dy;
	};
}

/** Телепорт на случайное расстояние в случайном направлении. */
export function teleportRandom(
	distance: number,
	rng: () => number = Math.random
): Action {
	return (ctx) => {
		const angle = rng() * Math.PI * 2;
		const radius = distance * (0.5 + rng() * 0.5);
		const x = ctx.owner.x + Math.cos(angle) * radius;
		const y = ctx.owner.y + Math.sin(angle) * radius;
		const world = getPassiveContext();
		if (world.isPassable && !world.isPassable(x, y)) return;
		ctx.owner.x = x;
		ctx.owner.y = y;
	};
}

/**
 * Перерождение: при смерти текущего управляемого тела сознание переходит
 * в ближайшего живого враждебного контроллера, чип сгорает.
 */
export function rebirth(): Action {
	return (ctx) => {
		const victim = ctx.owner;
		const controlSwitch = getPassiveContext().controlSwitch;
		const world = getPassiveContext().world;
		if (!controlSwitch || !world) return;
		if (victim !== controlSwitch.getCurrentControlled()) return;
		const chipIdx = victim.inventory.chips.findIndex(
			(chip) => chip?.id === 'rebirth'
		);
		if (chipIdx === -1) return;
		const candidates = world.all.filter(
			(entity): entity is Entity & Controllable =>
				entity !== victim &&
				entity !== controlSwitch.getCurrentControlled() &&
				!entity.isDead() &&
				isControllable(entity) &&
				entity.controller !== null &&
				areHostile(entity.team, victim.team)
		);
		if (candidates.length === 0) return;
		const nearest = candidates.reduce((a, b) =>
			Math.hypot(a.x - victim.x, a.y - victim.y) <
			Math.hypot(b.x - victim.x, b.y - victim.y)
				? a
				: b
		);
		if (isControllable(victim)) {
			nearest.controller = victim.controller;
		}
		victim.inventory.chips[chipIdx] = null;
		nearest.lastDamage = null;
		controlSwitch.switchTo(nearest);
	};
}

/** Описание статуса для строк эффекта. */
export function statusName(id: StatusId): string {
	return STATUS_DEFINITIONS[id].name;
}
