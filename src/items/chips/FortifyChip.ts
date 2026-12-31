import Cooldown from '../../components/Cooldown';
import type Entity from '../../entities/Entity';
import type { Chip } from '../Chip';
import type { PassiveEffect } from '../../passives/types';
import { addTimedEffect, hasTimedEffect } from '../../passives/runtime';
import { ticksToSeconds } from '../../combat/Status';
import { num } from './chipText';

/**
 * Чип «Укрепление»: временно наращивает броню носителя. Бонус — временный
 * эффект: снимается по таймеру или вместе с чипом, база брони не меняется.
 */
export class FortifyChip implements Chip {
	id = 'fortify';
	name = 'Fortify';
	type = 'chip' as const;
	isActive = true;
	cooldown = new Cooldown(900);
	/** Прибавка брони (настраивается админ-панелью). */
	public armorBonus = 8;
	/** Длительность фазы, тики (настраивается админ-панелью). */
	public duration = 300;

	/** Временный эффект брони. */
	get boostEffect(): PassiveEffect {
		return {
			stats: [{ stat: 'armor', mode: 'add', value: this.armorBonus }],
		};
	}

	/**
	 * Выдаёт броню на время фазы.
	 * @param entity - Носитель
	 */
	use(entity: Entity): void {
		addTimedEffect(entity, this, this.boostEffect, this.duration);
	}

	/** Активна ли фаза укрепления. */
	isInUse(entity: Entity): boolean {
		return hasTimedEffect(entity, this);
	}

	statsLines(): string[] {
		return [
			`Броня: +${num(this.armorBonus)}`,
			`Длительность: ${ticksToSeconds(this.duration)}`,
		];
	}
}
