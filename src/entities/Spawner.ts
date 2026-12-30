import Entity from './Entity';
import type { MechanismSink } from '../types/Mechanism';
import type { WorldService } from '../services/WorldService';

/** Радиус, в котором игрок будит спавнер по умолчанию, px. */
export const SPAWNER_ACTIVATION_RADIUS = 420;
/** Радиус подсчёта живых врагов рядом со спавнером по умолчанию, px. */
export const SPAWNER_COUNT_RADIUS = 280;
/** Сколько живых врагов спавнер держит одновременно по умолчанию. */
export const SPAWNER_MAX_ALIVE = 4;
/** Пауза между появлениями по умолчанию, тики. */
export const SPAWNER_INTERVAL_TICKS = 90;
/** Пауза повторной проверки, когда лимит живых достигнут, тики. */
export const SPAWNER_LIMIT_RETRY_TICKS = 30;
/** Минимальное расстояние точки появления вокруг спавнера, px. */
export const SPAWNER_RADIUS_MIN = 48;
/** Максимальное расстояние точки появления вокруг спавнера, px. */
export const SPAWNER_RADIUS_MAX = 140;
/** Число попыток выбрать проходимую точку за один спавн. */
export const SPAWNER_ATTEMPTS = 8;

/** Параметры активного спавнера. */
export interface SpawnerOptions {
	/**
	 * Канал сети механизмов: спавнер активен только при сигнале канала.
	 * Если ни канал, ни `channels` не заданы, спавнер активен всегда
	 * (пока `setActive` не выключит).
	 */
	channel?: string;
	/** Несколько каналов-условий (AND); альтернатива одиночному `channel`. */
	channels?: readonly string[];
	/** Радиус, в котором игрок будит спавнер, px. */
	activationRadius?: number;
	/** Радиус подсчёта живых врагов спавнера, px. */
	countRadius?: number;
	/** Сколько живых врагов спавнер держит одновременно. */
	maxAlive?: number;
	/** Пауза между появлениями, тики. */
	intervalTicks?: number;
	/** Пауза повторной проверки, когда лимит живых достигнут, тики. */
	limitRetryTicks?: number;
	/** Минимальное расстояние точки появления от спавнера, px. */
	spawnRadiusMin?: number;
	/** Максимальное расстояние точки появления от спавнера, px. */
	spawnRadiusMax?: number;
	/** Число попыток выбрать проходимую точку за один спавн. */
	spawnAttempts?: number;
	/** Дополнительное условие спавна (например, питание и тревога бункера). */
	canSpawn?: () => boolean;
	/** Проверка проходимости точек появления. */
	world: WorldService;
	/** Управляемое тело (игрок). */
	getTarget: () => Entity;
	/** Фабрика врага: спавнит в точке и возвращает успех. */
	spawnEnemy: (x: number, y: number) => boolean;
	/** Все сущности для подсчёта живых врагов рядом. */
	getEntities: () => readonly Entity[];
}

/**
 * Активный спавнер: стоит на месте и выпускает врагов вокруг себя, пока
 * активен, игрок в радиусе активации и выполнено условие `canSpawn`.
 * Работает как спавнер в Minecraft: держит лимит живых врагов рядом и
 * соблюдает паузу между появлениями. С `channel` — потребитель сети
 * механизмов (как дверь), без канала — всегда активен.
 */
export class Spawner extends Entity implements MechanismSink {
	public readonly persistent = true;
	/** Канал сети механизмов (если задан). */
	public readonly channel: string | null;
	/** Каналы-условия потребителя сети механизмов. */
	public readonly requiredChannels: readonly string[];
	/** Внешнее состояние: включён ли спавнер (сигналом канала или вручную). */
	public active: boolean;

	private readonly activationRadius: number;
	private readonly countRadius: number;
	private readonly maxAlive: number;
	private readonly intervalTicks: number;
	private readonly limitRetryTicks: number;
	private readonly spawnRadiusMin: number;
	private readonly spawnRadiusMax: number;
	private readonly spawnAttempts: number;
	private readonly canSpawn?: () => boolean;
	private readonly world: WorldService;
	private readonly getTarget: () => Entity;
	private readonly spawnEnemy: (x: number, y: number) => boolean;
	private readonly getEntities: () => readonly Entity[];
	private cooldown = 0;
	private frame = 0;

