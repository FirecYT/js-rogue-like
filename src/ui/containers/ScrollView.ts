import MouseInput from '../../components/MouseInput';
import { Container } from '../Container';

/** Минимальное смещение пальца, после которого это уже прокрутка, а не клик. */
const DRAG_THRESHOLD = 8;

/**
 * Прокручиваемая область: фиксированный вьюпорт, внутри — произвольный
 * контейнер с контентом. Колёсико мыши двигает контент, справа рисуется
 * ползунок, который можно тянуть. На тач-экране работает свайп по контенту.
 *
 * Компонент не вешает собственных DOM-слушателей: колесо приходит из общего
 * `MouseInput`, а событие считается обработанным, если курсор над вьюпортом
 * (тогда `wheelDelta` обнуляется и камера не зумится).
 */
export class ScrollView extends Container {
	/** Текущее смещение контента по вертикали (0 — верх). */
	public scrollY = 0;

	/** Сколько пикселей прокручивает одно деление колеса. */
	public scrollStep = 36;

	/** Ширина ползунка. */
	public scrollbarWidth = 6;

	/** Отступ ползунка от краёв вьюпорта. */
	public scrollbarMargin = 2;

	/** Минимальная высота ползунка, чтобы его было удобно тянуть. */
	public minThumbHeight = 24;

	/** Контент области. */
	public content: Container | null = null;

	private wasPressed = false;
	private draggingThumb = false;
	private dragOffset = 0;

	/** Свайп-прокрутка контентом (тач). */
	private dragScroll = false;
	private dragStartY = 0;
	private dragStartScroll = 0;
	/** Кадр отпускания после свайпа: клики по кнопкам не засчитываются. */
	private releaseAfterDrag = false;

	private inertMouse: MouseInput | null = null;
	private heldInertMouse: MouseInput | null = null;

	/**
	 * @param width Ширина вьюпорта
	 * @param height Высота вьюпорта
	 */
	constructor(width: number, height: number) {
		super();
		this.width = width;
		this.height = height;
	}

	/**
	 * Заменить содержимое области. Прокрутка сбрасывается в начало.
	 * @param content Контейнер с контентом
	 */
	setContent(content: Container): void {
		this.content = content;
		this.children = [content];
		content.parent = this;
		this.scrollY = 0;
	}

	/** Максимально допустимое смещение прокрутки. */
	get maxScroll(): number {
		if (!this.content) return 0;
		return Math.max(0, this.content.height - this.height);
	}

	/**
	 * Прокрутить на дельту с ограничением диапазона.
	 * @param delta Пиксели (положительно — вниз)
	 */
	scrollBy(delta: number): void {
		this.scrollTo(this.scrollY + delta);
	}

	/**
	 * Прокрутить к абсолютному смещению.
	 * @param value Новое смещение
	 */
	scrollTo(value: number): void {
		this.scrollY = Math.max(0, Math.min(value, this.maxScroll));
	}

