import MouseInput from './MouseInput';
import { InputAction } from '../input/InputAction';
import type { InputMapper } from '../input/InputMapper';

type StickSide = 'left' | 'right';

interface StickState {
	pointerId: number | null;
	element: HTMLDivElement;
	knob: HTMLDivElement;
}

interface TouchActionSpec {
	action: InputAction;
	label: string;
	title: string;
	/** Удержание (рывок) или одноразовое нажатие (чипы, взаимодействие). */
	held: boolean;
}

/** Радиус хода кнобки относительно диаметра кольца. */
const KNOB_TRAVEL = 0.32;
/** Мёртвая зона стика: доля от полного хода. */
const DEADZONE = 0.18;
/** Порог включения направления движения (доля от полного хода). */
const MOVE_THRESHOLD = 0.34;
/** Куда целить в экранных координатах: доля половины канваса. */
const AIM_REACH = 0.45;

const ACTIONS: TouchActionSpec[] = [
	{ action: InputAction.Dash, label: 'Рыв', title: 'Рывок', held: true },
	{ action: InputAction.Chip1, label: '1', title: 'Чип 1', held: false },
	{ action: InputAction.Chip2, label: '2', title: 'Чип 2', held: false },
	{ action: InputAction.Chip3, label: '3', title: 'Чип 3', held: false },
	{ action: InputAction.Chip4, label: '4', title: 'Чип 4', held: false },
	{ action: InputAction.Chip5, label: '5', title: 'Чип 5', held: false },
	{ action: InputAction.Interact, label: 'E', title: 'Взаимодействие', held: false },
	{ action: InputAction.Inventory, label: 'Инв', title: 'Инвентарь', held: false },
];

/**
 * Сенсорное управление: два виртуальных стика и кнопки действий.
 *
 * Левый стик двигает тело, правый — целится и стреляет (пока стик
 * отклонён). Кнопки вызывают рывок, чипы, взаимодействие и инвентарь.
 * Вне забега (меню, окна) оверлей прячется, а касания по канвасу
 * превращаются в обычные клики мышью, чтобы работали кнопки интерфейса.
 *
 * Управление не меняет контроллеры: оно пишет в тот же InputMapper и
 * MouseInput, что и клавиатура с мышью, поэтому геймплей остаётся один.
 */
export class TouchControls {
	/** Корень оверлея: стики и кнопки. */
	public readonly root: HTMLDivElement;

	private readonly left: StickState;
	private readonly right: StickState;
	private readonly buttons: HTMLButtonElement[] = [];
	private readonly heldButtons = new Map<HTMLButtonElement, InputAction>();
	private readonly abort = new AbortController();
	private readonly enabled: boolean;
	private readonly forced: boolean;

	private active = false;
	/** Палец, который сейчас кликает по интерфейсу (вне забега). */
	private uiPointerId: number | null = null;
	/** Открыть паузу (кнопка «II» сверху); задаётся из GameFactory. */
	private onPause: (() => void) | null = null;

	/**
	 * @param canvas - Канвас игры: касания по нему превращаются в клики UI
	 * @param input - Маппер действий: сюда пишутся виртуальные нажатия
	 * @param mouse - Состояние мыши: сюда пишется прицел правого стика
	 * @param isGameplay - Идёт ли активный забег без открытых окон
	 */
	constructor(
		private readonly canvas: HTMLCanvasElement,
		private readonly input: InputMapper,
		private readonly mouse: MouseInput,
		private readonly isGameplay: () => boolean
	) {
		const params = new URLSearchParams(window.location.search);
		this.forced = params.get('touch') === '1';
		const disabled = params.get('touch') === '0';
		this.enabled =
			!disabled &&
			(this.forced ||
				window.matchMedia('(pointer: coarse)').matches ||
				navigator.maxTouchPoints > 0);

		this.root = document.createElement('div');
		this.root.className = 'touch-ui';
		this.root.setAttribute('aria-hidden', 'true');

		this.left = this.createStick('left', 'Ход');
		this.right = this.createStick('right', 'Огонь');
		this.root.append(this.left.element, this.right.element);

		const actions = document.createElement('div');
		actions.className = 'touch-actions';
		for (const spec of ACTIONS) {
			actions.appendChild(this.createButton(spec));
		}
		this.root.appendChild(actions);
		this.root.appendChild(this.createPauseButton());

		document.body.appendChild(this.root);

		if (this.enabled) {
			this.bindCanvas();
			const signal = this.abort.signal;
			window.addEventListener('blur', () => this.resetAll(), { signal });
			window.addEventListener('orientationchange', () => this.resetAll(), {
				signal,
			});
		}
	}

