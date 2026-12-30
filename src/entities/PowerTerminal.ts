import Entity from './Entity';
import type { Interactable } from '../types/Interactable';

/**
 * Терминал питания бункера: отключает питание и поднимает тревогу.
 * Управляет тем же каналом `bunker_power`, что и рубильник: просто гасит
 * его. Постоянная структура, стоит в центре бункера.
 */
export class PowerTerminal extends Entity implements Interactable {
	public readonly persistent = true;
	private frame = 0;

	/**
	 * @param x - Мировая координата X
	 * @param y - Мировая координата Y
	 * @param isPowered - Есть ли сейчас питание на канале
	 * @param cutPower - Погасить канал `bunker_power` и поднять тревогу
	 */
	constructor(
		x: number,
		y: number,
		private readonly isPowered: () => boolean,
		private readonly cutPower: (actor: Entity) => void
	) {
		super(x, y, 1);
		this.team = 'neutral';
		this.targetable = false;
		this.solid = false;
		this.width = 18;
		this.height = 18;
	}

	/** Подсказка зависит от состояния питания. */
	get interactLabel(): string {
		return this.isPowered()
			? 'Отключить питание бункера'
			: 'Питание уже отключено';
	}

	/**
	 * Отключает питание, если оно ещё есть.
	 * @param actor - Взаимодействующая сущность
	 */
	interact(actor: Entity): void {
		if (!this.isPowered()) return;
		this.cutPower(actor);
	}

	/** Анимация мигания индикатора. */
	update(): void {
		this.frame++;
	}

	/**
	 * Отрисовка консоли: корпус, экран и индикатор питания.
	 * @param ctx - Контекст канваса
	 */
	render(ctx: CanvasRenderingContext2D): void {
		ctx.fillStyle = '#374151';
		ctx.fillRect(this.x - 9, this.y - 9, 18, 18);
		ctx.fillStyle = '#111827';
		ctx.fillRect(this.x - 6, this.y - 6, 12, 7);
		const blink = Math.sin(this.frame * 0.12) > 0;
		ctx.fillStyle = this.isPowered()
			? blink
				? '#4ade80'
				: '#166534'
			: '#ef4444';
		ctx.beginPath();
		ctx.arc(this.x, this.y + 4, 2.5, 0, Math.PI * 2);
		ctx.fill();
	}
}
