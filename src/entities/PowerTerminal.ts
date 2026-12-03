import Entity from './Entity';
import type { BunkerPowerService } from '../services/BunkerPowerService';
import type { Interactable } from '../types/Interactable';

/**
 * Терминал питания бункера: выключает охрану и поднимает тревогу.
 * Постоянная структура (не удаляется очисткой), стоит в центре бункера.
 */
export class PowerTerminal extends Entity implements Interactable {
	public readonly persistent = true;
	private frame = 0;

	/**
	 * @param x - Мировая координата X
	 * @param y - Мировая координата Y
	 * @param power - Состояние питания бункера
	 */
	constructor(
		x: number,
		y: number,
		private readonly power: BunkerPowerService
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
		return this.power.powered
			? 'Отключить питание бункера'
			: 'Питание уже отключено';
	}

	/**
	 * Отключает питание (один раз).
	 * @param _actor - Взаимодействующая сущность
	 */
	interact(_actor: Entity): void {
		this.power.cutPower();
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
		ctx.fillStyle = this.power.powered
			? blink
				? '#4ade80'
				: '#166534'
			: '#ef4444';
		ctx.beginPath();
		ctx.arc(this.x, this.y + 4, 2.5, 0, Math.PI * 2);
		ctx.fill();
	}
}
