import { describe, expect, it } from 'vitest';
import { BunkerDoorSystem } from '../src/systems/BunkerDoorSystem';
import { BunkerPowerService } from '../src/services/BunkerPowerService';
import { EntityWorld } from '../src/core/EntityWorld';
import { REGION_DEFINITIONS } from '../src/content/regions/definitions';
import Player from '../src/Player';
import type { WorldService } from '../src/services/WorldService';
import type { RegionMap } from '../src/services/RegionMap';

/** Тестовый мир: запоминает закрытые системой тайлы бункера. */
function fakeWorld() {
	const walls = new Set<string>();
	let onChunk: ((chunkX: number, chunkY: number) => void) | null = null;
	const world = {
		config: { chunkSize: 16, tileSize: 32 },
		getLoadedChunks() {
			return [];
		},
		onChunkLoaded(callback: (chunkX: number, chunkY: number) => void) {
			onChunk = callback;
			return () => {
				onChunk = null;
			};
		},
		isPassable(x: number, y: number): boolean {
			return !walls.has(`${Math.floor(x / 32)}:${Math.floor(y / 32)}`);
		},
		setTileAt(x: number, y: number, tile: number): boolean {
			const key = `${Math.floor(x / 32)}:${Math.floor(y / 32)}`;
			if (tile === 0 || tile === 1) walls.delete(key);
			else walls.add(key);
			return true;
		},
	} as unknown as WorldService;
	return {
		world,
		walls,
		emitChunk: (cx: number, cy: number) => onChunk?.(cx, cy),
	};
}

/** Карта регионов только из бункера: всё остальное — безопасная пустота. */
describe('Гермодвери бункера', () => {
	it('закрываются на тревоге и открываются после неё', () => {
		const { world, walls, emitChunk } = fakeWorld();
		const power = new BunkerPowerService();
		const bunker = REGION_DEFINITIONS.bunker;
		const rect = bunker.rect!;
		const regionMap = {
			regionAtChunk: (cx: number, cy: number) =>
				cx >= rect.x &&
				cx < rect.x + rect.w &&
				cy >= rect.y &&
				cy < rect.y + rect.h
					? bunker
					: REGION_DEFINITIONS.void_core,
			regionRect: (id: string) => REGION_DEFINITIONS[id]?.rect ?? null,
		} as unknown as RegionMap;
		const player = new Player(0, 0);
		const system = new BunkerDoorSystem(
			world,
			regionMap,
			power,
			new EntityWorld(),
			() => player
		);

		// Чанки ячейки 42,-28: пока тревоги нет, двери не трогаем.
		emitChunk(84, -56);
		emitChunk(85, -56);
		emitChunk(84, -55);
		emitChunk(85, -55);
		expect(walls.size).toBe(0);

		power.cutPower();
		system.update();
		expect(walls.size).toBeGreaterThan(0);

		for (let i = 0; i < BunkerPowerService.ALARM_DURATION; i++) {
			power.tick();
		}
		system.update();
		expect(walls.size).toBe(0);

		system.dispose();
	});

	it('не трогает внешние стены бункера', () => {
		const { world, walls, emitChunk } = fakeWorld();
		const power = new BunkerPowerService();
		const bunker = REGION_DEFINITIONS.bunker;
		const regionMap = {
			regionAtChunk: () => bunker,
			regionRect: (id: string) => REGION_DEFINITIONS[id]?.rect ?? null,
		} as unknown as RegionMap;
		const player = new Player(0, 0);
		const system = new BunkerDoorSystem(
			world,
			regionMap,
			power,
			new EntityWorld(),
			() => player
		);

		emitChunk(bunker.rect!.x, bunker.rect!.y);
		power.cutPower();
		system.update();

		// В пограничном чанке все проёмы упираются во внешнюю стену,
		// поэтому система не должна закрыть ни один тайл.
		expect(walls.size).toBe(0);

		system.dispose();
	});
});
