import { afterEach, describe, expect, it } from 'vitest';
import Player from '../src/Player';
import { PistolWeapon } from '../src/items/weapons/PistolWeapon';
import { GrenadeChip } from '../src/items/chips/GrenadeChip';
import { OverdriveChip } from '../src/items/chips/OverdriveChip';
import { PhaseNovaChip } from '../src/items/chips/PhaseNovaChip';
import { eventBus } from '../src/events/EventBus';
import type { ProjectileSpec } from '../src/items/CastState';

/**
 * Чипы-способности: направленные снаряды, временные баффы и фазовый прыжок.
 */
describe('Чипы', () => {
	afterEach(() => eventBus.clear());

	it('граната летит к прицелу', () => {
		const player = new Player(0, 0);
		const specs: ProjectileSpec[] = [];
		eventBus.on('weaponFired', ({ specs: fired }) => specs.push(...fired));

		new GrenadeChip().use(player, { aim: { x: 0, y: 100 } });

		expect(specs).toHaveLength(1);
		expect(specs[0].projectileId).toBe('rocket');
		expect(specs[0].angle).toBeCloseTo(Math.PI / 2, 5);
	});

	it('разгон усиливает и возвращает множители', () => {
		const player = new Player(0, 0);
		const weapon = new PistolWeapon();
		player.inventory.setWeapon(weapon);
		const speed = player.speedMultiplier;
		const damage = weapon.damageMultiplier;
		const chip = new OverdriveChip();

		chip.use(player);
		expect(player.speedMultiplier).toBeCloseTo(speed * chip.speedMultiplier, 5);
		expect(weapon.damageMultiplier).toBeCloseTo(
			damage * chip.damageMultiplier,
			5
		);

		for (let i = 0; i <= chip.activeCooldown.getMaximum(); i++) {
			chip.onUpdate(player);
		}
		expect(player.speedMultiplier).toBeCloseTo(speed, 5);
		expect(weapon.damageMultiplier).toBeCloseTo(damage, 5);
	});

	it('фазовый разрыв переносит к прицелу и оставляет импульс', () => {
		const player = new Player(0, 0);
		const specs: ProjectileSpec[] = [];
		eventBus.on('weaponFired', ({ specs: fired }) => specs.push(...fired));

		new PhaseNovaChip().use(player, { aim: { x: 100, y: 0 } });

		expect(player.x).toBeCloseTo(100, 5);
		expect(player.y).toBeCloseTo(0, 5);
		expect(specs[0]?.projectileId).toBe('explosion');
	});
});
