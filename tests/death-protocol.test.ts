import { beforeEach, describe, expect, it } from 'vitest';
import Player from '../src/Player';
import { DeclarativeEntity } from '../src/entities/DeclarativeEntity';
import { ENTITY_DEFINITIONS } from '../src/content/entities/definitions';
import { EntityWorld } from '../src/core/EntityWorld';
import { StatusEffectSystem } from '../src/systems/StatusEffectSystem';
import { ExplosionEffect } from '../src/effects/ExplosionEffect';
import { RegionHazard } from '../src/entities/RegionHazard';
import {
	advanceSimTick,
	getSimTick,
	resetSimTick,
} from '../src/core/SimClock';
import {
	DEATH_CAUSE_PREFIX,
	MAX_DEATH_CAUSE_LENGTH,
	formatDeathCause,
} from '../src/combat/DeathCause';
import type { DamageRecord } from '../src/combat/Damage';

/** Реальный враг из реестра: проверяем человеческое имя, а не имя класса. */
function makeGrunt(): DeclarativeEntity {
	return new DeclarativeEntity(ENTITY_DEFINITIONS.rust_grunt, 0, 0);
}

/**
 * Протокол смерти: последний урон хранит канал, атакующего и фактическую
 * величину, а форматтер всегда даёт непустую строку причины.
 */
describe('Протокол смерти', () => {
	beforeEach(() => resetSimTick());

	it('пишет канал, урон после брони, атакующего и тик', () => {
		const body = new Player(0, 0);
		body.armor = 5;
		const attacker = makeGrunt();
		advanceSimTick();
		advanceSimTick();

		body.takeDamage(12, { kind: 'projectile', attacker });

		expect(body.getHP()).toBe(993);
		expect(body.lastDamage).toMatchObject({
			amount: 7,
			attacker,
			kind: 'projectile',
			tick: 2,
		});
		expect(getSimTick()).toBe(2);
		expect(formatDeathCause(body.lastDamage)).toBe(
			'Причина смерти: Ржавый боец, снаряд'
		);
	});

	it('горение от статуса даёт причину «горение» даже без источника', () => {
		const body = new Player(0, 0);
		body.setHP(2);
		const world = new EntityWorld();
		world.spawn(body);
		body.applyStatus(
			{ id: 'burn', duration: 100, power: 1, stacks: 1 },
			null
		);
		const system = new StatusEffectSystem(world);

		for (let i = 0; i < 30; i++) system.update();

		expect(body.isDead()).toBe(true);
		expect(body.lastDamage).toMatchObject({
			kind: 'status',
			statusId: 'burn',
			attacker: null,
		});
		expect(formatDeathCause(body.lastDamage)).toBe(
			'Причина смерти: горение'
		);
		system.dispose();
	});

	it('взрыв по умолчанию — explosion, а осколки угрозы — hazard', () => {
		const grunt = makeGrunt();
		const shotVictim = new Player(0, 0);
		const explosion = new ExplosionEffect(0, 0, grunt, 10, 40);
		expect(explosion.damageKind).toBe('explosion');
		for (let i = 0; i < 12; i++) explosion.update([shotVictim]);
		expect(shotVictim.lastDamage?.kind).toBe('explosion');
		expect(formatDeathCause(shotVictim.lastDamage)).toBe(
			'Причина смерти: Ржавый боец, взрыв'
		);

		const hazardVictim = new Player(0, 0);
		const crystal = new RegionHazard('crystal', 0, 0);
		const burst = new ExplosionEffect(0, 0, crystal, 16, 72);
		burst.damageKind = 'hazard';
		for (let i = 0; i < 12; i++) burst.update([hazardVictim]);
		expect(hazardVictim.lastDamage?.kind).toBe('hazard');
		expect(formatDeathCause(hazardVictim.lastDamage)).toBe(
			'Причина смерти: осколки кристалла'
		);
	});

	it('самоподрыв и отладка имеют отдельные каналы', () => {
		const selfDestruct = new Player(0, 0);
		selfDestruct.takeDamage(999999, { kind: 'selfDestruct' });
		expect(formatDeathCause(selfDestruct.lastDamage)).toBe(
			'Причина смерти: собственный взрыв'
		);

		const debug = new Player(0, 0);
		debug.takeDamage(999999, { kind: 'debug' });
		expect(formatDeathCause(debug.lastDamage)).toBe(
			'Причина смерти: отладочная команда'
		);
	});

	it('нефинитный урон не ломает HP и не теряет причину', () => {
		const nanBody = new Player(0, 0);
		nanBody.takeDamage(NaN, { kind: 'hazard', attacker: null });
		expect(nanBody.getHP()).toBe(1000);
		expect(nanBody.lastDamage).toMatchObject({
			amount: 0,
			kind: 'hazard',
			attacker: null,
		});
		expect(formatDeathCause(nanBody.lastDamage)).toBe(
			'Причина смерти: среда'
		);

		nanBody.takeDamage(-Infinity, { kind: 'projectile' });
		expect(nanBody.getHP()).toBe(1000);
		expect(nanBody.lastDamage).toMatchObject({
			amount: 0,
			kind: 'projectile',
		});
		expect(formatDeathCause(nanBody.lastDamage)).toBe(
			'Причина смерти: неизвестный источник, снаряд'
		);

		const infinityBody = new Player(0, 0);
		infinityBody.takeDamage(Infinity, { kind: 'projectile' });
		expect(infinityBody.isDead()).toBe(true);
		expect(Number.isFinite(infinityBody.lastDamage?.amount)).toBe(true);
		expect(infinityBody.lastDamage?.amount).toBeGreaterThan(0);
	});

	it('ноль и отрицательный урон не лечат и не перезаписывают запись', () => {
		const body = new Player(0, 0);
		const attacker = makeGrunt();
		body.takeDamage(10, { kind: 'projectile', attacker });
		const previous = body.lastDamage;
		const hp = body.getHP();

		body.takeDamage(0, { kind: 'explosion' });
		body.takeDamage(-20, { kind: 'explosion' });

		expect(body.getHP()).toBe(hp);
		expect(body.lastDamage).toBe(previous);
	});

	it('форматтер не возвращает пустую строку и обрезает длинные имена', () => {
		expect(formatDeathCause(null)).toBeNull();
		expect(formatDeathCause(undefined)).toBeNull();

		const longName = new DeclarativeEntity(
			{
				...ENTITY_DEFINITIONS.rust_grunt,
				name: 'Очень длинное имя очень опасного ржавого бойца',
			},
			0,
			0
		);
		const body = new Player(0, 0);
		body.takeDamage(1, { kind: 'projectile', attacker: longName });
		const line = formatDeathCause(body.lastDamage);
		expect(line).not.toBeNull();
		expect(line!.startsWith(DEATH_CAUSE_PREFIX)).toBe(true);
		expect(line!.length).toBe(MAX_DEATH_CAUSE_LENGTH);
		expect(line!.endsWith('…')).toBe(true);

		const brokenStatus = {
			amount: 0,
			attacker: null,
			kind: 'status',
			tick: 0,
		} as DamageRecord;
		expect(formatDeathCause(brokenStatus)).toBe(
			'Причина смерти: неизвестный статус'
		);
		const missingKind = {
			amount: 0,
			attacker: null,
			tick: 0,
		} as unknown as DamageRecord;
		expect(formatDeathCause(missingKind)).toBe(
			'Причина смерти: неизвестный источник, снаряд'
		);
		expect(
			formatDeathCause({
				amount: 0,
				attacker: null,
				kind: 'status',
				statusId: 'shock',
				tick: 0,
			})
		).toBe('Причина смерти: шок');
	});
});
