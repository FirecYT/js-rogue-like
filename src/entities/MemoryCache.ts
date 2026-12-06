import Entity from './Entity';
import type { HasPosition } from '../types/EntityTraits';
import type { Interactable } from '../types/Interactable';

/**
 * Обломок памяти: повреждённый модуль сознания, который иногда попадается
 * на пути. Вскрывается по E и предлагает выбрать одну из уцелевших
 * «программ с ценой». Это страховка темпа: игрок не должен оставаться без
 * осмысленного выбора слишком долго. Спавнит и открывает `ChoiceGateSystem`.
 */
export class MemoryCache extends Entity implements HasPosition, Interactable {
	public readonly interactLabel = 'Вскрыть обломок памяти';
	public readonly persistent: boolean = true;

	/** Колбэк вскрытия (ставит `ChoiceGateSystem`). */
	public onOpen: ((cache: MemoryCache, actor: Entity) => void) | null = null;

	/** Тик появления — для пульсации и срока жизни. */
	public spawnTick = 0;

	/**
	 * @param x - Мировая координата X
	 * @param y - Мировая координата Y
	 */
	constructor(x: number, y: number) {
		super(x, y, 1);
		this.team = 'neutral';
		this.targetable = false;
		this.solid = false;
		this.width = 22;
		this.height = 18;
	}

	/**
	 * Вскрывает обломок через колбэк системы темпа.
	 * @param actor - Сущность, вскрывшая обломок
	 */
	interact(actor: Entity): void {
		this.onOpen?.(this, actor);
	}

	/**
	 * Отрисовка: треснувший корпус с мерцающим маджентовым ядром.
	 * @param ctx - Контекст канваса
	 */
	render(ctx: CanvasRenderingContext2D): void {
		const pulse = Date.now() / 420;
		const glow = 0.45 + Math.sin(pulse) * 0.18;

		ctx.fillStyle = '#171225';
		ctx.fillRect(this.x - 11, this.y - 8, 22, 16);
		ctx.strokeStyle = '#3f3355';
		ctx.lineWidth = 1;
		ctx.strokeRect(this.x - 11, this.y - 8, 22, 16);

		ctx.strokeStyle = '#6d28d9';
		ctx.beginPath();
		ctx.moveTo(this.x - 8, this.y - 5);
		ctx.lineTo(this.x - 2, this.y);
		ctx.lineTo(this.x + 3, this.y - 4);
		ctx.lineTo(this.x + 8, this.y + 3);
		ctx.stroke();

		ctx.fillStyle = `rgba(232, 121, 249, ${glow})`;
		ctx.fillRect(this.x - 3, this.y + 1, 6, 3);
		ctx.fillStyle = `rgba(232, 121, 249, ${glow * 0.3})`;
		ctx.beginPath();
		ctx.arc(this.x, this.y, 16, 0, Math.PI * 2);
		ctx.fill();
	}
}
