import type { ISystem } from '../core/interfaces';
import { UpdatePhase } from '../core/interfaces';
import { SeededRandom } from '@firec/map-module';
import type { EntityWorld } from '../core/EntityWorld';
import type { WorldService } from '../services/WorldService';
import type { RegionMap } from '../services/RegionMap';
import type { EffectSystem } from './EffectSystem';
import type { Unsubscribe } from '../events/EventBus';
import { eventBus } from '../events/EventBus';
import type { StatusApplication } from '../combat/Status';
import { ExplosionEffect } from '../effects/ExplosionEffect';
import {
	RegionHazard,
	HAZARD_STATS,
	type RegionHazardKind,
} from '../entities/RegionHazard';

/** Правило раскладки угроз в регионе. */
interface HazardRule {
	kind: RegionHazardKind;
	/** Шанс, что чанк вообще получит угрозы (0..1). */
	chance: number;
	min: number;
	max: number;
}

/** Угрозы по регионам: только дикие зоны, город и бункер чистые. */
const REGION_HAZARDS: Record<string, HazardRule[]> = {
	crystal_halls: [{ kind: 'crystal', chance: 0.55, min: 1, max: 2 }],
	glass_plain: [{ kind: 'glass', chance: 0.5, min: 1, max: 3 }],
	iced_fields: [{ kind: 'ice', chance: 0.5, min: 1, max: 2 }],
	ash_wastes: [{ kind: 'ash', chance: 0.45, min: 1, max: 2 }],
	// Руины — регион по умолчанию, поэтому обломков здесь меньше: один
	// взрывающийся кусок на чанк максимум и с низким шансом. Иначе на
	// экране одновременно оказывается несколько десятков цепных взрывов.
	ruins: [{ kind: 'debris', chance: 0.18, min: 1, max: 1 }],
};

/** Статус, который накладывает взрыв угрозы. */
const BURST_STATUSES: Record<RegionHazardKind, StatusApplication[]> = {
	crystal: [{ id: 'shock', duration: 90, power: 1 }],
	glass: [],
	ice: [{ id: 'freeze', duration: 120, power: 1 }],
	ash: [],
	debris: [{ id: 'corrosion', duration: 90, power: 1 }],
};

/** Радиус пепельного облака, замедляющего всё живое. */
const ASH_RADIUS = 84;
/** Интервал пульса пепельного облака, тиков. */
const ASH_PULSE_INTERVAL = 30;

/**
 * Региональные угрозы: при загрузке чанка раскладывает разрушаемые
 * кристаллы/стекло/лёд и пепельные облака. Разрушаемые угрозы лопаются
 * от попадания и бьют осколками по площади; пепел замедляет всех, кто
 * в нём стоит. Раскладка детерминирована seed'ом забега и координатами.
 */
export class RegionHazardSystem implements ISystem {
	public readonly phase = UpdatePhase.Spawner;
	public enabled = true;

	private readonly processed = new Set<string>();
	private readonly unsubscribes: Unsubscribe[] = [];
	private auraCooldown = ASH_PULSE_INTERVAL;

	/** Счётчики для отладки и смоук-тестов. */
	public debugStats = {
		crystals: 0,
		glass: 0,
		ice: 0,
		ash: 0,
		debris: 0,
	};

	/**
	 * @param entityWorld - Контейнер сущностей
	 * @param worldService - Проверка проходимости и размеры чанка
	 * @param regionMap - Карта регионов
	 * @param runSeed - Seed забега для детерминированной раскладки
	 * @param effectSystem - Система эффектов для взрыва осколков
	 */
	constructor(
		private readonly entityWorld: EntityWorld,
		private readonly worldService: WorldService,
		private readonly regionMap: RegionMap,
		private readonly runSeed: number,
		private readonly effectSystem: EffectSystem
	) {
		this.unsubscribes.push(
			worldService.onChunkLoaded((chunkX, chunkY) => {
				this.processChunk(chunkX, chunkY);
			}) as Unsubscribe,
			eventBus.on('entityDied', ({ entity }) => {
				this.onHazardDestroyed(entity);
			})
		);
	}

