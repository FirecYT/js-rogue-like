import MouseInput from './MouseInput';
import { InputAction } from '../input/InputAction';
import type { InputMapper } from '../input/InputMapper';

/** Круг в координатах канваса. */
interface Circle {
	centerX: number;
	centerY: number;
	radius: number;
}

/** Прямоугольник в координатах канваса. */
interface Rectangle {
	x: number;
	y: number;
	width: number;
	height: number;
}

/** Точка в координатах канваса. */
interface Point {
	x: number;
	y: number;
}

/** Состояние чипа для сенсорной панели выбора. */
export interface TouchChipSlot {
	/** Имя чипа для подписи в слоте. */
	name: string;
	/** Готов ли чип к использованию (не на перезарядке). */
	ready: boolean;
}

/** Флаги чипов в порядке слотов. */
const CHIP_ACTIONS: readonly InputAction[] = [
	InputAction.Chip1,
	InputAction.Chip2,
	InputAction.Chip3,
	InputAction.Chip4,
	InputAction.Chip5,
];

/** Куда привязан конкретный палец. */
type TouchTarget =
	| { kind: 'move' }
	| { kind: 'fire' }
	| { kind: 'dash' }
	| { kind: 'bag' }
	| { kind: 'interact' }
	| { kind: 'pickerTap' }
	| {
			kind: 'chip';
			/** Время касания: по нему открывается выбор слотов. */
			startedAt: number;
			/** Точка первого касания: по ней считается свайп. */
			origin: Point;
			/** Панель выбора уже открыта этим пальцем. */
			opened: boolean;
			/** Палец сдвинулся: удержание больше не открывает панель. */
			disarmed: boolean;
			/** Слот под пальцем (для выбора перетаскиванием). */
			hover: number | null;
	  };

/** Отклонение плавающего стика от точки касания. */
interface StickOffset {
	x: number;
	y: number;
	active: boolean;
}

/** Геометрия сенсорного слоя под текущий размер канваса. */
export interface TouchMetrics {
	/** Закреплённый правый пад: прицел и огонь. */
	firePad: Circle;
	/** Радиус кнобки пада. */
	padKnobRadius: number;
	/** Кнопка рывка над падом. */
	dashButton: Circle;
	/** Кнопка чипа слева от пада. */
	chipButton: Circle;
	/** Кнопка сумки под кнопкой чипа. */
	bagButton: Circle;
	/** Контекстная кнопка взаимодействия (E). */
	interactButton: Rectangle;
	/** Панель выбора чипа над дугой. */
	pickerPanel: Rectangle;
	/** Пять слотов внутри панели выбора. */
	pickerSlots: Rectangle[];
	/** Кнопка паузы сверху по центру. */
	pauseButton: Rectangle;
	/** Радиус плавающего стика движения. */
	stickRadius: number;
	/** Отступ слоя от края экрана. */
	edge: number;
	/** Зона, где касание рождает стик движения (левая половина). */
	moveZone: Rectangle;
	/** Высота канваса: стик не рождается за нижним краем. */
	canvasHeight: number;
	/** Высота снизу, занятая управлением. */
	inset: number;
}

export interface TouchControlsOptions {
	/** Канвас: на нём слушаем касания и поверх него рисуем. */
	canvas: HTMLCanvasElement;
	/** Маппер действий: сюда пишутся виртуальные нажатия. */
	input: InputMapper;
	/** Состояние мыши: сюда пишется прицел правого пада. */
	mouse: MouseInput;
	/** Идёт ли активный забег без открытых окон. */
	isGameplay: () => boolean;
	/** Подпись контекстного действия рядом (E) или null. */
	getInteractPrompt?: () => string | null;
	/** Пять слотов чипов для кнопки и панели выбора. */
	getChipSlots?: () => (TouchChipSlot | null)[];
}

/** Радиус пада огня — доля меньшей стороны канваса. */
const PAD_RADIUS_RATIO = 0.145;
const PAD_RADIUS_MIN = 44;
const PAD_RADIUS_MAX = 64;
/** Радиус кнобки пада относительно радиуса пада. */
const PAD_KNOB_RATIO = 0.3;
/** Ход кнобки пада относительно радиуса. */
const PAD_TRAVEL_RATIO = 0.62;
/** Насколько щедрее площадь касания пада его видимого круга. */
const PAD_HIT_RATIO = 1.35;
/** Радиус плавающего стика движения. */
const STICK_RADIUS_RATIO = 0.13;
const STICK_RADIUS_MIN = 44;
const STICK_RADIUS_MAX = 58;
/** Радиус кнобки стика относительно радиуса. */
const KNOB_RADIUS_RATIO = 0.42;
/** Ход кнобки стика относительно радиуса. */
const STICK_TRAVEL_RATIO = 0.55;
/** Мёртвая зона стика: доля от полного хода. */
const DEADZONE = 0.18;
/** Порог включения направления движения (доля от полного хода). */
const MOVE_THRESHOLD = 0.34;
/** Куда целить в экранных координатах: доля половины канваса. */
const AIM_REACH = 0.45;
/** Размер кнопки действия — доля меньшей стороны канваса. */
const BUTTON_SIZE_RATIO = 0.12;
const BUTTON_SIZE_MIN = 40;
const BUTTON_SIZE_MAX = 54;
/** Промежуток между кнопками относительно их размера. */
const BUTTON_GAP_RATIO = 0.16;
/** Отступ слоя от края экрана. */
const EDGE_RATIO = 0.035;
const EDGE_MIN = 10;
const EDGE_MAX = 24;
/** Размеры кнопки паузы. */
const PAUSE_WIDTH = 44;
const PAUSE_HEIGHT = 30;
/** Ширина контекстной кнопки E. */
const INTERACT_WIDTH = 176;
const INTERACT_HEIGHT = 46;
/** Панель выбора чипа. */
const PICKER_PADDING = 8;
const PICKER_HEADER = 26;
const PICKER_GAP_RATIO = 0.13;
/** Удержание кнопки чипа до открытия панели, мс. */
const CHIP_HOLD_MS = 330;
/** Сдвиг пальца, после которого удержание уже не открывает панель (свайп). */
const CHIP_HOLD_SLOP = 12;
/** Сколько панель выбора живёт после отпускания, мс. */
const PICKER_LINGER_MS = 4000;
/** Свайп по кнопке чипа: минимальное смещение и допуск по вертикали. */
const CHIP_SWIPE_MIN = 22;
const CHIP_SWIPE_AXIS = 34;