	/**
	 * Показывает оверлей только в активном забеге и сбрасывает зажатые
	 * действия при открытии окна/паузы. Вызывается раз в тик из Game.
	 */
	update(): void {
		const next = this.enabled && this.isGameplay();
		if (next === this.active) return;
		this.active = next;
		this.root.classList.toggle('touch-ui--active', next);
		this.resetAll();
	}

	/** Снимает DOM-оверлей и все слушатели. */
	dispose(): void {
		this.resetAll();
		this.abort.abort();
		this.root.remove();
	}

	/**
	 * Включено ли сенсорное управление (есть тач или принудительно через URL).
	 * @returns true, если оверлей будет показан в забеге
	 */
	isTouchEnabled(): boolean {
		return this.enabled;
	}

	/**
	 * Задаёт обработчик кнопки паузы.
	 * @param handler - Открывает окно паузы
	 */
	setOnPause(handler: () => void): void {
		this.onPause = handler;
	}

	/**
	 * Высота снизу, занятая стиками и кнопками, в координатах канваса.
	 * HUD поднимает над этой зоной подсказки взаимодействия.
	 * @returns Отступ снизу в пикселях канваса (0, если тач выключен)
	 */
	getControlsInset(): number {
		if (!this.enabled || !this.active) return 0;
		const canvasRect = this.canvas.getBoundingClientRect();
		if (canvasRect.height <= 0) return 0;
		const scale = this.canvas.height / canvasRect.height;
		let top = canvasRect.bottom;
		for (const element of [this.left.element, this.right.element, this.root.querySelector('.touch-actions')]) {
			if (!element) continue;
			const rect = element.getBoundingClientRect();
			if (rect.height > 0) top = Math.min(top, rect.top);
		}
		return Math.max(0, Math.round((canvasRect.bottom - top) * scale));
	}

	/**
	 * Создаёт стик с кольцом и кнобкой.
	 * @param side - Сторона экрана
	 * @param label - Подпись под кольцом
	 */
	private createStick(side: StickSide, label: string): StickState {
		const element = document.createElement('div');
		element.className = `touch-stick touch-stick--${side}`;
		element.setAttribute('role', 'presentation');

		const knob = document.createElement('div');
		knob.className = 'touch-stick__knob';
		element.appendChild(knob);

		const caption = document.createElement('span');
		caption.className = 'touch-stick__label';
		caption.textContent = label;
		element.appendChild(caption);

		const state: StickState = { pointerId: null, element, knob };
		const signal = this.abort.signal;
		element.addEventListener(
			'pointerdown',
			(event) => this.onStickDown(state, side, event),
			{ signal }
		);
		element.addEventListener(
			'pointermove',
			(event) => this.onStickMove(state, side, event),
			{ signal }
		);
		const end = (event: PointerEvent): void => {
			if (state.pointerId !== event.pointerId) return;
			this.releaseStick(state, side);
		};
		element.addEventListener('pointerup', end, { signal });
		element.addEventListener('pointercancel', end, { signal });
		element.addEventListener('lostpointercapture', end, { signal });

		return state;
	}

