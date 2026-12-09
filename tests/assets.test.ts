import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { REGION_DEFINITIONS } from '../src/content/regions/definitions';
import { AUDIO_SAMPLE_FILES } from '../src/services/AudioService';

const root = process.cwd();
const sizeOf = (file: string): number =>
	fs.existsSync(file) ? fs.statSync(file).size : 0;

/**
 * Статические ассеты: текстуры регионов и звуки должны лежать файлами,
 * а не генерироваться в рантайме. Тест ловит забытый файл при добавлении
 * региона или нового звука.
 */
describe('ассеты', () => {
	it('у каждого региона есть три пола и стена', () => {
		for (const region of Object.values(REGION_DEFINITIONS)) {
			if (region.imageTiles) continue;
			for (let variant = 0; variant < 3; variant++) {
				const file = path.join(
					root,
					'images/regions',
					`${region.id}_floor_${variant}.png`
				);
				expect(sizeOf(file), file).toBeGreaterThan(100);
			}
			const wall = path.join(
				root,
				'images/regions',
				`${region.id}_wall.png`
			);
			expect(sizeOf(wall), wall).toBeGreaterThan(100);
		}
	});

	it('все звуковые сэмплы лежат готовыми WAV', () => {
		for (const [name, url] of Object.entries(AUDIO_SAMPLE_FILES)) {
			const file = path.join(root, url);
			expect(sizeOf(file), `${name}: ${url}`).toBeGreaterThan(1000);
		}
	});
});