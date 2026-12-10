import { Window } from '../Window';
import { Label } from '../components/Label';
import { Button } from '../components/Button';
import { VerticalLayout } from '../containers/VerticalLayout';

/** Обработчики кнопок главного меню. */
export interface MainMenuHandlers {
	newRun: () => void;
	continueRun: () => void;
	journal: () => void;
	stats: () => void;
	settings: () => void;
}

/**
 * Главное меню: новый забег, продолжение из слота, журнал,
 * статистика и настройки поверх attract-камеры.
 *
 * Раскладка подстраивается под экран: на телефоне в портрете окно уже,
 * в ландшафте — компактнее по вертикали, чтобы все кнопки влезли.
 */
export class MainMenuWindow extends Window {
	/**
	 * @param canvasWidth - Ширина канваса
	 * @param canvasHeight - Высота канваса
	 * @param handlers - Обработчики кнопок
	 */
	constructor(
		canvasWidth: number,
		canvasHeight: number,
		handlers: MainMenuHandlers
	) {
		super();
		this.title = '';
		this.causesPause = true;

		const short = canvasHeight < 560;
		const narrow = canvasWidth < 480;
		const pad = short ? 14 : narrow ? 30 : 40;

		const layout = new VerticalLayout();
		layout.spacing = short ? 8 : 12;
		layout.padding = { top: pad, right: pad, bottom: pad, left: pad };

		const title = new Label('РУИНЫ ПУСТОТЫ');
		title.setFontSize(short ? 22 : 30);
		layout.addChild(title);
		const subtitle = new Label(
			'меню: новый забег продолжит историю мира',
			Math.min(320, canvasWidth - pad * 2)
		);
		subtitle.setFontSize(short ? 12 : 13);
		subtitle.setColor('#8899aa');
		layout.addChild(subtitle);

		const buttonWidth = Math.min(280, canvasWidth - pad * 2);
		const buttonHeight = short ? 32 : 36;
		const add = (text: string, onClick: () => void): void => {
			const button = new Button(text, buttonWidth, buttonHeight);
			button.setOnClick(onClick);
			layout.addChild(button);
		};
		add('Новый забег', handlers.newRun);
		add('Продолжить…', handlers.continueRun);
		add('Журнал', handlers.journal);
		add('Статистика', handlers.stats);
		add('Настройки', handlers.settings);

		this.root.addChild(layout);
		this.autoSize();
		// Окно не должно вылезать за края даже на узких экранах.
		this.width = Math.min(this.width, canvasWidth - 8);
		this.centerWindow(canvasWidth, canvasHeight);
		if (this.y < 6) this.y = 6;
		this.root.y = this.y;
	}
}
