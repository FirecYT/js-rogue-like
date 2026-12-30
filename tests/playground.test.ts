import { describe, it, expect } from 'vitest';
import {
	PLAYGROUND_FALLBACK_REGION,
	PLAYGROUND_LAB_RECT,
	PLAYGROUND_REGION_RECTS,
	playgroundRegionCenter,
} from '../src/debug/playground';
import {
	REGION_DEFINITIONS,
	REGION_ORDER,
} from '../src/content/regions/definitions';
import { RegionMap } from '../src/services/RegionMap';
import {
	LAB_CENTER_TILE,
	LAB_CHUNK_BOUNDS,
	LAB_CORRIDORS,
	LAB_DOORS,
	LAB_MECHANISM_PADS,
	LAB_NOTES,
	LAB_ROOMS,
	LAB_SPAWNERS,
	LAB_SWITCHES,
	LAB_TELEPORT_ARRIVAL,
	LAB_TELEPORT_PADS,
	isLabChunk,
	isLabFloorTile,
	labRoom,
} from '../src/map/generation/LabLayout';
import { NOTE_DEFINITIONS, NOTE_POOLS } from '../src/content/notes';
import { ENTITY_DEFINITIONS } from '../src/content/entities/definitions';
import { noteParagraphs } from '../src/ui/windows/NoteWindow';

describe('Витрина песочницы (?playground)', () => {
	it('содержит прямоугольник для каждого региона реестра', () => {
		for (const id of REGION_ORDER) {
			expect(PLAYGROUND_REGION_RECTS[id], id).toBeDefined();
		}
		expect(Object.keys(PLAYGROUND_REGION_RECTS).sort()).toEqual(
			[...REGION_ORDER].sort()
		);
	});

	it('прямоугольники не перекрываются', () => {
		const ids = Object.keys(PLAYGROUND_REGION_RECTS);
		for (let i = 0; i < ids.length; i++) {
			for (let j = i + 1; j < ids.length; j++) {
				const a = PLAYGROUND_REGION_RECTS[ids[i]];
				const b = PLAYGROUND_REGION_RECTS[ids[j]];
				const overlap =
					a.x < b.x + b.w &&
					a.x + a.w > b.x &&
					a.y < b.y + b.h &&
					a.y + a.h > b.y;
				expect(overlap, `${ids[i]} и ${ids[j]}`).toBe(false);
			}
		}
	});

	it('структуры выровнены по сеткам: город — 4 чанка, бункер и кристаллы — 2', () => {
		const mod = (value: number, divisor: number): number =>
			((value % divisor) + divisor) % divisor;
		const city = PLAYGROUND_REGION_RECTS.city;
		expect(mod(city.x, 4)).toBe(0);
		expect(mod(city.y, 4)).toBe(0);
		expect(mod(city.w, 4)).toBe(0);
		expect(mod(city.h, 4)).toBe(0);
		for (const id of ['bunker', 'crystal_halls', 'worm_altar']) {
			const rect = PLAYGROUND_REGION_RECTS[id];
			expect(mod(rect.x, 2), id).toBe(0);
			expect(mod(rect.y, 2), id).toBe(0);
		}
	});

	it('RegionMap определяет каждый регион витрины по его центру', () => {
		const map = new RegionMap(16, 32, PLAYGROUND_REGION_RECTS, PLAYGROUND_FALLBACK_REGION);
		for (const id of REGION_ORDER) {
			const center = playgroundRegionCenter(id);
			expect(center, id).not.toBeNull();
			const region = map.regionAtWorld(center!.x, center!.y);
			expect(region.id, id).toBe(id);
		}
	});

	it('чанки за пределами витрины падают в безопасную Пустоту', () => {
		const map = new RegionMap(16, 32, PLAYGROUND_REGION_RECTS, PLAYGROUND_FALLBACK_REGION);
		expect(map.regionAtChunk(100, 100).id).toBe(PLAYGROUND_FALLBACK_REGION);
		expect(map.regionAtChunk(-100, -100).id).toBe(PLAYGROUND_FALLBACK_REGION);
		// Обычная карта (без переопределений) сохраняет fallback на руины.
		const normal = new RegionMap();
		expect(normal.regionAtChunk(100, 100).id).toBe('ruins');
		expect(normal.regionRect('ruins')).toBeNull();
		expect(REGION_DEFINITIONS.ruins.rect).toBeNull();
	});

	it('лаборатория живёт в центре и не попадает в дальние зоны', () => {
		expect(PLAYGROUND_LAB_RECT).toEqual(LAB_CHUNK_BOUNDS);
		const map = new RegionMap(
			16,
			32,
			PLAYGROUND_REGION_RECTS,
			PLAYGROUND_FALLBACK_REGION,
			true,
			PLAYGROUND_LAB_RECT
		);
		expect(map.playground).toBe(true);
		expect(map.isLabChunk(0, 0)).toBe(true);
		expect(map.isLabChunk(5, 2)).toBe(true);
		expect(map.isLabChunk(6, 2)).toBe(false);
		expect(map.regionAtChunk(0, 0).id).toBe(PLAYGROUND_FALLBACK_REGION);
		for (const id of REGION_ORDER) {
			const rect = PLAYGROUND_REGION_RECTS[id];
			expect(rect.w).toBe(500);
			expect(rect.h).toBe(500);
			expect(rect.y).toBe(1000);
			expect(
				map.isLabChunk(rect.x, rect.y)
			).toBe(false);
		}
	});

	it('у дальних зон есть периметр из стены, а у лаборатории и обычной карты — нет', () => {
		const map = new RegionMap(
			16,
			32,
			PLAYGROUND_REGION_RECTS,
			PLAYGROUND_FALLBACK_REGION,
			true,
			PLAYGROUND_LAB_RECT
		);
		const city = PLAYGROUND_REGION_RECTS.city;
		const x0 = city.x * 16;
		const y0 = city.y * 16;
		const x1 = (city.x + city.w) * 16 - 1;
		const y1 = (city.y + city.h) * 16 - 1;
		expect(map.isPlaygroundPerimeterTile(x0, y0 + 10)).toBe(true);
		expect(map.isPlaygroundPerimeterTile(x1, y0 + 10)).toBe(true);
		expect(map.isPlaygroundPerimeterTile(x0 + 10, y0)).toBe(true);
		expect(map.isPlaygroundPerimeterTile(x0 + 10, y1)).toBe(true);
		expect(map.isPlaygroundPerimeterTile(x0 + 10, y0 + 10)).toBe(false);
		// Лаборатория и обычная карта периметра не получают.
		expect(map.isPlaygroundPerimeterTile(0, 0)).toBe(false);
		const normal = new RegionMap();
		expect(normal.isPlaygroundPerimeterTile(x0 + 10, y0)).toBe(false);
	});
});