/** Ключ сохранения выбранного слота чипа. */
const CHIP_SLOT_STORAGE_KEY = 'rogue.touch.chipSlot';

const FILL_COLOR = 'rgba(15, 23, 42, 0.55)';
const ACTIVE_FILL_COLOR = 'rgba(30, 41, 59, 0.72)';
const RING_COLOR = 'rgba(148, 163, 184, 0.5)';
const ACTIVE_RING_COLOR = 'rgba(251, 191, 36, 0.9)';
const PRESSED_COLOR = 'rgba(251, 191, 36, 0.35)';
const TEXT_COLOR = '#e2e8f0';
const CHIP_ACCENT = 'rgba(147, 197, 253, 0.85)';
const CHIP_ACCENT_DIM = 'rgba(147, 197, 253, 0.42)';
const KNOB_FILL_COLOR = '#64748b';
const KNOB_RING_COLOR = '#e2e8f0';
const PANEL_FILL_COLOR = 'rgba(9, 14, 24, 0.92)';
const PANEL_RING_COLOR = 'rgba(148, 163, 184, 0.45)';

/** Ограничивает значение отрезком. */
function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(value, max));
}

/** Точка внутри прямоугольника. */
function pointInRect(point: Point, rect: Rectangle): boolean {
	return (
		point.x >= rect.x &&
		point.x <= rect.x + rect.width &&
		point.y >= rect.y &&
		point.y <= rect.y + rect.height
	);
}

/** Точка внутри круга. */
function pointInCircle(point: Point, circle: Circle): boolean {
	return (
		Math.hypot(point.x - circle.centerX, point.y - circle.centerY) <=
		circle.radius
	);
}

/** Рисует путь скруглённого прямоугольника (без заливки и обводки). */
function roundedRectPath(
	ctx: CanvasRenderingContext2D,
	rect: Rectangle,
	radius: number
): void {
	const { x, y, width, height } = rect;
	const r = Math.min(radius, width / 2, height / 2);
	ctx.beginPath();
	ctx.moveTo(x + r, y);
	ctx.lineTo(x + width - r, y);
	ctx.quadraticCurveTo(x + width, y, x + width, y + r);
	ctx.lineTo(x + width, y + height - r);
	ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
	ctx.lineTo(x + r, y + height);
	ctx.quadraticCurveTo(x, y + height, x, y + height - r);
	ctx.lineTo(x, y + r);
	ctx.quadraticCurveTo(x, y, x + r, y);
	ctx.closePath();
}

/** Обрезает текст по ширине, добавляя многоточие. */
function fitText(
	ctx: CanvasRenderingContext2D,
	text: string,
	maxWidth: number
): string {
	if (ctx.measureText(text).width <= maxWidth) return text;
	let shortened = text;
	while (
		shortened.length > 1 &&
		ctx.measureText(`${shortened}…`).width > maxWidth
	) {
		shortened = shortened.slice(0, -1);
	}
	return `${shortened}…`;
}

/**
 * Следующий занятый слот чипа по кругу.
 * @param slots - Пять слотов (null — пусто)
 * @param current - Текущий слот
 * @param step - Направление перебора (1 или -1)
 */
export function cycleChipSlot(
	slots: readonly (TouchChipSlot | null)[],
	current: number,
	step: number
): number {
	const filled: number[] = [];
	slots.forEach((slot, index) => {
		if (slot) filled.push(index);
	});
	if (filled.length === 0) return 0;
	const position = filled.indexOf(current);
	if (position === -1) return filled[0];
	const next = (position + step + filled.length) % filled.length;
	return filled[next];
}

/**
 * Первый занятый слот, если текущий пуст (чип выбросили или заменили).
 * @param slots - Пять слотов (null — пусто)
 * @param current - Текущий слот
 */
export function resolveChipSlot(
	slots: readonly (TouchChipSlot | null)[],
	current: number
): number {
	if (slots[current]) return current;
	const first = slots.findIndex((slot) => slot !== null);
	return first >= 0 ? first : 0;
}

/**
 * Считает геометрию сенсорного слоя из размера канваса.
 * Чистая функция: ни DOM, ни состояния — удобно проверять тестами.
 * @param width - Ширина канваса
 * @param height - Высота канваса
 * @param interactVisible - Показана ли контекстная кнопка E
 */
