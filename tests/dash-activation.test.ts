import { afterEach, describe, expect, it } from 'vitest';
import Player from '../src/Player';
import { DashChip } from '../src/items/chips/DashChip';
import { activateDashChips } from '../src/controllers/ChipUsage';
import { settingsState } from '../src/services/SettingsService';
import { collectTransientFactors } from '../src/items/transient';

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

	it('активный рывок попадает во временные множители сейва и снимается', () => {
		settingsState.current.chipActivation = 'parallel';
		const player = playerWithDashes(1);
		expect(collectTransientFactors(player.inventory.chips)).toEqual({
			speed: 1,
			damage: 1,
		});

		activateDashChips(player);
		// Сейв пишет базовую скорость: множитель вычитается из снимка тела.
		expect(player.speedMultiplier).toBeCloseTo(3, 5);
		expect(collectTransientFactors(player.inventory.chips).speed).toBeCloseTo(
			3,
			5
		);

		tick(player, 31);
		expect(player.speedMultiplier).toBeCloseTo(1, 5);
		expect(collectTransientFactors(player.inventory.chips)).toEqual({
			speed: 1,
			damage: 1,
		});
	});
});
