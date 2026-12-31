import type Entity from '../entities/Entity';
import type {
	PassiveContext,
	PassiveEffect,
	PassiveSource,
} from './types';

/** Состояние рантайма для пары «владелец + источник». */
export interface SourceState {
	/** Тик, до которого хук на перезарядке (ключ — event:index). */
	readyAt: Map<string, number>;
	/** Счётчики `every` по хукам. */
	counters: Map<string, number>;
	/** Тик последнего полученного урона (для регенерации). */
	lastDamagedTick: number;
}

/** Временный эффект, привязанный к источнику и сроку жизни в тиках. */
export interface TimedEffectEntry {
	source: PassiveSource;
	effect: PassiveEffect;
	key: string;
	remaining: number;
}

const states = new WeakMap<Entity, Map<PassiveSource, SourceState>>();
const timed = new WeakMap<Entity, TimedEffectEntry[]>();

let tick = 0;
let context: PassiveContext = {};

/** Текущий тик пассивного рантайма. */
export function getPassiveTick(): number {
	return tick;
}

/** Контекст мира для действий. */
export function getPassiveContext(): PassiveContext {
	return context;
}

/** Устанавливает контекст мира (обычно из PassiveEffectSystem). */
export function setPassiveContext(next: PassiveContext): void {
	context = next;
}

/** Сбрасывает глобальный контекст (при dispose системы). */
export function resetPassiveContext(): void {
	context = {};
}

/** Сбрасывает глобальный тик (для тестов). */
export function resetPassiveTick(): void {
	tick = 0;
}

/**
 * Продвигает тик рантайма и истекает временные эффекты.
 * Вызывается PassiveEffectSystem.update().
 */
export function advancePassiveTick(): void {
	tick++;
}

/** Состояние источника у владельца (создаётся лениво). */
export function sourceState(
	owner: Entity,
	source: PassiveSource
): SourceState {
	let bySource = states.get(owner);
	if (!bySource) {
		bySource = new Map();
		states.set(owner, bySource);
	}
	let state = bySource.get(source);
	if (!state) {
		state = {
			readyAt: new Map(),
			counters: new Map(),
			lastDamagedTick: Number.NEGATIVE_INFINITY,
		};
		bySource.set(source, state);
	}
	return state;
}

/** Убирает состояние источника у владельца. */
export function clearSourceState(owner: Entity, source: PassiveSource): void {
	states.get(owner)?.delete(source);
}

/**
 * Добавляет временный эффект к владельцу. Повторный вызов с тем же
 * источником и ключом перезапускает таймер.
 */
export function addTimedEffect(
	owner: Entity,
	source: PassiveSource,
	effect: PassiveEffect,
	duration: number,
	key = 'main'
): void {
	const remaining = Number.isFinite(duration) ? Math.max(0, duration) : 0;
	if (remaining <= 0) {
		removeTimedEffect(owner, source, key);
		return;
	}
	let list = timed.get(owner);
	if (!list) {
		list = [];
		timed.set(owner, list);
	}
	const existing = list.find(
		(entry) => entry.source === source && entry.key === key
	);
	if (existing) {
		existing.effect = effect;
		existing.remaining = remaining;
		return;
	}
	list.push({ source, effect, key, remaining });
}

/** Снимает временный эффект по источнику и ключу. */
export function removeTimedEffect(
	owner: Entity,
	source: PassiveSource,
	key = 'main'
): void {
	const list = timed.get(owner);
	if (!list) return;
	const index = list.findIndex(
		(entry) => entry.source === source && entry.key === key
	);
	if (index !== -1) list.splice(index, 1);
}

/** Все временные эффекты владельца (включая истёкшие до следующего тика). */
export function getTimedEffects(owner: Entity): readonly TimedEffectEntry[] {
	return timed.get(owner) ?? [];
}

/** Есть ли у владельца активный временный эффект данного источника. */
export function hasTimedEffect(
	owner: Entity,
	source: PassiveSource,
	key?: string
): boolean {
	const list = timed.get(owner);
	if (!list) return false;
	return list.some(
		(entry) =>
			entry.source === source &&
			entry.remaining > 0 &&
			(key === undefined || entry.key === key)
	);
}

/** Уменьшает сроки жизни временных эффектов мира и удаляет истёкшие. */
export function tickTimedEffects(entities: readonly Entity[]): void {
	for (const entity of entities) {
		const list = timed.get(entity);
		if (!list || list.length === 0) continue;
		for (let i = list.length - 1; i >= 0; i--) {
			list[i].remaining--;
			if (list[i].remaining <= 0) list.splice(i, 1);
		}
	}
}
