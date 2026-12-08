import type { Chip } from './Chip';

/** Суммарные временные множители тела от активных чипов. */
export interface TransientFactors {
	speed: number;
	damage: number;
}

/**
 * Суммирует временные множители активных чипов (Dash, Overdrive,
 * BloodCircuit и подобные). Нужен перед записью сейва: таймеры фаз не
 * сохраняются, поэтому их бонусы нельзя записывать как постоянные.
 *
 * @param chips - Чипы тела (могут содержать пустые слоты)
 * @returns Произведение множителей скорости и урона, по умолчанию 1
 */
export function collectTransientFactors(
	chips: readonly (Chip | null | undefined)[]
): TransientFactors {
	let speed = 1;
	let damage = 1;
	for (const chip of chips) {
		const factors = chip?.getTransientMultipliers?.();
		if (!factors) continue;
		if (factors.speed) speed *= factors.speed;
		if (factors.damage) damage *= factors.damage;
	}
	return { speed, damage };
}
