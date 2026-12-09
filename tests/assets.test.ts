import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { REGION_DEFINITIONS } from '../src/content/regions/definitions';
import { AUDIO_SAMPLE_FILES } from '../src/services/AudioService';

const root = process.cwd();
const sizeOf = (file: string): number =>
	fs.existsSync(file) ? fs.statSync(file).size : 0;

/** Ширина и высота PNG из IHDR (байты 16..23). */
const pngSize = (file: string): { width: number; height: number } | null => {
	if (!fs.existsSync(file)) return null;
	const header = fs.readFileSync(file).subarray(0, 24);
	return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
};

/**
 * Статические ассеты: текстуры и звуки должны лежать файлами, а не
 * генерироваться в рантайме. Полы — свои у каждого региона, стены — один
 * общий атлас для всех TILES.WALL, где бы их ни поставили.
 */
describe('ассеты', () => {
	it('у каждого региона есть три пола 32×32', () => {
		for (const region of Object.values(REGION_DEFINITIONS)) {
			if (region.imageTiles) continue;
			for (let variant = 0; variant < 3; variant++) {
				const file = path.join(
					root,
					'images/regions',
					`${region.id}_floor_${variant}.png`
				);
				expect(sizeOf(file), file).toBeGreaterThan(100);
				expect(pngSize(file), file).toEqual({
					width: 32,
					height: 32,
				});
			}
		}
	});

	it('стены — один общий атлас 4×4 на 131×131', () => {
		const walls = path.join(root, 'images/walls.png');
		expect(sizeOf(walls)).toBeGreaterThan(100);
		// 4 варианта по 32 px и 1 px зазор между ними.
		expect(pngSize(walls)).toEqual({ width: 131, height: 131 });
	});

	it('все звуковые сэмплы лежат готовыми WAV', () => {
		for (const [name, url] of Object.entries(AUDIO_SAMPLE_FILES)) {
			const file = path.join(root, url);
			expect(sizeOf(file), `${name}: ${url}`).toBeGreaterThan(1000);
		}
	});
});
