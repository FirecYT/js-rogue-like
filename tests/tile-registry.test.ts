import { describe, expect, it } from 'vitest';
import {
	TILES,
	TileRegistry,
	getTileDef,
	getTileDefs,
	getTileTextures,
} from '../src/map/Types';

describe('реестр тайлов', () => {
	it('встроенные блоки имеют стабильные id и визуал', () => {
		expect(getTileDef(TILES.FLOOR)?.name).toBe('floor');
		expect(getTileDef(TILES.FLOOR)?.visual).toEqual({
			kind: 'random',
			textures: [
				'images/floor_3.png',
				'images/floor_4.png',
				'images/floor_5.png',
				'images/floor_6.png',
			],
		});
		expect(getTileDef(TILES.WALL)?.visual).toEqual({
			kind: 'autotile',
			texture: 'images/walls.png',
			layout: 'blob47',
		});
		expect(getTileDef(TILES.EMPTY)?.visual).toBeUndefined();
		for (const def of getTileDefs()) {
			if (def.id === TILES.EMPTY) continue;
			expect(def.visual, def.name).toBeDefined();
		}
	});

	it('выдаёт следующий свободный id, если id не указан', () => {
		const registry = new TileRegistry();
		const floor = registry.register({
			name: 'floor',
			passable: true,
			opaque: true,
		});
		const wall = registry.register({
			name: 'wall',
			passable: false,
			opaque: false,
		});
		expect(floor).toBe(1);
		expect(wall).toBe(2);
		expect(registry.getTile(2)?.name).toBe('wall');
	});

	it('не даёт зарегистрировать дубль id или имени', () => {
		const registry = new TileRegistry();
		registry.register({ id: 1, name: 'floor', passable: true, opaque: true });
		expect(() =>
			registry.register({ id: 1, name: 'wall', passable: false, opaque: false })
		).toThrow(/id 1/);
		expect(() =>
			registry.register({ id: 2, name: 'floor', passable: true, opaque: true })
		).toThrow(/floor/);
	});

	it('требует непустой путь к текстуре', () => {
		const registry = new TileRegistry();
		expect(() =>
			registry.register({
				name: 'broken',
				passable: true,
				opaque: true,
				visual: { kind: 'sprite', texture: '  ' },
			})
		).toThrow(/текстуре/);
	});

	it('random-визуал требует хотя бы один вариант', () => {
		const registry = new TileRegistry();
		expect(() =>
			registry.register({
				name: 'empty_set',
				passable: true,
				opaque: true,
				visual: { kind: 'random', textures: [] },
			})
		).toThrow(/набор текстур/);
		expect(() =>
			registry.register({
				name: 'broken_set',
				passable: true,
				opaque: true,
				visual: { kind: 'random', textures: ['ok.png', ' '] },
			})
		).toThrow(/текстуре/);
	});

	it('принимает autotile без layout и отвергает неизвестную раскладку', () => {
		const registry = new TileRegistry();
		expect(() =>
			registry.register({
				name: 'legacy_auto',
				passable: false,
				opaque: false,
				visual: { kind: 'autotile', texture: 'legacy.png' },
			})
		).not.toThrow();
		expect(() =>
			registry.register({
				name: 'broken_auto',
				passable: false,
				opaque: false,
				visual: {
					kind: 'autotile',
					texture: 'broken.png',
					layout: 'unknown' as never,
				},
			})
		).toThrow(/раскладка/);
	});

	it('собирает уникальные текстуры всех блоков', () => {
		const textures = getTileTextures();
		expect(textures).toContain('images/walls.png');
		expect(textures).toContain('images/floor_3.png');
		expect(textures).toContain('images/floor_6.png');
		expect(textures.length).toBe(new Set(textures).size);
	});
});
