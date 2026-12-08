import { describe, expect, it } from 'vitest';
import { Window } from '../src/ui/Window';
import { Button } from '../src/ui/components/Button';
import { formatBodyStats } from '../src/ui/windows/InventoryWindow';
import Player from '../src/Player';
import type MouseInput from '../src/components/MouseInput';

/** Окно с одной кнопкой для проверки защиты от «зажатого» клика. */
class TestWindow extends Window {
	public clicks = 0;

	constructor() {
		super();
		this.x = 0;
		this.y = 0;
		this.width = 100;
		this.height = 100;
		this.root.x = 0;
		this.root.y = 0;
		const button = new Button('Выбрать', 80, 30);
		button.setOnClick(() => this.clicks++);
		this.root.addChild(button);
	}
}

/** Мышь с координатами над кнопкой. */
function mouse(pressed: boolean): MouseInput {
	return {
		x: 10,
		y: 10,
		cx: 0,
		cy: 0,
		pressed,
		wheelDelta: 0,
	} as MouseInput;
}

/**
 * Окно, открытое посреди зажатой кнопки, не должно выбирать пункт
 * на отпускании: нужен новый осознанный клик.
 */
describe('Защита окна от зажатого клика', () => {
	it('не засчитывает отпускание кнопки, зажатой до открытия окна', () => {
		const window = new TestWindow();

		window.update(mouse(true));
		window.update(mouse(false));

		expect(window.clicks).toBe(0);

		window.update(mouse(true));
		window.update(mouse(false));
		expect(window.clicks).toBe(1);
	});

	it('обычный клик после открытия работает сразу', () => {
		const window = new TestWindow();

		window.update(mouse(false));
		window.update(mouse(true));
		window.update(mouse(false));

		expect(window.clicks).toBe(1);
	});
});

/**
 * Колесо над окном принадлежит интерфейсу: камера мира не должна
 * зумиться, пока курсор над меню.
 */
describe('Колесо над окном', () => {
	it('не выпускает колесо наружу, если курсор внутри окна', () => {
		const window = new TestWindow();
		const input = mouse(false);
		input.wheelDelta = 1;

		window.update(input);

		expect(input.wheelDelta).toBe(0);
	});

	it('оставляет колесо снаружи окна', () => {
		const window = new TestWindow();
		const input = mouse(false);
		input.x = 500;
		input.y = 500;
		input.wheelDelta = 1;

		window.update(input);

		expect(input.wheelDelta).toBe(1);
	});
});

/** Инвентарь показывает живое состояние текущего тела. */
describe('Характеристики тела в инвентаре', () => {
	it('выводит HP, скорость и броню текущей сущности', () => {
		const player = new Player(0, 0);
		player.setHP(731);
		player.armor = 7;
		player.speedMultiplier = 1.5;
		expect(formatBodyStats(player)).toBe(
			`HP 731/${player.maxHP} · скорость ${player.speed.toFixed(1)} · броня 7`
		);
	});
});
