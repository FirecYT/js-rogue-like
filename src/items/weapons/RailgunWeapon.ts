import { Weapon } from '../Weapon';
import type { StatusApplication } from '../../combat/Status';

/**
 * Рельсотрон: редкий и очень тяжёлый луч. Награда за терпение —
 * одна оплавленная дыра в цели (и в стене за ней) за выстрел.
 */
export class RailgunWeapon extends Weapon {
	id = 'railgun';
	name = 'Railgun';
	fireRate = 75;
	modifierSlotsCount = 4;
	projectileId = 'laser';
	projectileName = 'Рельсовый луч';
	baseDamage = 70;
	/** Заряд после простоя: выдержанный выстрел бьёт до +60%. */
	chargeBonus = 0.6;
	chargeTime = 150;
	/** Разогнанный снаряд разъедает броню коррозией. */
	innateStatuses: StatusApplication[] = [
		{ id: 'corrosion', duration: 240, power: 1 },
	];
}
