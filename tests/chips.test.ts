import { afterEach, describe, expect, it } from 'vitest';
import Player from '../src/Player';
import { PistolWeapon } from '../src/items/weapons/PistolWeapon';
import { GrenadeChip } from '../src/items/chips/GrenadeChip';
import { OverdriveChip } from '../src/items/chips/OverdriveChip';
import { PhaseNovaChip } from '../src/items/chips/PhaseNovaChip';
import { PurgeChip } from '../src/items/chips/PurgeChip';
import { FortifyChip } from '../src/items/chips/FortifyChip';
import { AdrenalineChip } from '../src/items/chips/AdrenalineChip';
import { VolleyChip } from '../src/items/chips/VolleyChip';
import { MinefieldChip } from '../src/items/chips/MinefieldChip';
import { EmergencyRepairChip } from '../src/items/chips/EmergencyRepairChip';
import { SiphonChip } from '../src/items/chips/SiphonChip';
import { BloodCircuitChip } from '../src/items/chips/BloodCircuitChip';
import { eventBus } from '../src/events/EventBus';
import type { ProjectileSpec } from '../src/items/CastState';
import { getStat } from '../src/passives/stats';
import { tickTimedEffects } from '../src/passives/runtime';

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
		const speed = getStat(player, 'speed');
		const damage = getStat(player, 'weaponDamage');
		const chip = new OverdriveChip();
		player.inventory.installChip(chip, 0);

		chip.use(player);
		expect(getStat(player, 'speed')).toBeCloseTo(
			speed * chip.speedMultiplier,
			5
		);
		expect(getStat(player, 'weaponDamage')).toBeCloseTo(
			damage * chip.damageMultiplier,
			5
		);

		for (let i = 0; i <= chip.duration; i++) tickTimedEffects([player]);
		expect(getStat(player, 'speed')).toBeCloseTo(speed, 5);
		expect(getStat(player, 'weaponDamage')).toBeCloseTo(damage, 5);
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

	it('очистка снимает дебаффы и лечит', () => {
		const player = new Player(0, 0);
		player.setHP(10);
		player.applyStatus({ id: 'burn', duration: 100, power: 1 }, player);
		player.applyStatus({ id: 'mark', duration: 100, power: 1 }, player);
		const chip = new PurgeChip();

		chip.use(player);

		expect(player.hasStatus('burn')).toBe(false);
		expect(player.hasStatus('mark')).toBe(false);
		expect(player.getHP()).toBe(10 + chip.healAmount);
	});

	it('укрепление выдаёт и снимает броню', () => {
		const player = new Player(0, 0);
		const base = getStat(player, 'armor');
		const chip = new FortifyChip();
		player.inventory.installChip(chip, 0);

		chip.use(player);
		expect(getStat(player, 'armor')).toBe(base + chip.armorBonus);
		for (let i = 0; i <= chip.duration; i++) tickTimedEffects([player]);
		expect(getStat(player, 'armor')).toBe(base);
	});

	it('адреналин разгоняет и снимает замедление', () => {
		const player = new Player(0, 0);
		player.applyStatus({ id: 'slow', duration: 100, power: 1 }, player);
		new AdrenalineChip().use(player);

		expect(player.hasStatus('slow')).toBe(false);
		expect(player.hasStatus('haste')).toBe(true);
	});

	it('веер стреляет во все стороны', () => {
		const player = new Player(0, 0);
		player.inventory.setWeapon(new PistolWeapon());
		const specs: ProjectileSpec[] = [];
		eventBus.on('weaponFired', ({ specs: fired }) => specs.push(...fired));

		new VolleyChip().use(player);

		expect(specs).toHaveLength(8);
		expect(specs[0].projectileId).toBe('bullet');
		expect(specs[4].angle).toBeCloseTo(Math.PI, 5);
	});

	it('минное поле разбрасывает заряды вокруг', () => {
		const player = new Player(0, 0);
		const specs: ProjectileSpec[] = [];
		eventBus.on('weaponFired', ({ specs: fired }) => specs.push(...fired));

		new MinefieldChip().use(player);

		expect(specs).toHaveLength(4);
		expect(specs.every((s) => s.projectileId === 'rocket')).toBe(true);
	});

	it('аварийный ремонт лечит и поджигает', () => {
		const player = new Player(0, 0);
		player.setHP(10);
		const chip = new EmergencyRepairChip();

		chip.use(player);

		expect(player.getHP()).toBe(10 + chip.healAmount);
		expect(player.hasStatus('burn')).toBe(true);
	});

	it('перегонка обменивает дебаффы на лечение и разгон', () => {
		const player = new Player(0, 0);
		player.setHP(10);
		player.applyStatus({ id: 'burn', duration: 100, power: 1 }, player);
		player.applyStatus({ id: 'slow', duration: 100, power: 1 }, player);
		const stacks =
			(player.statuses.get('burn')?.stacks ?? 0) +
			(player.statuses.get('slow')?.stacks ?? 0);
		const chip = new SiphonChip();

		chip.use(player);

		expect(player.hasStatus('burn')).toBe(false);
		expect(player.hasStatus('slow')).toBe(false);
		expect(player.getHP()).toBe(10 + stacks * chip.healPerStack);
		expect(player.hasStatus('haste')).toBe(true);
	});

	it('кровавый контур платит здоровьем и усиливает урон', () => {
		const player = new Player(0, 0);
		const weapon = new PistolWeapon();
		player.inventory.setWeapon(weapon);
		player.setHP(player.maxHP);
		const damage = getStat(player, 'weaponDamage');
		const hp = player.getHP();
		const chip = new BloodCircuitChip();
		player.inventory.installChip(chip, 0);

		chip.use(player);

		expect(player.getHP()).toBeLessThan(hp);
		expect(player.getHP()).toBeGreaterThan(0);
		expect(getStat(player, 'weaponDamage')).toBeCloseTo(
			damage * chip.damageMultiplier,
			5
		);

		for (let i = 0; i <= chip.duration; i++) tickTimedEffects([player]);
		expect(getStat(player, 'weaponDamage')).toBeCloseTo(damage, 5);
	});

	it('кровавый контур не убивает носителя', () => {
		const player = new Player(0, 0);
		player.setHP(1);

		const chip = new BloodCircuitChip();
		player.inventory.installChip(chip, 0);

		chip.use(player);

		expect(player.getHP()).toBe(1);
	});
});