describe('Лаборатория-конструкт', () => {
	it('комнаты и коридоры лежат внутри границ лаборатории', () => {
		const minX = LAB_CHUNK_BOUNDS.x * 16;
		const minY = LAB_CHUNK_BOUNDS.y * 16;
		const maxX = (LAB_CHUNK_BOUNDS.x + LAB_CHUNK_BOUNDS.w) * 16;
		const maxY = (LAB_CHUNK_BOUNDS.y + LAB_CHUNK_BOUNDS.h) * 16;
		for (const room of LAB_ROOMS) {
			expect(room.rect.x, room.id).toBeGreaterThanOrEqual(minX);
			expect(room.rect.y, room.id).toBeGreaterThanOrEqual(minY);
			expect(room.rect.x + room.rect.w, room.id).toBeLessThanOrEqual(maxX);
			expect(room.rect.y + room.rect.h, room.id).toBeLessThanOrEqual(maxY);
		}
		for (const corridor of LAB_CORRIDORS) {
			expect(corridor.rect.x, corridor.id).toBeGreaterThanOrEqual(minX);
			expect(corridor.rect.y, corridor.id).toBeGreaterThanOrEqual(minY);
			expect(corridor.rect.x + corridor.rect.w, corridor.id).toBeLessThanOrEqual(maxX);
			expect(corridor.rect.y + corridor.rect.h, corridor.id).toBeLessThanOrEqual(maxY);
		}
		// Все комнаты из спеки на месте.
		for (const id of [
			'spawn',
			'base',
			'armory',
			'pantry',
			'menagerie',
			'arena',
			'lounge',
			'range',
			'regions',
			'teleport',
			'secret',
			'mech',
			'mech_lever',
			'mech_or',
			'mech_pulse',
			'mech_and',
		]) {
			expect(() => labRoom(id)).not.toThrow();
		}
	});

	it('двери, рычаги, записки и плиты стоят на полу лаборатории', () => {
		expect(isLabFloorTile(LAB_CENTER_TILE.x, LAB_CENTER_TILE.y)).toBe(true);
		for (const door of LAB_DOORS) {
			for (let dx = 0; dx < door.rect.width; dx++) {
				for (let dy = 0; dy < door.rect.height; dy++) {
					expect(
						isLabFloorTile(
							door.rect.tileX + dx,
							door.rect.tileY + dy
						),
						door.key
					).toBe(true);
				}
			}
		}
		for (const sw of LAB_SWITCHES) {
			expect(isLabFloorTile(sw.tileX, sw.tileY), sw.key).toBe(true);
		}
		for (const note of LAB_NOTES) {
			expect(isLabFloorTile(note.tileX, note.tileY), note.id).toBe(true);
		}
		expect(
			isLabFloorTile(LAB_TELEPORT_ARRIVAL.tileX, LAB_TELEPORT_ARRIVAL.tileY)
		).toBe(true);
		for (const pad of LAB_TELEPORT_PADS) {
			expect(isLabFloorTile(pad.tileX, pad.tileY), pad.regionId).toBe(true);
		}
		for (const pad of LAB_MECHANISM_PADS) {
			expect(isLabFloorTile(pad.tileX, pad.tileY), pad.channel).toBe(true);
			expect(
				isLabFloorTile(pad.targetTileX, pad.targetTileY),
				`${pad.channel} target`
			).toBe(true);
			expect(
				LAB_SWITCHES.some((sw) => sw.channel === pad.channel),
				pad.channel
			).toBe(true);
		}
		for (const spawner of LAB_SPAWNERS) {
			expect(
				isLabFloorTile(spawner.tileX, spawner.tileY),
				spawner.channel
			).toBe(true);
			expect(
				LAB_SWITCHES.some((sw) => sw.channel === spawner.channel),
				spawner.channel
			).toBe(true);
			expect(
				ENTITY_DEFINITIONS[spawner.enemyDefId],
				spawner.enemyDefId
			).toBeDefined();
		}
		for (const note of LAB_NOTES) {
			expect(NOTE_DEFINITIONS[note.id], note.id).toBeDefined();
		}
		expect([...LAB_TELEPORT_PADS.map((p) => p.regionId)].sort()).toEqual(
			[...REGION_ORDER].sort()
		);
	});

	it('isLabChunk определяет границы по координатам', () => {
		expect(isLabChunk(0, 0)).toBe(true);
		expect(isLabChunk(-4, -3)).toBe(true);
		expect(isLabChunk(5, 2)).toBe(true);
		expect(isLabChunk(6, 0)).toBe(false);
		expect(isLabChunk(0, 3)).toBe(false);
	});

	it('ворота базы управляются рычагом', () => {
		const base = LAB_SWITCHES.find((sw) => sw.key === 'lab_base_switch');
		expect(base?.kind).toBe('lever');
		expect(base?.channel).toBe('lab_base');
		expect(base?.defaultOn).toBe(true);
	});
});

describe('Записки и окно записки', () => {
	it('у каждой записки есть заголовок и непустой текст', () => {
		for (const [id, def] of Object.entries(NOTE_DEFINITIONS)) {
			expect(def.id, id).toBe(id);
			expect(def.title.trim().length, id).toBeGreaterThan(0);
			expect(noteParagraphs(def.text).length, id).toBeGreaterThan(0);
		}
		for (const pool of Object.values(NOTE_POOLS)) {
			for (const id of pool) {
				expect(NOTE_DEFINITIONS[id], id).toBeDefined();
			}
		}
	});

	it('noteParagraphs отбрасывает пустые строки и пробелы', () => {
		expect(noteParagraphs(' Первая \n\n  \n Вторая\t\n')).toEqual([
			'Первая',
			'Вторая',
		]);
		expect(noteParagraphs('   \n')).toEqual([]);
	});
});
