import { afterEach, describe, expect, it } from 'vitest';
import Player from '../src/Player';
import { PistolWeapon } from '../src/items/weapons/PistolWeapon';
import {
	ThirdShotNovaModifier,
	KillHealModifier,
	KillHasteModifier,
	KillExplosionModifier,
	FifthShotNovaModifier,
} from '../src/items/modifiers/catalog';
import { ChipEchoChip } from '../src/items/chips/ChipEchoChip';
import { PassiveEffectSystem } from '../src/passives/PassiveEffectSystem';
import type { Modifier } from '../src/items/modifiers/Modifier';
import { eventBus } from '../src/events/EventBus';

/**
 * Триггеры предметов: выстрелы, убийства и использование чипа запускают
 * эффекты пассивных модификаторов и чипов, не меняя полёт снаряда.
 */
describe('Триггеры модификаторов', () => {
	let system: PassiveEffectSystem | null = null;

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
		system = new PassiveEffectSystem({
			spawnExplosion: (_x, _y, _source, damage) => {
				explosions.push(damage);
			},
		});
		const player = withWeapon(new ThirdShotNovaModifier());

		for (let i = 0; i < 5; i++) {
			eventBus.emit('weaponFired', { source: player, specs: [] });
		}

		expect(explosions).toHaveLength(1);
		expect(explosions[0]).toBe(22);
	});

	it('убийство лечит носителя', () => {
		system = new PassiveEffectSystem({});
		const player = withWeapon(new KillHealModifier());
		player.takeDamage(50, { kind: 'projectile' });
		const before = player.getHP();
		const victim = new Player(100, 0);

		eventBus.emit('entityKilled', { killer: player, victim });

		expect(player.getHP()).toBe(before + 8);
	});

	it('убийство разгоняет носителя', () => {
		system = new PassiveEffectSystem({});
		const player = withWeapon(new KillHasteModifier());
		const victim = new Player(100, 0);

		eventBus.emit('entityKilled', { killer: player, victim });

		expect(player.hasStatus('haste')).toBe(true);
		expect(player.speed).toBeGreaterThan(2);
	});

	it('убийство детонирует', () => {
		const explosions: number[] = [];
		system = new PassiveEffectSystem({
			spawnExplosion: (_x, _y, _source, damage) => {
				explosions.push(damage);
			},
		});
		const player = withWeapon(new KillExplosionModifier());
		const victim = new Player(100, 0);

		eventBus.emit('entityKilled', { killer: player, victim });

		expect(explosions).toEqual([28]);
	});

	it('чип оставляет импульс', () => {
		const explosions: number[] = [];
		system = new PassiveEffectSystem({
			spawnExplosion: (_x, _y, _source, damage) => {
				explosions.push(damage);
			},
		});
		const player = new Player(0, 0);
		player.inventory.installChip(new ChipEchoChip(), 0);

		eventBus.emit('chipUsed', { entity: player, chipId: 'dash' });

		expect(explosions).toEqual([30]);
	});

	it('каждый пятый выстрел вызывает импульс', () => {
		const explosions: number[] = [];
		system = new PassiveEffectSystem({
			spawnExplosion: (_x, _y, _source, damage) => {
				explosions.push(damage);
			},
		});
		const player = withWeapon(new FifthShotNovaModifier());

		for (let i = 0; i < 10; i++) {
			eventBus.emit('weaponFired', { source: player, specs: [] });
		}

		expect(explosions).toEqual([35, 35]);
	});
});
