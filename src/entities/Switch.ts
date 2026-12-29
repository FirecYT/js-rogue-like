import Entity from './Entity';
import type { Interactable } from '../types/Interactable';
import type { WorldStateService } from '../services/WorldStateService';

/** Вид переключателя: рычаг или кнопка. */
export type SwitchKind = 'lever' | 'button';

/** Параметры переключателя. */
export interface SwitchOptions {
	/** Стабильный ключ состояния в сейве. */
	key: string;
	/** Канал, к которому привязаны двери/события. */
	channel?: string;
	/** Подпись для HUD. */
	label?: string;
	/** Вид: рычаг (по умолчанию) или кнопка. */
	kind?: SwitchKind;
	/** Включён ли по умолчанию, если состояния ещё нет в сейве. */
	defaultOn?: boolean;
	/** Состояние мира для сохранения. */
	worldState?: WorldStateService;
}

/**
 * Интерактивный переключатель (рычаг или кнопка): по E меняет состояние
 * канала, сохраняет его в сейве и сообщает подписчику.
 */
export class Switch extends Entity implements Interactable {
	public readonly persistent = true;
	/** Стабильный ключ состояния. */
	public readonly worldKey: string;
	/** Канал, к которому привязан переключатель. */
	public readonly channel: string | null;
	public readonly kind: SwitchKind;

	private onState: boolean;
	private readonly worldState?: WorldStateService;
	private readonly label?: string;

	/** Колбэк смены состояния (привязка дверей/событий). */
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
		this.channel = options.channel ?? null;
		this.kind = options.kind ?? 'lever';
		this.label = options.label;
		this.worldState = options.worldState;
		this.onState = options.worldState?.getSwitchState(options.key) ?? options.defaultOn ?? false;
	}

	/** Подсказка для HUD. */
	get interactLabel(): string {
		if (this.label) return this.label;
		return this.kind === 'button' ? 'Нажать кнопку' : 'Переключить рычаг';
	}

	/** Включён ли переключатель. */
	isOn(): boolean {
		return this.onState;
	}

	/**
	 * Меняет состояние переключателя.
	 * @param on - Новое состояние
	 * @param actor - Кто переключил
	 * @returns true, если состояние изменилось
	 */
	setOn(on: boolean, actor: Entity | null = null): boolean {
		if (on === this.onState) return false;
		this.onState = on;
		this.worldState?.setSwitchState(this.worldKey, on);
		this.onChange?.(on, actor, this);
		return true;
	}

	/**
	 * Взаимодействие клавишей E: переключить состояние.
	 * @param actor - Управляемая сущность
	 */
	interact(actor: Entity): void {
		this.setOn(!this.onState, actor);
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

		if (this.kind === 'button') {
			ctx.beginPath();
			ctx.arc(this.x, this.y, 6, 0, Math.PI * 2);
			ctx.fillStyle = this.onState ? '#22c55e' : '#7f1d1d';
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
		ctx.lineTo(this.x + (this.onState ? 6 : -6), this.y - 8);
		ctx.stroke();
		ctx.beginPath();
		ctx.arc(this.x + (this.onState ? 6 : -6), this.y - 8, 3, 0, Math.PI * 2);
		ctx.fillStyle = this.onState ? '#22c55e' : '#ef4444';
		ctx.fill();
	}
}