	/**
	 * Обновление: колесо, перетаскивание ползунка и передача мыши контенту.
	 * Контент вне вьюпорта получает «мёртвую» мышь и не ловит наведение/клики.
	 */
	update(mouse: MouseInput, globalX: number, globalY: number): void {
		// Container.update передаёт компоненту его собственную абсолютную
		// позицию (уже с учётом this.x/this.y), поэтому здесь не прибавляем
		// смещение повторно.
		const absX = globalX;
		const absY = globalY;
		const inside =
			mouse.x >= absX &&
			mouse.x <= absX + this.width &&
			mouse.y >= absY &&
			mouse.y <= absY + this.height;

		// Смещение контента живёт здесь, а не в layout: контейнер можно
		// переиспользовать без знания о прокрутке.
		if (inside && mouse.wheelDelta !== 0) {
			this.scrollBy(mouse.wheelDelta * this.scrollStep);
			mouse.wheelDelta = 0;
		}

		this.updateScrollbar(mouse, absX, absY, inside);

		// Свайп по контенту (тач и зажатая мышь): после порога движение
		// считается прокруткой, и кнопки под пальцем не получают клик.
		if (inside && mouse.pressed && !this.draggingThumb) {
			if (!this.wasPressed) {
				this.dragStartY = mouse.y;
				this.dragStartScroll = this.scrollY;
				this.dragScroll = false;
				this.releaseAfterDrag = false;
			}
			if (
				this.dragScroll ||
				Math.abs(mouse.y - this.dragStartY) > DRAG_THRESHOLD
			) {
				this.dragScroll = true;
			}
		}
		if (this.dragScroll) {
			this.scrollTo(this.dragStartScroll - (mouse.y - this.dragStartY));
		}
		if (!mouse.pressed && this.dragScroll) {
			this.dragScroll = false;
			this.releaseAfterDrag = true;
		}

		if (this.content) {
			this.scrollY = Math.max(0, Math.min(this.scrollY, this.maxScroll));
			this.content.x = 0;
			this.content.y = -this.scrollY;
		}

		const overScrollbar =
			inside &&
			this.maxScroll > 0 &&
			mouse.x >=
				absX + this.width - this.scrollbarWidth - this.scrollbarMargin;
		const contentInert =
			!inside ||
			overScrollbar ||
			this.draggingThumb ||
			this.dragScroll ||
			this.releaseAfterDrag;
		const contentMouse = contentInert
			? this.getInertMouse(this.draggingThumb || this.dragScroll || this.releaseAfterDrag)
			: mouse;

		if (this.content) {
			this.content.update(contentMouse, absX, absY - this.scrollY);
			const clamped = Math.max(0, Math.min(this.scrollY, this.maxScroll));
			if (clamped !== this.scrollY) {
				this.scrollY = clamped;
				this.content.y = -this.scrollY;
			}
		}

		this.releaseAfterDrag = false;
		this.wasPressed = mouse.pressed;
	}

	/**
	 * Ползунок: перетаскивание и прыжок по клику на трек.
	 * @param mouse Входные данные мыши
	 * @param absX Абсолютный X вьюпорта
	 * @param absY Абсолютный Y вьюпорта
	 * @param inside Курсор внутри вьюпорта
	 */
	private updateScrollbar(
		mouse: MouseInput,
		absX: number,
		absY: number,
		inside: boolean
	): void {
		const thumb = this.thumbRect(absX, absY);
		if (!thumb) {
			this.draggingThumb = false;
			return;
		}

		const onThumb =
			mouse.x >= thumb.x &&
			mouse.x <= thumb.x + thumb.w &&
			mouse.y >= thumb.y &&
			mouse.y <= thumb.y + thumb.h;

		if (mouse.pressed && !this.wasPressed) {
			if (onThumb) {
				this.draggingThumb = true;
				this.dragOffset = mouse.y - thumb.y;
			} else if (inside && mouse.x >= thumb.x) {
				// Клик по треку — центрируем ползунок в этой точке.
				this.scrollTo(this.yToScroll(mouse.y - this.dragOffset, absY));
			}
		}

		if (!mouse.pressed) {
			this.draggingThumb = false;
		}

		if (this.draggingThumb && mouse.pressed) {
			const trackHeight = this.height - this.scrollbarMargin * 2;
			const thumbHeight = this.thumbHeight(trackHeight);
			const trackTop = absY + this.scrollbarMargin;
			const ratio =
				(mouse.y - trackTop - this.dragOffset) /
				Math.max(1, trackHeight - thumbHeight);
			this.scrollTo(ratio * this.maxScroll);
		}
	}

