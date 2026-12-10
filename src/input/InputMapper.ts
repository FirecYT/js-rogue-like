import Keyboard from "../components/Keyboard";
import { InputAction } from "./InputAction";

/**
 * Тип для хранения привязок: действие -> массив кодов клавиш.
 * Массив нужен для поддержки альтернативных клавиш (например, W + ArrowUp).
 */
export type BindingMap = Map<InputAction, string[]>;

/**
 * Маппер абстрактных действий на физические клавиши.
 * Все контроллеры и системы запрашивают состояние через InputMapper,
 * а не через Keyboard напрямую.
 */
export class InputMapper {
	private bindings: Map<InputAction, string[]>;
	/** Виртуальные действия с сенсорного управления: удержание. */
	private readonly virtualDown = new Set<InputAction>();
	/** Виртуальные одноразовые нажатия (чипы, взаимодействие). */
	private readonly virtualPressed = new Set<InputAction>();

	/**
	 * @param bindings - Начальные привязки. По умолчанию используются дефолтные биндинги.
	 */
	constructor(bindings?: BindingMap) {
		this.bindings = bindings ?? InputMapper.createDefaultBindings();
	}

	/**
   * Дефолтные биндинги: WASD + стрелки для движения, Shift для даша и т.д.
   */
	private static createDefaultBindings(): BindingMap {
		return new Map<InputAction, string[]>([
			[InputAction.MoveUp, ['KeyW', 'ArrowUp']],
			[InputAction.MoveDown, ['KeyS', 'ArrowDown']],
			[InputAction.MoveLeft, ['KeyA', 'ArrowLeft']],
			[InputAction.MoveRight, ['KeyD', 'ArrowRight']],
			[InputAction.Dash, ['ShiftLeft', 'ShiftRight']],
			[InputAction.Chip1, ['Digit1', 'KeyQ']],
			[InputAction.Chip2, ['Digit2']],
			[InputAction.Chip3, ['Digit3']],
			[InputAction.Chip4, ['Digit4']],
			[InputAction.Chip5, ['Digit5']],
			[InputAction.Interact, ['KeyE']],
			[InputAction.Inventory, ['Tab']],
			[InputAction.Fullscreen, ['F12']],
			[InputAction.Admin, ['F9']],
		]);
	}

	/**
	 * Переопределяет привязку для действия (для будущего UI rebinding).
	 * @param action - Действие для переназначения.
	 * @param keys - Новый массив кодов клавиш.
	 */
	rebind(action: InputAction, keys: string[]): void {
		this.bindings.set(action, [...keys]);
	}

	/**
	 * Возвращает текущие привязки (для сохранения в localStorage или отображения в UI).
	 */
	getBindings(): ReadonlyMap<InputAction, string[]> {
		return this.bindings;
	}

	/**
	 * Проверяет, удерживается ли действие (любая из привязанных клавиш).
	 */
	isDown(action: InputAction): boolean {
		if (this.virtualDown.has(action)) return true;
		const keyboard = Keyboard.getInstance();
		const keys = this.bindings.get(action);
		if (!keys) return false;
		return keys.some((k) => keyboard.isKeyDown(k));
	}

	/**
	 * Проверяет, было ли действие нажато в этом кадре (одноразовое нажатие).
	 */
	isPressed(action: InputAction): boolean {
		if (this.virtualPressed.has(action)) return true;
		const keyboard = Keyboard.getInstance();
		const keys = this.bindings.get(action);
		if (!keys) return false;
		return keys.some((k) => keyboard.isKeyPressedOnce(k));
	}

	/**
	 * Виртуальное удержание действия (сенсорный джойстик/кнопка).
	 * @param action - Действие
	 * @param down - Удерживается ли оно сейчас
	 */
	setVirtualDown(action: InputAction, down: boolean): void {
		if (down) this.virtualDown.add(action);
		else this.virtualDown.delete(action);
	}

	/**
	 * Одноразовое виртуальное нажатие: сбрасывается в `update()`.
	 * @param action - Действие
	 */
	pressVirtual(action: InputAction): void {
		this.virtualPressed.add(action);
	}

	/**
	 * Сбрасывает одноразовые виртуальные нажатия (раз в кадр, вместе с клавиатурой).
	 */
	update(): void {
		this.virtualPressed.clear();
	}

	/**
	 * Снимает все виртуальные удержания (потеря фокуса, открытие окна).
	 */
	clearVirtual(): void {
		this.virtualDown.clear();
		this.virtualPressed.clear();
	}
}