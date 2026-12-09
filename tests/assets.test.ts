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
 * Статические ассеты: текстуры регионов и звуки должны лежать файлами,
 * а не генерироваться в рантайме. Тест ловит забытый файл при добавлении
 * региона или нового звука и проверяет, что стены — это атлас 4×4.
 */
describe('ассеты', () => {
	it('у каждого региона есть три пола 32×32 и атлас стен 131×131', () => {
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
			const walls = path.join(
				root,
				'images/regions',
				`${region.id}_walls.png`
			);
			expect(sizeOf(walls), walls).toBeGreaterThan(100);
			// 4 варианта по 32 px и 1 px зазор между ними.
			expect(pngSize(walls), walls).toEqual({
				width: 131,
				height: 131,
			});
		}
	});

	it('у руин общий атлас стен 131×131', () => {
		expect(pngSize(path.join(root, 'images/walls.png'))).toEqual({
			width: 131,
			height: 131,
		});
	});

	it('все звуковые сэмплы лежат готовыми WAV', () => {
		for (const [name, url] of Object.entries(AUDIO_SAMPLE_FILES)) {
			const file = path.join(root, url);
			expect(sizeOf(file), `${name}: ${url}`).toBeGreaterThan(1000);
		}
	});
});
