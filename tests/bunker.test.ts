import { describe, expect, it } from 'vitest';
import { BunkerPowerService } from '../src/services/BunkerPowerService';
import { SecurityCamera } from '../src/entities/SecurityCamera';
import Player from '../src/Player';
import type { WorldService } from '../src/services/WorldService';

/** Мир без стен: всё проходимо. */
function openWorld(): WorldService {
	return { isPassable: () => true } as unknown as WorldService;
}

/** Питание бункера: одноразовое отключение и окно тревоги. */
describe('Питание бункера', () => {
	it('отключается один раз и поднимает тревогу', () => {
		const power = new BunkerPowerService();
		expect(power.powered).toBe(true);
		expect(power.cutPower()).toBe(true);
		expect(power.powered).toBe(false);
		expect(power.isAlarmActive()).toBe(true);
		expect(power.cutPower()).toBe(false);
	});

	it('тревога истекает по тикам', () => {
		const power = new BunkerPowerService();
		power.cutPower();
		for (let i = 0; i < BunkerPowerService.ALARM_DURATION; i++) {
			power.tick();
		}
		expect(power.isAlarmActive()).toBe(false);
	});

	it('камера замечает цель в конусе и поднимает тревогу', () => {
		const power = new BunkerPowerService();
		const target = new Player(100, 0);
		const camera = new SecurityCamera(
			0,
			0,
			0,
			power,
			openWorld(),
			() => target
		);
		camera.update();
		expect(power.isAlarmActive()).toBe(true);
	});

	it('камера слепнет без питания', () => {
		const power = new BunkerPowerService();
		power.cutPower();
		for (let i = 0; i < BunkerPowerService.ALARM_DURATION; i++) power.tick();
		const target = new Player(100, 0);
		const camera = new SecurityCamera(
			0,
			0,
			0,
			power,
			openWorld(),
			() => target
		);
		camera.update();
		expect(power.isAlarmActive()).toBe(false);
	});

	it('камера не видит сквозь стену', () => {
		const power = new BunkerPowerService();
		const target = new Player(100, 0);
		const walled = {
			isPassable: (x: number) => x < 50,
		} as unknown as WorldService;
		const camera = new SecurityCamera(
			0,
			0,
			0,
			power,
			walled,
			() => target
		);
		camera.update();
		expect(power.isAlarmActive()).toBe(false);
	});
});