export function computeTouchMetrics(
	width: number,
	height: number,
	interactVisible = false
): TouchMetrics {
	const shortSide = Math.min(width, height);
	const edge = clamp(Math.round(shortSide * EDGE_RATIO), EDGE_MIN, EDGE_MAX);
	const stickRadius = clamp(
		Math.round(shortSide * STICK_RADIUS_RATIO),
		STICK_RADIUS_MIN,
		STICK_RADIUS_MAX
	);
	const padRadius = clamp(
		Math.round(shortSide * PAD_RADIUS_RATIO),
		PAD_RADIUS_MIN,
		PAD_RADIUS_MAX
	);
	const size = clamp(
		Math.round(shortSide * BUTTON_SIZE_RATIO),
		BUTTON_SIZE_MIN,
		BUTTON_SIZE_MAX
	);
	const gap = Math.max(6, Math.round(size * BUTTON_GAP_RATIO));
	const radius = size / 2;

	const firePad: Circle = {
		centerX: width - edge - padRadius,
		centerY: height - edge - padRadius,
		radius: padRadius,
	};
	const dashButton: Circle = {
		centerX: firePad.centerX,
		centerY: firePad.centerY - padRadius - gap - radius,
		radius,
	};
	const chipButton: Circle = {
		centerX: firePad.centerX - padRadius - gap - radius,
		centerY: firePad.centerY - radius - gap / 2,
		radius,
	};
	const bagButton: Circle = {
		centerX: chipButton.centerX,
		centerY: firePad.centerY + radius + gap / 2,
		radius,
	};

	const pauseButton: Rectangle = {
		x: Math.round(width / 2 - PAUSE_WIDTH / 2),
		y: edge,
		width: PAUSE_WIDTH,
		height: PAUSE_HEIGHT,
	};

	const interactButton: Rectangle = {
		x: Math.round(
			clamp(
				width / 2 - INTERACT_WIDTH / 2,
				edge,
				width - edge - INTERACT_WIDTH
			)
		),
		y: Math.round(dashButton.centerY - radius - gap - INTERACT_HEIGHT),
		width: INTERACT_WIDTH,
		height: INTERACT_HEIGHT,
	};

	const slotGap = Math.max(4, Math.round(size * PICKER_GAP_RATIO));
	const panelWidth = 5 * size + 4 * slotGap + 2 * PICKER_PADDING;
	const panelHeight = PICKER_HEADER + size + PICKER_PADDING;
	const panelX = Math.round(
		clamp(
			chipButton.centerX - panelWidth / 2,
			edge,
			width - edge - panelWidth
		)
	);
	const panelY = Math.round(
		Math.max(
			edge,
			dashButton.centerY - radius - gap - panelHeight
		)
	);
	const pickerPanel: Rectangle = {
		x: panelX,
		y: panelY,
		width: panelWidth,
		height: panelHeight,
	};
	const pickerSlots: Rectangle[] = [];
	for (let index = 0; index < 5; index++) {
		pickerSlots.push({
			x: panelX + PICKER_PADDING + index * (size + slotGap),
			y: panelY + PICKER_HEADER,
			width: size,
			height: size,
		});
	}

	const moveZoneTop = Math.round(height * 0.28);
	const moveZone: Rectangle = {
		x: 0,
		y: moveZoneTop,
		width: Math.round(width / 2),
		height: height - moveZoneTop,
	};

	const contentTop = interactVisible
		? interactButton.y
		: dashButton.centerY - radius;
	return {
		firePad,
		padKnobRadius: Math.round(padRadius * PAD_KNOB_RATIO),
		dashButton,
		chipButton,
		bagButton,
		interactButton,
		pickerPanel,
		pickerSlots,
		pauseButton,
		stickRadius,
		edge,
		moveZone,
		canvasHeight: height,
		inset: Math.max(0, height - contentTop),
	};
}

/**
 * Сенсорное управление: плавающий стик движения и пульт у правого пальца.
 *
 * Рисуется на игровом канвасе, без DOM-элементов. Левый стик появляется
 * ровно под пальцем в левой половине экрана и исчезает после отпускания.
 * Справа закреплён пад «огонь + прицел», над ним — рывок, слева — кнопка
 * чипа (тап — применить, удержание — выбор из пяти слотов, свайп — перебор)
 * и сумка, открывающая инвентарь. Взаимодействие (E) вылезает контекстно,
 * только когда рядом есть объект или предмет.
 *
 * Управление не меняет контроллеры: оно пишет в тот же InputMapper и
 * MouseInput, что и клавиатура с мышью.
 */
export class TouchControls {
	private readonly canvas: HTMLCanvasElement;
	private readonly input: InputMapper;
	private readonly mouse: MouseInput;
	private readonly isGameplay: () => boolean;
	private readonly getInteractPrompt: () => string | null;
	private readonly getChipSlots: () => (TouchChipSlot | null)[];
	private readonly abort = new AbortController();

	/** Слой разрешён (`?touch=0` выключает его полностью). */
	private readonly enabled: boolean;
	/** Слой включён принудительно через `?touch=1`. */
	private readonly forced: boolean;
	/** Было ли настоящее касание: до него слой на компьютере не показывается. */
	private seen: boolean;

	/** Слой виден и принимает ввод: касание + активный забег. */
	private active = false;

	private readonly pointers = new Map<number, TouchTarget>();
	/** Палец, который сейчас работает как мышь (меню и окна). */
	private uiPointerId: number | null = null;
	/** Палец, удерживающий пад огня. */
	private firePointerId: number | null = null;

	/** Плавающий стик: точка рождения и отклонение кнобки. */
	private readonly moveOrigin: Point = { x: 0, y: 0 };
	private readonly stickOffset: StickOffset = { x: 0, y: 0, active: false };

	/** Подпись контекстной кнопки E (null — кнопки нет). */
	private interactPrompt: string | null = null;
	/** Слоты чипов на текущий кадр. */
	private slots: (TouchChipSlot | null)[] = [null, null, null, null, null];
	/** Текущий слот чипа (что применит обычный тап). */
	private currentChip = 0;
	/** Открыта ли панель выбора чипа. */
	private pickerOpen = false;
	/** Когда панель закроется сама (0 — ждём отпускания). */
	private pickerCloseAt = 0;
	/** Слот, подсвеченный под пальцем. */
	private pickerHover: number | null = null;

	/** Открыть паузу (кнопка «II» сверху); задаётся из GameFactory. */
	private onPause: (() => void) | null = null;

	constructor(options: TouchControlsOptions) {
		this.canvas = options.canvas;
		this.input = options.input;
		this.mouse = options.mouse;
		this.isGameplay = options.isGameplay;
		this.getInteractPrompt = options.getInteractPrompt ?? (() => null);
		this.getChipSlots = options.getChipSlots ?? (() => this.slots);
		this.currentChip = this.readStoredChipSlot();

		const params = new URLSearchParams(window.location.search);
		this.forced = params.get('touch') === '1';
		this.enabled = params.get('touch') !== '0';
		this.seen = this.forced;

		if (!this.enabled) return;
		const signal = this.abort.signal;
		this.canvas.addEventListener('touchstart', this.onTouchStart, {
			signal,
			passive: false,
		});
		this.canvas.addEventListener('touchmove', this.onTouchMove, {
			signal,
			passive: false,
		});
		this.canvas.addEventListener('touchend', this.onTouchEnd, { signal });
		this.canvas.addEventListener('touchcancel', this.onTouchEnd, {
			signal,
		});
		window.addEventListener('blur', this.resetAll, { signal });
		window.addEventListener('orientationchange', this.resetAll, { signal });
		// Мышь или клавиатура возвращают обычный режим: слой прячется.
		window.addEventListener('pointerdown', this.onDesktopPointer, {
			signal,
		});
		window.addEventListener('keydown', this.leaveTouchMode, { signal });
	}

