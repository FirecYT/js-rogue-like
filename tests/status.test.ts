import { describe, expect, it } from 'vitest';
import Player from '../src/Player';
import { EntityWorld } from '../src/core/EntityWorld';
import { StatusEffectSystem } from '../src/systems/StatusEffectSystem';
import { STATUS_DEFINITIONS } from '../src/combat/Status';
import { ExplosionEffect } from '../src/effects/ExplosionEffect';

/**
 * Боевые статусы: стаки, замедление, усиление урона, горение и цепной шок.
 */
describe('Боевые статусы', () => {
	it('метка и коррозия усиливают получаемый урон', () => {
		const plain = new Player(0, 0);
		const marked = new Player(0, 0);
		marked.applyStatus({ id: 'mark', duration: 100, stacks: 2 });

		plain.takeDamage(10, { kind: 'projectile' });
		marked.takeDamage(10, { kind: 'projectile' });

		expect(plain.getHP() - marked.getHP()).toBeCloseTo(10 * 0.08 * 2, 5);
	});

	it('заморозка замедляет, но снимается от попадания', () => {
		const entity = new Player(0, 0);
		const base = entity.speed;
		entity.applyStatus({ id: 'freeze', duration: 100 });
		expect(entity.speed).toBeLessThan(base);
		entity.takeDamage(1, { kind: 'projectile' });
		expect(entity.hasStatus('freeze')).toBe(false);
		expect(entity.speed).toBe(base);
	});

	it('стаки ограничены определением статуса', () => {
		const entity = new Player(0, 0);
		for (let i = 0; i < 20; i++) {
			entity.applyStatus({ id: 'burn', duration: 100 });
		}
		expect(entity.statuses.get('burn')?.stacks).toBe(
			STATUS_DEFINITIONS.burn.maxStacks
		);
	});

	it('горение тикает уроном, шок бьёт по соседям', () => {		const world = new EntityWorld();
		const burning = new Player(0, 0);
		const shocked = new Player(200, 0);
		const neighbour = new Player(240, 0);
		neighbour.team = 'enemy';
		world.spawn(burning);
		world.spawn(shocked);
		world.spawn(neighbour);

		burning.applyStatus({ id: 'burn', duration: 200 });
		shocked.applyStatus({ id: 'shock', duration: 200 });
		const system = new StatusEffectSystem(world);

		const burnHp = burning.getHP();
		const neighbourHp = neighbour.getHP();
		for (let i = 0; i < 45; i++) system.update();

		expect(burning.getHP()).toBeLessThan(burnHp);
		expect(neighbour.getHP()).toBeLessThan(neighbourHp);
	});

	it('взрыв контузит: накладывает короткое оглушение', () => {
		const world = new EntityWorld();
		const attacker = new Player(0, 0);
		const target = new Player(40, 0);
		target.team = 'enemy';
		world.spawn(attacker);
		world.spawn(target);

		const explosion = new ExplosionEffect(target.x, target.y, attacker, 1, 60);
		for (let i = 0; i < 12; i++) explosion.update([...world.all]);

		expect(target.hasStatus('stun')).toBe(true);
		expect(target.speed).toBe(0);
	});
});
