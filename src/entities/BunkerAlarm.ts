import Entity from './Entity';
import type { MechanismSource } from '../types/Mechanism';
import type { WorldStateService } from '../services/WorldStateService';

/** Канал питания бункера: уровень рубильника/терминала. */
export const BUNKER_POWER_CHANNEL = 'bunker_power';
/** Канал тревоги бункера: импульсы камер и терминала. */
export const BUNKER_ALARM_CHANNEL = 'bunker_alarm';
/** Длительность тревоги после отключения питания, тики (15 с). */
export const BUNKER_ALARM_ON_CUT_TICKS = 900;

/**
 * Реле тревоги бункера: источник импульса `bunker_alarm`. Терминал и
 * выключение рубильника поднимают тревогу на 900 тиков; камеры выставляют
 * импульс через своё поле, а реле хранит общий остаток в сейве.
 *
 * Реле невидимо и не взаимодействует с игроком: это чистая логическая
 * сущность сети механизмов.
 */
export class BunkerAlarm extends Entity implements MechanismSource {
	public readonly persistent = true;
	public readonly channels: readonly string[] = [BUNKER_ALARM_CHANNEL];
	public readonly signalMode = 'pulse';

	private remaining: number;

	/**
	 * @param x - Мировая координата X
	 * @param y - Мировая координата Y
	 * @param initialTicks - Остаток тревоги из сейва
	 * @param worldState - Состояние мира для сохранения остатка
	 */
	constructor(
		x: number,
		y: number,
		initialTicks = 0,
		private readonly worldState?: WorldStateService
	) {
		super(x, y, 1);
		this.team = 'neutral';
		this.targetable = false;
		this.solid = false;
		this.remaining = BunkerAlarm.normalize(initialTicks);
	}

	/** Идёт ли импульс тревоги сейчас. */
	isSignalActive(): boolean {
		return this.remaining > 0;
	}

	/** Остаток тревоги в тиках. */
	get remainingTicks(): number {
		return this.remaining;
	}

	/**
	 * Поднимает или продлевает тревогу до `ticks` (не складывает время).
	 * @param ticks - Длительность в тиках
	 */
	raise(ticks: number): void {
		const duration = BunkerAlarm.normalize(ticks);
		if (duration <= this.remaining) return;
		this.remaining = duration;
		this.worldState?.setBunkerAlarmTicks(this.remaining);
	}

	/** Тикает импульс тревоги. */
	update(): void {
		if (this.remaining <= 0) return;
		this.remaining--;
		this.worldState?.setBunkerAlarmTicks(this.remaining);
	}

	/** Реле невидимо: логический узел сети. */
	render(_ctx: CanvasRenderingContext2D): void {
		// Нарочно пусто.
	}

	/** Нормализует остаток тревоги: конечное неотрицательное целое. */
	private static normalize(value: number): number {
		if (!Number.isFinite(value) || value <= 0) return 0;
		return Math.floor(value);
	}
}