	/**
	 * Задаёт обработчик кнопки паузы.
	 * @param handler - Открывает окно паузы
	 */
	setOnPause(handler: () => void): void {
		this.onPause = handler;
	}

	/**
	 * Пересчитывает видимость слоя раз в тик. При смене режима
	 * (открылось окно, начался или кончился забег) сбрасывает нажатия.
	 */
	update(): void {
		const active = this.enabled && this.seen && this.isGameplay();
		if (active !== this.active) {
			this.active = active;
			this.resetAll();
		}
		if (!active) return;
		this.refreshState();
	}

	/** Подтягивает подписи, слоты чипов и таймеры панели выбора. */
	private refreshState(): void {
		const now = performance.now();
		this.interactPrompt = this.getInteractPrompt();
		this.slots = this.normalizeSlots(this.getChipSlots());
		this.currentChip = resolveChipSlot(this.slots, this.currentChip);

		for (const target of this.pointers.values()) {
			if (
				target.kind === 'chip' &&
				!target.opened &&
				!target.disarmed &&
				now - target.startedAt >= CHIP_HOLD_MS
			) {
				target.opened = true;
				this.openPicker();
			}
		}

		const holdingChip = Array.from(this.pointers.values()).some(
			(target) => target.kind === 'chip' && target.opened
		);
		if (
			this.pickerOpen &&
			!holdingChip &&
			this.pickerCloseAt > 0 &&
			now >= this.pickerCloseAt
		) {
			this.closePicker();
		}
	}

	/** Приводит слоты чипов к пяти элементам. */
	private normalizeSlots(
		slots: (TouchChipSlot | null)[]
	): (TouchChipSlot | null)[] {
		const result: (TouchChipSlot | null)[] = [];
		for (let index = 0; index < 5; index++) {
			result.push(slots[index] ?? null);
		}
		return result;
	}

	/** Нужен ли интерфейсу тач-режим (без всплывающих подсказок). */
	isTouchMode(): boolean {
		return this.enabled && this.seen;
	}

	/**
	 * Высота снизу, занятая управлением, в координатах канваса.
	 * HUD поднимает над этой зоной подсказки об опасности.
	 * @returns Отступ снизу в пикселях канваса (0, если слой скрыт)
	 */
	getControlsInset(): number {
		if (!this.active) return 0;
		return this.getMetrics().inset;
	}

	/**
	 * Отрисовка стика, пада, кнопок и панелей поверх мира и HUD.
	 * @param ctx - Контекст канваса
	 */
	render(ctx: CanvasRenderingContext2D): void {
		// Окно могло открыться в этом же тике: не рисуем поверх него.
		if (!this.active || !this.isGameplay()) return;
		const metrics = this.getMetrics();

		if (this.stickOffset.active) {
			this.renderMoveStick(
				ctx,
				metrics.stickRadius,
				Math.round(metrics.stickRadius * KNOB_RADIUS_RATIO)
			);
		}
		this.renderFirePad(ctx, metrics);
		this.renderDashButton(ctx, metrics);
		this.renderChipButton(ctx, metrics);
		this.renderBagButton(ctx, metrics);
		if (this.interactPrompt && !this.pickerOpen) {
			this.renderInteractButton(ctx, metrics);
		}
		if (this.pickerOpen) {
			this.renderPicker(ctx, metrics);
		}
		this.renderPauseButton(ctx, metrics.pauseButton);
	}

	/** Снимает все слушатели и сбрасывает нажатия. */
	dispose(): void {
		this.abort.abort();
		this.resetAll();
	}

	/**
	 * Актуальная геометрия слоя в координатах канваса.
	 * Нужна HUD (отступ) и смоук-тестам сенсорного ввода.
	 */
	getMetrics(): TouchMetrics {
		return computeTouchMetrics(
			this.canvas.width,
			this.canvas.height,
			this.interactPrompt !== null && !this.pickerOpen
		);
	}

	/** Начало касания: на канвасе или на одном из элементов слоя. */
	private readonly onTouchStart = (event: TouchEvent): void => {
		event.preventDefault();
		this.seen = true;
		const gameplay = this.isGameplay();
		for (const touch of Array.from(event.changedTouches)) {
			const point = this.toCanvasPoint(touch.clientX, touch.clientY);
			if (!gameplay) {
				this.beginUiPointer(touch.identifier, point);
				continue;
			}
			this.beginGameplayPointer(touch.identifier, point);
		}
	};

	/** Движение пальцев: стик, пад, наведение на слот чипа. */
	private readonly onTouchMove = (event: TouchEvent): void => {
		event.preventDefault();
		for (const touch of Array.from(event.changedTouches)) {
			const point = this.toCanvasPoint(touch.clientX, touch.clientY);
			if (touch.identifier === this.uiPointerId) {
				this.moveUiPointer(point);
				continue;
			}
			const target = this.pointers.get(touch.identifier);
			if (!target) continue;
			switch (target.kind) {
				case 'move':
					this.applyMove(point);
					break;
				case 'fire':
					this.applyFire(point);
					break;
				case 'chip':
					if (target.opened) {
						target.hover = this.slotAt(this.getMetrics(), point);
						this.pickerHover = target.hover;
					} else if (!target.disarmed) {
						// Свайп не должен превращаться в удержание на медленном жесте.
						const dx = point.x - target.origin.x;
						const dy = point.y - target.origin.y;
						if (Math.hypot(dx, dy) > CHIP_HOLD_SLOP) {
							target.disarmed = true;
						}
					}
					break;
				default:
					break;
			}
		}
	};

	/** Отпускание и отмена касания: снимаем удержания. */
	private readonly onTouchEnd = (event: TouchEvent): void => {
		event.preventDefault();
		for (const touch of Array.from(event.changedTouches)) {
			const point = this.toCanvasPoint(touch.clientX, touch.clientY);
			this.releaseTouch(touch.identifier, point);
		}
	};

