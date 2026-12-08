import { afterEach, describe, expect, it } from 'vitest';
import Player from '../src/Player';
import { LaserGunWeapon } from '../src/items/weapons/LaserGunWeapon';
import { MinigunWeapon } from '../src/items/weapons/MinigunWeapon';
import { RailgunWeapon } from '../src/items/weapons/RailgunWeapon';
import { FlamethrowerWeapon } from '../src/items/weapons/FlamethrowerWeapon';
import { ShotgunWeapon } from '../src/items/weapons/ShotgunWeapon';
import { eventBus } from '../src/events/EventBus';
import type { ProjectileSpec } from '../src/items/CastState';

/** Идентичность оружия: тепло, топливо, раскрутка, заряд и отдача. */
describe('Механики оружия', () => {
	afterEach(() => eventBus.clear());

	function shotDamage(weapon: { fire: (s: Player, a: number) => void }): number {
		const player = new Player(0, 0);
		let specs: ProjectileSpec[] = [];
		eventBus.on('weaponFired', ({ specs: fired }) => {
			specs = fired;
		});
		weapon.fire(player, 0);
		return specs[0]?.damage ?? 0;
	}

	it('лазер греется и перегревается', () => {
		const laser = new LaserGunWeapon();
		for (let i = 0; i < 13; i++) {
			laser.registerShot();
		}
		expect(laser.overheated).toBe(true);
		expect(laser.mechanicReady()).toBe(false);
		expect(laser.cooldown.getMaximum()).toBe(laser.overheatPenalty);
	});

	it('лазер остывает и снова готов', () => {
		const laser = new LaserGunWeapon();
		for (let i = 0; i < 13; i++) laser.registerShot();
		for (let i = 0; i < laser.overheatPenalty + 1; i++) {
			laser.tick();
			laser.cooldown.update();
		}
		expect(laser.overheated).toBe(false);
		expect(laser.mechanicReady()).toBe(true);
	});

	it('миниган раскручивается и ускоряет темп', () => {
		const minigun = new MinigunWeapon();
		const base = minigun.effectiveFireRate();
		for (let i = 0; i < minigun.spinUpTime; i++) minigun.registerShot();
		expect(minigun.spin).toBeCloseTo(1, 5);
		expect(minigun.effectiveFireRate()).toBeLessThan(base);
	});

	it('миниган стреляет очередью, а не один раз', () => {
		const player = new Player(0, 0);
		const minigun = new MinigunWeapon();
		player.inventory.setWeapon(minigun);
		let shots = 0;
		eventBus.on('weaponFired', () => shots++);

		for (let tick = 0; tick < 180; tick++) {
			player.inventory.fire(0);
			player.inventory.update();
		}

		// Дробная перезарядка после раскрутки не должна «застревать».
		expect(minigun.spin).toBeGreaterThan(0.5);
		expect(shots).toBeGreaterThan(20);
	});

	it('рельса бьёт сильнее после простоя', () => {
		const railgun = new RailgunWeapon();
		const immediate = shotDamage(railgun);
		const chargedWeapon = new RailgunWeapon();
		for (let i = 0; i < chargedWeapon.chargeTime; i++) chargedWeapon.tick();
		const charged = shotDamage(chargedWeapon);
		expect(charged).toBeCloseTo(immediate * 1.6, 5);
	});

	it('огнемёт расходует топливо и блокируется до дозаправки', () => {
		const flame = new FlamethrowerWeapon();
		flame.tick();
		for (let i = 0; i < 25; i++) flame.registerShot();
		expect(flame.fuel).toBe(0);
		expect(flame.mechanicReady()).toBe(false);

		for (let i = 0; i < 20; i++) flame.tick();
		expect(flame.mechanicReady()).toBe(true);
	});

	it('дробовик отбрасывает стрелка назад', () => {
		const player = new Player(100, 100);
		const shotgun = new ShotgunWeapon();
		shotgun.fire(player, 0);
		expect(player.x).toBeCloseTo(100 - shotgun.recoil, 5);
	});

	it('состояние оружия переживает снимок и восстановление', () => {
		const laser = new LaserGunWeapon();
		laser.damageMultiplier = 1.8;
		laser.fireRate = 12;
		for (let i = 0; i < 5; i++) laser.registerShot();
		laser.cooldown.start();
		const before = laser.snapshotRuntime();

		const restored = new LaserGunWeapon();
		restored.restoreRuntime(before);

		expect(restored.damageMultiplier).toBe(1.8);
		expect(restored.fireRate).toBe(12);
		expect(restored.heat).toBe(before.heat);
		expect(restored.cooldown.getMaximum()).toBe(before.cooldown.duration);
		expect(restored.cooldown.snapshot().remaining).toBe(
			before.cooldown.remaining
		);
		expect(restored.cooldown.isReady()).toBe(false);
	});
});
