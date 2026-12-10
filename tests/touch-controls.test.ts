import { describe, expect, it } from 'vitest';
import {
	computeTouchMetrics,
	cycleChipSlot,
	resolveChipSlot,
	type TouchChipSlot,
	type TouchMetrics,
} from '../src/components/TouchControls';
import MouseInput from '../src/components/MouseInput';

/** Расстояние между центрами двух кругов. */
function distance(
	a: { centerX: number; centerY: number },
	b: { centerX: number; centerY: number }
): number {
	return Math.hypot(a.centerX - b.centerX, a.centerY - b.centerY);
}

/** Кнопки, у которых не должно быть наложений. */
function actionCircles(metrics: TouchMetrics) {
	return [
		metrics.dashButton,
		metrics.chipButton,
		metrics.bagButton,
	];
}

describe('computeTouchMetrics', () => {
	it('держит управление в границах портретного экрана', () => {
		const metrics = computeTouchMetrics(390, 844);

		for (const circle of [
			metrics.firePad,
			...actionCircles(metrics),
		]) {
			expect(circle.centerX - circle.radius).toBeGreaterThanOrEqual(0);
			expect(circle.centerX + circle.radius).toBeLessThanOrEqual(390);
			expect(circle.centerY - circle.radius).toBeGreaterThan(0);
			expect(circle.centerY + circle.radius).toBeLessThanOrEqual(844);
		}

		expect(metrics.pauseButton.x).toBeGreaterThanOrEqual(0);
		expect(
			metrics.pauseButton.x + metrics.pauseButton.width
		).toBeLessThanOrEqual(390);
		expect(metrics.pauseButton.y + metrics.pauseButton.height).toBeLessThan(
			metrics.firePad.centerY
		);

		expect(metrics.interactButton.x).toBeGreaterThanOrEqual(0);
		expect(
			metrics.interactButton.x + metrics.interactButton.width
		).toBeLessThanOrEqual(390);
		expect(metrics.interactButton.y).toBeGreaterThan(0);

		expect(metrics.inset).toBeGreaterThan(0);
		expect(metrics.inset).toBeLessThan(844);
	});

	it('ставит пад справа внизу, а рывок, чип и сумку — дугой', () => {
		const metrics = computeTouchMetrics(390, 844);

		expect(metrics.firePad.centerX).toBeGreaterThan(390 / 2);
		expect(metrics.firePad.centerY).toBeGreaterThan(844 / 2);

		expect(metrics.dashButton.centerY).toBeLessThan(
			metrics.firePad.centerY - metrics.firePad.radius
		);
		expect(metrics.chipButton.centerX).toBeLessThan(
			metrics.firePad.centerX - metrics.firePad.radius
		);
		expect(metrics.bagButton.centerY).toBeGreaterThan(
			metrics.chipButton.centerY
		);
		expect(metrics.bagButton.centerX).toBeCloseTo(
			metrics.chipButton.centerX
		);
	});

	it('не накладывает кнопки дуги друг на друга и на пад', () => {
		for (const [width, height] of [
			[390, 844],
			[320, 480],
			[430, 932],
			[844, 390],
		]) {
			const metrics = computeTouchMetrics(width, height);
			const circles = [metrics.firePad, ...actionCircles(metrics)];
			for (let i = 0; i < circles.length; i++) {
				for (let j = i + 1; j < circles.length; j++) {
					expect(distance(circles[i], circles[j])).toBeGreaterThan(
						circles[i].radius + circles[j].radius
					);
				}
			}
		}
	});

	it('укладывает панель выбора чипа и пять слотов в экран', () => {
		for (const [width, height] of [
			[390, 844],
			[320, 480],
			[844, 390],
			[1280, 720],
		]) {
			const metrics = computeTouchMetrics(width, height);
			const panel = metrics.pickerPanel;

			expect(panel.x).toBeGreaterThanOrEqual(0);
			expect(panel.y).toBeGreaterThanOrEqual(0);
			expect(panel.x + panel.width).toBeLessThanOrEqual(width);
			expect(panel.y + panel.height).toBeLessThanOrEqual(height);
			expect(metrics.pickerSlots).toHaveLength(5);
			for (const slot of metrics.pickerSlots) {
				expect(slot.x).toBeGreaterThanOrEqual(panel.x);
				expect(slot.y).toBeGreaterThanOrEqual(panel.y);
				expect(slot.x + slot.width).toBeLessThanOrEqual(
					panel.x + panel.width
				);
				expect(slot.y + slot.height).toBeLessThanOrEqual(
					panel.y + panel.height
				);
			}
		}
	});

	it('держит панель выбора над дугой и не пересекает рывок', () => {
		const metrics = computeTouchMetrics(390, 844);
		expect(metrics.pickerPanel.y + metrics.pickerPanel.height).toBeLessThanOrEqual(
			metrics.dashButton.centerY - metrics.dashButton.radius
		);
	});

	it('оставляет стик движения в левой половине экрана', () => {
		const metrics = computeTouchMetrics(390, 844);
		expect(metrics.moveZone.x).toBe(0);
		expect(metrics.moveZone.width).toBeLessThanOrEqual(390 / 2);
		expect(metrics.moveZone.y).toBeGreaterThan(0);
		expect(metrics.moveZone.y + metrics.moveZone.height).toBe(844);
	});

	it('поднимает HUD выше управления и ещё выше при видимой кнопке E', () => {
		const idle = computeTouchMetrics(390, 844, false);
		const interact = computeTouchMetrics(390, 844, true);

		expect(844 - idle.inset).toBeCloseTo(
			idle.dashButton.centerY - idle.dashButton.radius
		);
		expect(interact.inset).toBeGreaterThan(idle.inset);
		expect(844 - interact.inset).toBeCloseTo(interact.interactButton.y);
	});

	it('масштабирует радиус стика и кнопок под экран', () => {
		const small = computeTouchMetrics(320, 480);
		const large = computeTouchMetrics(1280, 720);

		expect(small.stickRadius).toBeGreaterThanOrEqual(44);
		expect(large.stickRadius).toBeLessThanOrEqual(58);
		expect(small.edge).toBeLessThan(large.edge);
	});
});