	/** Привязывает новый палец к элементу слоя. */
	private beginGameplayPointer(pointerId: number, point: Point): void {
		if (this.pointers.has(pointerId)) return;
		const metrics = this.getMetrics();

		if (pointInRect(point, metrics.pauseButton)) {
			this.resetAll();
			this.onPause?.();
			return;
		}

		if (this.pickerOpen) {
			const slot = this.slotAt(metrics, point);
			if (slot >= 0) {
				this.selectChipSlot(slot);
				this.pointers.set(pointerId, { kind: 'pickerTap' });
				return;
			}
			if (pointInRect(point, metrics.pickerPanel)) {
				this.closePicker();
				this.pointers.set(pointerId, { kind: 'pickerTap' });
				return;
			}
			this.closePicker();
		}

		if (pointInCircle(point, metrics.dashButton)) {
			this.input.setVirtualDown(InputAction.Dash, true);
			this.pointers.set(pointerId, { kind: 'dash' });
			return;
		}

		if (pointInCircle(point, metrics.chipButton)) {
			this.pointers.set(pointerId, {
				kind: 'chip',
				startedAt: performance.now(),
				origin: { x: point.x, y: point.y },
				opened: false,
				disarmed: false,
				hover: null,
			});
			return;
		}

		if (pointInCircle(point, metrics.bagButton)) {
			this.pointers.set(pointerId, { kind: 'bag' });
			this.input.pressVirtual(InputAction.Inventory);
			return;
		}

		if (
			this.interactPrompt &&
			pointInRect(point, metrics.interactButton)
		) {
			this.pointers.set(pointerId, { kind: 'interact' });
			this.input.pressVirtual(InputAction.Interact);
			return;
		}

		if (
			this.firePointerId === null &&
			pointInCircle(
				{
					x: point.x,
					y: point.y,
				},
				{
					...metrics.firePad,
					radius: metrics.firePad.radius * PAD_HIT_RATIO,
				}
			)
		) {
			this.firePointerId = pointerId;
			this.pointers.set(pointerId, { kind: 'fire' });
			this.applyFire(point);
			return;
		}

		if (pointInRect(point, metrics.moveZone)) {
			this.startMove(point, metrics);
			this.pointers.set(pointerId, { kind: 'move' });
		}
	}

	/** Касание вне забега работает как мышь: меню, окна, ползунки. */
	private beginUiPointer(pointerId: number, point: Point): void {
		if (this.uiPointerId !== null) return;
		this.uiPointerId = pointerId;
		this.moveUiPointer(point);
		this.mouse.pressed = true;
	}

	/** Переводит касание в экранные координаты мыши. */
	private moveUiPointer(point: Point): void {
		this.mouse.x = point.x;
		this.mouse.y = point.y;
		this.mouse.cx = point.x - this.canvas.width / 2;
		this.mouse.cy = point.y - this.canvas.height / 2;
	}

	/** Завершает жест и снимает действия, привязанные к пальцу. */
	private releaseTouch(pointerId: number, point: Point): void {
		if (pointerId === this.uiPointerId) {
			this.uiPointerId = null;
			this.mouse.pressed = false;
		}
		const target = this.pointers.get(pointerId);
		if (!target) return;
		this.pointers.delete(pointerId);

		switch (target.kind) {
			case 'move':
				this.releaseMove();
				return;
			case 'fire':
				this.firePointerId = null;
				this.mouse.pressed = false;
				return;
			case 'dash':
				this.input.setVirtualDown(InputAction.Dash, false);
				return;
			case 'chip':
				this.releaseChip(target, point);
				return;
			default:
				return;
		}
	}

	/** Свайп перебирает чипы, тап применяет текущий, удержание оставляет панель. */
	private releaseChip(
		target: Extract<TouchTarget, { kind: 'chip' }>,
		point: Point
	): void {
		if (target.opened) {
			const hover =
				target.hover ?? this.slotAt(this.getMetrics(), point);
			if (hover >= 0) {
				this.selectChipSlot(hover);
			} else {
				this.pickerHover = null;
				this.pickerCloseAt = performance.now() + PICKER_LINGER_MS;
			}
			return;
		}

		const dx = point.x - target.origin.x;
		const dy = point.y - target.origin.y;
		if (
			Math.abs(dx) >= CHIP_SWIPE_MIN &&
			Math.abs(dy) <= CHIP_SWIPE_AXIS
		) {
			this.cycleChip(dx > 0 ? 1 : -1);
			return;
		}
		this.useChip(this.currentChip);
	}

	/** Начинает плавающий стик: кольцо рождается под пальцем. */
	private startMove(point: Point, metrics: TouchMetrics): void {
		this.moveOrigin.x = clamp(
			point.x,
			metrics.stickRadius + metrics.edge,
			Math.max(
				metrics.stickRadius + metrics.edge,
				metrics.moveZone.width - metrics.stickRadius
			)
		);
		this.moveOrigin.y = clamp(
			point.y,
			metrics.stickRadius + metrics.edge,
			metrics.canvasHeight - metrics.edge - metrics.stickRadius
		);
		this.applyMove(point);
	}

	/** Пересчитывает вектор стика и пишет его в InputMapper. */
	private applyMove(point: Point): void {
		const metrics = this.getMetrics();
		const travel = metrics.stickRadius * STICK_TRAVEL_RATIO;
		let dx = point.x - this.moveOrigin.x;
		let dy = point.y - this.moveOrigin.y;
		const length = Math.hypot(dx, dy);
		if (length > travel) {
			dx = (dx / length) * travel;
			dy = (dy / length) * travel;
		}
		this.stickOffset.x = dx;
		this.stickOffset.y = dy;
		this.stickOffset.active = true;

		const nx = travel > 0 ? dx / travel : 0;
		const ny = travel > 0 ? dy / travel : 0;
		const dead = Math.hypot(nx, ny) < DEADZONE;

		this.input.setVirtualDown(
			InputAction.MoveLeft,
			!dead && nx < -MOVE_THRESHOLD
		);
		this.input.setVirtualDown(
			InputAction.MoveRight,
			!dead && nx > MOVE_THRESHOLD
		);
		this.input.setVirtualDown(
			InputAction.MoveUp,
			!dead && ny < -MOVE_THRESHOLD
		);
		this.input.setVirtualDown(
			InputAction.MoveDown,
			!dead && ny > MOVE_THRESHOLD
		);
	}

