import Entity from './Entity';
import type { HasPosition } from '../types/EntityTraits';
import type { Interactable } from '../types/Interactable';

/**
 * Схрон глубины: спрессованный запас лома, оставленный теми, кто не
 * вернулся. Вскрывается по E и сразу зачисляет лом на счёт города.
 * Появляется только в опасных регионах, поэтому служит наградой за
 * глубину, а не ещё одним сундуком у дороги.
 */
export class ScrapCache extends Entity implements HasPosition, Interactable {
	public readonly persistent: boolean = true;

	/** Колбэк вскрытия (ставит `RegionFeatureSystem`). */
	public onLoot: ((cache: ScrapCache, actor: Entity) => void) | null = null;
	/** Стабильный ключ схрона в состоянии мира (для сейвов). */
	public worldKey: string | null = null;

	/**
	 * @param x - Мировая координата X
	 * @param y - Мировая координата Y
	 * @param amount - Сколько лома внутри
	 */
	constructor(
		x: number,
		y: number,
		public readonly amount: number
	) {
		super(x, y, 1);
		this.team = 'neutral';
		this.targetable = false;
		this.solid = false;
		this.width = 24;
		this.height = 18;
	}

	/** Подпись сразу показывает, стоит ли ради схрона отходить от маршрута. */
	get interactLabel(): string {
		return `Вскрыть схрон (+${this.amount} лома)`;
	}

	/**
	 * Вскрывает схрон через колбэк системы фич.
	 * @param actor - Сущность, вскрывшая схрон
	 */
	interact(actor: Entity): void {
		this.onLoot?.(this, actor);
	}

	/**
	 * Отрисовка: ржавый ящик с двумя стяжками и тусклой янтарной щелью.
	 * @param ctx - Контекст канваса
	 */
	render(ctx: CanvasRenderingContext2D): void {
		ctx.fillStyle = '#24170d';
		ctx.fillRect(this.x - 12, this.y - 9, 24, 18);
		ctx.strokeStyle = '#b45309';
		ctx.lineWidth = 1;
		ctx.strokeRect(this.x - 12, this.y - 9, 24, 18);

		// Стяжки: ящик явно собирали из того, что было.
		ctx.strokeStyle = '#5a3517';
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.moveTo(this.x - 5, this.y - 9);
		ctx.lineTo(this.x - 5, this.y + 9);
		ctx.moveTo(this.x + 5, this.y - 9);
		ctx.lineTo(this.x + 5, this.y + 9);
		ctx.stroke();

		ctx.fillStyle = 'rgba(245, 158, 11, 0.8)';
		ctx.fillRect(this.x - 2, this.y - 2, 4, 3);
		ctx.fillStyle = 'rgba(245, 158, 11, 0.12)';
		ctx.beginPath();
		ctx.arc(this.x, this.y, 16, 0, Math.PI * 2);
		ctx.fill();
	}
}
