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
	/** Луч греет излучатель: длинная очередь упирается в перегрев. */
	heatPerShot = 8;
	maxHeat = 100;
	coolRate = 1.4;
	overheatPenalty = 75;
	/** Луч прожигает метку: цель получает больше урона от следующих попаданий. */
	innateStatuses: StatusApplication[] = [
		{ id: 'mark', duration: 180, power: 1 },
	];
}
