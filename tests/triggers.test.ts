import { afterEach, describe, expect, it } from 'vitest';
import Player from '../src/Player';
import { PistolWeapon } from '../src/items/weapons/PistolWeapon';
import {
	ThirdShotNovaModifier,
	KillHealModifier,
	HitShockModifier,
	KillHasteModifier,
	KillExplosionModifier,
	ChipNovaModifier,
	HitCorrosionModifier,
	FifthShotNovaModifier,
} from '../src/items/modifiers/catalog';
import { TriggerSystem } from '../src/systems/TriggerSystem';
import type { Modifier } from '../src/items/modifiers/Modifier';
import { eventBus } from '../src/events/EventBus';

/**
 * Триггеры предметов: выстрелы, убийства и попадания запускают эффекты
 * модификаторов, не меняя полёт снаряда.
 */
describe('Триггеры модификаторов', () => {
	let system: TriggerSystem | null = null;

	afterEach(() => {
		system?.dispose();
		system = null;
		eventBus.clear();
	});

	function withWeapon(modifier: Modifier) {
		const player = new Player(0, 0);
		const weapon = new PistolWeapon();
		player.inventory.setWeapon(weapon);
		player.inventory.installModifier(modifier, 0);
		return player;
	}

	it('каждый третий выстрел вызывает импульс', () => {
		const explosions: number[] = [];
		system = new TriggerSystem((_x, _y, _source, damage) => {
			explosions.push(damage);
		});
		const player = withWeapon(new ThirdShotNovaModifier());

		for (let i = 0; i < 5; i++) {
			eventBus.emit('weaponFired', { source: player, specs: [] });
		}

		expect(explosions).toHaveLength(1);
		expect(explosions[0]).toBe(22);
	});

	it('убийство лечит носителя', () => {
		system = new TriggerSystem(() => {});
		const player = withWeapon(new KillHealModifier());
		player.takeDamage(50, { kind: 'projectile' });
		const before = player.getHP();
		const victim = new Player(100, 0);

		eventBus.emit('entityKilled', { killer: player, victim });

		expect(player.getHP()).toBe(before + 8);
	});

	it('попадание накладывает шок на цель', () => {
		system = new TriggerSystem(() => {});
		const player = withWeapon(new HitShockModifier());
		const target = new Player(100, 0);

		eventBus.emit('entityHit', { source: player, target, damage: 5 });

		expect(target.hasStatus('shock')).toBe(true);
	});

	it('убийство разгоняет носителя', () => {
		system = new TriggerSystem(() => {});
		const player = withWeapon(new KillHasteModifier());
		const victim = new Player(100, 0);

		eventBus.emit('entityKilled', { killer: player, victim });

		expect(player.hasStatus('haste')).toBe(true);
		expect(player.speed).toBeGreaterThan(2);
	});

	it('убийство детонирует', () => {
		const explosions: number[] = [];
		system = new TriggerSystem((_x, _y, _source, damage) => {
			explosions.push(damage);
		});
		const player = withWeapon(new KillExplosionModifier());
		const victim = new Player(100, 0);

		eventBus.emit('entityKilled', { killer: player, victim });

		expect(explosions).toEqual([28]);
	});

	it('чип оставляет импульс', () => {
		const explosions: number[] = [];
		system = new TriggerSystem((_x, _y, _source, damage) => {
			explosions.push(damage);
		});
		const player = withWeapon(new ChipNovaModifier());

		eventBus.emit('chipUsed', { entity: player, chipId: 'dash' });

		expect(explosions).toEqual([30]);
	});

	it('попадание разъедает броню', () => {
		system = new TriggerSystem(() => {});
		const player = withWeapon(new HitCorrosionModifier());
		const target = new Player(100, 0);

		eventBus.emit('entityHit', { source: player, target, damage: 5 });

		expect(target.hasStatus('corrosion')).toBe(true);
	});

	it('каждый пятый выстрел вызывает импульс', () => {
		const explosions: number[] = [];
		system = new TriggerSystem((_x, _y, _source, damage) => {
			explosions.push(damage);
		});
		const player = withWeapon(new FifthShotNovaModifier());

		for (let i = 0; i < 10; i++) {
			eventBus.emit('weaponFired', { source: player, specs: [] });
		}

		expect(explosions).toEqual([35, 35]);
	});
});
