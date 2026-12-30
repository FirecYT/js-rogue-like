import { regionCenterTile } from '../../map/generation/structures';
import { Source } from '../../entities/Source';
import { SOURCE_JOURNAL } from '../../services/JournalService';
import { LAB_CENTER_TILE } from '../../map/generation/LabLayout';
import { findPassableNear } from './helpers';
import type {
	RegionChunkSetup,
	RegionFeatureContext,
	RegionFeatureHandler,
} from './types';

/** Источник в центре Пустоты: туда нужно вернуться с фрагментами. */
export class VoidSourceFeature implements RegionFeatureHandler {
	public readonly id = 'void-source' as const;
	/** Регионы, где Источник уже поставлен (один на Пустоту). */
	private readonly sourceRegions = new Set<string>();

	constructor(private readonly ctx: RegionFeatureContext) {}

	setupChunk(chunk: RegionChunkSetup): void {
		const { chunkX, chunkY, region, rect, rng } = chunk;
		if (!rect || this.sourceRegions.has(region.id)) return;
		// В песочнице Источник стоит в центре лаборатории, а не в дальнем
		// прямоугольнике Пустоты.
		const center = this.ctx.regionMap.playground
			? { x: LAB_CENTER_TILE.x, y: LAB_CENTER_TILE.y }
			: regionCenterTile(rect);
		const ccx = Math.floor(center.x / 16);
		const ccy = Math.floor(center.y / 16);
		if (ccx !== chunkX || ccy !== chunkY) return;
		const spot = findPassableNear(
			this.ctx.worldService,
			center.x * 32 + 16,
			center.y * 32 + 16,
			rng,
			6
		);
		if (!spot) return;
		this.sourceRegions.add(region.id);
		this.ctx.journal?.unlock(SOURCE_JOURNAL.id);
		const worldState = this.ctx.worldState;
		const source = new Source(
			spot.x,
			spot.y,
			() => worldState?.isSourceReady() ?? false,
			this.ctx.goal.readyLabel,
			worldState ? this.ctx.goal.waitingLabel(worldState) : undefined
		);
		source.onOpen = (opened, actor) => this.ctx.openSource(opened, actor);
		this.ctx.entityWorld.spawn(source);
		this.ctx.debugStats.sources++;
	}
}
