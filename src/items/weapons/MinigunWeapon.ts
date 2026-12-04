import { Weapon } from '../Weapon';

/**
 * Миниган: шквальный темп огня при скромном уроне за выстрел.
 * Лёгкий собственный разброс компенсируется плотностью потока.
 */
export class MinigunWeapon extends Weapon {
	id = 'minigun';
	name = 'Minigun';
	fireRate = 6;
	modifierSlotsCount = 4;
	projectileId = 'bullet';
	projectileName = 'Поток пуль';
	baseDamage = 3;
	shotSpread = 0.12;
	/** Раскрутка: первые выстрелы медленные, поток разгоняется до +50%. */
	spinUpTime = 40;
	spinBonus = 0.5;
	spinDecayDelay = 35;
}
