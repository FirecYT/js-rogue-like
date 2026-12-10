import MouseInput from './MouseInput';
import { InputAction } from '../input/InputAction';
import type { InputMapper } from '../input/InputMapper';

/** Сторона экрана, на которой стоит стик. */
type StickSide = 'left' | 'right';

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

/** Кнопка, которая вызывает действие. */
interface TouchActionSpec {
	action: InputAction;
	label: string;
	/** Удержание (рывок) или одноразовое нажатие (чипы, взаимодействие). */
	held: boolean;
}

/** Куда привязан конкретный палец. */
type TouchTarget =
	| { kind: 'stick'; side: StickSide }
	| { kind: 'button'; index: number };

/** Смещение кнобки стика от центра. */
interface StickOffset {
	x: number;
	y: number;
	active: boolean;
}

/** Геометрия сенсорного слоя под текущий размер канваса. */
export interface TouchMetrics {
	leftStick: Circle;
	rightStick: Circle;
	knobRadius: number;
	pauseButton: Rectangle;
	actionButtons: Rectangle[];
	/** Высота снизу, занятая стиками и кнопками. */
	inset: number;
}

export interface TouchControlsOptions {
	/** Канвас: на нём слушаем касания и поверх него рисуем. */
	canvas: HTMLCanvasElement;
	/** Маппер действий: сюда пишутся виртуальные нажатия. */
	input: InputMapper;
	/** Состояние мыши: сюда пишется прицел правого стика. */
	mouse: MouseInput;
	/** Идёт ли активный забег без открытых окон. */
	isGameplay: () => boolean;
}

/** Действия на экране: первый ряд — рывок и чипы, второй — чипы, E и инвентарь. */
const TOUCH_ACTIONS: readonly TouchActionSpec[] = [
	{ action: InputAction.Dash, label: 'Рыв', held: true },
	{ action: InputAction.Chip1, label: '1', held: false },
	{ action: InputAction.Chip2, label: '2', held: false },
	{ action: InputAction.Chip3, label: '3', held: false },
	{ action: InputAction.Chip4, label: '4', held: false },
	{ action: InputAction.Chip5, label: '5', held: false },
	{ action: InputAction.Interact, label: 'E', held: false },
	{ action: InputAction.Inventory, label: 'Инв', held: false },
];

/** Кнопок в ряду сетки действий. */
const ACTION_COLUMNS = 4;
/** Радиус стика — доля меньшей стороны канваса. */
const STICK_RADIUS_RATIO = 0.13;
const STICK_RADIUS_MIN = 44;
const STICK_RADIUS_MAX = 58;
/** Радиус кнобки относительно радиуса стика. */
const KNOB_RADIUS_RATIO = 0.42;
/** Ход кнобки относительно радиуса стика. */
const STICK_TRAVEL_RATIO = 0.55;
/** Насколько щедрее площадь касания стика его видимого круга. */
const STICK_HIT_RATIO = 1.25;
/** Мёртвая зона стика: доля от полного хода. */
const DEADZONE = 0.18;
/** Порог включения направления движения (доля от полного хода). */
const MOVE_THRESHOLD = 0.34;
/** Куда целить в экранных координатах: доля половины канваса. */
const AIM_REACH = 0.45;
/** Размер кнопки действия — доля меньшей стороны канваса. */
const BUTTON_SIZE_RATIO = 0.115;
const BUTTON_SIZE_MIN = 40;
const BUTTON_SIZE_MAX = 52;
/** Промежуток между кнопками относительно их размера. */
const BUTTON_GAP_RATIO = 0.14;
/** Отступ слоя от края экрана. */
const EDGE_RATIO = 0.035;
const EDGE_MIN = 10;
const EDGE_MAX = 24;
/** Размеры кнопки паузы. */
const PAUSE_WIDTH = 44;
const PAUSE_HEIGHT = 30;
/** Зазор между стиками и сеткой действий. */
const ACTIONS_GAP_RATIO = 0.4;