	/**
	 * Пускает пепельные облака: раз в 30 тиков замедляет всех рядом.
	 */
	update(): void {
		this.auraCooldown--;
		if (this.auraCooldown > 0) return;
		this.auraCooldown = ASH_PULSE_INTERVAL;

		for (const entity of this.entityWorld.all) {
			if (
				!(entity instanceof RegionHazard) ||
				entity.hazardKind !== 'ash' ||
				entity.isDead()
			) {
				continue;
			}
			for (const target of this.entityWorld.all) {
				if (
					target.isDead() ||
					target.team === 'neutral' ||
					Math.hypot(target.x - entity.x, target.y - entity.y) > ASH_RADIUS
				) {
					continue;
				}
				target.applyStatus(
					{ id: 'slow', duration: 60, power: 1 },
					entity
				);
			}
		}
	}

	/**
	 * Раскладывает угрозы в только что загруженном чанке.
	 * @param chunkX - Координата чанка X
	 * @param chunkY - Координата чанка Y
	 */
	private processChunk(chunkX: number, chunkY: number): void {
		const key = `${chunkX}:${chunkY}`;
		if (this.processed.has(key)) return;
		this.processed.add(key);

		const region = this.regionMap.regionAtChunk(chunkX, chunkY);
		const rules = REGION_HAZARDS[region.id];
		if (!rules) return;

		const rng = new SeededRandom(
			(this.runSeed ^
				Math.imul(chunkX, 0x51ed270b) ^
				Math.imul(chunkY, 0x1b873593)) >>>
				0
		);
		const { chunkSize, tileSize } = this.worldService.config;
		const chunkPx = chunkSize * tileSize;

		for (const rule of rules) {
			if (rng.next() > rule.chance) continue;
			const count =
				rule.min + Math.floor(rng.next() * (rule.max - rule.min + 1));
			for (let i = 0; i < count; i++) {
				const spot = this.findSpot(
					chunkX * chunkPx,
					chunkY * chunkPx,
					chunkPx,
					rng
				);
				if (!spot) continue;
				this.entityWorld.spawn(
					new RegionHazard(rule.kind, spot.x, spot.y)
				);
				this.count(rule.kind);
			}
		}
	}

	/**
	 * Ищет свободную проходимую точку в чанке, не занятую другой сущностью.
	 * @param originX - Начало чанка X
	 * @param originY - Начало чанка Y
	 * @param size - Размер чанка в пикселях
	 * @param rng - Детерминированный генератор чанка
	 * @returns Точка или null
	 */
	private findSpot(
		originX: number,
		originY: number,
		size: number,
		rng: SeededRandom
	): { x: number; y: number } | null {
		for (let attempt = 0; attempt < 16; attempt++) {
			const x = originX + rng.next() * size;
			const y = originY + rng.next() * size;
			if (!this.worldService.isPassable(x, y)) continue;
			const occupied = this.entityWorld.all.some(
				(entity) =>
					!entity.isDead() &&
					Math.hypot(entity.x - x, entity.y - y) < 44
			);
			if (!occupied) return { x, y };
		}
		return null;
	}

	/**
	 * Реакция на разрушение угрозы: взрыв осколков с уроном и статусом.
	 * @param entity - Погибшая сущность
	 */
	private onHazardDestroyed(entity: import('../entities/Entity').default): void {
		if (!(entity instanceof RegionHazard)) return;
		const stats = HAZARD_STATS[entity.hazardKind];
		if (stats.burstDamage <= 0) return;
		const explosion = new ExplosionEffect(
			entity.x,
			entity.y,
			entity,
			stats.burstDamage,
			stats.burstRadius
		);
		explosion.statuses = [...BURST_STATUSES[entity.hazardKind]];
		// Осколки угрозы — hazard, а не взрыв игрока/врага.
		explosion.damageKind = 'hazard';
		this.effectSystem.add(explosion);
	}

	/**
	 * Увеличивает счётчик угроз нужного типа.
	 * @param kind - Тип угрозы
	 */
	private count(kind: RegionHazardKind): void {
		if (kind === 'crystal') this.debugStats.crystals++;
		else if (kind === 'glass') this.debugStats.glass++;
		else if (kind === 'ice') this.debugStats.ice++;
		else if (kind === 'debris') this.debugStats.debris++;
		else this.debugStats.ash++;
	}

	/** Отписывается от событий мира. */
	dispose(): void {
		for (const unsubscribe of this.unsubscribes) unsubscribe();
		this.unsubscribes.length = 0;
	}
}
