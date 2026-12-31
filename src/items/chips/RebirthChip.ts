import type { Chip } from '../Chip';
import type { PassiveEffect } from '../../passives/types';
import { rebirth } from '../../passives/actions';

/**
 * Чип «Перерождение»: при смерти текущего управляемого тела сознание
 * переходит в ближайшего живого враждебного контроллера, чип сгорает.
 */
export class RebirthChip implements Chip {
	id = 'rebirth';
	name = 'Перерождение';
	type = 'chip' as const;
	isActive = false;

	get effects(): PassiveEffect[] {
		return [
			{
				hooks: [{ event: 'death', action: rebirth() }],
				describe: () => [
					'Активация: автоматически при смерти — сознание переходит в ближайшего врага',
				],
			},
		];
	}

	statsLines(): string[] {
		return [
			'Активация: автоматически при смерти',
			'Перенос сознания в ближайшего носителя чипа',
		];
	}
}
