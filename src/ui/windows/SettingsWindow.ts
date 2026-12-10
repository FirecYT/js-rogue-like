import { Window } from '../Window';
import { Label } from '../components/Label';
import { Button } from '../components/Button';
import { VerticalLayout } from '../containers/VerticalLayout';
import { HorizontalLayout } from '../containers/HorizontalLayout';
import { ScrollView } from '../containers/ScrollView';
import { InputAction } from '../../input/InputAction';
import type { InputMapper } from '../../input/InputMapper';
import {
	settingsState,
	saveSettings,
	type Settings,
} from '../../services/SettingsService';

/** Подписи действий для списка переназначения. */
const ACTION_TITLES: [InputAction, string][] = [
	[InputAction.MoveUp, 'Вверх'],
	[InputAction.MoveDown, 'Вниз'],
	[InputAction.MoveLeft, 'Влево'],
	[InputAction.MoveRight, 'Вправо'],
	[InputAction.Dash, 'Рывок'],
	[InputAction.Interact, 'Взаимодействие'],
	[InputAction.Inventory, 'Инвентарь'],
	[InputAction.Chip1, 'Чип 1'],
	[InputAction.Chip2, 'Чип 2'],
	[InputAction.Chip3, 'Чип 3'],
	[InputAction.Chip4, 'Чип 4'],
	[InputAction.Chip5, 'Чип 5'],
];

/**
 * Настройки: переназначение клавиш, пределы отдаления камеры, дальность
 * рендера, тумблеры HUD и debug-оверлей. Изменения применяются сразу
 * и сохраняются в localStorage.
 */
export class SettingsWindow extends Window {
	private listening: InputAction | null = null;
	private keyListener: ((e: KeyboardEvent) => void) | null = null;

	/**
	 * @param input - Маппер действий (для переназначения клавиш)
	 * @param canvasWidth - Ширина канваса
	 * @param canvasHeight - Высота канваса
	 * @param applyCamera - Применить минимальный зум сразу
	 * @param applyRenderRadius - Применить радиус загрузки чанков сразу
	 * @param onBack - Закрыть окно
	 */
	constructor(
		private readonly input: InputMapper,
		canvasWidth: number,
		canvasHeight: number,
		private readonly applyCamera: (minZoom: number) => void,
		private readonly applyRenderRadius: (radius: number) => void,
		private readonly onBack: () => void
	) {
		super();
		this.title = 'Настройки';
		this.causesPause = true;
		this.lastCanvasWidth = canvasWidth;
		this.lastCanvasHeight = canvasHeight;
		this.createUI();
	}

	private lastCanvasWidth = 0;
	private lastCanvasHeight = 0;

	/** Текущие настройки процесса. */
	private get settings(): Settings {
		return settingsState.current;
	}

	/** Сохраняет настройки и пересобирает окно. */
	private commit(): void {
		saveSettings(this.settings);
		this.createUI();
	}

	private createUI(): void {
		this.stopListening();
		this.root.children = [];
		const canvasWidth = this.lastCanvasWidth;
		const canvasHeight = this.lastCanvasHeight;
		const compact = canvasWidth < 700 || canvasHeight < 560;
		const labelWidth = compact ? 120 : 160;
		const keyButtonWidth = compact
			? Math.max(110, Math.min(200, canvasWidth - labelWidth - 80))
			: 200;
		const wideLabelWidth = Math.min(compact ? 220 : 300, canvasWidth - 150);
		const chipLabelWidth = compact ? 106 : 220;
		const chipButtonWidth = compact ? 100 : 130;
		const rowHeight = compact ? 28 : 24;

		const layout = new VerticalLayout();
		layout.spacing = 6;
		layout.padding = {
			top: 40,
			right: compact ? 12 : 24,
			bottom: 10,
			left: compact ? 12 : 24,
		};

		const header = new Label('Управление');
		header.setFontSize(18);
		layout.addChild(header);

		for (const [action, title] of ACTION_TITLES) {
			const row = new HorizontalLayout();
			row.spacing = 10;
			const label = new Label(title, labelWidth);
			row.addChild(label);
			const keys = this.input.getBindings().get(action) ?? [];
			const button = new Button(
				this.listening === action ? 'нажмите клавишу…' : keys.join(' / '),
				keyButtonWidth,
				rowHeight
			);
			button.setOnClick(() => this.startListening(action));
			row.addChild(button);
			layout.addChild(row);
		}

		const renderHeader = new Label('Камера и рендер');
		renderHeader.setFontSize(18);
		layout.addChild(renderHeader);
		layout.addChild(this.stepperRow(
			`Отдаление камеры (мин. зум): ${this.settings.minZoom.toFixed(2)}`,
			wideLabelWidth,
			rowHeight,
			() => {
				this.settings.minZoom = Math.min(0.5, this.settings.minZoom + 0.05);
				this.applyCamera(this.settings.minZoom);
				this.commit();
			},
			() => {
				this.settings.minZoom = Math.max(0.1, this.settings.minZoom - 0.05);
				this.applyCamera(this.settings.minZoom);
				this.commit();
			}
		));
		layout.addChild(this.stepperRow(
			`Дальность рендера (чанков): ${this.settings.renderRadius}`,
			wideLabelWidth,
			rowHeight,
			() => {
				this.settings.renderRadius = Math.min(14, this.settings.renderRadius + 2);
				this.applyRenderRadius(this.settings.renderRadius);
				this.commit();
			},
			() => {
				this.settings.renderRadius = Math.max(6, this.settings.renderRadius - 2);
				this.applyRenderRadius(this.settings.renderRadius);
				this.commit();
			}
		));

		const hudHeader = new Label('Интерфейс');
		hudHeader.setFontSize(18);
		layout.addChild(hudHeader);
		layout.addChild(this.toggleRow('Метка региона', 'zoneLabel', wideLabelWidth, rowHeight));
		layout.addChild(this.toggleRow('Полоски HP врагов', 'hpBars', wideLabelWidth, rowHeight));
		layout.addChild(this.toggleRow('Всплывающие тексты', 'floatingTexts', wideLabelWidth, rowHeight));
		layout.addChild(this.toggleRow('Оверлей FPS/чанков', 'debugOverlay', wideLabelWidth, rowHeight));

		const chipsHeader = new Label('Чипы');
		chipsHeader.setFontSize(18);
		layout.addChild(chipsHeader);
		layout.addChild(this.chipActivationRow(chipLabelWidth, chipButtonWidth, rowHeight, compact));

		// Кнопка «Назад» закреплена снизу, остальное — в прокручиваемой
		// области: на телефоне настройки не влезают в экран целиком.
		const back = new Button('Назад', 140, 30);
		back.setOnClick(() => {
			this.stopListening();
			this.onBack();
		});

		const backArea = 48;
		const titleHeight = 30;
		const contentWidth = layout.width;
		const contentHeight = layout.height;
		const windowWidth = Math.min(contentWidth, canvasWidth - 8);
		const scrollHeight = Math.min(
			contentHeight,
			Math.max(160, canvasHeight - 8 - backArea - titleHeight)
		);
		this.width = windowWidth;
		this.height = titleHeight + scrollHeight + backArea;

		const scroll = new ScrollView(windowWidth, scrollHeight);
		scroll.setContent(layout);
		scroll.y = titleHeight;
		this.root.addChild(scroll);

		back.x = Math.round((windowWidth - back.width) / 2);
		back.y =
			titleHeight + scrollHeight + Math.round((backArea - back.height) / 2);
		this.root.addChild(back);

		this.centerWindow(canvasWidth, canvasHeight);
		if (this.y < 4) {
			this.y = 4;
			this.root.y = this.y;
		}
	}