	/** Отпускание стика: снимает движение. */
	private releaseMove(): void {
		this.stickOffset.x = 0;
		this.stickOffset.y = 0;
		this.stickOffset.active = false;
		this.input.setVirtualDown(InputAction.MoveLeft, false);
		this.input.setVirtualDown(InputAction.MoveRight, false);
		this.input.setVirtualDown(InputAction.MoveUp, false);
		this.input.setVirtualDown(InputAction.MoveDown, false);
	}

	/** Пересчитывает прицел и стрельбу по отклонению пальца на паде. */
	private applyFire(point: Point): void {
		const metrics = this.getMetrics();
		const travel = metrics.firePad.radius * PAD_TRAVEL_RATIO;
		let dx = point.x - metrics.firePad.centerX;
		let dy = point.y - metrics.firePad.centerY;
		const length = Math.hypot(dx, dy);
		if (length > travel) {
			dx = (dx / length) * travel;
			dy = (dy / length) * travel;
		}
		this.fireOffset.x = dx;
		this.fireOffset.y = dy;
		this.fireOffset.active = true;

		const nx = travel > 0 ? dx / travel : 0;
		const ny = travel > 0 ? dy / travel : 0;
		if (Math.hypot(nx, ny) < DEADZONE) {
			this.mouse.pressed = false;
			return;
		}
		this.mouse.x = this.canvas.width / 2 + nx * this.canvas.width * AIM_REACH;
		this.mouse.y =
			this.canvas.height / 2 + ny * this.canvas.height * AIM_REACH;
		this.mouse.cx = this.mouse.x - this.canvas.width / 2;
		this.mouse.cy = this.mouse.y - this.canvas.height / 2;
		this.mouse.pressed = true;
	}

	/** Отклонение кнобки пада (для отрисовки). */
	private readonly fireOffset: StickOffset = {
		x: 0,
		y: 0,
		active: false,
	};

	/** Открывает панель выбора чипа. */
	private openPicker(): void {
		this.pickerOpen = true;
		this.pickerCloseAt = 0;
		this.pickerHover = null;
	}

	/** Закрывает панель выбора чипа. */
	private closePicker(): void {
		this.pickerOpen = false;
		this.pickerCloseAt = 0;
		this.pickerHover = null;
		for (const target of this.pointers.values()) {
			if (target.kind === 'chip') target.hover = null;
		}
	}

	/** Индекс слота под точкой или -1. */
	private slotAt(metrics: TouchMetrics, point: Point): number {
		return metrics.pickerSlots.findIndex((rect) =>
			pointInRect(point, rect)
		);
	}

	/** Применяет чип из слота и делает слот текущим. */
	private selectChipSlot(index: number): void {
		if (!this.slots[index]) {
			this.closePicker();
			return;
		}
		this.currentChip = index;
		this.storeChipSlot(index);
		this.input.pressVirtual(CHIP_ACTIONS[index]);
		this.closePicker();
	}

	/** Перебор чипов свайпом по кнопке. */
	private cycleChip(step: number): void {
		this.currentChip = cycleChipSlot(this.slots, this.currentChip, step);
		this.storeChipSlot(this.currentChip);
	}

	/** Применяет текущий чип. */
	private useChip(index: number): void {
		if (!this.slots[index]) return;
		this.input.pressVirtual(CHIP_ACTIONS[index]);
	}

	/** Читает выбранный слот из localStorage. */
	private readStoredChipSlot(): number {
		try {
			const raw = window.localStorage.getItem(CHIP_SLOT_STORAGE_KEY);
			const parsed = raw ? Number.parseInt(raw, 10) : 0;
			return Number.isFinite(parsed) ? clamp(parsed, 0, 4) : 0;
		} catch {
			return 0;
		}
	}

	/** Сохраняет выбранный слот (ошибки приватного режима игнорируются). */
	private storeChipSlot(index: number): void {
		try {
			window.localStorage.setItem(CHIP_SLOT_STORAGE_KEY, `${index}`);
		} catch {
			// localStorage может быть недоступен — это не ошибка игры
		}
	}

	/** Сбрасывает всё: пауза, смена ориентации, потеря фокуса. */
	private readonly resetAll = (): void => {
		this.input.clearVirtual();
		this.mouse.pressed = false;
		this.pointers.clear();
		this.uiPointerId = null;
		this.firePointerId = null;
		this.stickOffset.x = 0;
		this.stickOffset.y = 0;
		this.stickOffset.active = false;
		this.fireOffset.x = 0;
		this.fireOffset.y = 0;
		this.fireOffset.active = false;
		this.closePicker();
	};

	/** Возвращает обычный режим после мыши или клавиатуры. */
	private readonly leaveTouchMode = (): void => {
		if (!this.enabled || this.forced || !this.seen) return;
		this.seen = false;
		this.resetAll();
	};

	/** Настоящая мышь (не синтетическое событие после касания) гасит слой. */
	private readonly onDesktopPointer = (event: PointerEvent): void => {
		if (event.pointerType === 'mouse') this.leaveTouchMode();
	};

	/** Переводит координаты касания в буфер канваса (CSS-масштаб). */
	private toCanvasPoint(clientX: number, clientY: number): Point {
		const rect = this.canvas.getBoundingClientRect();
		const scaleX = rect.width > 0 ? this.canvas.width / rect.width : 1;
		const scaleY = rect.height > 0 ? this.canvas.height / rect.height : 1;
		return {
			x: (clientX - rect.left) * scaleX,
			y: (clientY - rect.top) * scaleY,
		};
	}

	/** Плавающий стик: кольцо под пальцем, кнобка и подпись. */
	private renderMoveStick(
		ctx: CanvasRenderingContext2D,
		radius: number,
		knobRadius: number
	): void {
		const { x: ox, y: oy } = this.moveOrigin;
		ctx.beginPath();
		ctx.arc(ox, oy, radius, 0, Math.PI * 2);
		ctx.fillStyle = ACTIVE_FILL_COLOR;
		ctx.fill();
		ctx.lineWidth = 2;
		ctx.strokeStyle = ACTIVE_RING_COLOR;
		ctx.stroke();

		ctx.beginPath();
		ctx.arc(
			ox + this.stickOffset.x,
			oy + this.stickOffset.y,
			knobRadius,
			0,
			Math.PI * 2
		);
		ctx.fillStyle = KNOB_FILL_COLOR;
		ctx.fill();
		ctx.lineWidth = 2;
		ctx.strokeStyle = KNOB_RING_COLOR;
		ctx.stroke();

		ctx.font = '700 9px Arial';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillStyle = 'rgba(253, 230, 138, 0.9)';
		ctx.fillText('ХОД', ox, oy + radius - 12);
	}

