import Entity from './Entity';
import type { HasPosition } from '../types/EntityTraits';
import type { Interactable } from '../types/Interactable';

/**
 * Источник в центре Пустоты: место, откуда пришли Смотрители и куда
 * сходятся фрагменты памяти. Пока фрагментов мало, он молчит; когда
 * собраны все — открывается и завершает забег.
 *
 * Состояние читается через колбэк, чтобы сущность не дублировала данные
 * мира и переживала загрузку сейва без дополнительных полей.
 */
export class Source extends Entity implements HasPosition, Interactable {
	public readonly persistent: boolean = true;

	/** Колбэк взаимодействия (ставит `RegionFeatureSystem`). */
	public onOpen: ((source: Source, actor: Entity) => void) | null = null;

	/**
	 * @param x - Мировая координата X
	 * @param y - Мировая координата Y
	 * @param isReady - Готов ли Источник открыться (цель забега выполнена)
	 * @param readyLabel - Подпись взаимодействия, когда Источник готов
	 * @param waitingLabel - Подпись взаимодействия, пока он молчит
	 */
	constructor(
		x: number,
		y: number,
		private readonly isReady: () => boolean,
		private readonly readyLabel = 'Открыть Источник',
		private readonly waitingLabel = 'Источник молчит'
	) {
		super(x, y, 1);
		this.team = 'neutral';
		this.targetable = false;
		this.solid = true;
		this.width = 28;
		this.height = 40;
	}

	/** Подсказка взаимодействия зависит от готовности Источника. */
	get interactLabel(): string {
		return this.isReady() ? this.readyLabel : this.waitingLabel;
	}

	/**
	 * Пробует открыть Источник через колбэк системы фич.
	 * @param actor - Сущность, коснувшаяся Источника
	 */
	interact(actor: Entity): void {
		this.onOpen?.(this, actor);
	}

	/**
	 * Отрисовка: чёрный монолит с бледной трещиной. Готовая трещина светится.
	 * @param ctx - Контекст канваса
	 */
	render(ctx: CanvasRenderingContext2D): void {
		const ready = this.isReady();

		ctx.fillStyle = '#050507';
		ctx.fillRect(this.x - 12, this.y - 34, 24, 44);
		ctx.strokeStyle = ready ? '#e2e8f0' : '#1f2937';
		ctx.lineWidth = 1;
		ctx.strokeRect(this.x - 12, this.y - 34, 24, 44);

		// Трещина: единственное, что в монолите вообще есть.
		ctx.strokeStyle = ready ? '#f8fafc' : '#374151';
		ctx.lineWidth = ready ? 3 : 2;
		ctx.beginPath();
		ctx.moveTo(this.x, this.y - 30);
		ctx.lineTo(this.x - 4, this.y - 18);
		ctx.lineTo(this.x + 3, this.y - 8);
		ctx.lineTo(this.x - 2, this.y + 4);
		ctx.stroke();

		if (ready) {
			ctx.fillStyle = 'rgba(226, 232, 240, 0.12)';
			ctx.beginPath();
			ctx.arc(this.x, this.y - 14, 22, 0, Math.PI * 2);
			ctx.fill();
		}
	}
}