	/** Строка «подпись + минус/плюс» для числовых настроек. */
	private stepperRow(
		title: string,
		labelWidth: number,
		rowHeight: number,
		dec: () => void,
		inc: () => void
	): HorizontalLayout {
		const row = new HorizontalLayout();
		row.spacing = 8;
		row.addChild(new Label(title, labelWidth));
		const minus = new Button('−', 34, rowHeight);
		minus.setOnClick(dec);
		row.addChild(minus);
		const plus = new Button('+', 34, rowHeight);
		plus.setOnClick(inc);
		row.addChild(plus);
		return row;
	}

	/** Строка с тумблером настройки HUD. */
	private toggleRow(
		title: string,
		key: 'zoneLabel' | 'hpBars' | 'floatingTexts' | 'debugOverlay',
		labelWidth: number,
		rowHeight: number
	): HorizontalLayout {
		const row = new HorizontalLayout();
		row.spacing = 8;
		row.addChild(new Label(title, labelWidth));
		const value =
			key === 'debugOverlay' ? this.settings.debugOverlay : this.settings.hud[key];
		const button = new Button(value ? 'ВКЛ' : 'ВЫКЛ', 70, rowHeight);
		button.setOnClick(() => {
			if (key === 'debugOverlay') {
				this.settings.debugOverlay = !this.settings.debugOverlay;
			} else {
				this.settings.hud[key] = !this.settings.hud[key];
			}
			this.commit();
		});
		row.addChild(button);
		return row;
	}

	/** Строка выбора режима Shift для нескольких Dash-чипов. */
	private chipActivationRow(
		labelWidth: number,
		buttonWidth: number,
		rowHeight: number,
		compact = false
	): HorizontalLayout {
		const row = new HorizontalLayout();
		row.spacing = 8;
		row.addChild(
			new Label(compact ? 'Активация Dash' : 'Активация Dash-чипов', labelWidth)
		);

		const options: {
			value: Settings['chipActivation'];
			title: string;
		}[] = [
			{
				value: 'sequential',
				title: compact ? 'По одному' : 'Последовательно',
			},
			{
				value: 'parallel',
				title: compact ? 'Все сразу' : 'Параллельно',
			},
		];
		for (const option of options) {
			const active = this.settings.chipActivation === option.value;
			const button = new Button(
				active ? `[${option.title}]` : option.title,
				buttonWidth,
				rowHeight
			);
			button.setOnClick(() => {
				if (this.settings.chipActivation === option.value) return;
				this.settings.chipActivation = option.value;
				this.commit();
			});
			row.addChild(button);
		}
		return row;
	}

	/** Начинает ожидание клавиши для действия. */
	private startListening(action: InputAction): void {
		this.listening = action;
		this.createUI();
		this.keyListener = (e: KeyboardEvent) => {
			e.preventDefault();
			this.input.rebind(action, [e.code]);
			this.settings.bindings[action] = [e.code];
			this.commit();
		};
		window.addEventListener('keydown', this.keyListener, { once: true });
	}

	/** Снимает ожидание клавиши (если окно закрывается/пересобирается). */
	private stopListening(): void {
		if (this.keyListener) {
			window.removeEventListener('keydown', this.keyListener);
			this.keyListener = null;
		}
		this.listening = null;
	}

	/** Освобождает слушатель клавиши при закрытии окна. */
	dispose(): void {
		this.stopListening();
	}
}
