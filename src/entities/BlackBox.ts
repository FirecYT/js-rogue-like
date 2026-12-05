import Entity from './Entity';
import type { HasPosition } from '../types/EntityTraits';
import type { Interactable } from '../types/Interactable';

/**
 * Чёрный ящик Смотрителя: сюжетный объект в зале бункера. Появляется только
 * после взятия городского контракта. Не предмет инвентаря: взаимодействие
 * помечает ящик вынесенным, и его можно сдать брокеру.
 */
export class BlackBox extends Entity implements HasPosition, Interactable {
	public readonly interactLabel = 'Забрать чёрный ящик';
	public readonly persistent: boolean = true;

	/** Колбэк забора ящика (ставит `RegionFeatureSystem`). */
	public onTake: ((box: BlackBox, actor: Entity) => void) | null = null;

	/**
	 * @param x - Мировая координата X
	 * @param y - Мировая координата Y
	 */
	constructor(x: number, y: number) {
		super(x, y, 1);
		this.team = 'neutral';
		this.targetable = false;
		this.solid = false;
		this.width = 16;
		this.height = 16;
	}

	/**
	 * Забирает ящик через колбэк системы фич.
	 * @param actor - Сущность, забравшая ящик
	 */
	interact(actor: Entity): void {
		this.onTake?.(this, actor);
	}

	/**
	 * Отрисовка: тяжёлый контейнер с мигающим индикатором.
	 * @param ctx - Контекст канваса
	 */
	render(ctx: CanvasRenderingContext2D): void {
		ctx.fillStyle = '#111827';
		ctx.fillRect(this.x - 8, this.y - 8, 16, 16);
		ctx.strokeStyle = '#374151';
		ctx.lineWidth = 2;
		ctx.strokeRect(this.x - 8, this.y - 8, 16, 16);

		ctx.fillStyle = '#7f1d1d';
		ctx.fillRect(this.x - 2, this.y - 2, 4, 4);
		ctx.fillStyle = '#ef4444';
		ctx.fillRect(this.x - 1, this.y - 1, 2, 2);
	}
}
