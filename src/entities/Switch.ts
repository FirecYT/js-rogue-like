import Entity from './Entity';
import type { Interactable } from '../types/Interactable';
import type {
	MechanismSignalMode,
	MechanismSource,
} from '../types/Mechanism';
import type { WorldStateService } from '../services/WorldStateService';

/** Вид переключателя: рычаг или кнопка. */
export type SwitchKind = 'lever' | 'button';

/** Длительность импульса кнопки по умолчанию: 120 тиков (2 с). */
export const DEFAULT_IMPULSE_TICKS = 120;

/** Параметры переключателя. */
export interface SwitchOptions {
	/** Стабильный ключ состояния в сейве. */
	key: string;
	/** Канал сети механизмов. */
	channel?: string;
	/** Несколько каналов сразу; рычаг вещает уровень во все. */
	channels?: readonly string[];
	/** Подпись для HUD. */
	label?: string;
	/** Вид: рычаг (по умолчанию) или кнопка. */
	kind?: SwitchKind;
	/** Длительность импульса кнопки в тиках (по умолчанию 120). */
	impulseTicks?: number;
	/** Включён ли рычаг по умолчанию, если состояния ещё нет в сейве. */
	defaultOn?: boolean;
	/** Состояние мира для сохранения. */
	worldState?: WorldStateService;
}

/**
 * Интерактивный переключатель (рычаг или кнопка):
 * - рычаг держит постоянный уровень канала и сохраняет состояние;
 * - кнопка по E запускает импульс на `impulseTicks` тиков; повторное
 *   нажатие перезапускает таймер без сложения, состояние в сейв не пишется.
 */
export class Switch extends Entity implements Interactable, MechanismSource {
	public readonly persistent = true;
	/** Стабильный ключ состояния. */
	public readonly worldKey: string;
	/** Канал, к которому привязан переключатель. */
	public readonly channel: string | null;
	/** Каналы источника для сети механизмов. */
	public readonly channels: readonly string[];
	public readonly kind: SwitchKind;
	/** Режим источника: рычаг — уровень, кнопка — импульс. */
	public readonly signalMode: MechanismSignalMode;
	/** Длительность импульса кнопки в тиках. */
	public readonly impulseTicks: number;

	private onState: boolean;
	/** Оставшиеся тики импульса кнопки. */
	private pulseRemaining = 0;
	private readonly worldState?: WorldStateService;
	private readonly label?: string;

	/** Колбэк смены состояния (внешние эффекты, не сеть). */
	public onChange: ((on: boolean, actor: Entity | null, sw: Switch) => void) | null =
		null;

	/**
	 * @param x - Мировая координата X
	 * @param y - Мировая координата Y
	 * @param options - Параметры переключателя
	 */
	constructor(x: number, y: number, options: SwitchOptions) {
		super(x, y, 1);
		this.team = 'neutral';
		this.targetable = false;
		this.solid = false;
		this.width = 18;
		this.height = 18;
		this.worldKey = options.key;
		const channels = Switch.normalizeChannels(options.channels);
		if (options.channel && !channels.includes(options.channel)) {
			channels.unshift(options.channel);
		}
		this.channel = options.channel ?? channels[0] ?? null;
		this.channels = channels;
		this.kind = options.kind ?? 'lever';
		this.signalMode = this.kind === 'button' ? 'pulse' : 'level';
		this.impulseTicks = Switch.normalizeImpulseTicks(options.impulseTicks);
		this.label = options.label;
		this.worldState = options.worldState;
		// Кнопка не хранит состояние: импульс всегда стартует с нуля.
		this.onState =
			this.kind === 'button'
				? false
				: (options.worldState?.getSwitchState(options.key) ??
					options.defaultOn ??
					false);
	}

	/** Подсказка для HUD. */
	get interactLabel(): string {
		if (this.label) return this.label;
		return this.kind === 'button' ? 'Нажать кнопку' : 'Переключить рычаг';
	}

	/** Включён ли переключатель (для кнопки — идёт ли импульс). */
	isOn(): boolean {
		return this.isSignalActive();
	}

	/** Активен ли источник сигнала: уровень рычага или идущий импульс. */
	isSignalActive(): boolean {
		if (this.kind === 'button') return this.pulseRemaining > 0;
		return this.onState;
	}

	/**
	 * Меняет состояние переключателя.
	 * Для рычага — переключает уровень и сохраняет его.
	 * Для кнопки `on = true` запускает/перезапускает импульс, `false` — гасит.
	 * @param on - Новое состояние
	 * @param actor - Кто переключил
	 * @returns true, если состояние изменилось
	 */
	setOn(on: boolean, actor: Entity | null = null): boolean {
		if (this.kind === 'button') {
			const wasActive = this.pulseRemaining > 0;
			this.pulseRemaining = on ? this.impulseTicks : 0;
			const changed = wasActive !== on;
			if (changed) this.onChange?.(on, actor, this);
			return changed;
		}
		if (on === this.onState) return false;
		this.onState = on;
		this.worldState?.setSwitchState(this.worldKey, on);
		this.onChange?.(on, actor, this);
		return true;
	}

	/**
	 * Взаимодействие клавишей E: рычаг переключает уровень, кнопка запускает
	 * импульс с перезапуском таймера.
	 * @param actor - Управляемая сущность
	 */
	interact(actor: Entity): void {
		if (this.kind === 'button') {
			this.setOn(true, actor);
			return;
		}
		this.setOn(!this.onState, actor);
	}

	/** Тикает импульс кнопки (движение мира); рычаг ничего не делает. */
	update(): void {
		if (this.kind !== 'button' || this.pulseRemaining <= 0) return;
		this.pulseRemaining--;
		if (this.pulseRemaining === 0) {
			this.onChange?.(false, null, this);
		}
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

	/** Нормализует длительность импульса: конечное положительное целое. */
	private static normalizeImpulseTicks(value?: number): number {
		if (value === undefined || !Number.isFinite(value) || value < 1) {
			return DEFAULT_IMPULSE_TICKS;
		}
		return Math.floor(value);
	}

	/**
	 * Отрисовка: рычаг с наклоном или кнопка с подсветкой.
	 * @param ctx - Контекст канваса
	 */
	render(ctx: CanvasRenderingContext2D): void {
		ctx.fillStyle = '#1f2937';
		ctx.fillRect(this.x - 10, this.y - 10, 20, 20);
		ctx.strokeStyle = '#64748b';
		ctx.lineWidth = 1;
		ctx.strokeRect(this.x - 10, this.y - 10, 20, 20);

		const active = this.isSignalActive();
		if (this.kind === 'button') {
			ctx.beginPath();
			ctx.arc(this.x, this.y, 6, 0, Math.PI * 2);
			ctx.fillStyle = active ? '#22c55e' : '#7f1d1d';
			ctx.fill();
			ctx.strokeStyle = '#0f172a';
			ctx.stroke();
			return;
		}

		// Рычаг: рукоятка наклонена в зависимости от состояния.
		ctx.strokeStyle = '#cbd5e1';
		ctx.lineWidth = 3;
		ctx.beginPath();
		ctx.moveTo(this.x, this.y + 4);
		ctx.lineTo(this.x + (active ? 6 : -6), this.y - 8);
		ctx.stroke();
		ctx.beginPath();
		ctx.arc(this.x + (active ? 6 : -6), this.y - 8, 3, 0, Math.PI * 2);
		ctx.fillStyle = active ? '#22c55e' : '#ef4444';
		ctx.fill();
	}
}
