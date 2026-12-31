import { afterEach, describe, expect, it } from 'vitest';
import Player from '../src/Player';
import { DashChip } from '../src/items/chips/DashChip';
import { activateDashChips } from '../src/controllers/ChipUsage';
import { settingsState } from '../src/services/SettingsService';
import { getStat } from '../src/passives/stats';
import { tickTimedEffects } from '../src/passives/runtime';

/** Собирает игрока с заданным числом Dash-чипов. */
function playerWithDashes(count: number): Player {
	const player = new Player(0, 0);
	for (let i = 0; i < count; i++) {
		player.inventory.installChip(new DashChip(), i);
	}
	return player;
}

/** Прокручивает перезарядки и активные фазы чипов. */
function tick(player: Player, ticks: number): void {
	for (let i = 0; i < ticks; i++) {
		player.inventory.update();
		tickTimedEffects([player]);
	}
}

/** Скорость относительно базовой (без временных эффектов). */
function speedFactor(player: Player): number {
	return getStat(player, 'speed') / player.baseSpeed;
}

describe('Активация Dash-чипов', () => {
	afterEach(() => {
		settingsState.current.chipActivation = 'sequential';
	});

	it('последовательно запускает по одному чипу и ждёт конца рывка', () => {
		settingsState.current.chipActivation = 'sequential';
		const player = playerWithDashes(2);

		expect(activateDashChips(player)).toEqual([0]);
		expect(speedFactor(player)).toBeCloseTo(3, 5);

		// Пока первый рывок активен, второй не стартует.
		expect(activateDashChips(player)).toEqual([]);

		tick(player, 31);
		expect(activateDashChips(player)).toEqual([1]);
		expect(speedFactor(player)).toBeCloseTo(3, 5);
	});

	it('параллельно запускает все готовые чипы и перемножает множители', () => {
		settingsState.current.chipActivation = 'parallel';
		const player = playerWithDashes(2);

		expect(activateDashChips(player)).toEqual([0, 1]);
		expect(speedFactor(player)).toBeCloseTo(9, 5);
	});

	it('не трогает чужие чипы и пустые слоты', () => {
		settingsState.current.chipActivation = 'parallel';
		const player = playerWithDashes(1);
		expect(activateDashChips(player)).toEqual([0]);
		expect(activateDashChips(new Player(0, 0))).toEqual([]);
	});

	it('активный рывок — временный эффект и не портит базу', () => {
		settingsState.current.chipActivation = 'parallel';
		const player = playerWithDashes(1);
		expect(speedFactor(player)).toBeCloseTo(1, 5);

		activateDashChips(player);
		expect(player.speedMultiplier).toBe(1);
		expect(speedFactor(player)).toBeCloseTo(3, 5);

		tick(player, 31);
		expect(speedFactor(player)).toBeCloseTo(1, 5);
	});
});