const FILL_COLOR = 'rgba(15, 23, 42, 0.55)';
const ACTIVE_FILL_COLOR = 'rgba(30, 41, 59, 0.72)';
const RING_COLOR = 'rgba(148, 163, 184, 0.5)';
const ACTIVE_RING_COLOR = 'rgba(251, 191, 36, 0.9)';
const PRESSED_COLOR = 'rgba(251, 191, 36, 0.35)';
const TEXT_COLOR = '#e2e8f0';
const LABEL_COLOR = 'rgba(148, 163, 184, 0.9)';
const KNOB_FILL_COLOR = '#64748b';
const KNOB_RING_COLOR = '#e2e8f0';

/** Ограничивает значение отрезком. */
function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(value, max));
}

/** Точка внутри прямоугольника. */
function pointInRect(
	point: { x: number; y: number },
	rect: Rectangle
): boolean {
	return (
		point.x >= rect.x &&
		point.x <= rect.x + rect.width &&
		point.y >= rect.y &&
		point.y <= rect.y + rect.height
	);
}

/**
 * Считает геометрию сенсорного слоя из размера канваса.
 * Чистая функция: ни DOM, ни состояния — удобно проверять тестами.
 * @param width - Ширина канваса
 * @param height - Высота канваса
 */
export function computeTouchMetrics(
	width: number,
	height: number
): TouchMetrics {
	const shortSide = Math.min(width, height);
	const edge = clamp(Math.round(shortSide * EDGE_RATIO), EDGE_MIN, EDGE_MAX);
	const stickRadius = clamp(
		Math.round(shortSide * STICK_RADIUS_RATIO),
		STICK_RADIUS_MIN,
		STICK_RADIUS_MAX
	);
	const buttonSize = clamp(
		Math.round(shortSide * BUTTON_SIZE_RATIO),
		BUTTON_SIZE_MIN,
		BUTTON_SIZE_MAX
	);
	const gap = Math.max(4, Math.round(buttonSize * BUTTON_GAP_RATIO));

	const stickCenterY = height - edge - stickRadius;
	const leftStick: Circle = {
		centerX: edge + stickRadius,
		centerY: stickCenterY,
		radius: stickRadius,
	};
	const rightStick: Circle = {
		centerX: width - edge - stickRadius,
		centerY: stickCenterY,
		radius: stickRadius,
	};

	const rows = Math.ceil(TOUCH_ACTIONS.length / ACTION_COLUMNS);
	const actionsWidth =
		ACTION_COLUMNS * buttonSize + (ACTION_COLUMNS - 1) * gap;
	const actionsHeight = rows * buttonSize + (rows - 1) * gap;
	const freeBetweenSticks = width - 2 * (edge + stickRadius * 2) - gap * 2;
	// В портрете сетка не влезает между стиками — поднимаем её над ними.
	const actionsAboveSticks = actionsWidth > freeBetweenSticks;
	const actionsX = Math.round((width - actionsWidth) / 2);
	const actionsY = actionsAboveSticks
		? Math.round(
				height -
					edge -
					stickRadius * 2 -
					Math.round(buttonSize * ACTIONS_GAP_RATIO) -
					actionsHeight
			)
		: height - edge - actionsHeight;

	const actionButtons: Rectangle[] = [];
	for (let index = 0; index < TOUCH_ACTIONS.length; index++) {
		const column = index % ACTION_COLUMNS;
		const row = Math.floor(index / ACTION_COLUMNS);
		actionButtons.push({
			x: actionsX + column * (buttonSize + gap),
			y: actionsY + row * (buttonSize + gap),
			width: buttonSize,
			height: buttonSize,
		});
	}

	const pauseButton: Rectangle = {
		x: Math.round(width / 2 - PAUSE_WIDTH / 2),
		y: edge,
		width: PAUSE_WIDTH,
		height: PAUSE_HEIGHT,
	};

	const contentTop = Math.min(height - edge - stickRadius * 2, actionsY);
	return {
		leftStick,
		rightStick,
		knobRadius: Math.round(stickRadius * KNOB_RADIUS_RATIO),
		pauseButton,
		actionButtons,
		inset: Math.max(0, height - contentTop),
	};
}

