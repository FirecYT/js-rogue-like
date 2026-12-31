import type { PassiveEffect } from '../../passives/types';
import { heal, usedOtherThan } from '../../passives/actions';
import { Chip } from '../Chip';
import { num } from './chipText';

/** Сколько HP лечит пассивный чип при использовании другого чипа. */
const HEAL_AMOUNT = 4;

/**
 * Пассивный чип «Аварийный контур»: использование любого другого активного
 * чипа подлечивает носителя. Цена — слот чипа; кулдауна нет.
 */
export class EmergencyLoopChip implements Chip {
	id = 'emergency_loop';
	name = 'Аварийный контур';
	type = 'chip' as const;
	isActive = false;
	/** Объём лечения (настраивается админ-панелью). */
	public amount = HEAL_AMOUNT;

	get effects(): PassiveEffect[] {
		return [
			{
				hooks: [
					{
						event: 'chipUsed',
						when: usedOtherThan(this.id),
						action: heal(this.amount),
					},
				],
			},
		];
	}

	statsLines(): string[] {
		return [
			`Использование другого чипа: лечение ${num(this.amount)} HP`,
		];
	}
}
