import { afterEach, describe, expect, it } from 'vitest';
import Player from '../src/Player';
import { DashChip } from '../src/items/chips/DashChip';
import { activateDashChips } from '../src/controllers/ChipUsage';
import { settingsState } from '../src/services/SettingsService';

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
	for (let i = 0; i < ticks; i++) player.inventory.update();
}

describe('Активация Dash-чипов', () => {
	afterEach(() => {
		settingsState.current.chipActivation = 'sequential';
	});

	it('последовательно запускает по одному чипу и ждёт конца рывка', () => {
		settingsState.current.chipActivation = 'sequential';
		const player = playerWithDashes(2);

		expect(activateDashChips(player)).toEqual([0]);
		expect(player.speedMultiplier).toBeCloseTo(3, 5);

		// Пока первый рывок активен, второй не стартует.
		expect(activateDashChips(player)).toEqual([]);

		tick(player, 31);
		expect(activateDashChips(player)).toEqual([1]);
		expect(player.speedMultiplier).toBeCloseTo(3, 5);
	});

	it('параллельно запускает все готовые чипы и перемножает множители', () => {
		settingsState.current.chipActivation = 'parallel';
		const player = playerWithDashes(2);

		expect(activateDashChips(player)).toEqual([0, 1]);
		expect(player.speedMultiplier).toBeCloseTo(9, 5);
	});

	it('не трогает чужие чипы и пустые слоты', () => {
		settingsState.current.chipActivation = 'parallel';
		const player = playerWithDashes(1);
		expect(activateDashChips(player)).toEqual([0]);
		expect(activateDashChips(new Player(0, 0))).toEqual([]);
	});
});
