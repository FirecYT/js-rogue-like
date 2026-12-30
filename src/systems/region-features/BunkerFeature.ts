import { SeededRandom } from '@firec/map-module';
import { regionCenterTile } from '../../map/generation/structures';
import {
	BUNKER_ROOM_TILES,
	bunkerGateRects,
} from '../../map/generation/BunkerGenerator';
import type Entity from '../../entities/Entity';
import { PowerTerminal } from '../../entities/PowerTerminal';
import { SecurityCamera } from '../../entities/SecurityCamera';
import { BunkerSpawner } from '../../entities/BunkerSpawner';
import {
	BunkerAlarm,
	BUNKER_ALARM_CHANNEL,
	BUNKER_ALARM_ON_CUT_TICKS,
	BUNKER_POWER_CHANNEL,
} from '../../entities/BunkerAlarm';
import { Switch } from '../../entities/Switch';
import {
	findPassableNear,
	spawnDoor,
	spawnNote,
	spawnRegionGuard,
} from './helpers';
import type {
	RegionChunkSetup,
	RegionFeatureContext,
	RegionFeatureHandler,
} from './types';

/**
 * Бункер: терминал и рубильник питания, памятка смены, внешние ворота,
 * камеры охраны, комнатные спавнеры и патрульные.
 */
export class BunkerFeature implements RegionFeatureHandler {
	public readonly id = 'bunker' as const;
	private readonly terminals = new Set<string>();
	/** Рубильники питания по id региона. */
	private readonly powerLevers = new Map<string, Switch>();
	/** Реле тревоги по id региона. */
	private readonly powerAlarms = new Map<string, BunkerAlarm>();
	/** Регионы, где внешние ворота бункера уже поставлены. */
	private readonly gates = new Set<string>();

	constructor(private readonly ctx: RegionFeatureContext) {}

	/** Обустраивает чанк бункера. */
	setupChunk(chunk: RegionChunkSetup): void {
		const { chunkX, chunkY, region, rect, rng } = chunk;
		this.placePowerLever(region, rect);
		this.placeTerminal(chunk);
		this.placeGates(region, rect);
		this.placeCamera(chunkX, chunkY, rect, rng);
		this.placeRoomSpawners(
			chunkX,
			chunkY,
			region,
			rect,
			rng
		);
	}

	/**
	 * Рубильник питания и реле тревоги: один раз на регион, сразу при первой
	 * загрузке любого чанка бункера. Спавнеры, камеры и двери в далёких
	 * чанках должны видеть каналы `bunker_power` и `bunker_alarm`, даже если
	 * центр ещё не загружен.
	 */
	private placePowerLever(
		region: RegionChunkSetup['region'],
		rect: RegionChunkSetup['rect']
	): void {
		if (!rect || this.powerLevers.has(region.id)) return;
		const center = regionCenterTile(rect);
		const baseX = center.x * 32 + 16;
		const baseY = center.y * 32 + 16;
		const centerChunkX = Math.floor(center.x / 16);
		const centerChunkY = Math.floor(center.y / 16);
		const propRng = new SeededRandom(
			(this.ctx.runSeed ^
				0x60a7 ^
				Math.imul(centerChunkX, 0x51ed) ^
				Math.imul(centerChunkY, 0x2f1b)) >>>
				0
		);
		const leverSpot =
			findPassableNear(
				this.ctx.worldService,
				baseX - 32,
				baseY + 32,
				propRng,
				3
			) ?? {
				x: baseX - 32,
				y: baseY + 32,
			};
		const worldState = this.ctx.worldState;
		const powered = worldState?.isBunkerPowered() ?? true;
		// Старый сейв мог сохранить рычаг включённым после отключения питания:
		// каноничное состояние питания — `bunkerPowered`.
		worldState?.setSwitchState('bunker_power_lever', powered);
		const alarm = new BunkerAlarm(
			baseX,
			baseY,
			worldState?.getBunkerAlarmTicks() ?? 0,
			worldState
		);
		this.powerAlarms.set(region.id, alarm);
		this.ctx.entityWorld.spawn(alarm);
		const lever = new Switch(leverSpot.x, leverSpot.y, {
			key: 'bunker_power_lever',
			channel: BUNKER_POWER_CHANNEL,
			label: 'Рубильник питания',
			kind: 'lever',
			defaultOn: powered,
			worldState,
		});
		this.powerLevers.set(region.id, lever);
		lever.onChange = (on) => {
			worldState?.setBunkerPowered(on);
			if (!on) alarm.raise(BUNKER_ALARM_ON_CUT_TICKS);
		};
		this.ctx.entityWorld.spawn(lever);
		this.ctx.debugStats.switches++;
	}

	/** Есть ли питание бункера по его рубильнику. */
	private isPowerOn(regionId: string): boolean {
		const lever = this.powerLevers.get(regionId);
		if (lever) return lever.isOn();
		return this.ctx.worldState?.isBunkerPowered() ?? true;
	}

	/** Гасит канал `bunker_power`: рубильник уходит вниз, тревога растёт. */
	private cutPower(regionId: string, actor: Entity): void {
		const lever = this.powerLevers.get(regionId);
		if (lever) {
			if (lever.isOn()) lever.setOn(false, actor);
			return;
		}
		this.ctx.worldState?.setBunkerPowered(false);
		this.powerAlarms.get(regionId)?.raise(BUNKER_ALARM_ON_CUT_TICKS);
	}

