import { Weapon } from '../Weapon';
import type { StatusApplication } from '../../combat/Status';

/**
 * Лазерная пушка: собственный снаряд — мгновенный луч.
 */
export class LaserGunWeapon extends Weapon {
	id = 'laser_gun';
	name = 'Laser Gun';
	fireRate = 30;
	modifierSlotsCount = 4;
	projectileId = 'laser';
	projectileName = 'Лазерный луч';
	baseDamage = 25;
	/** Луч прожигает метку: цель получает больше урона от следующих попаданий. */
	innateStatuses: StatusApplication[] = [
		{ id: 'mark', duration: 180, power: 1 },
	];
}