	/** Пад огня: кольцо, перекрестие и кнобка при касании. */
	private renderFirePad(
		ctx: CanvasRenderingContext2D,
		metrics: TouchMetrics
	): void {
		const pad = metrics.firePad;
		ctx.beginPath();
		ctx.arc(pad.centerX, pad.centerY, pad.radius, 0, Math.PI * 2);
		ctx.fillStyle = FILL_COLOR;
		ctx.fill();
		ctx.lineWidth = 2;
		ctx.strokeStyle = this.fireOffset.active
			? ACTIVE_RING_COLOR
			: 'rgba(251, 191, 36, 0.5)';
		ctx.stroke();

		ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.moveTo(pad.centerX - 13, pad.centerY);
		ctx.lineTo(pad.centerX + 13, pad.centerY);
		ctx.moveTo(pad.centerX, pad.centerY - 13);
		ctx.lineTo(pad.centerX, pad.centerY + 13);
		ctx.stroke();

		ctx.beginPath();
		ctx.arc(pad.centerX, pad.centerY, 7, 0, Math.PI * 2);
		ctx.fillStyle = '#fbbf24';
		ctx.fill();

		if (this.fireOffset.active) {
			ctx.beginPath();
			ctx.arc(
				pad.centerX + this.fireOffset.x,
				pad.centerY + this.fireOffset.y,
				metrics.padKnobRadius,
				0,
				Math.PI * 2
			);
			ctx.fillStyle = KNOB_FILL_COLOR;
			ctx.fill();
			ctx.lineWidth = 2;
			ctx.strokeStyle = KNOB_RING_COLOR;
			ctx.stroke();
		}

		ctx.font = '700 8px Arial';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillStyle = 'rgba(251, 191, 36, 0.92)';
		ctx.fillText(
			'ОГОНЬ · ЦЕЛЬ',
			pad.centerX,
			pad.centerY + pad.radius - 12
		);
	}

	/** Кнопка рывка над падом. */
	private renderDashButton(
		ctx: CanvasRenderingContext2D,
		metrics: TouchMetrics
	): void {
		const button = metrics.dashButton;
		const pressed = this.hasTarget('dash');
		this.renderCircleButton(
			ctx,
			button,
			pressed ? PRESSED_COLOR : FILL_COLOR,
			pressed ? ACTIVE_RING_COLOR : RING_COLOR
		);
		ctx.font = '700 11px Arial';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillStyle = TEXT_COLOR;
		ctx.fillText('Рыв', button.centerX, button.centerY);
	}

	/** Кнопка чипа: номер слота, имя и готовность. */
	private renderChipButton(
		ctx: CanvasRenderingContext2D,
		metrics: TouchMetrics
	): void {
		const button = metrics.chipButton;
		const slot = this.slots[this.currentChip] ?? null;
		const pressed = this.hasTarget('chip');
		const ready = slot?.ready ?? false;
		ctx.globalAlpha = slot && !ready ? 0.6 : 1;
		this.renderCircleButton(
			ctx,
			button,
			pressed ? PRESSED_COLOR : FILL_COLOR,
			slot
				? ready
					? CHIP_ACCENT
					: CHIP_ACCENT_DIM
				: RING_COLOR
		);

		ctx.font = '700 14px Arial';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillStyle = slot ? '#dbeafe' : 'rgba(148, 163, 184, 0.75)';
		ctx.fillText(
			slot ? `${this.currentChip + 1}` : '—',
			button.centerX,
			button.centerY - (slot ? 5 : 0)
		);

		if (slot) {
			ctx.font = '600 8px Arial';
			ctx.fillStyle = 'rgba(191, 219, 254, 0.9)';
			const name = fitText(ctx, slot.name, button.radius * 1.5);
			ctx.fillText(name, button.centerX, button.centerY + 10);
		}
		ctx.globalAlpha = 1;

		// Счётчик занятых слотов, как бейдж на макете: сколько чипов в наборе.
		const filled = this.slots.filter((item) => item !== null).length;
		if (filled > 1) {
			const badgeX = button.centerX + button.radius * 0.78;
			const badgeY = button.centerY - button.radius * 0.78;
			ctx.beginPath();
			ctx.arc(badgeX, badgeY, 8, 0, Math.PI * 2);
			ctx.fillStyle = '#fbbf24';
			ctx.fill();
			ctx.lineWidth = 1.5;
			ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
			ctx.stroke();
			ctx.font = '700 9px Arial';
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			ctx.fillStyle = '#0f172a';
			ctx.fillText(`${filled}`, badgeX, badgeY + 0.5);
		}
	}

	/** Кнопка сумки: иконка и подпись. */
	private renderBagButton(
		ctx: CanvasRenderingContext2D,
		metrics: TouchMetrics
	): void {
		const button = metrics.bagButton;
		const pressed = this.hasTarget('bag');
		this.renderCircleButton(
			ctx,
			button,
			pressed ? 'rgba(251, 191, 36, 0.26)' : 'rgba(24, 20, 9, 0.66)',
			'rgba(251, 191, 36, 0.62)'
		);

		const cx = button.centerX;
		const cy = button.centerY - 5;
		const halfWidth = 8;
		const halfHeight = 5.5;
		ctx.strokeStyle = '#fde68a';
		ctx.lineWidth = 1.6;
		roundedRectPath(
			ctx,
			{
				x: cx - halfWidth,
				y: cy - halfHeight + 1,
				width: halfWidth * 2,
				height: halfHeight * 2,
			},
			3
		);
		ctx.stroke();
		ctx.beginPath();
		ctx.arc(cx, cy - halfHeight + 1, 4, Math.PI, 0);
		ctx.stroke();

		ctx.font = '700 8px Arial';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillStyle = '#fde68a';
		ctx.fillText('СУМ', cx, button.centerY + 12);
	}

