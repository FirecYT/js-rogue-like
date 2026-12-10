import Engine from '../components/Engine';
import MouseInput from '../components/MouseInput';
import { Window } from './Window';
import { HudScreen } from './windows/HudScreen';
import { Tooltip } from './components/Tooltip';
import Entity from '../entities/Entity';

/**
 * Менеджер экранов и окон
 * Центральная точка управления всем UI
 */
export class ScreenManager {
	private windows: Window[] = [];
	private hud: HudScreen;
	private mouse: MouseInput;
	/**
	 * Сенсорный режим: «наведения» курсора нет, поэтому всплывающие
	 * подсказки не показываем — иначе последняя точка касания держит их
	 * открытыми навсегда.
	 */
	private touchMode = false;

	/**
	 * Создать менеджер экранов
	 * @param engine Движок игры
	 * @param mouse Входные данные мыши
	 * @param getControlledEntity Функция получения управляемой сущности
	 */
	constructor(
		private engine: Engine,
		mouse: MouseInput,
		getControlledEntity: () => Entity
	) {
		this.mouse = mouse;
		this.hud = new HudScreen(engine, getControlledEntity);
	}

	/**
	 * Открыть окно
	 * @param window Окно для открытия
	 */
	openWindow(window: Window): void {
		this.windows.push(window);
	}

	/**
	 * Закрыть окно
	 * @param window Окно для закрытия
	 */
	closeWindow(window: Window): void {
		const index = this.windows.indexOf(window);
		if (index !== -1) {
			this.windows.splice(index, 1);
		}
	}

	/**
	 * Проверяет, открыто ли окно указанного типа
	 * @param windowClass Класс окна для проверки
	 * @returns true, если такое окно открыто
	 */
	isWindowOpen<T extends Window>(
		windowClass: new (...args: never[]) => T
	): boolean {
		return this.windows.some((win) => win instanceof windowClass);
	}

	/**
	 * Закрывает все окна указанного типа
	 * @param windowClass Класс окна для закрытия
	 */
	closeWindowsOfType<T extends Window>(
		windowClass: new (...args: never[]) => T
	): void {
		for (let i = this.windows.length - 1; i >= 0; i--) {
			if (this.windows[i] instanceof windowClass) {
				this.windows.splice(i, 1);
			}
		}
	}

	/**
	 * Нужно ли ставить игру на паузу
	 * @returns true, если открыто хотя бы одно окно с паузой
	 */
	isGamePaused(): boolean {
		for (const window of this.windows) {
			if (window.causesPause) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Верхнее окно стека (для глобальных клавиш вроде Esc).
	 * @returns Верхнее окно или null
	 */
	getTopWindow(): Window | null {
		return this.windows.length ? this.windows[this.windows.length - 1] : null;
	}

	/**
	 * Список открытых окон (для отладки и смоук-тестов).
	 * @returns Массив открытых окон
	 */
	getWindows(): Window[] {
		return this.windows;
	}

	/**
	 * Обновляет HUD и все открытые окна (снизу вверх). Ввод мыши получает
	 * ТОЛЬКО верхнее окно: перекрытые окна не должны ловить клики сквозь
	 * модальное окно поверх них.
	 */
	update(): void {
		this.hud.update(this.mouse);
		for (let i = 0; i < this.windows.length; i++) {
			const isTop = i === this.windows.length - 1;
			this.windows[i].update(isTop ? this.mouse : this.getInertMouse());
		}
	}

	/** «Мёртвая» мышь для перекрытых окон: курсор вне экрана, ничего не нажато. */
	private inertMouse: MouseInput | null = null;
	private getInertMouse(): MouseInput {
		if (!this.inertMouse) {
			this.inertMouse = new MouseInput(document.createElement('canvas'));
			this.inertMouse.x = -9999;
			this.inertMouse.y = -9999;
			this.inertMouse.cx = -9999;
			this.inertMouse.cy = -9999;
		}
		return this.inertMouse;
	}

	/**
	 * Отрисовывает HUD и окна (снизу вверх); для верхнего окна — подсказку при наведении.
	 */
	render(): void {
		this.hud.render(this.engine.context);

		if (this.isGamePaused()) {
			// Затемнение фона под модальными окнами (один слой на весь стек).
			// Живые окна без паузы (админ-панель полигона) мир не затемняют.
			this.engine.context.fillStyle = '#0008';
			this.engine.context.fillRect(
				0,
				0,
				this.engine.canvas.width,
				this.engine.canvas.height
			);
		}
		for (const window of this.windows) {
			window.render(this.engine.context);
		}

		if (this.touchMode) return;

		if (this.windows.length > 0) {
			const tooltip = this.windows[this.windows.length - 1].getTooltip();
			if (tooltip) {
				Tooltip.render(
					this.engine.context,
					tooltip.text,
					this.mouse.x,
					this.mouse.y
				);
			}
		} else {
			// HUD-подсказки (статусы) доступны, когда модальных окон нет.
			const tooltip = this.hud.getTooltip();
			if (tooltip) {
				Tooltip.render(
					this.engine.context,
					tooltip.text,
					tooltip.x,
					tooltip.y
				);
			}
		}
	}

	/**
	 * Включает/выключает сенсорный режим интерфейса.
	 * @param value - true, если управление с тач-экрана
	 */
	setTouchMode(value: boolean): void {
		this.touchMode = value;
	}

	/**
	 * Получить ссылку на HUD
	 * @returns HUD-экран
	 */
	getHud(): HudScreen {
		return this.hud;
	}
}
