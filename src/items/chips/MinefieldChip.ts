import Cooldown from '../../components/Cooldown';
import type Entity from '../../entities/Entity';
import type { Chip } from '../Chip';
import { eventBus } from '../../events/EventBus';
import type { ProjectileSpec } from '../CastState';
import { num } from './chipText';

/** Сколько мин высыпается вокруг носителя. */
const MINES = 4;

/**
 * Чип «Минное поле»: разбрасывает вокруг носителя короткоживущие заряды.
 * Каждый летит в свою сторону и детонирует при встрече — или не детонирует,
 * если встречаться никто не захотел.
 */
export class MinefieldChip implements Chip {
	id = 'minefield';
	name = 'Minefield';
	type = 'chip' as const;
	isActive = true;
	cooldown = new Cooldown(600);
	/** Урон каждой мины (настраивается админ-панелью). */
	public damage = 25;
	/** Радиус взрыва мины (настраивается админ-панелью). */
	public radius = 70;

	/**
	 * Запускает заряды по четырём диагоналям.
	 * @param entity - Носитель
	 */
	use(entity: Entity): void {
		const specs: ProjectileSpec[] = [];
		for (let i = 0; i < MINES; i++) {
			const angle = Math.PI / 4 + (Math.PI * 2 * i) / MINES;
			specs.push({
				projectileId: 'rocket',
				angle,
				damage: this.damage,
				pierce: false,
				wave: null,
				explodeOnHit: false,
				destruct: false,
				homing: false,
				radius: this.radius,
			});
		}
		eventBus.emit('weaponFired', { source: entity, specs });
	}

	statsLines(): string[] {
		return [
			'Мин: 4 по диагоналям',
			`Урон: ${num(this.damage)}, радиус ${num(this.radius)}`,
		];
	}
}
