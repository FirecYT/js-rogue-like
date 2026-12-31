import { afterEach, describe, expect, it } from 'vitest';
import Player from '../src/Player';
import { EntityWorld } from '../src/core/EntityWorld';
import type { Chip } from '../src/items/Chip';
import type { PassiveEffect } from '../src/passives/types';
import {
	hpBelow,
	teleportRandom,
} from '../src/passives/actions';
import { getStat, effectiveArmor } from '../src/passives/stats';
import { tickTimedEffects, resetPassiveTick } from '../src/passives/runtime';
import { PassiveEffectSystem } from '../src/passives/PassiveEffectSystem';
import { HealChip } from '../src/items/chips/HealChip';
import { ShieldChip } from '../src/items/chips/ShieldChip';
import { EmergencyLoopChip } from '../src/items/chips/EmergencyLoopChip';
import { HasteLoopChip } from '../src/items/chips/HasteLoopChip';
import { ChipEchoChip } from '../src/items/chips/ChipEchoChip';
import { eventBus } from '../src/events/EventBus';

/** Тестовый чип-носитель произвольного пассивного эффекта. */
class EffectChip implements Chip {
	id = 'test_effect';
	name = 'Test Effect';
	type = 'chip' as const;
	isActive = false;
	constructor(public effects: PassiveEffect[]) {}
}

/** Тестовая реакция-счётчик на damageTaken. */
function countDamageChip(): { chip: EffectChip; hits: { count: number } } {
	const hits = { count: 0 };
	const chip = new EffectChip([
		{
			hooks: [
				{
					event: 'damageTaken',
					action: () => {
						hits.count++;
					},
				},
			],
		},
	]);
	return { chip, hits };
}

describe('Пассивные эффекты: каркас', () => {
	let system: PassiveEffectSystem | null = null;

	afterEach(() => {
		system?.dispose();
		system = null;
		eventBus.clear();
		resetPassiveTick();
	});

	it('outgoingDamage умножает исходящий урон атакующего', () => {
		const attacker = new Player(0, 0);
		const target = new Player(100, 0);
		attacker.inventory.installChip(
			new EffectChip([
				{ stats: [{ stat: 'outgoingDamage', mode: 'mul', value: 2 }] },
			]),
			0
		);

		target.takeDamage(10, { kind: 'projectile', attacker });

		expect(target.getHP()).toBe(1000 - 20);
	});

	it('incomingDamage умножает входящий урон и складывается с исходящим', () => {
		const attacker = new Player(0, 0);
		const target = new Player(100, 0);
		attacker.inventory.installChip(
			new EffectChip([
				{ stats: [{ stat: 'outgoingDamage', mode: 'mul', value: 2 }] },
			]),
			0
		);
		target.inventory.installChip(
			new EffectChip([
				{ stats: [{ stat: 'incomingDamage', mode: 'mul', value: 1.5 }] },
			]),
			0
		);

		target.takeDamage(10, { kind: 'projectile', attacker });

		expect(target.getHP()).toBe(1000 - 30);
	});

	it('self-destruct не получает бонус исходящего урона', () => {
		const target = new Player(0, 0);
		target.inventory.installChip(
			new EffectChip([
				{ stats: [{ stat: 'outgoingDamage', mode: 'mul', value: 5 }] },
			]),
			0
		);

		target.takeDamage(10, { kind: 'selfDestruct', attacker: target });

		expect(target.getHP()).toBe(1000 - 10);
	});

	it('условная скорость работает только при низком HP', () => {
		const player = new Player(0, 0);
		const base = getStat(player, 'speed');
		player.inventory.installChip(
			new EffectChip([
				{
					stats: [
						{
							stat: 'speed',
							mode: 'mul',
							value: 2,
							when: hpBelow(0.5),
						},
					],
				},
			]),
			0
		);

		player.setHP(400);
		expect(getStat(player, 'speed')).toBeCloseTo(base * 2, 5);
		player.setHP(600);
		expect(getStat(player, 'speed')).toBeCloseTo(base, 5);
	});

	it('телепорт при входящем уроне срабатывает по damageTaken', () => {
		const player = new Player(0, 0);
		player.inventory.installChip(
			new EffectChip([
				{
					hooks: [
						{
							event: 'damageTaken',
							action: teleportRandom(50, () => 0),
						},
					],
				},
			]),
			0
		);

		player.takeDamage(10, { kind: 'projectile' });

		expect(player.x).toBeCloseTo(25, 5);
		expect(player.y).toBeCloseTo(0, 5);
	});

	it('броня не сводит положительный урон ниже 1 и не бывает отрицательной', () => {
		const target = new Player(0, 0);
		target.armor = 100;
		const attacker = new Player(10, 0);
		target.takeDamage(10, { kind: 'projectile', attacker });
		expect(target.getHP()).toBe(1000 - 1);

		const cursed = new Player(0, 0);
		cursed.inventory.installChip(
			new EffectChip([
				{ stats: [{ stat: 'armor', mode: 'add', value: -500 }] },
			]),
			0
		);
		expect(effectiveArmor(cursed)).toBe(0);
	});

	it('NaN и отрицательный урон не меняют HP, +Infinity смертелен', () => {
		const target = new Player(0, 0);
		const attacker = new Player(10, 0);
		target.takeDamage(Number.NaN, { kind: 'projectile', attacker });
		expect(target.getHP()).toBe(1000);
		expect(target.lastDamage?.amount).toBe(0);

		target.takeDamage(-50, { kind: 'projectile', attacker });
		expect(target.getHP()).toBe(1000);

		target.armor = 10;
		target.takeDamage(Number.POSITIVE_INFINITY, {
			kind: 'projectile',
			attacker,
		});
		expect(target.isDead()).toBe(true);
	});

	it('щит отменяет урон, не разбивает лёд и не будит damageTaken', () => {
		const target = new Player(0, 0);
		const attacker = new Player(10, 0);
		const shield = new ShieldChip();
		const { chip, hits } = countDamageChip();
		target.inventory.installChip(shield, 0);
		target.inventory.installChip(chip, 1);
		target.applyStatus({ id: 'freeze', duration: 100, power: 1 }, attacker);
		shield.use(target);

		target.takeDamage(100, { kind: 'projectile', attacker });
		expect(target.getHP()).toBe(1000);
		expect(target.hasStatus('freeze')).toBe(true);
		expect(hits.count).toBe(0);

		for (let i = 0; i < shield.duration; i++) tickTimedEffects([target]);
		target.takeDamage(100, { kind: 'projectile', attacker });
		expect(target.getHP()).toBe(900);
		expect(target.hasStatus('freeze')).toBe(false);
		expect(hits.count).toBe(1);
	});
});