	/** Терминал питания и памятка смены: один раз на регион. */
	private placeTerminal(chunk: RegionChunkSetup): void {
		const { chunkX, chunkY, region, rect } = chunk;
		if (!rect || this.terminals.has(region.id)) return;
		const center = regionCenterTile(rect);
		const ccx = Math.floor(center.x / 16);
		const ccy = Math.floor(center.y / 16);
		if (ccx !== chunkX || ccy !== chunkY) return;

		this.terminals.add(region.id);
		const baseX = center.x * 32 + 16;
		const baseY = center.y * 32 + 16;
		// Отодвигаем терминал от алтаря босса, если рядом есть проход.
		const offsetX = baseX + 96;
		const x = this.ctx.worldService.isPassable(offsetX, baseY)
			? offsetX
			: baseX;
		this.ctx.entityWorld.spawn(
			new PowerTerminal(
				x,
				baseY,
				() => this.isPowerOn(region.id),
				(actor) => this.cutPower(region.id, actor)
			)
		);
		this.ctx.debugStats.terminals++;

		// Памятка смены рядом с терминалом.
		const propRng = new SeededRandom(
			(this.ctx.runSeed ^
				0x60a7 ^
				Math.imul(chunkX, 0x51ed) ^
				Math.imul(chunkY, 0x2f1b)) >>>
				0
		);
		const noteSpot =
			findPassableNear(
				this.ctx.worldService,
				baseX + 32,
				baseY - 32,
				propRng,
				3
			) ?? {
				x: baseX + 32,
				y: baseY - 32,
			};
		spawnNote(
			this.ctx,
			'bunker_memo',
			'bunker_memo',
			noteSpot.x,
			noteSpot.y,
			'Прочитать памятку'
		);
	}

	/** Внешние ворота бункера: по одним на сторону, закрыты по умолчанию. */
	private placeGates(
		region: RegionChunkSetup['region'],
		rect: RegionChunkSetup['rect']
	): void {
		if (!rect || this.gates.has(region.id)) return;
		this.gates.add(region.id);
		const gateNames: Record<string, string> = {
			north: 'Северные ворота бункера',
			south: 'Южные ворота бункера',
			west: 'Западные ворота бункера',
			east: 'Восточные ворота бункера',
		};
		for (const gate of bunkerGateRects(rect)) {
			spawnDoor(this.ctx, gate.rect, {
				key: `bunker_gate_${gate.side}`,
				label: gateNames[gate.side] ?? 'Ворота бункера',
				defaultOpen: false,
			});
		}
	}

	/** Камеры охраны: по одной в центре чанка бункера; без питания слепнут. */
	private placeCamera(
		chunkX: number,
		chunkY: number,
		rect: RegionChunkSetup['rect'],
		rng: RegionChunkSetup['rng']
	): void {
		if (!rect) return;
		const x = chunkX * 16 * 32 + 8 * 32 + 16;
		const y = chunkY * 16 * 32 + 8 * 32 + 16;
		if (this.ctx.worldService.isPassable(x, y)) {
			this.ctx.entityWorld.spawn(
				new SecurityCamera(
					x,
					y,
					rng.next() * Math.PI * 2,
					this.ctx.worldService,
					this.ctx.getControlled,
					this.ctx.worldState?.isBunkerPowered() ?? true,
					() =>
						this.ctx.getChannelSignal?.(BUNKER_ALARM_CHANNEL) ??
						false
				)
			);
			this.ctx.debugStats.cameras++;
		}
	}

	/** Комнатные спавнеры бункера: по одному на комнату (2×2 чанка). */
	private placeRoomSpawners(
		chunkX: number,
		chunkY: number,
		region: RegionChunkSetup['region'],
		rect: RegionChunkSetup['rect'],
		rng: RegionChunkSetup['rng']
	): void {
		if (
			region.enemySpawn !== 'manual' ||
			!rect ||
			!this.ctx.regionEnemySpawner ||
			chunkX % 2 !== 0 ||
			chunkY % 2 !== 0
		) {
			return;
		}
		const arena = regionCenterTile(rect);
		const arenaCellX = Math.floor(arena.x / BUNKER_ROOM_TILES);
		const arenaCellY = Math.floor(arena.y / BUNKER_ROOM_TILES);
		const cellX = Math.floor((chunkX * 16) / BUNKER_ROOM_TILES);
		const cellY = Math.floor((chunkY * 16) / BUNKER_ROOM_TILES);
		if (cellX === arenaCellX && cellY === arenaCellY) return;

		const size = this.ctx.worldService.config.tileSize;
		const centerX =
			(cellX * BUNKER_ROOM_TILES + BUNKER_ROOM_TILES / 2) * size +
			size / 2;
		const centerY =
			(cellY * BUNKER_ROOM_TILES + BUNKER_ROOM_TILES / 2) * size +
			size / 2;
		const spot = findPassableNear(
			this.ctx.worldService,
			centerX,
			centerY,
			rng,
			6
		);
		if (!spot) return;
		this.ctx.entityWorld.spawn(
			new BunkerSpawner(
				spot.x,
				spot.y,
				this.ctx.worldService,
				this.ctx.getControlled,
				(x, y) => spawnRegionGuard(this.ctx, x, y),
				() => this.ctx.entityWorld.all
			)
		);
		this.ctx.debugStats.spawners++;

		// Патрульный на комнату: ходит по залу с самого заселения
		// чанка, поэтому камеры нельзя обойти, не встретив охрану.
		// Берётся из таблицы спавна региона, как и прочие враги.
		// Лимит активных не применяем: патрульный — часть комнаты.
		const patrolSpot =
			findPassableNear(
				this.ctx.worldService,
				spot.x + 100,
				spot.y,
				rng,
				5
			) ?? spot;
		if (spawnRegionGuard(this.ctx, patrolSpot.x, patrolSpot.y, true)) {
			this.ctx.debugStats.patrols++;
		}
	}
}