	/**
	 * Смещение по координате Y внутри трека.
	 * @param y Координата Y
	 * @param absY Абсолютный Y вьюпорта
	 */
	private yToScroll(y: number, absY: number): number {
		const trackHeight = this.height - this.scrollbarMargin * 2;
		const thumbHeight = this.thumbHeight(trackHeight);
		const ratio =
			(y - absY - this.scrollbarMargin - thumbHeight / 2) /
			Math.max(1, trackHeight - thumbHeight);
		return ratio * this.maxScroll;
	}

	/**
	 * Высота ползунка под текущий контент.
	 * @param trackHeight Высота трека
	 */
	private thumbHeight(trackHeight: number): number {
		const contentHeight = this.height + this.maxScroll;
		return Math.max(
			this.minThumbHeight,
			(this.height / Math.max(1, contentHeight)) * trackHeight
		);
	}

	/**
	 * Прямоугольник ползунка или null, если прокручивать нечего.
	 * @param absX Абсолютный X вьюпорта
	 * @param absY Абсолютный Y вьюпорта
	 */
	private thumbRect(
		absX: number,
		absY: number
	): { x: number; y: number; w: number; h: number } | null {
		if (this.maxScroll <= 0) return null;
		const trackHeight = this.height - this.scrollbarMargin * 2;
		const thumbHeight = this.thumbHeight(trackHeight);
		const trackTop = absY + this.scrollbarMargin;
		const y =
			trackTop + (this.scrollY / this.maxScroll) * (trackHeight - thumbHeight);
		return {
			x:
				absX +
				this.width -
				this.scrollbarWidth -
				this.scrollbarMargin,
			y,
			w: this.scrollbarWidth,
			h: thumbHeight,
		};
	}

	/**
	 * «Мёртвая» мышь: контент вне вьюпорта не должен ловить ввод.
	 * @param held - Считать кнопку зажатой (чтобы отпускание не дало клик)
	 */
	private getInertMouse(held = false): MouseInput {
		if (held) {
			if (!this.heldInertMouse) {
				this.heldInertMouse = {
					x: -9999,
					y: -9999,
					cx: -9999,
					cy: -9999,
					pressed: true,
					wheelDelta: 0,
				} as MouseInput;
			}
			return this.heldInertMouse;
		}
		if (!this.inertMouse) {
			this.inertMouse = {
				x: -9999,
				y: -9999,
				cx: -9999,
				cy: -9999,
				pressed: false,
				wheelDelta: 0,
			} as MouseInput;
		}
		return this.inertMouse;
	}

	/**
	 * Отрисовка: контент обрезается по вьюпорту, ползунок рисуется поверх.
	 */
	render(ctx: CanvasRenderingContext2D, offsetX = 0, offsetY = 0): void {
		const absX = offsetX + this.x;
		const absY = offsetY + this.y;

		ctx.save();
		ctx.beginPath();
		ctx.rect(absX, absY, this.width, this.height);
		ctx.clip();
		if (this.content) {
			this.content.y = -this.scrollY;
			this.content.render(ctx, absX, absY);
		}
		ctx.restore();

		this.renderScrollbar(ctx, absX, absY);
	}

	/**
	 * Отрисовка трека и ползунка (только если контент не влезает).
	 */
	private renderScrollbar(
		ctx: CanvasRenderingContext2D,
		absX: number,
		absY: number
	): void {
		if (this.maxScroll <= 0) return;
		const trackX =
			absX + this.width - this.scrollbarWidth - this.scrollbarMargin;
		const trackY = absY + this.scrollbarMargin;
		const trackHeight = this.height - this.scrollbarMargin * 2;

		ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
		ctx.fillRect(trackX, trackY, this.scrollbarWidth, trackHeight);

		const thumb = this.thumbRect(absX, absY);
		if (!thumb) return;
		ctx.fillStyle = this.draggingThumb
			? 'rgba(255, 255, 255, 0.55)'
			: 'rgba(255, 255, 255, 0.32)';
		ctx.fillRect(thumb.x, thumb.y, thumb.w, thumb.h);
	}
}