	/** Контекстная кнопка E: появляется только по ситуации. */
	private renderInteractButton(
		ctx: CanvasRenderingContext2D,
		metrics: TouchMetrics
	): void {
		const rect = metrics.interactButton;
		ctx.beginPath();
		roundedRectPath(ctx, rect, 22);
		ctx.fillStyle = 'rgba(12, 18, 30, 0.74)';
		ctx.fill();
		ctx.lineWidth = 1.5;
		ctx.setLineDash([6, 4]);
		ctx.strokeStyle = ACTIVE_RING_COLOR;
		ctx.stroke();
		ctx.setLineDash([]);

		const keySize = 25;
		const keyRect: Rectangle = {
			x: rect.x + 12,
			y: rect.y + (rect.height - keySize) / 2,
			width: keySize,
			height: keySize,
		};
		ctx.beginPath();
		roundedRectPath(ctx, keyRect, 8);
		ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
		ctx.fill();
		ctx.lineWidth = 1;
		ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
		ctx.stroke();

		ctx.font = '800 10px Arial';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillStyle = '#fcd34d';
		ctx.fillText('E', keyRect.x + keySize / 2, keyRect.y + keySize / 2);

		ctx.font = '600 12px Arial';
		ctx.textAlign = 'left';
		ctx.fillStyle = '#fef3c7';
		const textX = keyRect.x + keySize + 8;
		const label = fitText(
			ctx,
			this.interactPrompt ?? '',
			rect.x + rect.width - 12 - textX
		);
		ctx.fillText(label, textX, rect.y + rect.height / 2);
	}

	/** Панель выбора чипа: заголовок и пять слотов. */
	private renderPicker(
		ctx: CanvasRenderingContext2D,
		metrics: TouchMetrics
	): void {
		const panel = metrics.pickerPanel;
		ctx.beginPath();
		roundedRectPath(ctx, panel, 16);
		ctx.fillStyle = PANEL_FILL_COLOR;
		ctx.fill();
		ctx.lineWidth = 1.5;
		ctx.strokeStyle = PANEL_RING_COLOR;
		ctx.stroke();

		ctx.font = '700 9px Arial';
		ctx.textAlign = 'left';
		ctx.textBaseline = 'middle';
		ctx.fillStyle = CHIP_ACCENT;
		ctx.fillText('ЧИПЫ', panel.x + PICKER_PADDING, panel.y + 13);
		ctx.font = '600 8px Arial';
		ctx.textAlign = 'right';
		ctx.fillStyle = 'rgba(100, 116, 139, 0.95)';
		ctx.fillText(
			'тап — применить',
			panel.x + panel.width - PICKER_PADDING,
			panel.y + 13
		);

		metrics.pickerSlots.forEach((rect, index) => {
			const slot = this.slots[index] ?? null;
			const selected = index === this.currentChip;
			const hover = index === this.pickerHover;
			ctx.beginPath();
			roundedRectPath(ctx, rect, 12);
			ctx.fillStyle = selected
				? 'rgba(251, 191, 36, 0.16)'
				: hover
					? 'rgba(147, 197, 253, 0.18)'
					: 'rgba(30, 41, 59, 0.9)';
			ctx.fill();
			ctx.lineWidth = 1.5;
			ctx.strokeStyle = selected
				? 'rgba(251, 191, 36, 0.85)'
				: slot
					? 'rgba(148, 163, 184, 0.5)'
					: 'rgba(148, 163, 184, 0.22)';
			ctx.stroke();

			ctx.globalAlpha = slot ? (slot.ready ? 1 : 0.6) : 0.35;
			ctx.font = '700 10px Arial';
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			ctx.fillStyle = selected ? '#fde68a' : '#cbd5e1';
			ctx.fillText(
				`${index + 1}`,
				rect.x + rect.width / 2,
				rect.y + 12
			);
			ctx.font = '600 8px Arial';
			ctx.fillStyle = selected
				? 'rgba(253, 230, 138, 0.9)'
				: 'rgba(203, 213, 225, 0.85)';
			const label = slot
				? fitText(ctx, slot.name, rect.width - 6)
				: 'пусто';
			ctx.fillText(
				label,
				rect.x + rect.width / 2,
				rect.y + rect.height - 11
			);
			ctx.globalAlpha = 1;
		});
	}

	/** Кнопка паузы сверху по центру: на телефоне нет клавиши Esc. */
	private renderPauseButton(
		ctx: CanvasRenderingContext2D,
		rect: Rectangle
	): void {
		this.renderRoundedButton(ctx, rect, 10, FILL_COLOR, RING_COLOR);
		ctx.font = '700 12px Arial';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillStyle = TEXT_COLOR;
		ctx.fillText('II', rect.x + rect.width / 2, rect.y + rect.height / 2);
	}

	/** Есть ли палец на элементе указанного вида. */
	private hasTarget(
		kind: 'dash' | 'chip' | 'bag' | 'interact'
	): boolean {
		for (const target of this.pointers.values()) {
			if (target.kind === kind) return true;
		}
		return false;
	}

	/** Круглая кнопка с заливкой и обводкой. */
	private renderCircleButton(
		ctx: CanvasRenderingContext2D,
		circle: Circle,
		fill: string,
		stroke: string
	): void {
		ctx.beginPath();
		ctx.arc(circle.centerX, circle.centerY, circle.radius, 0, Math.PI * 2);
		ctx.fillStyle = fill;
		ctx.fill();
		ctx.lineWidth = 2;
		ctx.strokeStyle = stroke;
		ctx.stroke();
	}

	/** Скруглённая кнопка с заливкой и обводкой. */
	private renderRoundedButton(
		ctx: CanvasRenderingContext2D,
		rect: Rectangle,
		radius: number,
		fill: string,
		stroke: string
	): void {
		ctx.beginPath();
		roundedRectPath(ctx, rect, radius);
		ctx.fillStyle = fill;
		ctx.fill();
		ctx.lineWidth = 2;
		ctx.strokeStyle = stroke;
		ctx.stroke();
	}
}