/**
 * Сенсорное управление: два виртуальных стика и кнопки действий.
 *
 * Рисуется собственным канвасом поверх игры, без DOM-элементов. Левый стик
 * двигает тело, правый целится и стреляет (пока отклонён). Кнопки вызывают
 * рывок, чипы, взаимодействие и инвентарь. Слой включается только после
 * настоящего касания: на компьютере с тачскрином он не появляется, пока
 * игрок не тронет экран, и гаснет при работе мышью или клавиатурой.
 *
 * Управление не меняет контроллеры: оно пишет в тот же InputMapper и
 * MouseInput, что и клавиатура с мышью.
 */
export class TouchControls {
	private readonly canvas: HTMLCanvasElement;
	private readonly input: InputMapper;
	private readonly mouse: MouseInput;
	private readonly isGameplay: () => boolean;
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
	private readonly stickOffsets: Record<StickSide, StickOffset> = {
		left: { x: 0, y: 0, active: false },
		right: { x: 0, y: 0, active: false },
	};
	/** Палец, который сейчас работает как мышь (меню и окна). */
	private uiPointerId: number | null = null;

	/** Открыть паузу (кнопка «II» сверху); задаётся из GameFactory. */
	private onPause: (() => void) | null = null;

	constructor(options: TouchControlsOptions) {
		this.canvas = options.canvas;
		this.input = options.input;
		this.mouse = options.mouse;
		this.isGameplay = options.isGameplay;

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
		if (active === this.active) return;
		this.active = active;
		this.resetAll();
	}

	/** Нужен ли интерфейсу тач-режим (без всплывающих подсказок). */
	isTouchMode(): boolean {
		return this.enabled && this.seen;
	}

	/**
	 * Высота снизу, занятая стиками и кнопками, в координатах канваса.
	 * HUD поднимает над этой зоной подсказки взаимодействия.
	 * @returns Отступ снизу в пикселях канваса (0, если слой скрыт)
	 */
	getControlsInset(): number {
		if (!this.active) return 0;
		return this.getMetrics().inset;
	}

