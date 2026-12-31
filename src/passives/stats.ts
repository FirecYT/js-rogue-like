import type Entity from '../entities/Entity';
import type { StatName } from './types';
import { collectEffects } from './collect';

/**
 * Базовое значение стата до эффектов. Множители/прибавки живут только в
 * эффектах и никогда не записываются в поля сущности.
 */
function baseStat(entity: Entity, stat: StatName): number {
	switch (stat) {
		case 'speed':
			return entity.baseSpeed * entity.speedMultiplier;
		case 'armor':
			return entity.armor;
		case 'weaponDamage':
		case 'fireRate':
		case 'outgoingDamage':
		case 'incomingDamage':
			return 1;
	}
}

/**
 * Эффективное значение производного стата: база + все действующие эффекты
 * (add прибавляет, mul умножает; порядок обхода детерминирован).
 * Нефинитные значения пропускаются; броня не бывает отрицательной.
 */
export function getStat(entity: Entity, stat: StatName): number {
	let value = baseStat(entity, stat);
	if (!Number.isFinite(value)) value = 0;
	for (const { source, effect } of collectEffects(entity)) {
		if (!effect.stats) continue;
		for (const modifier of effect.stats) {
			if (modifier.stat !== stat) continue;
			if (modifier.when && !modifier.when({ owner: entity, source })) {
				continue;
			}
			if (!Number.isFinite(modifier.value)) continue;
			if (modifier.mode === 'add') value += modifier.value;
			else value *= modifier.value;
			if (!Number.isFinite(value)) value = 0;
		}
	}
	if (stat === 'armor') return Math.max(0, value);
	return value;
}

/** Эффективная броня (база + эффекты, конечная и не меньше нуля). */
export function effectiveArmor(entity: Entity): number {
	return getStat(entity, 'armor');
}
