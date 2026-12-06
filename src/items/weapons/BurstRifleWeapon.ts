import { Weapon } from '../Weapon';

/**
 * Очередь: три пули за выстрел узким веером. Компромисс между пистолетом
 * и дробовиком — ближе к тому, чем стреляют смотрители, когда экономят патроны.
 */
export class BurstRifleWeapon extends Weapon {
	id = 'burst_rifle';
	name = 'Очередь';
	fireRate = 12;
	modifierSlotsCount = 4;
	projectileId = 'bullet';
	projectileName = 'Очередь пуль';
	baseDamage = 3;
	shots = 3;
	shotSpread = 0.14;
	recoil = 2;
}
