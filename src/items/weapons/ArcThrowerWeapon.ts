import { Weapon } from '../Weapon';
import type { StatusApplication } from '../../combat/Status';

/**
 * Дуговой метатель: тяжёлый луч с врождённым разрядом. Плата за урон —
 * нагрев: после серии выстрелов контур уходит в долгую перезарядку.
 */
export class ArcThrowerWeapon extends Weapon {
	id = 'arc_thrower';
	name = 'Дуговой метатель';
	fireRate = 50;
	modifierSlotsCount = 3;
	projectileId = 'laser';
	projectileName = 'Дуга';
	baseDamage = 12;
	innateStatuses: StatusApplication[] = [
		{ id: 'shock', duration: 60, power: 1 },
	];
	heatPerShot = 22;
	maxHeat = 100;
	coolRate = 0.6;
	overheatPenalty = 120;
}
