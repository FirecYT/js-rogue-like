import Cooldown from '../../components/Cooldown';
import type Entity from '../../entities/Entity';
import type { Chip } from '../Chip';
import type { StatusId } from '../../combat/Status';

/** Все негативные статусы, которые снимает очистка. */
const DEBUFFS: StatusId[] = [
	'burn',
	'freeze',
	'shock',
	'corrosion',
	'stun',
	'slow',
	'mark',
];

/**
 * Чип «Очистка»: снимает все боевые статусы с носителя и латает ожоги.
 * Один из немногих предметов, которые не делают больнее — просто убирают
 * часть уже сделанной.
 */
export class PurgeChip implements Chip {
	id = 'purge';
	name = 'Purge';
	type = 'chip' as const;
	isActive = true;
	cooldown = new Cooldown(600);
	/** Лечение после очистки (настраивается админ-панелью). */
	public healAmount = 8;

	/**
	 * Снимает все дебаффы и лечит.
	 * @param entity - Носитель
	 */
	use(entity: Entity): void {
		for (const id of DEBUFFS) entity.removeStatus(id);
		entity.heal(this.healAmount);
	}
}
