import { describe, expect, it } from 'vitest';
import { computeTouchMetrics } from '../src/components/TouchControls';
import MouseInput from '../src/components/MouseInput';

/** Расстояние от центра круга до ближайшей точки прямоугольника. */
function distanceToRect(
	circleX: number,
	circleY: number,
	rect: { x: number; y: number; width: number; height: number }
): number {
	const nearestX = Math.max(rect.x, Math.min(circleX, rect.x + rect.width));
	const nearestY = Math.max(rect.y, Math.min(circleY, rect.y + rect.height));
	return Math.hypot(circleX - nearestX, circleY - nearestY);
}

describe('computeTouchMetrics', () => {
	it('держит стики и кнопки в границах портретного экрана', () => {
		const metrics = computeTouchMetrics(390, 844);

		expect(
			metrics.leftStick.centerX - metrics.leftStick.radius
		).toBeGreaterThan(0);
		expect(
			metrics.rightStick.centerX + metrics.rightStick.radius
		).toBeLessThan(390);
		expect(
			metrics.leftStick.centerY + metrics.leftStick.radius
		).toBeLessThan(844);
		for (const button of metrics.actionButtons) {
			expect(button.x).toBeGreaterThanOrEqual(0);
			expect(button.x + button.width).toBeLessThanOrEqual(390);
			expect(button.y + button.height).toBeLessThanOrEqual(844);
			expect(button.y).toBeGreaterThan(0);
		}
		expect(metrics.inset).toBeGreaterThan(0);
		expect(844 - metrics.inset).toBeLessThan(metrics.leftStick.centerY);
	});

	it('в ландшафте ставит сетку кнопок между стиками', () => {
		const metrics = computeTouchMetrics(844, 390);

		for (const button of metrics.actionButtons) {
			expect(
				distanceToRect(
					metrics.leftStick.centerX,
					metrics.leftStick.centerY,
					button
				)
			).toBeGreaterThan(metrics.leftStick.radius);
			expect(
				distanceToRect(
					metrics.rightStick.centerX,
					metrics.rightStick.centerY,
					button
				)
			).toBeGreaterThan(metrics.rightStick.radius);
		}
	});

	it('на узком экране поднимает кнопки над стиками', () => {
		const metrics = computeTouchMetrics(390, 390);
		const stickTop = metrics.leftStick.centerY - metrics.leftStick.radius;
		const actionsBottom = Math.max(
			...metrics.actionButtons.map((button) => button.y + button.height)
		);

		expect(actionsBottom).toBeLessThan(stickTop);
	});

	it('не выпускает сетку действий за экран при любом размере', () => {
		for (const [width, height] of [
			[320, 480],
			[390, 844],
			[667, 375],
			[844, 390],
			[1280, 720],
		]) {
			const metrics = computeTouchMetrics(width, height);
			for (const button of metrics.actionButtons) {
				expect(button.x).toBeGreaterThanOrEqual(0);
				expect(button.y).toBeGreaterThanOrEqual(0);
				expect(button.x + button.width).toBeLessThanOrEqual(width);
				expect(button.y + button.height).toBeLessThanOrEqual(height);
			}
			expect(
				metrics.pauseButton.x + metrics.pauseButton.width
			).toBeLessThanOrEqual(width);
			expect(metrics.inset).toBeLessThanOrEqual(height);
		}
	});

	it('рисует по кнопке на каждое действие и не пересекает их', () => {
		const metrics = computeTouchMetrics(390, 844);
		expect(metrics.actionButtons).toHaveLength(8);

		for (let i = 0; i < metrics.actionButtons.length; i++) {
			for (let j = i + 1; j < metrics.actionButtons.length; j++) {
				const a = metrics.actionButtons[i];
				const b = metrics.actionButtons[j];
				const overlap =
					a.x < b.x + b.width &&
					a.x + a.width > b.x &&
					a.y < b.y + b.height &&
					a.y + a.height > b.y;
				expect(overlap).toBe(false);
			}
		}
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
