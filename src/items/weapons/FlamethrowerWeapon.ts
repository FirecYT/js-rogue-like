import { Weapon } from '../Weapon';

/**
 * Огнемёт: собственный снаряд — короткоживущая огненная зона.
 */
export class FlamethrowerWeapon extends Weapon {
	id = 'flamethrower';
	name = 'Flamethrower';
	fireRate = 20;
	modifierSlotsCount = 4;
	projectileId = 'fire_zone';
	projectileName = 'Огненная зона';
	baseDamage = 3;
	/** Бак топлива: длинная струя, затем пауза на дозаправку. */
	fuelPerShot = 4;
	maxFuel = 100;
	fuelRegen = 1.1;
	fuelRefillThreshold = 20;
}
