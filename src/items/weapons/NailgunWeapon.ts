import { Weapon } from '../Weapon';

/**
 * Гвоздемёт: очень быстрый темп, крошечный урон и нагрев. Оружие тех, кто
 * верит не в калибр, а в количество отверстий.
 */
export class NailgunWeapon extends Weapon {
	id = 'nailgun';
	name = 'Гвоздемёт';
	fireRate = 6;
	modifierSlotsCount = 3;
	projectileId = 'bullet';
	projectileName = 'Гвоздь';
	baseDamage = 2;
	shotSpread = 0.08;
	heatPerShot = 2.5;
	maxHeat = 100;
	coolRate = 0.7;
	overheatPenalty = 100;
}
