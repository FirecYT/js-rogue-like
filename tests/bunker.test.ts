import { describe, expect, it } from 'vitest';
import { BunkerPowerService } from '../src/services/BunkerPowerService';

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
});
