import { Weapon } from '../Weapon';
import type { StatusApplication } from '../../combat/Status';

/**
 * Ракетница: собственный снаряд — ракета с взрывом по площади.
 */
export class RocketLauncherWeapon extends Weapon {
	id = 'rocket_launcher';
	name = 'Rocket Launcher';
	fireRate = 90;
	modifierSlotsCount = 4;
	projectileId = 'rocket';
	projectileName = 'Ракета';
	baseDamage = 15;
	/** Ракетница бьёт отдачей. */
	recoil = 12;
	/** Топливо ракеты поджигает всё, что пережило взрыв. */
	innateStatuses: StatusApplication[] = [
		{ id: 'burn', duration: 180, power: 1 },
	];
}
