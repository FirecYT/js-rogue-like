import type { PassiveEffect } from '../../passives/types';
import { applySelfStatus, usedOtherThan } from '../../passives/actions';
import { ticksToSeconds } from '../../combat/Status';
import { Chip } from '../Chip';

/** Длительность Разгона от пассивного чипа, тики. */
const HASTE_DURATION = 150;

/**
 * Пассивный чип «Разгон контура»: использование любого другого активного
 * чипа даёт Разгон. Цена — слот чипа; кулдауна нет.
 */
export class HasteLoopChip implements Chip {
	id = 'haste_loop';
	name = 'Разгон контура';
	type = 'chip' as const;
	isActive = false;
	/** Длительность разгона, тики (настраивается админ-панелью). */
	public duration = HASTE_DURATION;

	get effects(): PassiveEffect[] {
		return [
			{
				hooks: [
					{
						event: 'chipUsed',
						when: usedOtherThan(this.id),
						action: applySelfStatus({
							id: 'haste',
							duration: this.duration,
							power: 1,
						}),
					},
				],
			},
		];
	}

	statsLines(): string[] {
		return [
			`Использование другого чипа: Разгон ${ticksToSeconds(this.duration)}`,
		];
	}
}
