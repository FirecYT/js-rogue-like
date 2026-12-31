import Cooldown from '../../components/Cooldown';
import type Entity from '../../entities/Entity';
import type { Chip } from '../Chip';
import { eventBus } from '../../events/EventBus';
import type { ProjectileSpec } from '../CastState';
import { num } from './chipText';

/** Сколько снарядов в круге. */
const VOLLEY_SHOTS = 8;

/**
 * Чип «Веер»: выпускает круговой залп снарядами текущего оружия.
 * Работает от корпуса оружия, а не от модификаторов: модификаторы
 * остаются на обычном выстреле.
 */
export class VolleyChip implements Chip {
	id = 'volley';
	name = 'Volley';
	type = 'chip' as const;
	isActive = true;
	cooldown = new Cooldown(500);
	/** Множитель урона залпа от базового урона оружия (настраивается). */
	public damageMult = 1.5;

	/**
	 * Стреляет во все стороны.
	 * @param entity - Носитель
	 */
	use(entity: Entity): void {
		const weapon = entity.inventory.weapon;
		const projectileId = weapon?.projectileId ?? 'bullet';
		const damage = (weapon?.baseDamage ?? 5) * this.damageMult;
		const specs: ProjectileSpec[] = [];
		for (let i = 0; i < VOLLEY_SHOTS; i++) {
			const angle = (Math.PI * 2 * i) / VOLLEY_SHOTS;
			specs.push({
				projectileId,
				angle,
				damage,
				pierce: false,
				wave: null,
				explodeOnHit: false,
				destruct: false,
				homing: false,
			});
		}
		eventBus.emit('weaponFired', { source: entity, specs });
	}

	statsLines(): string[] {
		return [
			'Снарядов: 8 по кругу',
			`Урон: ×${num(this.damageMult)} от оружия`,
		];
	}
}
