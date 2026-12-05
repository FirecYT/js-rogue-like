import { afterEach, describe, expect, it } from 'vitest';
import { CombatFeedbackSystem } from '../src/systems/CombatFeedbackSystem';
import { eventBus } from '../src/events/EventBus';
import Player from '../src/Player';
import { PistolWeapon } from '../src/items/weapons/PistolWeapon';

/** Искры, следы и телеграфы боя. */
describe('Боевая обратная связь', () => {
	afterEach(() => eventBus.clear());

	it('выстрел и попадание рождают искры', () => {
		const system = new CombatFeedbackSystem();
		const player = new Player(0, 0);
		const target = new Player(10, 0);

		eventBus.emit('weaponFired', { source: player, specs: [] });
		expect(system.sparkCount).toBeGreaterThan(0);

		const before = system.sparkCount;
		eventBus.emit('entityHit', {
			source: player,
			target,
			damage: 30,
		});
		expect(system.sparkCount).toBeGreaterThan(before);

		system.dispose();
	});

	it('смерть оставляет след', () => {
		const system = new CombatFeedbackSystem();
		const player = new Player(0, 0);

		eventBus.emit('entityDied', { entity: player });

		expect(system.decalCount).toBe(1);
		system.dispose();
	});

	it('телеграф живёт заданное число тиков', () => {
		const system = new CombatFeedbackSystem();

		eventBus.emit('attackTelegraph', {
			x: 0,
			y: 0,
			angle: 0,
			ticks: 3,
		});
		expect(system.telegraphCount).toBe(1);

		system.update();
		system.update();
		expect(system.telegraphCount).toBe(1);
		system.update();
		expect(system.telegraphCount).toBe(0);

		system.dispose();
	});

	it('окно уязвимости рисует кольцо и гаснет', () => {
		const system = new CombatFeedbackSystem();

		eventBus.emit('bossWindow', {
			x: 0,
			y: 0,
			stage: 'telegraph',
			ticks: 2,
		});
		eventBus.emit('bossWindow', {
			x: 0,
			y: 0,
			stage: 'open',
			ticks: 2,
		});
		// Закрытая стадия кольца не создаёт.
		eventBus.emit('bossWindow', {
			x: 0,
			y: 0,
			stage: 'closed',
			ticks: 2,
		});
		expect(system.ringCount).toBe(2);

		system.update();
		system.update();
		expect(system.ringCount).toBe(0);
		system.dispose();
	});

	it('искры истекают и не копятся бесконечно', () => {
		const system = new CombatFeedbackSystem();
		const player = new Player(0, 0);
		player.inventory.setWeapon(new PistolWeapon());

		for (let i = 0; i < 500; i++) {
			eventBus.emit('weaponFired', { source: player, specs: [] });
		}
		expect(system.sparkCount).toBeLessThanOrEqual(240);

		for (let i = 0; i < 40; i++) system.update();
		expect(system.sparkCount).toBe(0);
		system.dispose();
	});

	it('отдача оставляет затухающий след', () => {
		const system = new CombatFeedbackSystem();
		const player = new Player(0, 0);

		eventBus.emit('weaponRecoil', {
			source: player,
			fromX: 0,
			fromY: 0,
			toX: -6,
			toY: 0,
			distance: 6,
		});
		expect(system.recoilTrailCount).toBe(1);

		for (let i = 0; i < 12; i++) system.update();
		expect(system.recoilTrailCount).toBe(0);
		system.dispose();
	});
});
