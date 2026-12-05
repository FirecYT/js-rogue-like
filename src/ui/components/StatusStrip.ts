import { Component } from '../Component';
import MouseInput from '../../components/MouseInput';
import {
	STATUS_DEFINITIONS,
	statusTooltip,
	type StatusId,
	type StatusInstance,
} from '../../combat/Status';

/** Снимок статуса для отрисовки и подсказки. */
interface StatusBadge {
	id: StatusId;
	stacks: number;
	remaining: number;
}

/**
 * Ряд иконок активных статусов со стаками.
 * Наведение раскрывает подсказку: что это, что даёт и сколько осталось.
 * Используется и в HUD, и в окне инвентаря.
 */
export class StatusStrip extends Component {
	/** Сторона квадратной иконки. */
	public size = 18;
	/** Промежуток между иконками. */
	public gap = 4;

	private badges: StatusBadge[] = [];
	private hoveredIndex = -1;

	/**
	 * Обновляет набор статусов.
	 * @param statuses - Карта статусов сущности
	 */
	setStatuses(statuses: ReadonlyMap<StatusId, StatusInstance>): void {
		this.badges = [...statuses].map(([id, instance]) => ({
			id,
			stacks: instance.stacks,
			remaining: instance.remaining,
		}));
		this.width = this.badges.length
			? this.badges.length * this.size + (this.badges.length - 1) * this.gap
			: 0;
		this.height = this.badges.length ? this.size : 0;
		if (this.hoveredIndex >= this.badges.length) {
			this.hoveredIndex = -1;
		}
	}

	/**
	 * Определяет иконку под курсором.
	 * @param mouse - Состояние мыши
	 * @param globalX - Экранный X компонента
	 * @param globalY - Экранный Y компонента
	 */
	update(mouse: MouseInput, globalX: number, globalY: number): void {
		this.hoveredIndex = -1;
		const inside =
			this.badges.length > 0 &&
			mouse.x >= globalX &&
			mouse.x <= globalX + this.width &&
			mouse.y >= globalY &&
			mouse.y <= globalY + this.height;
		this.setHovered(inside);

		if (inside) {
			const step = this.size + this.gap;
			const index = Math.floor((mouse.x - globalX) / step);
			if (index >= 0 && index < this.badges.length) {
				this.hoveredIndex = index;
			}
		}
	}

	/**
	 * Рисует иконки: цвет статуса, стаки и рамку наведения.
	 * @param ctx - Контекст канваса
	 * @param offsetX - Смещение по X от родителя
	 * @param offsetY - Смещение по Y от родителя
	 */
	render(ctx: CanvasRenderingContext2D, offsetX = 0, offsetY = 0): void {
		const x = offsetX + this.x;
		const y = offsetY + this.y;

		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		for (let i = 0; i < this.badges.length; i++) {
			const badge = this.badges[i];
			const definition = STATUS_DEFINITIONS[badge.id];
			const badgeX = x + i * (this.size + this.gap);

			ctx.globalAlpha = 0.88;
			ctx.fillStyle = definition.color;
			ctx.fillRect(badgeX, y, this.size, this.size);
			ctx.globalAlpha = 1;

			ctx.strokeStyle = i === this.hoveredIndex ? '#fff' : '#111827';
			ctx.lineWidth = i === this.hoveredIndex ? 2 : 1;
			ctx.strokeRect(
				badgeX + 0.5,
				y + 0.5,
				this.size - 1,
				this.size - 1
			);

			ctx.fillStyle = '#111827';
			ctx.font = 'bold 10px Arial';
			ctx.fillText(
				`${badge.stacks}`,
				badgeX + this.size / 2,
				y + this.size / 2 + 0.5
			);
		}
		ctx.textAlign = 'left';
		ctx.textBaseline = 'top';
	}

	/**
	 * Подсказка по иконке под курсором.
	 * @returns Текст и экранная точка привязки или null
	 */
	getTooltip(): { text: string; x: number; y: number } | null {
		const badge = this.badges[this.hoveredIndex];
		if (!badge) return null;
		const position = this.getGlobalPosition();
		return {
			text: statusTooltip(badge.id, badge.stacks, badge.remaining),
			x: position.x + this.size / 2,
			y: position.y + this.size,
		};
	}

	/** Id статуса под курсором (для тестов). */
	get hoveredStatusId(): StatusId | null {
		return this.badges[this.hoveredIndex]?.id ?? null;
	}
}
