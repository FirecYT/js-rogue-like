import Cooldown from '../../components/Cooldown';
import type Entity from '../../entities/Entity';
import type { Chip } from '../Chip';
import { ticksToSeconds } from '../../combat/Status';

/**
 * Чип «Адреналин»: разгон и сброс замедления. Не лечит и не даёт брони —
 * только скорость, за которую потом придётся отвечать позицией.
 */
export class AdrenalineChip implements Chip {
	id = 'adrenaline';
	name = 'Adrenaline';
	type = 'chip' as const;
	isActive = true;
	cooldown = new Cooldown(700);
	/** Длительность разгона, тики (настраивается админ-панелью). */
	public duration = 300;

	/**
	 * Накладывает разгон и снимает замедление/заморозку.
	 * @param entity - Носитель
	 */
	use(entity: Entity): void {
		entity.removeStatus('slow');
		entity.removeStatus('freeze');
		entity.applyStatus(
			{ id: 'haste', duration: this.duration, power: 1 },
			entity
		);
	}

	statsLines(): string[] {
		return [
			`Длительность: ${ticksToSeconds(this.duration)}`,
			'Снимает замедление',
		];
	}
}
