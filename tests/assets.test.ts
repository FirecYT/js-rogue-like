import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getTileDefs, getTileTextures } from '../src/map/Types';
import {
	autotileAtlasSize,
	getAutotileLayout,
} from '../src/map/autotile';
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
 * Статические ассеты: текстуры берутся только из реестра тайлов, звуки —
 * из списка сэмплов. Тест ловит блок с забытой текстурой и неверный
 * формат атласа.
 */
describe('ассеты', () => {
	it('у каждого видимого блока есть текстуры нужного размера', () => {
		for (const def of getTileDefs()) {
			if (!def.visual) {
				expect(def.name).toBe('empty');
				continue;
			}
			const visual = def.visual;
			const textures =
				visual.kind === 'random' ? visual.textures : [visual.texture];
			expect(textures.length, def.name).toBeGreaterThan(0);
			for (const texture of textures) {
				const file = path.join(root, texture);
				expect(sizeOf(file), `${def.name}: ${texture}`).toBeGreaterThan(100);
				if (visual.kind === 'autotile') {
					const layout = getAutotileLayout(visual.layout ?? 'edge16');
					const expected = autotileAtlasSize(
						layout,
						visual.tileSize ?? 32,
						visual.gap ?? 1
					);
					expect(pngSize(file), `${def.name}: ${texture}`).toEqual(expected);
				} else {
					expect(pngSize(file), `${def.name}: ${texture}`).toEqual({
						width: 32,
						height: 32,
					});
				}
			}
		}
	});

	it('загрузчик получает уникальные пути без дублей', () => {
		const textures = getTileTextures();
		expect(textures.length).toBe(new Set(textures).size);
		expect(textures).toContain('images/walls.png');
		expect(textures).toContain('images/floor_3.png');
		expect(textures).toContain('images/floor_6.png');
	});

	it('все звуковые сэмплы лежат готовыми WAV', () => {
		for (const [name, url] of Object.entries(AUDIO_SAMPLE_FILES)) {
			const file = path.join(root, url);
			expect(sizeOf(file), `${name}: ${url}`).toBeGreaterThan(1000);
		}
	});
});