	/**
	 * Создаёт кнопку действия. Удержание (рывок) живёт до отпускания,
	 * остальные действия — одноразовые и сбрасываются в конце тика.
	 * @param spec - Описание действия
	 */
	private createButton(spec: TouchActionSpec): HTMLButtonElement {
		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'touch-button';
		button.textContent = spec.label;
		button.title = spec.title;
		button.setAttribute('aria-label', spec.title);

		const signal = this.abort.signal;
		button.addEventListener(
			'pointerdown',
			(event) => {
				if (!this.active) return;
				event.preventDefault();
				event.stopPropagation();
				button.classList.add('is-pressed');
				this.capture(button, event.pointerId);
				if (spec.held) {
					this.heldButtons.set(button, spec.action);
					this.input.setVirtualDown(spec.action, true);
				} else {
					this.input.pressVirtual(spec.action);
				}
			},
			{ signal }
		);
		const release = (event: PointerEvent): void => {
			event.preventDefault();
			event.stopPropagation();
			button.classList.remove('is-pressed');
			const heldAction = this.heldButtons.get(button);
			if (heldAction) {
				this.input.setVirtualDown(heldAction, false);
				this.heldButtons.delete(button);
			}
		};
		button.addEventListener('pointerup', release, { signal });
		button.addEventListener('pointercancel', release, { signal });
		button.addEventListener('lostpointercapture', release, { signal });
		// Контекстное меню на долгом нажатии не нужно.
		button.addEventListener(
			'contextmenu',
			(event) => event.preventDefault(),
			{ signal }
		);

		this.buttons.push(button);
		return button;
	}

	/**
	 * Кнопка паузы сверху по центру: на телефоне нет клавиши Esc.
	 */
	private createPauseButton(): HTMLButtonElement {
		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'touch-pause';
		button.textContent = 'II';
		button.title = 'Пауза';
		button.setAttribute('aria-label', 'Пауза');
		const signal = this.abort.signal;
		button.addEventListener(
			'pointerdown',
			(event) => {
				if (!this.active) return;
				event.preventDefault();
				event.stopPropagation();
				this.resetAll();
				this.onPause?.();
			},
			{ signal }
		);
		button.addEventListener(
			'contextmenu',
			(event) => event.preventDefault(),
			{ signal }
		);
		return button;
	}

	/** @param element - Элемент, которому отдаём захват указателя */
	private capture(element: Element, pointerId: number): void {		try {
			element.setPointerCapture(pointerId);
		} catch {
			// Указатель уже отпущен — ничего страшного.
		}
	}

	/**
	 * Начало касания стика: захват указателя и первый расчёт вектора.
	 * @param state - Состояние стика
	 * @param side - Сторона
	 * @param event - Событие указателя
	 */
	private onStickDown(
		state: StickState,
		side: StickSide,
		event: PointerEvent
	): void {
		if (!this.active || state.pointerId !== null) return;
		event.preventDefault();
		event.stopPropagation();
		state.pointerId = event.pointerId;
		this.capture(state.element, event.pointerId);
		state.element.classList.add('is-active');
		this.applyStick(state, side, event);
	}

	/**
	 * Движение пальца по стику.
	 * @param state - Состояние стика
	 * @param side - Сторона
	 * @param event - Событие указателя
	 */
	private onStickMove(
		state: StickState,
		side: StickSide,
		event: PointerEvent
	): void {
		if (state.pointerId !== event.pointerId) return;
		event.preventDefault();
		this.applyStick(state, side, event);
	}