	/**
	 * Отрисовка стиков и кнопок поверх мира и HUD.
	 * @param ctx - Контекст канваса
	 */
	render(ctx: CanvasRenderingContext2D): void {
		if (!this.active) return;
		const metrics = this.getMetrics();
		const pressedButtons = new Set<number>();
		for (const target of this.pointers.values()) {
			if (target.kind === 'button') pressedButtons.add(target.index);
		}

		this.renderStick(
			ctx,
			metrics.leftStick,
			'ХОД',
			this.stickOffsets.left,
			metrics.knobRadius
		);
		this.renderStick(
			ctx,
			metrics.rightStick,
			'ОГОНЬ',
			this.stickOffsets.right,
			metrics.knobRadius
		);
		metrics.actionButtons.forEach((rect, index) => {
			this.renderActionButton(
				ctx,
				rect,
				TOUCH_ACTIONS[index],
				pressedButtons.has(index)
			);
		});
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
		return computeTouchMetrics(this.canvas.width, this.canvas.height);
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

	/** Движение пальцев: UI-курсор или отклонение стика. */
	private readonly onTouchMove = (event: TouchEvent): void => {
		event.preventDefault();
		for (const touch of Array.from(event.changedTouches)) {
			const point = this.toCanvasPoint(touch.clientX, touch.clientY);
			if (touch.identifier === this.uiPointerId) {
				this.moveUiPointer(point);
				continue;
			}
			const target = this.pointers.get(touch.identifier);
			if (target?.kind === 'stick') {
				this.applyStick(target.side, point);
			}
		}
	};

	/** Отпускание и отмена касания: снимаем удержания. */
	private readonly onTouchEnd = (event: TouchEvent): void => {
		event.preventDefault();
		for (const touch of Array.from(event.changedTouches)) {
			this.releaseTouch(touch.identifier);
		}
	};

	/** Привязывает новый палец к стику, кнопке или паузе. */
	private beginGameplayPointer(
		pointerId: number,
		point: { x: number; y: number }
	): void {
		if (this.pointers.has(pointerId)) return;
		const metrics = this.getMetrics();

		if (pointInRect(point, metrics.pauseButton)) {
			this.resetAll();
			this.onPause?.();
			return;
		}

		const buttonIndex = metrics.actionButtons.findIndex((button) =>
			pointInRect(point, button)
		);
		if (buttonIndex >= 0) {
			const spec = TOUCH_ACTIONS[buttonIndex];
			this.pointers.set(pointerId, {
				kind: 'button',
				index: buttonIndex,
			});
			if (spec.held) this.input.setVirtualDown(spec.action, true);
			else this.input.pressVirtual(spec.action);
			return;
		}

		for (const side of ['left', 'right'] as const) {
			const circle =
				side === 'left' ? metrics.leftStick : metrics.rightStick;
			const distance = Math.hypot(
				point.x - circle.centerX,
				point.y - circle.centerY
			);
			if (distance > circle.radius * STICK_HIT_RATIO) continue;
			this.pointers.set(pointerId, { kind: 'stick', side });
			this.applyStick(side, point);
			return;
		}
	}

	/** Касание вне забега работает как мышь: меню, окна, ползунки. */
	private beginUiPointer(
		pointerId: number,
		point: { x: number; y: number }
	): void {
		if (this.uiPointerId !== null) return;
		this.uiPointerId = pointerId;
		this.moveUiPointer(point);
		this.mouse.pressed = true;
	}

	/** Переводит касание в экранные координаты мыши. */
	private moveUiPointer(point: { x: number; y: number }): void {
		this.mouse.x = point.x;
		this.mouse.y = point.y;
		this.mouse.cx = point.x - this.canvas.width / 2;
		this.mouse.cy = point.y - this.canvas.height / 2;
	}

	/** Завершает жест и снимает действия, привязанные к пальцу. */
	private releaseTouch(pointerId: number): void {
		if (pointerId === this.uiPointerId) {
			this.uiPointerId = null;
			this.mouse.pressed = false;
		}
		const target = this.pointers.get(pointerId);
		if (!target) return;
		this.pointers.delete(pointerId);
		if (target.kind === 'stick') {
			this.releaseStick(target.side);
			return;
		}
		const spec = TOUCH_ACTIONS[target.index];
		if (spec.held) this.input.setVirtualDown(spec.action, false);
	}

	/** Пересчитывает вектор стика и пишет его в InputMapper/MouseInput. */
	private applyStick(side: StickSide, point: { x: number; y: number }): void {
		const metrics = this.getMetrics();
		const circle = side === 'left' ? metrics.leftStick : metrics.rightStick;
		const travel = circle.radius * STICK_TRAVEL_RATIO;
		let dx = point.x - circle.centerX;
		let dy = point.y - circle.centerY;
		const length = Math.hypot(dx, dy);
		if (length > travel) {
			dx = (dx / length) * travel;
			dy = (dy / length) * travel;
		}
		const offset = this.stickOffsets[side];
		offset.x = dx;
		offset.y = dy;
		offset.active = true;

		const nx = travel > 0 ? dx / travel : 0;
		const ny = travel > 0 ? dy / travel : 0;
		const dead = Math.hypot(nx, ny) < DEADZONE;

		if (side === 'left') {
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
			return;
		}

		if (dead) {
			this.mouse.pressed = false;
			return;
		}
		this.mouse.x =
			this.canvas.width / 2 + nx * this.canvas.width * AIM_REACH;
		this.mouse.y =
			this.canvas.height / 2 + ny * this.canvas.height * AIM_REACH;
		this.mouse.cx = this.mouse.x - this.canvas.width / 2;
		this.mouse.cy = this.mouse.y - this.canvas.height / 2;
		this.mouse.pressed = true;
	}

	/** Отпускание стика: снимает движение, прицел и стрельбу. */
	private releaseStick(side: StickSide): void {
		const offset = this.stickOffsets[side];
		offset.x = 0;
		offset.y = 0;
		offset.active = false;
		if (side === 'left') {
			this.input.setVirtualDown(InputAction.MoveLeft, false);
			this.input.setVirtualDown(InputAction.MoveRight, false);
			this.input.setVirtualDown(InputAction.MoveUp, false);
			this.input.setVirtualDown(InputAction.MoveDown, false);
			return;
		}
		this.mouse.pressed = false;
	}

	/** Сбрасывает всё: пауза, смена ориентации, потеря фокуса. */
	private readonly resetAll = (): void => {
		this.input.clearVirtual();
		this.mouse.pressed = false;
		this.pointers.clear();
		this.uiPointerId = null;
		for (const side of ['left', 'right'] as const) {
			const offset = this.stickOffsets[side];
			offset.x = 0;
			offset.y = 0;
			offset.active = false;
		}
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
	private toCanvasPoint(
		clientX: number,
		clientY: number
	): { x: number; y: number } {
		const rect = this.canvas.getBoundingClientRect();
		const scaleX = rect.width > 0 ? this.canvas.width / rect.width : 1;
		const scaleY = rect.height > 0 ? this.canvas.height / rect.height : 1;
		return {
			x: (clientX - rect.left) * scaleX,
			y: (clientY - rect.top) * scaleY,
		};
	}

	/** Стик: кольцо, кнобка и подпись. */
	private renderStick(
		ctx: CanvasRenderingContext2D,
		circle: Circle,
		label: string,
		offset: StickOffset,
		knobRadius: number
	): void {
		const ringColor = offset.active ? ACTIVE_RING_COLOR : RING_COLOR;
		ctx.beginPath();
		ctx.arc(circle.centerX, circle.centerY, circle.radius, 0, Math.PI * 2);
		ctx.fillStyle = offset.active ? ACTIVE_FILL_COLOR : FILL_COLOR;
		ctx.fill();
		ctx.lineWidth = 2;
		ctx.strokeStyle = ringColor;
		ctx.stroke();

		ctx.beginPath();
		ctx.arc(
			circle.centerX + offset.x,
			circle.centerY + offset.y,
			knobRadius,
			0,
			Math.PI * 2
		);
		ctx.fillStyle = KNOB_FILL_COLOR;
		ctx.fill();
		ctx.lineWidth = 2;
		ctx.strokeStyle = KNOB_RING_COLOR;
		ctx.stroke();

		ctx.font = '600 10px Arial';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'bottom';
		ctx.fillStyle = LABEL_COLOR;
		ctx.fillText(label, circle.centerX, circle.centerY - circle.radius - 4);
	}

	/** Кнопка действия: скруглённый прямоугольник с подписью. */
	private renderActionButton(
		ctx: CanvasRenderingContext2D,
		rect: Rectangle,
		spec: TouchActionSpec,
		pressed: boolean
	): void {
		this.renderRoundedRect(
			ctx,
			rect,
			Math.round(rect.width * 0.3),
			pressed ? PRESSED_COLOR : FILL_COLOR,
			pressed ? ACTIVE_RING_COLOR : RING_COLOR
		);
		ctx.font = `700 ${Math.min(14, Math.round(rect.width * 0.3))}px Arial`;
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillStyle = TEXT_COLOR;
		ctx.fillText(
			spec.label,
			rect.x + rect.width / 2,
			rect.y + rect.height / 2
		);
	}

	/** Кнопка паузы сверху по центру: на телефоне нет клавиши Esc. */
	private renderPauseButton(
		ctx: CanvasRenderingContext2D,
		rect: Rectangle
	): void {
		this.renderRoundedRect(ctx, rect, 10, FILL_COLOR, RING_COLOR);
		ctx.font = '700 12px Arial';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillStyle = TEXT_COLOR;
		ctx.fillText('II', rect.x + rect.width / 2, rect.y + rect.height / 2);
	}

	/** Скруглённый прямоугольник со своей заливкой и обводкой. */
	private renderRoundedRect(
		ctx: CanvasRenderingContext2D,
		rect: Rectangle,
		radius: number,
		fill: string,
		stroke: string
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
		ctx.fillStyle = fill;
		ctx.fill();
		ctx.lineWidth = 2;
		ctx.strokeStyle = stroke;
		ctx.stroke();
	}
}