describe('Пассивные чипы на использование чипа', () => {
	let system: PassiveEffectSystem | null = null;

	afterEach(() => {
		system?.dispose();
		system = null;
		eventBus.clear();
		resetPassiveTick();
	});

	it('Аварийный контур лечит на 4 HP при использовании другого чипа', () => {
		const world = new EntityWorld();
		const player = new Player(0, 0);
		world.spawn(player);
		system = new PassiveEffectSystem({ world });
		player.inventory.installChip(new EmergencyLoopChip(), 0);
		player.inventory.installChip(new HealChip(), 1);
		player.setHP(100);

		player.inventory.useChip(1);

		expect(player.getHP()).toBe(100 + 300 + 4);
	});

	it('Разгон контура даёт Разгон на 150 тиков', () => {
		const world = new EntityWorld();
		const player = new Player(0, 0);
		world.spawn(player);
		system = new PassiveEffectSystem({ world });
		player.inventory.installChip(new HasteLoopChip(), 0);
		player.inventory.installChip(new HealChip(), 1);

		player.inventory.useChip(1);

		expect(player.statuses.get('haste')?.remaining).toBe(150);
	});

	it('Эхо чипа взрывает на 30 урона радиусом 120 и все копии срабатывают', () => {
		const explosions: { damage: number; radius: number }[] = [];
		const world = new EntityWorld();
		const player = new Player(0, 0);
		world.spawn(player);
		system = new PassiveEffectSystem({
			world,
			spawnExplosion: (_x, _y, _source, damage, radius) => {
				explosions.push({ damage, radius });
			},
		});
		player.inventory.installChip(new ChipEchoChip(), 0);
		player.inventory.installChip(new ChipEchoChip(), 1);
		player.inventory.installChip(new HealChip(), 2);

		player.inventory.useChip(2);

		expect(explosions).toEqual([
			{ damage: 30, radius: 120 },
			{ damage: 30, radius: 120 },
		]);
	});

	it('собственный id и боевые события пассивку не запускают', () => {
		const world = new EntityWorld();
		const player = new Player(0, 0);
		world.spawn(player);
		system = new PassiveEffectSystem({ world });
		player.inventory.installChip(new EmergencyLoopChip(), 0);
		player.setHP(100);

		eventBus.emit('chipUsed', { entity: player, chipId: 'emergency_loop' });
		eventBus.emit('weaponFired', { source: player, specs: [] });
		eventBus.emit('entityKilled', { killer: player, victim: new Player(1, 1) });

		expect(player.getHP()).toBe(100);
	});

	it('снятие чипа убирает его временный эффект', () => {
		const player = new Player(0, 0);
		const chip = new ShieldChip();
		player.inventory.installChip(chip, 0);
		chip.use(player);
		player.takeDamage(50, { kind: 'debug' });
		expect(player.getHP()).toBe(1000);

		player.inventory.removeAt({ type: 'chip', index: 0 });
		player.takeDamage(50, { kind: 'debug' });
		expect(player.getHP()).toBe(950);
	});

	it('пассивный эффект описан для ItemStats', () => {
		const lines = new EmergencyLoopChip().statsLines();
		expect(lines.join('\n')).toContain('4 HP');
		const haste = new HasteLoopChip().statsLines();
		expect(haste.join('\n')).toContain('2.5 с');
		const echo = new ChipEchoChip().effects[0].hooks?.[0];
		expect(echo?.event).toBe('chipUsed');
		expect(echo?.when?.({ owner: new Player(0, 0), chipId: 'dash' })).toBe(true);
		expect(echo?.when?.({ owner: new Player(0, 0), chipId: 'chip_echo' })).toBe(false);
	});
});
