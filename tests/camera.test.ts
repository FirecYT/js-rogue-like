import { afterEach, describe, expect, it, vi } from 'vitest';
import { Camera } from '../src/components/Camera';

/** Канвас-заглушка: камере нужны только размеры. */
const canvas = { width: 800, height: 600 } as HTMLCanvasElement;

describe('Тряска камеры', () => {
	afterEach(() => vi.restoreAllMocks());

	it('смещает отрисовку и затухает за указанное число кадров', () => {
		vi.spyOn(Math, 'random').mockReturnValue(1);
		const camera = new Camera(canvas);
		camera.setFollowPoint(100, 100);
		camera.x = 100;
		camera.y = 100;

		camera.shake(1, 4);
		camera.update();

		const shaken = camera.getOffset();
		expect(shaken.offsetX).not.toBe(-100);
		expect(shaken.offsetY).not.toBe(-100);

		for (let i = 0; i < 5; i++) camera.update();
		expect(camera.getOffset()).toEqual({ offsetX: -100, offsetY: -100 });
	});

	it('игнорирует нулевую силу', () => {
		const camera = new Camera(canvas);
		camera.shake(0, 10);
		camera.update();
		expect(camera.getOffset()).toEqual({ offsetX: 0, offsetY: 0 });
	});
});
