import { SeededRandom, createSeedFromCoords } from '@firec/map-module';
import type { LootFactory } from '../../content/regions/definitions';
import { regionCenterTile } from '../../map/generation/structures';
import { ContractBroker } from '../../entities/ContractBroker';
import { Mechanic } from '../../entities/Mechanic';
import { Salvager } from '../../entities/Salvager';
import { Switch } from '../../entities/Switch';
import {
	findPassableNear,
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

/**
 * Город: жители и торговцы зданий-ячеек, двери с кнопками, а также
 * брокер, ремонтник и скупщик в центральном чанке.
 */
export class CityFeature implements RegionFeatureHandler {
	public readonly id = 'city' as const;
	/** Регионы, где брокер уже поставлен (один на город). */
	private readonly brokerRegions = new Set<string>();

	constructor(private readonly ctx: RegionFeatureContext) {}

	/** Обустраивает городскую ячейку и центральные службы. */
	setupChunk(chunk: RegionChunkSetup): void {
		this.processCell(chunk);
		this.processServices(chunk);
	}

	/** Якорный чанк ячейки города (1,1): жители и торговец здания. */
	private processCell(chunk: RegionChunkSetup): void {
		const { chunkX, chunkY, rng } = chunk;
		const loot: LootFactory[] = chunk.region.loot;
		const cellX = Math.floor(chunkX / 4);
		const cellY = Math.floor(chunkY / 4);
		if (chunkX - cellX * 4 !== 1 || chunkY - cellY * 4 !== 1) return;

		const cellRng = new SeededRandom(
			createSeedFromCoords(cellX, cellY, 0xc17a)
		);
		const isBuilding = cellRng.next() < 0.55;
		if (!isBuilding) return;
		// Та же последовательность, что у CityGenerator: topGap — проём в
		// верхней стене ячейки (CELL_TILES = 64, отступ 8..52).
		const topGap = cellRng.nextInt(8, 64 - 12);

		const wx = (cellX * 4 + 2) * 512;
		const wy = (cellY * 4 + 2) * 512;
		const settlers = 1 + (rng.next() < 0.6 ? 1 : 0);
		for (let i = 0; i < settlers; i++) {
			const x = wx + (rng.next() - 0.5) * 256;
			const y = wy + (rng.next() - 0.5) * 256;
			const key = `settler:city:${cellX}:${cellY}:${i}`;
			if (this.ctx.chunkEntities?.isGone(key)) continue;
			const settler = this.ctx.entityFactory.spawn('settler', x, y);
			this.ctx.chunkEntities?.register(settler, key);
			this.ctx.debugStats.settlers++;
		}
		if (rng.next() < 0.5 && loot.length) {
			spawnTrader(this.ctx, wx + 48, wy, rng, loot);
		}
		if (rng.next() < 0.25) {
			spawnMedic(this.ctx, wx - 48, wy + 24);
		}

		// Дверь в верхней стене здания, кнопка у входа и объявление снаружи.
		const channel = `city_door_${cellX}_${cellY}`;
		spawnDoor(
			this.ctx,
			{
				tileX: cellX * 64 + topGap,
				tileY: cellY * 64,
				width: 4,
				height: 1,
			},
			{
				key: channel,
				channel,
				label: 'Дверь здания',
				defaultOpen: true,
			}
		);
		const propRng = new SeededRandom(
			createSeedFromCoords(cellX, cellY, 0x0d00)
		);
		const buttonBaseX = (cellX * 64 + topGap) * 32 + 16;
		const buttonBaseY = (cellY * 64 + 2) * 32 + 16;
		const buttonSpot =
			findPassableNear(
				this.ctx.worldService,
				buttonBaseX,
				buttonBaseY,
				propRng,
				2
			) ?? {
				x: buttonBaseX,
				y: buttonBaseY,
			};
		const button = new Switch(buttonSpot.x, buttonSpot.y, {
			key: `city_switch_${cellX}_${cellY}`,
			channel,
			label: 'Кнопка двери',
			kind: 'button',
			defaultOn: true,
			worldState: this.ctx.worldState,
		});
		this.ctx.entityWorld.spawn(button);
		this.ctx.debugStats.switches++;

		const noteBaseX = (cellX * 64 + topGap + 2) * 32 + 16;
		const noteBaseY = (cellY * 64 - 1) * 32 + 16;
		const noteSpot =
			findPassableNear(
				this.ctx.worldService,
				noteBaseX,
				noteBaseY,
				propRng,
				2
			) ?? {
				x: noteBaseX,
				y: noteBaseY,
			};
		spawnNote(
			this.ctx,
			'city_notice',
			`city_note_${cellX}_${cellY}`,
			noteSpot.x,
			noteSpot.y,
			'Прочитать объявление'
		);
	}

	/** Городской брокер и службы вокруг него в центральном чанке. */
	private processServices(chunk: RegionChunkSetup): void {
		const { chunkX, chunkY, region, rect, rng } = chunk;
		if (!rect || this.brokerRegions.has(region.id)) return;
		const center = regionCenterTile(rect);
		const ccx = Math.floor(center.x / 16);
		const ccy = Math.floor(center.y / 16);
		if (ccx !== chunkX || ccy !== chunkY) return;

		const spot = findPassableNear(
			this.ctx.worldService,
			center.x * 32 + 16,
			center.y * 32 + 16,
			rng,
			8
		);
		if (!spot) return;
		this.brokerRegions.add(region.id);
		const broker = new ContractBroker(spot.x, spot.y);
		broker.onOpen = (opened, actor) => this.ctx.openContract(opened, actor);
		this.ctx.entityWorld.spawn(broker);
		this.ctx.debugStats.brokers++;

		// Городские службы вокруг брокера: ремонт тела и скупка
		// добычи. Лом — единственная валюта, поэтому обе стоят
		// рядом с контрактом, чтобы игрок не искал их по карте.
		const mechanicSpot =
			findPassableNear(
				this.ctx.worldService,
				spot.x - 96,
				spot.y,
				rng,
				6
			) ?? spot;
		const mechanic = new Mechanic(mechanicSpot.x, mechanicSpot.y);
		mechanic.onOpen = (shop, actor) => this.ctx.openRepair(shop, actor);
		this.ctx.entityWorld.spawn(mechanic);
		this.ctx.debugStats.mechanics++;

		const salvagerSpot =
			findPassableNear(
				this.ctx.worldService,
				spot.x + 96,
				spot.y,
				rng,
				6
			) ?? spot;
		const salvager = new Salvager(salvagerSpot.x, salvagerSpot.y);
		salvager.onOpen = (shop, actor) => this.ctx.openSalvage(shop, actor);
		this.ctx.entityWorld.spawn(salvager);
		this.ctx.debugStats.salvagers++;
	}
}
