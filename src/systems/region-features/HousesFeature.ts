import type { LootFactory } from '../../content/regions/definitions';
import {
	housesForChunk,
	houseInterior,
} from '../../map/structures/houses';
import {
	spawnDoor,
	spawnMedic,
	spawnNote,
	spawnTrader,
} from './helpers';
import type {
	RegionChunkSetup,
	RegionFeatureContext,
	RegionFeatureHandler,
} from './types';

/** Радиус безопасной зоны дома (спавн врагов запрещён). */
const HOUSE_SAFE_RADIUS = 256;

/**
 * Дома руин: безопасная зона, поселенцы, торговец и медик, дверь и записка.
 * Дом обрабатывается один раз — на чанке, куда пришёл его центр.
 */
export class HousesFeature implements RegionFeatureHandler {
	public readonly id = 'houses' as const;
	private readonly houses = new Set<string>();

	constructor(private readonly ctx: RegionFeatureContext) {}

	/** Обустраивает дома, пересекающие чанк. */
	setupChunk(chunk: RegionChunkSetup): void {
		const { chunkX, chunkY, rng } = chunk;
		const loot: LootFactory[] = chunk.region.loot;
		for (const house of housesForChunk(chunkX, chunkY, this.ctx.runSeed)) {
			const hkey = `${house.x}:${house.y}`;
			if (this.houses.has(hkey)) continue;
			this.houses.add(hkey);

			const interior = houseInterior(house);
			const cxTile = interior.x + interior.w / 2;
			const cyTile = interior.y + interior.h / 2;
			const wx = cxTile * 32;
			const wy = cyTile * 32;
			this.ctx.safeZones.add({
				x: wx,
				y: wy,
				radius: HOUSE_SAFE_RADIUS,
			});
			this.ctx.debugStats.houses++;

			// NPC заселяются один раз — при регистрации дома
			const settlers = 1 + (rng.next() < 0.5 ? 1 : 0);
			for (let i = 0; i < settlers; i++) {
				// Позиция тянется из rng всегда: пропуск погибшего NPC не
				// должен сдвигать раскладку торговца и медика.
				const x = wx + (rng.next() - 0.5) * 96;
				const y = wy + (rng.next() - 0.5) * 64;
				const key = `settler:${hkey}:${i}`;
				if (this.ctx.chunkEntities?.isGone(key)) continue;
				const settler = this.ctx.entityFactory.spawn('settler', x, y);
				this.ctx.chunkEntities?.register(settler, key);
				this.ctx.debugStats.settlers++;
			}
			if (rng.next() < 0.6 && loot.length) {
				spawnTrader(this.ctx, wx + 32, wy, rng, loot);
			}
			if (rng.next() < 0.35) {
				spawnMedic(this.ctx, wx - 40, wy + 20);
			}

			// Дверь в южном проёме и записка внутри дома.
			const doorX = house.x + Math.floor(house.w / 2);
			spawnDoor(
				this.ctx,
				{
					tileX: doorX - 1,
					tileY: house.y + house.h - 1,
					width: 2,
					height: 1,
				},
				{
					key: `ruins_door_${house.x}_${house.y}`,
					label: 'Дверь дома',
					defaultOpen: true,
				}
			);
			spawnNote(
				this.ctx,
				'ruins_house',
				`ruins_note_${house.x}_${house.y}`,
				(interior.x + 1) * 32 + 16,
				(interior.y + 1) * 32 + 16,
				'Прочитать записку'
			);
		}
	}
}
