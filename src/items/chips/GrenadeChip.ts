import Cooldown from '../../components/Cooldown';
import type Entity from '../../entities/Entity';
import type { Chip, ChipUseContext } from '../Chip';
import { eventBus } from '../../events/EventBus';
import { num } from './chipText';

/**
 * Чип «Граната»: запускает снаряд к точке прицеливания, который детонирует
 * при попадании или в конце полёта. Стены не разбирает — только то, что успело
 * оказаться рядом.
 */
export class GrenadeChip implements Chip {
	id = 'grenade';
	name = 'Grenade';
	type = 'chip' as const;
	isActive = true;
	cooldown = new Cooldown(300);
	/** Урон взрыва (настраивается админ-панелью). */
	public damage = 60;
	/** Радиус взрыва (настраивается админ-панелью). */
	public radius = 90;

	/**
	 * Стреляет гранатой в сторону прицела.
	 * @param entity - Носитель
	 * @param context - Прицел и мир
	 */
	use(entity: Entity, context?: ChipUseContext): void {
		const aim = context?.aim;
		const angle = aim
			? Math.atan2(aim.y - entity.y, aim.x - entity.x)
			: 0;
		eventBus.emit('weaponFired', {
			source: entity,
			specs: [
				{
					projectileId: 'rocket',
					angle,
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
		return [`Урон: ${num(this.damage)}`, `Радиус: ${num(this.radius)}`];
	}
}
