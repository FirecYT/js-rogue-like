import Entity from './Entity';
import type { HasPosition } from '../types/EntityTraits';
import type { Interactable } from '../types/Interactable';

/**
 * Городской брокер: нейтральный NPC у терминала в центре города. Не торгует
 * предметами — выдаёт контракт на вынос чёрного ящика из бункера и принимает
 * его обратно. Само окно открывает `RegionFeatureSystem`.
 */
export class ContractBroker extends Entity implements HasPosition, Interactable {
	public readonly interactLabel = 'Контракт: чёрный ящик';
	public readonly persistent: boolean = true;

	/** Колбэк открытия окна контракта (ставит `RegionFeatureSystem`). */
	public onOpen: ((broker: ContractBroker, actor: Entity) => void) | null = null;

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
	 * Открывает окно контракта через колбэк системы фич.
	 * @param actor - Сущность, начавшая разговор
	 */
	interact(actor: Entity): void {
		this.onOpen?.(this, actor);
	}

	/**
	 * Отрисовка: тёмный корпус с тёплым экраном терминала.
	 * @param ctx - Контекст канваса
	 */
	render(ctx: CanvasRenderingContext2D): void {
		ctx.fillStyle = '#1f2937';
		ctx.fillRect(this.x - 9, this.y - 10, 18, 20);
		ctx.strokeStyle = '#475569';
		ctx.lineWidth = 1;
		ctx.strokeRect(this.x - 9, this.y - 10, 18, 20);

		ctx.fillStyle = '#f59e0b';
		ctx.fillRect(this.x - 5, this.y - 6, 10, 6);
		ctx.fillStyle = '#fbbf24';
		ctx.fillRect(this.x - 3, this.y + 3, 6, 2);
	}
}
