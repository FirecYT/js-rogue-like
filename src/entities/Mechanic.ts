import Entity from './Entity';
import type { HasPosition } from '../types/EntityTraits';
import type { Interactable } from '../types/Interactable';

/**
 * Городской ремонтник: чинит тела за лом. Ремонт идёт по счётчику
 * недостающего HP; за отдельную плату он же наваривает на корпус
 * дополнительный слой брони (прирост максимального HP).
 *
 * Окно открывает `RegionFeatureSystem`, сама сущность только передаёт
 * управляемое тело колбэку.
 */
export class Mechanic extends Entity implements HasPosition, Interactable {
	public readonly interactLabel = 'Ремонт тела';
	public readonly persistent: boolean = true;

	/** Колбэк открытия окна ремонта (ставит `RegionFeatureSystem`). */
	public onOpen: ((mechanic: Mechanic, actor: Entity) => void) | null = null;

	/**
	 * @param x - Мировая координата X
	 * @param y - Мировая координата Y
	 */
	constructor(x: number, y: number) {
		super(x, y, 1);
		this.team = 'neutral';
		this.targetable = false;
		this.solid = true;
		this.width = 16;
		this.height = 16;
	}

	/**
	 * Открывает окно ремонта через колбэк системы фич.
	 * @param actor - Сущность, обратившаяся за ремонтом
	 */
	interact(actor: Entity): void {
		this.onOpen?.(this, actor);
	}

	/**
	 * Отрисовка: тёмный фартук и оранжевый ключ на плече.
	 * @param ctx - Контекст канваса
	 */
	render(ctx: CanvasRenderingContext2D): void {
		ctx.fillStyle = '#334155';
		ctx.fillRect(this.x - 7, this.y - 9, 14, 18);
		ctx.strokeStyle = '#94a3b8';
		ctx.lineWidth = 1;
		ctx.strokeRect(this.x - 7, this.y - 9, 14, 18);

		// Голова.
		ctx.fillStyle = '#cbd5e1';
		ctx.beginPath();
		ctx.arc(this.x, this.y - 10, 4, 0, Math.PI * 2);
		ctx.fill();

		// Ключ.
		ctx.strokeStyle = '#f59e0b';
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.moveTo(this.x - 6, this.y + 3);
		ctx.lineTo(this.x + 6, this.y - 4);
		ctx.stroke();
		ctx.fillStyle = '#fbbf24';
		ctx.fillRect(this.x - 8, this.y + 2, 5, 4);
	}
}
