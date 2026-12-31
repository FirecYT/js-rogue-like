import Cooldown from '../../components/Cooldown';
import type Entity from '../../entities/Entity';
import type { Chip, ChipUseContext } from '../Chip';
import { eventBus } from '../../events/EventBus';
import { num } from './chipText';

/**
 * Чип «Фазовый разрыв»: переносит носителя к прицелу и оставляет в точке
 * выхода импульс. Дорогой, но позволяет войти в толпу и сразу её разредить.
 */
export class PhaseNovaChip implements Chip {
	id = 'phase_nova';
	name = 'Phase Rupture';
	type = 'chip' as const;
	isActive = true;
	cooldown = new Cooldown(480);
	/** Максимальная дальность прыжка (настраивается админ-панелью). */
	public distance = 190;
	/** Урон импульса в точке выхода. */
	public damage = 35;
	/** Радиус импульса. */
	public radius = 80;

	/**
	 * Прыжок к прицелу с импульсом на месте выхода.
	 * @param entity - Носитель
	 * @param context - Прицел и мир
	 */
	use(entity: Entity, context?: ChipUseContext): void {
		const aim = context?.aim;
		if (!aim) return;
		const dx = aim.x - entity.x;
		const dy = aim.y - entity.y;
		const length = Math.hypot(dx, dy);
		if (length < 1) return;
		const ratio = Math.min(1, this.distance / length);
		const targetX = entity.x + dx * ratio;
		const targetY = entity.y + dy * ratio;
		if (context?.world && !context.world.isPassable(targetX, targetY)) {
			return;
		}
		entity.x = targetX;
		entity.y = targetY;

		eventBus.emit('weaponFired', {
			source: entity,
			specs: [
				{
					projectileId: 'explosion',
					angle: 0,
					damage: this.damage,
					pierce: false,
					wave: null,
					explodeOnHit: false,
					destruct: false,
					homing: false,
					radius: this.radius,
				},
			],
		});
	}

	statsLines(): string[] {
		return [
			`Дистанция: ${num(this.distance)}`,
			`Урон: ${num(this.damage)}, радиус ${num(this.radius)}`,
		];
	}
}
