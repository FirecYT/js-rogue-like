/** Координата за пределами интерфейса: экранные координаты неотрицательны. */
const OFFSCREEN_COORDINATE = -1;

/**
 * Состояние мыши относительно канваса: координаты, нажатие и прокрутка колеса.
 * Единая точка сбора всех событий мыши (SRP).
 */
export default class MouseInput {
	/** Координата X относительно канваса */
	public x = 0;
	/** Координата Y относительно канваса */
	public y = 0;
	/** Смещение X от центра канваса */
	public cx = 0;
	/** Смещение Y от центра канваса */
	public cy = 0;
	/** Нажата ли левая кнопка мыши */
	public pressed = false;
	/**
	 * Дельта прокрутки колеса за последний кадр.
	 * Положительное значение — прокрутка вниз (от себя), отрицательное — вверх (к себе).
	 * Сбрасывается в 0 при вызове update().
	 */
	public wheelDelta = 0;

	/**
	 * Подписывается на события мыши канваса: движение, клики, прокрутка.
	 * Без канваса создаёт «отсоединённое» состояние без слушателей.
	 * @param canvas - Элемент canvas
	 */
	constructor(canvas?: HTMLCanvasElement) {
		if (!canvas) return;
		canvas.addEventListener('mousemove', (e) => {
			this.x = e.offsetX;
			this.y = e.offsetY;
			this.cx = e.offsetX - canvas.width / 2;
			this.cy = e.offsetY - canvas.height / 2;
		});
		canvas.addEventListener('mousedown', () => (this.pressed = true));
		canvas.addEventListener('mouseup', () => (this.pressed = false));
		canvas.addEventListener(
			'wheel',
			(e) => {
				this.wheelDelta += Math.sign(e.deltaY);
				e.preventDefault();
			},
			{ passive: false }
		);
	}

	/**
	 * Мышь вне интерактивной области: перекрытые окна и контент вне вьюпорта
	 * не должны ловить наведение и клики.
	 * @param pressed - Считать кнопку зажатой, чтобы отпускание не дало клик
	 */
	static detached(pressed = false): MouseInput {
		const mouse = new MouseInput();
		mouse.x = OFFSCREEN_COORDINATE;
		mouse.y = OFFSCREEN_COORDINATE;
		mouse.cx = OFFSCREEN_COORDINATE;
		mouse.cy = OFFSCREEN_COORDINATE;
		mouse.pressed = pressed;
		return mouse;
	}

	/**
	 * Сбрасывает wheelDelta в 0 (вызывать раз в кадр после обработки).
	 */
	update(): void {
		this.wheelDelta = 0;
	}
}