	/**
	 * @param x - Мировая координата X
	 * @param y - Мировая координата Y
	 * @param options - Параметры спавна, условие и зависимости
	 */
	constructor(x: number, y: number, options: SpawnerOptions) {
		super(x, y, 1);
		this.team = 'neutral';
		this.targetable = false;
		this.solid = false;
		this.width = 16;
		this.height = 16;
		this.channel =
			options.channel ??
			Spawner.normalizeChannels(options.channels)[0] ??
			null;
		const channels = Spawner.normalizeChannels(options.channels);
		if (options.channel && !channels.includes(options.channel)) {
			channels.unshift(options.channel);
		}
		this.requiredChannels = channels;
		this.active = this.requiredChannels.length === 0;
		this.activationRadius = Spawner.positive(
			options.activationRadius,
			SPAWNER_ACTIVATION_RADIUS
		);
		this.countRadius = Spawner.positive(
			options.countRadius,
			SPAWNER_COUNT_RADIUS
		);
		this.maxAlive = Math.max(
			1,
			Math.floor(
				Spawner.positive(options.maxAlive, SPAWNER_MAX_ALIVE)
			)
		);
		this.intervalTicks = Math.max(
			1,
			Math.floor(
				Spawner.positive(options.intervalTicks, SPAWNER_INTERVAL_TICKS)
			)
		);
		this.limitRetryTicks = Math.max(
			1,
			Math.floor(
				Spawner.positive(
					options.limitRetryTicks,
					SPAWNER_LIMIT_RETRY_TICKS
				)
			)
		);
		this.spawnRadiusMin = Spawner.positive(
			options.spawnRadiusMin,
			SPAWNER_RADIUS_MIN
		);
		this.spawnRadiusMax = Math.max(
			this.spawnRadiusMin,
			Spawner.positive(options.spawnRadiusMax, SPAWNER_RADIUS_MAX)
		);
		this.spawnAttempts = Math.max(
			1,
			Math.floor(
				Spawner.positive(options.spawnAttempts, SPAWNER_ATTEMPTS)
			)
		);
		this.canSpawn = options.canSpawn;
		this.world = options.world;
		this.getTarget = options.getTarget;
		this.spawnEnemy = options.spawnEnemy;
		this.getEntities = options.getEntities;
	}

	/** Включает или выключает спавнер извне (например, сигналом канала). */
	setActive(on: boolean): void {
		this.active = on;
	}

	/** Текущее состояние спавнера как потребителя сети. */
	getSignalState(): boolean {
		return this.active;
	}

	/** Применяет сигнал канала: true — включён, false — выключен. */
	applySignal(active: boolean): void {
		this.setActive(active);
	}

	/**
	 * Тикает спавнер: активен, условие выполнено, игрок в радиусе — и с
	 * паузой выпускает врага, пока лимит живых не достигнут.
	 */
	update(): void {
		this.frame++;
		if (!this.isReady()) {
			this.cooldown = 0;
			return;
		}
		const target = this.getTarget();
		if (target.isDead()) return;
		if (
			Math.hypot(target.x - this.x, target.y - this.y) >
			this.activationRadius
		) {
			return;
		}
		if (this.cooldown > 0) {
			this.cooldown--;
			return;
		}
		if (this.aliveCount() >= this.maxAlive) {
			this.cooldown = this.limitRetryTicks;
			return;
		}
		if (this.trySpawnNear()) this.cooldown = this.intervalTicks;
	}

	/** Включён ли спавнер и разрешает ли условие спавн сейчас. */
	private isReady(): boolean {
		if (!this.active) return false;
		return this.canSpawn ? this.canSpawn() : true;
	}

	/** Сколько живых врагов рядом со спавнером. */
	private aliveCount(): number {
		let count = 0;
		for (const entity of this.getEntities()) {
			if (entity.isDead()) continue;
			if (entity.team !== 'enemy') continue;
			if (
				Math.hypot(entity.x - this.x, entity.y - this.y) <=
				this.countRadius
			) {
				count++;
			}
		}
		return count;
	}

	/** Пытается поставить одного врага на проходимую точку вокруг. */
	private trySpawnNear(): boolean {
		for (let attempt = 0; attempt < this.spawnAttempts; attempt++) {
			const angle = Math.random() * Math.PI * 2;
			const distance =
				this.spawnRadiusMin +
				Math.random() * (this.spawnRadiusMax - this.spawnRadiusMin);
			const x = this.x + Math.cos(angle) * distance;
			const y = this.y + Math.sin(angle) * distance;
			if (!this.world.isPassable(x, y)) continue;
			if (this.spawnEnemy(x, y)) return true;
		}
		return false;
	}

	/** Нормализует список каналов: строки без дублей и пустых значений. */
	private static normalizeChannels(
		channels: readonly string[] | undefined
	): string[] {
		if (!Array.isArray(channels)) return [];
		const result: string[] = [];
		for (const channel of channels) {
			if (typeof channel !== 'string' || channel.length === 0) continue;
			if (!result.includes(channel)) result.push(channel);
		}
		return result;
	}

	/** Нормализует положительное конечное число. */
	private static positive(value: number | undefined, fallback: number): number {
		if (value === undefined || !Number.isFinite(value) || value <= 0) {
			return fallback;
		}
		return value;
	}

	/** Отрисовка: люк спавнера с пульсирующим индикатором готовности. */
	render(ctx: CanvasRenderingContext2D): void {
		ctx.fillStyle = '#374151';
		ctx.fillRect(this.x - 8, this.y - 8, 16, 16);
		ctx.strokeStyle = '#111827';
		ctx.lineWidth = 2;
		ctx.strokeRect(this.x - 8, this.y - 8, 16, 16);

		const pulse = 2 + Math.abs(Math.sin(this.frame * 0.08)) * 3;
		ctx.fillStyle = this.isReady()
			? '#ef4444'
			: this.active
				? '#6b7280'
				: '#4b5563';
		ctx.beginPath();
		ctx.arc(this.x, this.y, pulse, 0, Math.PI * 2);
		ctx.fill();

		// Решётка люка: две перекладины.
		ctx.strokeStyle = '#1f2937';
		ctx.lineWidth = 1;
		ctx.beginPath();
		ctx.moveTo(this.x - 6, this.y - 3);
		ctx.lineTo(this.x + 6, this.y - 3);
		ctx.moveTo(this.x - 6, this.y + 3);
		ctx.lineTo(this.x + 6, this.y + 3);
		ctx.stroke();
	}
}
