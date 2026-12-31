import Cooldown from '../../components/Cooldown';
import type Entity from '../../entities/Entity';
import type { Chip } from '../Chip';
import { num } from './chipText';

/**
 * Чип «Аварийный ремонт»: латает серьёзные повреждения, но прожигает
 * контур — носитель загорается. Лечение с ценой; применять лучше не в толпе.
 */
export class EmergencyRepairChip implements Chip {
	id = 'emergency_repair';
	name = 'Emergency Repair';
	type = 'chip' as const;
	isActive = true;
	cooldown = new Cooldown(1000);
	/** Объём лечения (настраивается админ-панелью). */
	public healAmount = 45;
	/** Длительность само-поджога, тики (настраивается админ-панелью). */
	public burnDuration = 120;

	/**
	 * Лечит и поджигает носителя.
	 * @param entity - Носитель
	 */
	use(entity: Entity): void {
		entity.heal(this.healAmount);
		entity.applyStatus(
			{ id: 'burn', duration: this.burnDuration, power: 1 },
			entity
		);
	}

	statsLines(): string[] {
		return [
			`Лечение: ${num(this.healAmount)} HP`,
			`Затем горение ${(this.burnDuration / 60).toFixed(1)} с`,
		];
	}
}
