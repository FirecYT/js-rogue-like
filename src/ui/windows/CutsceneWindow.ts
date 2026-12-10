import { Window } from '../Window';
import { Button } from '../components/Button';
import { Label } from '../components/Label';
import MouseInput from '../../components/MouseInput';

/** Боковые отступы текста и подписи счётчика. */
const PAD_X = 30;
/** Отступ текста от верхней кромки окна. */
const PAD_TOP = 20;
/** Отступ кнопки от нижней кромки окна. */
const PAD_BOTTOM = 20;
/** Зазор между текстом и счётчиком, счётчиком и кнопкой. */
const GAP = 15;
/** Высота строки счётчика при 16px Arial. */
const COUNTER_HEIGHT = 22;
/** Высота кнопки «Далее». */
const BUTTON_HEIGHT = 35;
/** Размеры шрифта, которые пробуем, чтобы текст влез в экран. */
const FONT_SIZES = [16, 14, 12];

/**
 * Окно катсцены: отображает текстовые реплики одну за другой.
 * Поддерживает переход к следующей реплике по клику или клавише Interact.
 *
 * Окно прижато к низу экрана и растёт вверх под длину реплики: кнопка
 * «Далее» всегда остаётся на экране, в том числе в узком портретном режиме.
 */
export class CutsceneWindow extends Window {
	private lines: string[];
	private currentLine = 0;
	private nextButton: Button;
	private textLabel: Label;
	private counterLabel: Label;
	private onCompleteCallback: (() => void) | null = null;

	/**
	 * @param lines - Массив строк катсцены
	 * @param canvasWidth - Ширина канваса
	 * @param canvasHeight - Высота канваса
	 */
	constructor(
		lines: string[],
		private readonly canvasWidth: number,
		private readonly canvasHeight: number
	) {
		super();

		this.lines = lines;

		this.width = canvasWidth;
		this.title = '';
		// Катсцена останавливает симуляцию, пока игрок читает реплики.
		this.causesPause = true;

		this.textLabel = new Label(lines[0] ?? '', this.width - PAD_X * 2);
		this.counterLabel = new Label(`1/${lines.length}`);
		this.counterLabel.setColor('#444');

		this.nextButton = new Button('Далее ▶', 120, BUTTON_HEIGHT);
		this.nextButton.setOnClick(() => this.advance());

		this.createUI();
	}

	/**
	 * Создаёт элементы окна: текст реплики, счётчик, кнопку "Далее".
	 * Раскладка ручная (root — AbsoluteContainer), чтобы кнопка была
	 * привязана к низу окна, а не уезжала за экран вместе с текстом.
	 */
	private createUI(): void {
		this.root.children = [];

		this.textLabel.x = PAD_X;
		this.textLabel.y = PAD_TOP;
		this.counterLabel.x = PAD_X;
		this.nextButton.x = PAD_X;

		this.root.addChild(this.textLabel);
		this.root.addChild(this.counterLabel);
		this.root.addChild(this.nextButton);

		this.refit();
	}

	/**
	 * Пересчитывает высоту окна под текущую реплику и ставит счётчик с
	 * кнопкой у нижней кромки. На узком экране шрифт уменьшается, чтобы
	 * длинная реплика не выталкивала кнопку за пределы канваса.
	 */
	private refit(): void {
		const available = Math.max(
			1,
			this.canvasHeight -
				PAD_TOP -
				GAP -
				COUNTER_HEIGHT -
				GAP -
				BUTTON_HEIGHT -
				PAD_BOTTOM
		);

		for (const size of FONT_SIZES) {
			this.textLabel.setFontSize(size);
			if (this.textLabel.height <= available || size === FONT_SIZES[FONT_SIZES.length - 1]) {
				break;
			}
		}

		const textHeight = Math.min(this.textLabel.height, available);
		this.height = Math.min(
			this.canvasHeight,
			PAD_TOP + textHeight + GAP + COUNTER_HEIGHT + GAP + BUTTON_HEIGHT + PAD_BOTTOM
		);
		this.x = 0;
		this.y = this.canvasHeight - this.height;
		this.root.x = this.x;
		this.root.y = this.y;

		const buttonY = this.height - PAD_BOTTOM - BUTTON_HEIGHT;
		this.nextButton.y = buttonY;
		this.counterLabel.y = this.textLabel.y + textHeight + GAP;
	}

	/**
	 * Переходит к следующей реплике или завершает катсцену.
	 */
	private advance(): void {
		this.currentLine++;
		if (this.currentLine >= this.lines.length) {
			this.onCompleteCallback?.();
		} else {
			this.updateUI();
		}
	}

	/**
	 * Переходит к следующей реплике (публичный метод для вызова из CutsceneSystem).
	 */
	nextLine(): void {
		this.advance();
	}

	/**
	 * Обновляет текст и счётчик и пересобирает раскладку.
	 */
	private updateUI(): void {
		this.textLabel.setText(this.lines[this.currentLine] ?? '');
		this.counterLabel.setText(
			`${this.currentLine + 1}/${this.lines.length}`
		);
		this.refit();
	}

	/**
	 * Устанавливает обработчик завершения катсцены.
	 */
	setOnComplete(callback: () => void): void {
		this.onCompleteCallback = callback;
	}

	/**
	 * Обновление окна. Раскладка фиксирована при смене реплики, поэтому
	 * достаточно родительской обработки ввода.
	 */
	update(mouse: MouseInput): void {
		super.update(mouse);
	}

	/**
	 * Ширина окна на момент создания (для тестов раскладки).
	 * @returns Ширина канваса
	 */
	getCanvasWidth(): number {
		return this.canvasWidth;
	}
}
