import Cooldown from '../../components/Cooldown';
import type Entity from '../../entities/Entity';
import type { Chip } from '../Chip';
import type { PassiveEffect } from '../../passives/types';
import { addTimedEffect, hasTimedEffect } from '../../passives/runtime';
import { ticksToSeconds } from '../../combat/Status';
import { num } from './chipText';

/**
 * Чип «Разгон»: на короткое время усиливает скорость и оружие.
 * Множители — временный эффект в рантайме: базы сущности не меняются,
 * а по окончании фазы или снятии чипа бонусы исчезают сами.
 */
export class OverdriveChip implements Chip {
	id = 'overdrive';
	name = 'Overdrive';
	type = 'chip' as const;
	isActive = true;
	cooldown = new Cooldown(900);
	/** Множитель скорости (настраивается админ-панелью). */
	public speedMultiplier = 1.6;
	/** Множитель урона оружия (настраивается админ-панелью). */
	public damageMultiplier = 1.3;
	/** Длительность активной фазы, тики (настраивается админ-панелью). */
	public duration = 300;

	/** Временный эффект активной фазы. */
	get boostEffect(): PassiveEffect {
		return {
			stats: [
				{ stat: 'speed', mode: 'mul', value: this.speedMultiplier },
				{ stat: 'weaponDamage', mode: 'mul', value: this.damageMultiplier },
			],
		};
	}

	/**
	 * Включает разгон.
	 * @param entity - Носитель
	 */
	use(entity: Entity): void {
		addTimedEffect(entity, this, this.boostEffect, this.duration);
	}

	/** Активна ли фаза разгона. */
	isInUse(entity: Entity): boolean {
		return hasTimedEffect(entity, this);
	}

	statsLines(): string[] {
		return [
			`Скорость ×${num(this.speedMultiplier)}, урон ×${num(
				this.damageMultiplier
			)}`,
			`Длительность: ${ticksToSeconds(this.duration)}`,
		];
	}
}
