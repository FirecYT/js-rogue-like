import { describe, expect, it } from 'vitest';
import { BunkerDoorSystem } from '../src/systems/BunkerDoorSystem';
import { EntityWorld } from '../src/core/EntityWorld';
import { BunkerAlarm, BUNKER_ALARM_CHANNEL } from '../src/entities/BunkerAlarm';
import { MechanismSystem } from '../src/systems/MechanismSystem';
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
	it('закрываются по импульсу тревоги и открываются после истечения', () => {
		const { world, walls, emitChunk } = fakeWorld();
		const entityWorld = new EntityWorld();
		const alarm = new BunkerAlarm(0, 0);
		entityWorld.spawn(alarm);
		const mechanism = new MechanismSystem(entityWorld);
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
			() => mechanism.getChannelSignal(BUNKER_ALARM_CHANNEL),
			entityWorld,
			() => player
		);

		// Чанки ячейки 42,-28: пока тревоги нет, двери не трогаем.
		emitChunk(84, -56);
		emitChunk(85, -56);
		emitChunk(84, -55);
		emitChunk(85, -55);
		mechanism.update();
		system.update();
		expect(walls.size).toBe(0);

		alarm.raise(900);
		mechanism.update();
		system.update();
		expect(walls.size).toBeGreaterThan(0);

		for (let i = 0; i < 900; i++) alarm.update();
		mechanism.update();
		system.update();
		expect(walls.size).toBe(0);

		system.dispose();
	});

	it('не трогает внешние стены бункера', () => {
		const { world, walls, emitChunk } = fakeWorld();
		const entityWorld = new EntityWorld();
		const alarm = new BunkerAlarm(0, 0);
		entityWorld.spawn(alarm);
		const mechanism = new MechanismSystem(entityWorld);
		const bunker = REGION_DEFINITIONS.bunker;
		const regionMap = {
			regionAtChunk: () => bunker,
			regionRect: (id: string) => REGION_DEFINITIONS[id]?.rect ?? null,
		} as unknown as RegionMap;
		const player = new Player(0, 0);
		const system = new BunkerDoorSystem(
			world,
			regionMap,
			() => mechanism.getChannelSignal(BUNKER_ALARM_CHANNEL),
			entityWorld,
			() => player
		);

		emitChunk(bunker.rect!.x, bunker.rect!.y);
		alarm.raise(900);
		mechanism.update();
		system.update();

		// В пограничном чанке все проёмы упираются во внешнюю стену,
		// поэтому система не должна закрыть ни один тайл.
		expect(walls.size).toBe(0);

		system.dispose();
	});
});
