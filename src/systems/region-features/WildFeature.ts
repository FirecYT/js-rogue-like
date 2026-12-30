import { createPickupFromItem } from '../../utils';
import { Campfire } from '../../entities/Campfire';
import { ScrapCache } from '../../entities/ScrapCache';
import { cacheChance, cacheScrap } from '../../content/economy';
import { chunkOrigin, findSpot } from './helpers';
import type {
	RegionChunkSetup,
	RegionFeatureContext,
	RegionFeatureHandler,
} from './types';

/**
 * Дикие регионы: тайники лута, схроны глубины, бродячие мусорщики и костры.
 * Всё привязано к данным региона (пул, шансы, опасность).
 */
export class WildFeature implements RegionFeatureHandler {
	public readonly id = 'wild' as const;

	constructor(private readonly ctx: RegionFeatureContext) {}

	/** Обустраивает дикий чанк: лут, схрон, мусорщик, костёр. */
	setupChunk(chunk: RegionChunkSetup): void {
		const { chunkX, chunkY, region, rng } = chunk;
		const origin = chunkOrigin(this.ctx.worldService, chunkX, chunkY);

		// Тайники лута: во всех регионах с непустым пулом и шансом спавна
		const lootKey = `${chunkX}:${chunkY}:loot`;
		if (
			!region.safe &&
			region.loot.length &&
			rng.next() < (region.lootChance ?? 0) &&
			!this.ctx.worldState?.isLooted(lootKey)
		) {
			const spot = findSpot(
				this.ctx.worldService,
				rng,
				origin.x,
				origin.y
			);
			if (spot) {
				const item =
					region.loot[Math.floor(rng.next() * region.loot.length)]();
				const pickup = createPickupFromItem(item, spot.x, spot.y);
				pickup.worldKey = lootKey;
				this.ctx.entityWorld.spawn(pickup);
				this.ctx.debugStats.loot++;
			}
		}

		// Схроны глубины: награда за то, что игрок лезет в опасный регион,
		// а не сидит на мягкой окраине. Ключ живёт в том же наборе, что и
		// тайники, поэтому вскрытый схрон не возвращается после загрузки.
		const cacheKey = `${chunkX}:${chunkY}:cache`;
		const danger = region.danger ?? 0;
		if (
			!region.safe &&
			rng.next() < cacheChance(danger) &&
			!this.ctx.worldState?.isLooted(cacheKey)
		) {
			const spot = findSpot(
				this.ctx.worldService,
				rng,
				origin.x,
				origin.y
			);
			if (spot) {
				const cache = new ScrapCache(spot.x, spot.y, cacheScrap(danger));
				cache.worldKey = cacheKey;
				cache.onLoot = (looted, actor) =>
					this.ctx.lootCache(looted, actor);
				this.ctx.entityWorld.spawn(cache);
				this.ctx.debugStats.caches++;
			}
		}

		// Мусорщики: бродячие NPC в диких регионах (вне домов и города)
		if (
			!region.safe &&
			(region.scavengerChance ?? 0) > 0 &&
			rng.next() < (region.scavengerChance ?? 0)
		) {
			const spot = findSpot(
				this.ctx.worldService,
				rng,
				origin.x,
				origin.y
			);
			if (spot) {
				const key = `scavenger:${chunkX}:${chunkY}`;
				if (!this.ctx.chunkEntities?.isGone(key)) {
					const scavenger = this.ctx.entityFactory.spawn(
						'scavenger',
						spot.x,
						spot.y
					);
					this.ctx.chunkEntities?.register(scavenger, key);
					this.ctx.debugStats.scavengers++;
				}
			}
		}

		// Костры: точки отдыха в диких регионах
		if (
			!region.safe &&
			(region.campfireChance ?? 0) > 0 &&
			rng.next() < (region.campfireChance ?? 0)
		) {
			const spot = findSpot(
				this.ctx.worldService,
				rng,
				origin.x,
				origin.y
			);
			if (spot) {
				this.ctx.entityWorld.spawn(
					new Campfire(spot.x, spot.y, this.ctx.entityWorld)
				);
				this.ctx.debugStats.campfires++;
			}
		}
	}
}
