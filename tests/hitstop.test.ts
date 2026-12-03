import { afterEach, describe, expect, it } from 'vitest';
import { HitStopService } from '../src/services/HitStopService';
import { eventBus } from '../src/events/EventBus';
import Player from '../src/Player';

/** Hit-stop: тяжёлые попадания и убийства врагов морозят мир, но не навсегда. */
describe('Hit-stop', () => {
	let service: HitStopService | null = null;

	afterEach(() => {
		service?.dispose();
		service = null;
		eventBus.clear();
	});

	it('замораживает мир на убийстве врага', () => {
		service = new HitStopService();
		const victim = new Player(0, 0);
		victim.team = 'enemy';

		eventBus.emit('entityKilled', { killer: new Player(0, 0), victim });

		expect(service.isFrozen()).toBe(true);
		for (let i = 0; i < 3; i++) service.tick();
		expect(service.isFrozen()).toBe(false);
	});

	it('не реагирует на смерть союзника', () => {
		service = new HitStopService();
		const victim = new Player(0, 0);
		victim.team = 'player';

		eventBus.emit('entityKilled', { killer: new Player(0, 0), victim });

		expect(service.isFrozen()).toBe(false);
	});

	it('реагирует на тяжёлое попадание и ограничивает сумму', () => {
		service = new HitStopService();
		const target = new Player(0, 0);

		eventBus.emit('entityHit', {
			source: new Player(0, 0),
			target,
			damage: 10,
		});
		expect(service.isFrozen()).toBe(false);

		for (let i = 0; i < 5; i++) {
			eventBus.emit('entityHit', {
				source: new Player(0, 0),
				target,
				damage: 30,
			});
		}
		for (let i = 0; i < 6; i++) service.tick();
		expect(service.isFrozen()).toBe(false);
	});
});
