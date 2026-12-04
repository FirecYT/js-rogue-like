import { Weapon } from '../Weapon';
import type { StatusApplication } from '../../combat/Status';

/**
 * Плазменная винтовка: тяжёлые светящиеся шары, летящие медленно,
 * но переживающие встречу с большей частью препятствий.
 */
export class PlasmaRifleWeapon extends Weapon {
	id = 'plasma_rifle';
	name = 'Plasma Rifle';
	fireRate = 40;
	modifierSlotsCount = 4;
	projectileId = 'plasma';
	projectileName = 'Плазменный шар';
	baseDamage = 30;
	/** Плазменный контур греется сильнее лазера, но и остывает быстрее. */
	heatPerShot = 12;
	maxHeat = 100;
	coolRate = 2;
	overheatPenalty = 60;
	/** Плазма замыкает контур: шок и цепь по соседям. */
	innateStatuses: StatusApplication[] = [
		{ id: 'shock', duration: 90, power: 1 },
	];
}
