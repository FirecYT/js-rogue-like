import { Container } from '../Container';
import MouseInput from '../../components/MouseInput';

/**
 * Контейнер с прокруткой.
 * Имеет фиксированные размеры (viewport) и обрезает всё, что выходит за их пределы.
 * Прокрутка осуществляется колесом мыши при наведении на область контейнера.
 */
export class ScrollContainer extends Container {
	/** Текущее смещение прокрутки по вертикали */
	public scrollY = 0;

	/** Скорость прокрутки (пикселей за один тик колеса) */
	public scrollSpeed = 30;

	/**
	 * @param width Ширина видимой области
	 * @param height Высота видимой области
	 */
	constructor(width: number, height: number) {
		super();
		this.width = width;
		this.height = height;
	}

	/**
	 * Позиционируем контент со смещением прокрутки.
	 * Размеры самого ScrollContainer фиксированы и не пересчитываются от детей.
	 */
	protected recalculateLayout(): void {
		for (const child of this.children) {
			child.x = 0;
			child.y = -this.scrollY;
		}
	}

	update(mouse: MouseInput, globalX: number, globalY: number): void {
		const isHovered =
			mouse.x >= globalX &&
			mouse.x <= globalX + this.width &&
			mouse.y >= globalY &&
			mouse.y <= globalY + this.height;

		if (isHovered && mouse.wheelDelta !== 0) {
			const contentHeight = this.children.reduce(
				(max, c) => Math.max(max, c.height),
				0
			);
			const maxScroll = Math.max(0, contentHeight - this.height);
			this.scrollY += mouse.wheelDelta * this.scrollSpeed;
			this.scrollY = Math.max(0, Math.min(this.scrollY, maxScroll));
		}

		super.update(mouse, globalX, globalY);
	}

	render(ctx: CanvasRenderingContext2D, offsetX = 0, offsetY = 0): void {
		const absX = offsetX + this.x;
		const absY = offsetY + this.y;

		ctx.save();
		ctx.beginPath();
		ctx.rect(absX, absY, this.width, this.height);
		ctx.clip();

		for (const child of this.children) {
			child.render(ctx, absX, absY);
		}

		this.renderScrollbar(ctx, absX, absY);
		ctx.restore();
	}

	private renderScrollbar(
		ctx: CanvasRenderingContext2D,
		absX: number,
		absY: number
	): void {
		const contentHeight = this.children.reduce(
			(max, c) => Math.max(max, c.height),
			0
		);
		if (contentHeight <= this.height) return;

		const trackWidth = 4;
		const trackX = absX + this.width - trackWidth - 2;
		const trackY = absY;
		const trackHeight = this.height;

		ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
		ctx.fillRect(trackX, trackY, trackWidth, trackHeight);

		const maxScroll = contentHeight - this.height;
		const thumbHeight = Math.max(
			20,
			(this.height / contentHeight) * trackHeight
		);
		const thumbY =
			trackY + (this.scrollY / maxScroll) * (trackHeight - thumbHeight);

		ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
		ctx.fillRect(trackX, thumbY, trackWidth, thumbHeight);
	}
}