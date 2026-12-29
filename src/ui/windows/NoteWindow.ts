import { Window } from '../Window';
import { Button } from '../components/Button';
import { Label } from '../components/Label';
import { VerticalLayout } from '../containers/VerticalLayout';
import { ScrollView } from '../containers/ScrollView';
import type { ScreenManager } from '../ScreenManager';

/**
 * Делит текст записки на непустые абзацы. Пустые строки отбрасываются:
 * окно не должно содержать пустых ярлыков.
 * @param text - Исходный текст записки
 * @returns Список непустых абзацев
 */
export function noteParagraphs(text: string): string[] {
	const result: string[] = [];
	for (const raw of text.split(/\r?\n/)) {
		const line = raw.trim();
		if (line.length > 0) result.push(line);
	}
	return result;
}

/** Данные записки для окна. */
export interface NoteContent {
	title: string;
	text: string;
}

/**
 * Окно записки/терминала: заголовок, прокручиваемый текст (длинные
 * записки листаются колесом, свайпом и ползунком) и кнопка закрытия.
 * Окно ставит игру на паузу; Esc закрывает его как верхнее окно.
 */
export class NoteWindow extends Window {
	private onCloseCallback: (() => void) | null = null;
	private readonly lastCanvasWidth: number;
	private readonly lastCanvasHeight: number;

	/**
	 * @param content - Заголовок и текст записки
	 * @param canvasWidth - Ширина канваса
	 * @param canvasHeight - Высота канваса
	 * @param onClose - Колбэк закрытия (необязательно)
	 */
	constructor(
		private readonly content: NoteContent,
		canvasWidth: number,
		canvasHeight: number,
		onClose?: () => void
	) {
		super();
		this.title = content.title;
		this.causesPause = true;
		this.onCloseCallback = onClose ?? null;
		this.lastCanvasWidth = canvasWidth;
		this.lastCanvasHeight = canvasHeight;
		this.createUI();
	}

	/**
	 * Обработчик закрытия окна (система убирает его с экрана).
	 * @param callback - Колбэк закрытия
	 */
	setOnClose(callback: () => void): void {
		this.onCloseCallback = callback;
	}

	/** Пересобирает окно под текущий размер канваса. */
	private createUI(): void {
		this.root.children = [];
		const pad = 18;
		const width = Math.min(560, Math.max(240, this.lastCanvasWidth - 24));
		const maxHeight = Math.max(220, this.lastCanvasHeight - 60);
		const innerWidth = Math.max(180, width - pad * 2);

		const layout = new VerticalLayout();
		layout.spacing = 10;
		layout.padding = { top: 40, right: pad, bottom: 16, left: pad };

		const contentLayout = new VerticalLayout();
		contentLayout.spacing = 8;
		const paragraphs = noteParagraphs(this.content.text);
		for (const paragraph of paragraphs) {
			contentLayout.addChild(
				new Label(paragraph, Math.max(120, innerWidth - 14))
			);
		}
		if (paragraphs.length === 0) {
			// Подстраховка: окно всё равно имеет осмысленную высоту.
			contentLayout.addChild(new Label('Текст не читается.', innerWidth));
		}

		const buttonArea = 34 + 12;
		const scrollHeight = Math.max(
			90,
			Math.min(contentLayout.height, maxHeight - 40 - 16 - buttonArea)
		);
		const scroll = new ScrollView(innerWidth, scrollHeight);
		scroll.setContent(contentLayout);

		layout.addChild(scroll);

		const close = new Button('Закрыть', 140, 34);
		close.setOnClick(() => this.onCloseCallback?.());
		layout.addChild(close);

		this.root.addChild(layout);
		this.autoSize();
		this.centerWindow(this.lastCanvasWidth, this.lastCanvasHeight);
	}
}

/**
 * Открывает окно записки поверх игры и настраивает закрытие через
 * менеджер экранов. Окно ставит игру на паузу и закрывается Esc/кнопкой.
 * @param screenManager - Менеджер окон
 * @param content - Заголовок и текст записки
 * @param canvasWidth - Ширина канваса
 * @param canvasHeight - Высота канваса
 * @returns Созданное окно
 */
export function presentNoteWindow(
	screenManager: ScreenManager,
	content: NoteContent,
	canvasWidth: number,
	canvasHeight: number
): NoteWindow {
	const win = new NoteWindow(content, canvasWidth, canvasHeight);
	win.setOnClose(() => screenManager.closeWindow(win));
	screenManager.openWindow(win);
	return win;
}