describe('cycleChipSlot', () => {
	const filled = (indexes: number[]): (TouchChipSlot | null)[] =>
		[0, 1, 2, 3, 4].map((index) =>
			indexes.includes(index)
				? { name: `chip${index}`, ready: true }
				: null
		);

	it('перебирает только занятые слоты по кругу', () => {
		const slots = filled([0, 2, 4]);
		expect(cycleChipSlot(slots, 0, 1)).toBe(2);
		expect(cycleChipSlot(slots, 2, 1)).toBe(4);
		expect(cycleChipSlot(slots, 4, 1)).toBe(0);
		expect(cycleChipSlot(slots, 0, -1)).toBe(4);
	});

	it('возвращает первый занятый слот, если текущий пуст', () => {
		const slots = filled([1, 3]);
		expect(cycleChipSlot(slots, 4, 1)).toBe(1);
		expect(cycleChipSlot(slots, 4, -1)).toBe(1);
	});

	it('без чипов остаётся на нулевом слоте', () => {
		expect(cycleChipSlot(filled([]), 3, 1)).toBe(0);
	});
});

describe('resolveChipSlot', () => {
	const slots = [null, { name: 'щит', ready: true }, null, null, null];

	it('сохраняет текущий слот, если он занят', () => {
		expect(resolveChipSlot(slots, 1)).toBe(1);
	});

	it('переключается на первый занятый, если текущий опустел', () => {
		expect(resolveChipSlot(slots, 4)).toBe(1);
	});

	it('без чипов оставляет нулевой слот', () => {
		expect(resolveChipSlot([null, null, null, null, null], 3)).toBe(0);
	});
});

describe('MouseInput.detached', () => {
	it('стоит вне интерфейса и не ловит ввод', () => {
		const mouse = MouseInput.detached();
		expect(mouse.x).toBeLessThan(0);
		expect(mouse.y).toBeLessThan(0);
		expect(mouse.pressed).toBe(false);
		expect(mouse.wheelDelta).toBe(0);
	});

	it('умеет притворяться зажатой, чтобы отпускание не дало клик', () => {
		expect(MouseInput.detached(true).pressed).toBe(true);
	});
});
