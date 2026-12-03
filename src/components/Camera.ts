import Entity from '../entities/Entity';

/** Максимальный масштаб мира на экране. */
const MAX_ZOOM = 4;

/** Максимальное смещение тряски в пикселях. */
const MAX_SHAKE = 14;

/**
 * Камера: плавное следование за сущностью, масштаб (зум) и преобразования
 * координат экран<->мир. Единственный владелец view-трансформации:
 * и рендер, и прицеливание считаются через неё, поэтому курсор, прицел
 * и пули всегда согласованы.
 */
export class Camera {
	public x = 0;
	public y = 0;
	private targetX = 0;
	private targetY = 0;
	private followSpeed = 0.05;
	private zoomLevel = 1;
	/** Минимальный масштаб мира на экране (настройка конкретной камеры). */
	private minZoom = 0.2;

	/** Остаток силы тряски и её длительность в кадрах. */
	private shakePower = 0;
	private shakeFrames = 0;
	private shakeTotalFrames = 0;
	private shakeX = 0;
	private shakeY = 0;

	/**
	 * @param canvas - Канвас (размеры нужны для преобразований координат)
	 */
	constructor(private readonly canvas: HTMLCanvasElement) {}

	/** Текущий масштаб мира на экране (1 = 100%). */
	get zoom(): number {
		return this.zoomLevel;
	}

	/**
	 * Изменяет зум на целое число «шагов» колеса мыши (шаг = ×2).
	 * Положительное значение — отдаление, отрицательное — приближение.
	 * Значение ограничено диапазоном [MIN_ZOOM, MAX_ZOOM].
	 * @param steps - Число шагов (обычно wheelDelta)
	 */
	zoomBySteps(steps: number): void {
		this.zoomLevel = Math.min(
			MAX_ZOOM,
			Math.max(this.minZoom, this.zoomLevel * 2 ** -steps)
		);
	}

	/**
	 * Задаёт точку следования камеры напрямую (attract-камера меню).
	 * @param x - Мировая координата X
	 * @param y - Мировая координата Y
	 */
	setFollowPoint(x: number, y: number): void {
		this.targetX = x;
		this.targetY = y;
	}

	/**
	 * Задаёт минимальный зум (предел отдаления камеры) из настроек.
	 * @param zoom - Минимальное значение зума (0.05..1)
	 */
	setMinZoom(zoom: number): void {
		this.minZoom = Math.min(Math.max(zoom, 0.05), 1);
		this.zoomLevel = Math.max(this.zoomLevel, this.minZoom);
	}

	/**
	 * Устанавливает цель следования камеры (обычно управляемая сущность).
	 * @param entity - Сущность, за которой следует камера
	 */
	follow(entity: Entity): void {
		this.targetX = entity.x;
		this.targetY = entity.y;
	}

	/**
	 * Мгновенно центрирует камеру на сущности (без плавности).
	 * Используется при спавне/телепортации, чтобы не «догонять» цель через весь мир.
	 * @param entity - Сущность для центрирования
	 */
	snapTo(entity: Entity): void {
		this.targetX = entity.x;
		this.targetY = entity.y;
		this.x = entity.x;
		this.y = entity.y;
	}

	/**
	 * Запускает тряску камеры (взрывы, тяжёлые попадания).
	 * @param power - Сила 0..1 (масштабируется в пиксели)
	 * @param frames - Длительность в кадрах
	 */
	shake(power: number, frames = 12): void {
		const clamped = Math.max(0, Math.min(1, power));
		if (clamped <= 0) return;
		// Новая тряска не ослабляет текущую.
		this.shakePower = Math.max(this.shakePower, clamped);
		this.shakeFrames = Math.max(this.shakeFrames, frames);
		this.shakeTotalFrames = Math.max(this.shakeTotalFrames, frames);
	}

	/**
	 * Обновляет позицию камеры (плавное следование за целью).
	 */
	update(): void {
		this.x += (this.targetX - this.x) * this.followSpeed;
		this.y += (this.targetY - this.y) * this.followSpeed;
		this.updateShake();
	}

	/** Затухающая тряска: смещение каждый кадр случайное в пределах силы. */
	private updateShake(): void {
		if (this.shakeFrames <= 0) {
			this.shakePower = 0;
			this.shakeX = 0;
			this.shakeY = 0;
			return;
		}
		this.shakeFrames--;
		const falloff = this.shakeTotalFrames > 0
			? this.shakeFrames / this.shakeTotalFrames
			: 0;
		const amplitude = this.shakePower * falloff * MAX_SHAKE;
		this.shakeX = (Math.random() * 2 - 1) * amplitude;
		this.shakeY = (Math.random() * 2 - 1) * amplitude;
	}

	/**
	 * Возвращает смещение для отрисовки мира (чтобы позиция камеры оказалась в (0,0) после translate).
	 * @returns { offsetX, offsetY } — смещение для context.translate
	 */
	getOffset(): { offsetX: number; offsetY: number } {
		return {
			offsetX: -this.x + this.shakeX,
			offsetY: -this.y + this.shakeY,
		};
	}

	/**
	 * Преобразует экранные координаты курсора в мировые с учётом зума
	 * и текущей позиции камеры (в том числе пока камера «догоняет» цель).
	 * @param screenX - Координата X на канвасе
	 * @param screenY - Координата Y на канвасе
	 * @returns Мировые координаты точки под курсором
	 */
	screenToWorld(screenX: number, screenY: number): { x: number; y: number } {
		return {
			x: this.x + (screenX - this.canvas.width / 2) / this.zoomLevel,
			y: this.y + (screenY - this.canvas.height / 2) / this.zoomLevel,
		};
	}
}
