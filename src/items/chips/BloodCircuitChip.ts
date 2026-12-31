import Cooldown from '../../components/Cooldown';
import type Entity from '../../entities/Entity';
import type { Chip } from '../Chip';
import type { PassiveEffect } from '../../passives/types';
import { addTimedEffect, hasTimedEffect } from '../../passives/runtime';
import { ticksToSeconds } from '../../combat/Status';
import { num, percent } from './chipText';

/**
 * Чип «Кровавый контур»: перекачивает часть крови в боевой контур.
 * Даёт заметный прирост урона на несколько секунд, но платить приходится
 * собственным HP. Не убивает носителя: при нехватке здоровья оставляет 1 HP.
 */
export class BloodCircuitChip implements Chip {
	id = 'blood_circuit';
	name = 'Blood Circuit';
	type = 'chip' as const;
	isActive = true;
	cooldown = new Cooldown(840);
	/** Доля максимального HP, уходящая в контур (настраивается). */
	public healthCost = 0.15;
	/** Множитель урона оружия (настраивается админ-панелью). */
	public damageMultiplier = 1.45;
	/** Длительность активной фазы, тики (настраивается). */
	public duration = 360;

	/** Временный эффект усиления. */
	get boostEffect(): PassiveEffect {
		return {
			stats: [
				{
					stat: 'weaponDamage',
					mode: 'mul',
					value: this.damageMultiplier,
				},
			],
		};
	}

	/**
	 * Платит здоровьем и усиливает оружие.
	 * @param entity - Носитель
	 */
	use(entity: Entity): void {
		if (hasTimedEffect(entity, this)) return;

		const cost = Math.max(1, Math.round(entity.maxHP * this.healthCost));
		entity.setHP(Math.max(1, entity.getHP() - cost));
		addTimedEffect(entity, this, this.boostEffect, this.duration);
	}

	/** Активна ли фаза усиления. */
	isInUse(entity: Entity): boolean {
		return hasTimedEffect(entity, this);
	}

	statsLines(): string[] {
		return [
			`Цена: ${percent(this.healthCost)} максимального HP`,
			`Урон: ×${num(this.damageMultiplier)}`,
			`Длительность: ${ticksToSeconds(this.duration)}`,
			'Не убивает носителя: оставляет минимум 1 HP',
		];
	}
}
