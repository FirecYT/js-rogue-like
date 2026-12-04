import { describe, expect, it } from 'vitest';
import { HEARING_RANGE, spatialAudio } from '../src/services/AudioService';

/** Пространственный звук: громкость падает с расстоянием, панорама — по стороне. */
describe('Пространственный звук', () => {
	it('рядом слышно полностью, в центре панорамы нет', () => {
		expect(spatialAudio(100, 100, 100, 100).gain).toBe(1);
		expect(spatialAudio(100, 100, 100, 100).pan).toBe(0);
	});

	it('за пределом слышимости — тишина', () => {
		expect(spatialAudio(0, 0, HEARING_RANGE, 0).gain).toBe(0);
		expect(spatialAudio(0, 0, -HEARING_RANGE, 0).gain).toBe(0);
	});

	it('громкость монотонно падает с расстоянием', () => {
		const near = spatialAudio(0, 0, 100, 0).gain;
		const mid = spatialAudio(0, 0, 400, 0).gain;
		const far = spatialAudio(0, 0, 800, 0).gain;
		expect(near).toBeGreaterThan(mid);
		expect(mid).toBeGreaterThan(far);
		expect(far).toBeGreaterThan(0);
	});

	it('источник справа звучит в правом канале, слева — в левом', () => {
		expect(spatialAudio(0, 0, 500, 0).pan).toBeGreaterThan(0);
		expect(spatialAudio(0, 0, -500, 0).pan).toBeLessThan(0);
		// Сверху/снизу — без панорамы.
		expect(spatialAudio(0, 0, 0, 500).pan).toBe(0);
	});
});