	/**
	 * Пересчитывает вектор стика и пишет его в InputMapper/MouseInput.
	 * @param state - Состояние стика
	 * @param side - Сторона
	 * @param event - Событие указателя
	 */
	private applyStick(
		state: StickState,
		side: StickSide,
		event: PointerEvent
	): void {
		const rect = state.element.getBoundingClientRect();
		const radius = rect.width * KNOB_TRAVEL;
		let dx = event.clientX - (rect.left + rect.width / 2);
		let dy = event.clientY - (rect.top + rect.height / 2);
		const length = Math.hypot(dx, dy);
		if (length > radius) {
			dx = (dx / length) * radius;
			dy = (dy / length) * radius;
		}
		state.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;

		const nx = radius > 0 ? dx / radius : 0;
		const ny = radius > 0 ? dy / radius : 0;

		if (side === 'left') {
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
			return;
		}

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

	/**
	 * Отпускание стика: снимает движения и стрельбу.
	 * @param state - Состояние стика
	 * @param side - Сторона
	 */
	private releaseStick(state: StickState, side: StickSide): void {
		state.pointerId = null;
		state.element.classList.remove('is-active');
		state.knob.style.transform = 'translate(-50%, -50%)';
		if (side === 'left') {
			this.input.setVirtualDown(InputAction.MoveLeft, false);
			this.input.setVirtualDown(InputAction.MoveRight, false);
			this.input.setVirtualDown(InputAction.MoveUp, false);
			this.input.setVirtualDown(InputAction.MoveDown, false);
		} else {
			this.mouse.pressed = false;
		}
	}

	/**
	 * Вне забега касания по канвасу работают как мышь: так выбираются
	 * пункты меню, кнопки окон и ползунки.
	 */
	private bindCanvas(): void {
		const signal = this.abort.signal;
		const isUiTouch = (event: PointerEvent): boolean =>
			this.enabled &&
			!this.isGameplay() &&
			(this.forced || event.pointerType !== 'mouse');

		this.canvas.addEventListener(
			'pointerdown',
			(event) => {
				if (!isUiTouch(event) || this.uiPointerId !== null) return;
				event.preventDefault();
				this.uiPointerId = event.pointerId;
				this.capture(this.canvas, event.pointerId);
				this.setMouseFromEvent(event);
				this.mouse.pressed = true;
			},
			{ signal }
		);
		this.canvas.addEventListener(
			'pointermove',
			(event) => {
				if (event.pointerId !== this.uiPointerId) return;
				event.preventDefault();
				this.setMouseFromEvent(event);
			},
			{ signal }
		);
		const end = (event: PointerEvent): void => {
			if (event.pointerId !== this.uiPointerId) return;
			this.uiPointerId = null;
			this.mouse.pressed = false;
		};
		this.canvas.addEventListener('pointerup', end, { signal });
		this.canvas.addEventListener('pointercancel', end, { signal });
		this.canvas.addEventListener('lostpointercapture', end, { signal });
		// Подавляем синтетические mouse-события и прокрутку страницы.
		this.canvas.addEventListener(
			'touchstart',
			(event) => {
				if (this.enabled) event.preventDefault();
			},
			{ signal, passive: false }
		);
	}

	/**
	 * Переводит координаты указателя в буфер канваса (CSS-масштаб).
	 * @param event - Событие указателя
	 */
	private setMouseFromEvent(event: PointerEvent): void {
		const rect = this.canvas.getBoundingClientRect();
		const scaleX = rect.width > 0 ? this.canvas.width / rect.width : 1;
		const scaleY = rect.height > 0 ? this.canvas.height / rect.height : 1;
		this.mouse.x = (event.clientX - rect.left) * scaleX;
		this.mouse.y = (event.clientY - rect.top) * scaleY;
		this.mouse.cx = this.mouse.x - this.canvas.width / 2;
		this.mouse.cy = this.mouse.y - this.canvas.height / 2;
	}

	/**
	 * Сбрасывает все виртуальные действия и внешний вид стиков.
	 * Нужен при паузе, смене ориентации и потере фокуса.
	 */
	private resetAll(): void {
		this.input.clearVirtual();
		this.mouse.pressed = false;
		this.heldButtons.clear();
		for (const button of this.buttons) button.classList.remove('is-pressed');
		for (const stick of [this.left, this.right]) {
			stick.pointerId = null;
			stick.element.classList.remove('is-active');
			stick.knob.style.transform = 'translate(-50%, -50%)';
		}
		this.uiPointerId = null;
	}
}
