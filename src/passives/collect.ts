import type Entity from '../entities/Entity';
import type { PassiveEffect } from './types';
import { getTimedEffects } from './runtime';
import { MUTATIONS, type MutationId } from '../content/mutations';
import { getUpgradeEffects } from '../content/upgrades';

/** Собранный эффект с источником (для рантайма и описания). */
export interface CollectedEffect {
	source: object | string;
	effect: PassiveEffect;
}

/** Есть ли источник эффекта у сущности (для временных эффектов). */
export function isSourcePresent(
	entity: Entity,
	source: object | string
): boolean {
	if (typeof source === 'string') {
		if (source.startsWith('mutation:')) {
			return entity.mutations.has(source.slice('mutation:'.length));
		}
		if (source.startsWith('upgrade:')) {
			const id = source.slice('upgrade:'.length);
			return (entity.upgrades.get(id) ?? 0) > 0;
		}
		return false;
	}
	if (entity.inventory.chips.includes(source as never)) return true;
	const slots = entity.inventory.weapon?.modifierSlots ?? [];
	return slots.includes(source as never);
}

/** Перечисляет все эффекты, действующие на сущность сейчас. */
export function collectEffects(entity: Entity): CollectedEffect[] {
	const result: CollectedEffect[] = [];
	const push = (source: object | string, effect: PassiveEffect | undefined) => {
		if (effect) result.push({ source, effect });
	};

	const weapon = entity.inventory.weapon;
	for (const modifier of weapon?.modifierSlots ?? []) {
		if (!modifier) continue;
		for (const effect of modifier.effects ?? []) push(modifier, effect);
	}
	for (const chip of entity.inventory.chips) {
		if (!chip) continue;
		for (const effect of chip.effects ?? []) push(chip, effect);
	}
	for (const id of entity.mutations) {
		const definition = MUTATIONS[id as MutationId];
		if (!definition) continue;
		for (const effect of definition.effects ?? []) {
			push(`mutation:${id}`, effect);
		}
	}
	for (const [id, count] of entity.upgrades) {
		if (count <= 0) continue;
		const effects = getUpgradeEffects(id);
		if (!effects || effects.length === 0) continue;
		for (let i = 0; i < count; i++) {
			push(`upgrade:${id}`, { stats: effects });
		}
	}
	for (const entry of getTimedEffects(entity)) {
		if (entry.remaining <= 0) continue;
		if (!isSourcePresent(entity, entry.source)) continue;
		push(entry.source, entry.effect);
	}
	return result;
}
