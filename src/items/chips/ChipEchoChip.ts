import type { PassiveEffect } from '../../passives/types';
import { explode, usedOtherThan } from '../../passives/actions';
import { Chip } from '../Chip';
import { num } from './chipText';

/** Урон взрыва от пассивного чипа. */
const ECHO_DAMAGE = 30;
/** Радиус взрыва от пассивного чипа, px. */
const ECHO_RADIUS = 120;

/**
 * Пассивный чип «Эхо чипа»: использование любого другого активного чипа
 * оставляет взрыв вокруг носителя. Цена — слот чипа; кулдауна нет.
 */
export class ChipEchoChip implements Chip {
	id = 'chip_echo';
	name = 'Эхо чипа';
	type = 'chip' as const;
	isActive = false;
	/** Урон взрыва (настраивается админ-панелью). */
	public damage = ECHO_DAMAGE;
	/** Радиус взрыва (настраивается админ-панелью). */
	public radius = ECHO_RADIUS;

	get effects(): PassiveEffect[] {
		return [
			{
				hooks: [
					{
						event: 'chipUsed',
						when: usedOtherThan(this.id),
						action: explode(this.damage, this.radius),
					},
				],
			},
		];
	}

	statsLines(): string[] {
		return [
			`Использование другого чипа: взрыв ${num(this.damage)} урона, радиус ${num(this.radius)}`,
		];
	}
}
