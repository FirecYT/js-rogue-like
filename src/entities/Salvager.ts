import Entity from './Entity';
import type { HasPosition } from '../types/EntityTraits';
import type { Interactable } from '../types/Interactable';

/**
 * Городской скупщик лома: принимает ненужные вещи и платит ломом.
 * Это «банк добычи» без обязательного возврата — сдать награбленное
 * можно здесь или позже, по пути.
 *
 * Окно открывает `RegionFeatureSystem`.
 */
export class Salvager extends Entity implements HasPosition, Interactable {
	public readonly interactLabel = 'Сдать добычу';
	public readonly persistent: boolean = true;

	/** Колбэк открытия окна скупки (ставит `RegionFeatureSystem`). */
	public onOpen: ((salvager: Salvager, actor: Entity) => void) | null = null;

	/**
	 * @param x - Мировая координата X
	 * @param y - Мировая координата Y
	 */
	constructor(x: number, y: number) {
		super(x, y, 1);
		this.team = 'neutral';
		this.targetable = false;
		this.solid = true;
		this.width = 18;
		this.height = 18;
	}

	/**
	 * Открывает окно скупки через колбэк системы фич.
	 * @param actor - Сущность, сдающая добычу
	 */
	interact(actor: Entity): void {
		this.onOpen?.(this, actor);
	}

	/**
	 * Отрисовка: бурый плащ и весы из двух чаш.
	 * @param ctx - Контекст канваса
	 */
	render(ctx: CanvasRenderingContext2D): void {
		ctx.fillStyle = '#78350f';
		ctx.beginPath();
		ctx.moveTo(this.x, this.y - 11);
		ctx.lineTo(this.x + 9, this.y + 8);
		ctx.lineTo(this.x - 9, this.y + 8);
		ctx.closePath();
		ctx.fill();
		ctx.strokeStyle = '#b45309';
		ctx.lineWidth = 1;
		ctx.stroke();

		// Весы.
		ctx.strokeStyle = '#fbbf24';
		ctx.beginPath();
		ctx.moveTo(this.x - 7, this.y + 2);
		ctx.lineTo(this.x + 7, this.y + 2);
		ctx.moveTo(this.x, this.y + 2);
		ctx.lineTo(this.x, this.y + 8);
		ctx.stroke();
		ctx.fillStyle = '#fde047';
		ctx.fillRect(this.x - 9, this.y + 1, 4, 2);
		ctx.fillRect(this.x + 5, this.y + 1, 4, 2);
	}
}
