import { afterEach, describe, expect, it } from 'vitest';
import Player from '../src/Player';
import { LaserGunWeapon } from '../src/items/weapons/LaserGunWeapon';
import { RailgunWeapon } from '../src/items/weapons/RailgunWeapon';
import { PlasmaRifleWeapon } from '../src/items/weapons/PlasmaRifleWeapon';
import { RocketLauncherWeapon } from '../src/items/weapons/RocketLauncherWeapon';
import { eventBus } from '../src/events/EventBus';
import type { ProjectileSpec } from '../src/items/CastState';

/**
 * Идентичность оружия: собственные статусы снаряда передаются в спеку.
 */
describe('Идентичность оружия', () => {
	afterEach(() => eventBus.clear());

	function statusIds(weapon: {
		fire: (source: Player, angle: number) => void;
	}): string[] {
		const player = new Player(0, 0);
		let fired: ProjectileSpec[] = [];
		eventBus.on('weaponFired', ({ specs }) => {
			fired = specs;
		});
		weapon.fire(player, 0);
		return fired.flatMap((spec) => (spec.statuses ?? []).map((s) => s.id));
	}

	it('лазер метит, рельса разъедает, плазма бьёт шоком, ракета поджигает', () => {
		expect(statusIds(new LaserGunWeapon())).toContain('mark');
		expect(statusIds(new RailgunWeapon())).toContain('corrosion');
		expect(statusIds(new PlasmaRifleWeapon())).toContain('shock');
		expect(statusIds(new RocketLauncherWeapon())).toContain('burn');
	});
});
