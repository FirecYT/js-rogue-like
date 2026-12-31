import { describe, expect, it } from 'vitest';
import {
	LEVEL_UP_UPGRADES,
	applyUpgrade,
	pickLevelUpOptions,
} from '../src/content/upgrades';
import { getStat } from '../src/passives/stats';
import Player from '../src/Player';
import { PistolWeapon } from '../src/items/weapons/PistolWeapon';

/**
 * Прогрессия 1 из 4: уникальные варианты и реальные trade-off-эффекты.
 */
describe('Улучшения уровня', () => {
	it('предлагает 4 уникальных варианта', () => {
		for (let i = 0; i < 20; i++) {
			const options = pickLevelUpOptions(4);
			expect(options).toHaveLength(4);
			expect(new Set(options.map((option) => option.id)).size).toBe(4);
		}
	});

	it('стеклянная пушка меняет урон и здоровье', () => {
		const player = new Player(0, 0);
		const weapon = new PistolWeapon();
		player.inventory.setWeapon(weapon);
		const damage = weapon.damageMultiplier;
		const maxHp = player.maxHP;

		LEVEL_UP_UPGRADES.find((option) => option.id === 'glass_cannon')?.apply(
			player
		);

		expect(weapon.damageMultiplier).toBeCloseTo(damage * 1.35, 5);
		expect(player.maxHP).toBe(Math.max(30, maxHp - 60));
	});

	it('лёгкие ноги — множитель скорости и счётчик апгрейдов', () => {
		const player = new Player(0, 0);
		const speed = getStat(player, 'speed');

		applyUpgrade(player, 'move_speed');
		applyUpgrade(player, 'move_speed');

		expect(player.speedMultiplier).toBe(1);
		expect(getStat(player, 'speed')).toBeCloseTo(speed * 1.15 * 1.15, 5);
		expect(player.upgrades.get('move_speed')).toBe(2);
	});

	it('разгон ускоряет перезарядку и снижает урон', () => {
		const player = new Player(0, 0);
		const weapon = new PistolWeapon();
		player.inventory.setWeapon(weapon);
		const fireRate = weapon.fireRate;
		const damage = weapon.damageMultiplier;

		LEVEL_UP_UPGRADES.find((option) => option.id === 'overclock')?.apply(player);

		expect(weapon.fireRate).toBe(Math.max(3, Math.round(fireRate * 0.8)));
		expect(weapon.damageMultiplier).toBeCloseTo(damage * 0.9, 5);
	});
});
