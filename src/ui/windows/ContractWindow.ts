import { Window } from '../Window';
import { Button } from '../components/Button';
import { Label } from '../components/Label';
import { VerticalLayout } from '../containers/VerticalLayout';
import { BLACK_BOX_CONTRACT, type ContractStage } from '../../content/contracts';
import type { EconomyService } from '../../services/EconomyService';
import { DATA_RULES } from '../../content/economy';

/** Текст окна для каждого этапа контракта. */
const STAGE_TEXT: Record<ContractStage, string> = {
	available: BLACK_BOX_CONTRACT.offer,
	accepted: BLACK_BOX_CONTRACT.active,
	box_taken: BLACK_BOX_CONTRACT.carrying,
	completed: BLACK_BOX_CONTRACT.completed,
};

/** Подпись главной кнопки для этапа (null — только «Закрыть»). */
const STAGE_ACTION: Record<ContractStage, string | null> = {
	available: 'Взять контракт',
	accepted: null,
	box_taken: 'Сдать ящик',
	completed: null,
};

/** Ширина текстовой колонки окна. */
const TEXT_WIDTH = 460;

/**
 * Окно городского брокера: он предлагает вынести чёрный ящик из бункера,
 * принимает его и торгует сведениями. Данные — второй ресурс: брокер
 * сбивает автоматику со следа и откатывает шаг угрозы.
 */
export class ContractWindow extends Window {
	private onCloseCallback: (() => void) | null = null;
	private readonly lastCanvasWidth: number;
	private readonly lastCanvasHeight: number;

	/**
	 * @param stage - Текущий этап контракта
	 * @param economy - Экономика забега (лом, данные, тишина)
	 * @param canvasWidth - Ширина канваса
	 * @param canvasHeight - Высота канваса
	 * @param onAction - Действие главной кнопки (взять/сдать)
	 */
	constructor(
		private readonly stage: ContractStage,
		private readonly economy: EconomyService,
		canvasWidth: number,
		canvasHeight: number,
		private readonly onAction: (() => void) | null
	) {
		super();
		this.title = 'Брокер города';
		this.causesPause = true;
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

	/** Пересобирает окно под текущий запас данных и число покупок тишины. */
	private createUI(): void {
		this.root.children = [];

		const layout = new VerticalLayout();
		layout.spacing = 12;
		layout.padding = { top: 40, right: 24, bottom: 20, left: 24 };

		layout.addChild(new Label(`Брокер: «${BLACK_BOX_CONTRACT.giver}»`));
		layout.addChild(new Label(STAGE_TEXT[this.stage], TEXT_WIDTH));

		const actionLabel = STAGE_ACTION[this.stage];
		if (actionLabel && this.onAction) {
			const action = new Button(actionLabel, 220, 40);
			action.setOnClick(() => {
				this.onAction?.();
				this.onCloseCallback?.();
			});
			layout.addChild(action);
		}

		layout.addChild(this.createDataSection());

		const close = new Button('Закрыть', 160, 36);
		close.setOnClick(() => this.onCloseCallback?.());
		layout.addChild(close);

		this.root.addChild(layout);
		this.autoSize();
		this.centerWindow(this.lastCanvasWidth, this.lastCanvasHeight);
	}

	/**
	 * Секция сведений: данные и «тишина» — единственный способ откатить
	 * угрозу долгого забега.
	 */
	private createDataSection(): VerticalLayout {
		const section = new VerticalLayout();
		section.spacing = 6;

		const calm = this.economy.getCalm();
		const maxCalm = DATA_RULES.maxCalm;
		const cost = this.economy.calmCost();
		const data = this.economy.getData();

		const stats = new Label(
			`Данные: ${data}\n` +
				`Тишина: ${calm} / ${maxCalm} · цена ${cost} данных за шаг`,
			TEXT_WIDTH
		);
		stats.setFontSize(12);
		stats.setColor('#a5f3fc');
		section.addChild(stats);
		section.addChild(
			this.hint(
				'Тишина действует до конца забега: каждый шаг угрозы откатывается навсегда.'
			)
		);

		if (calm >= maxCalm) {
			section.addChild(
				this.hint(
					'Больше брокер не поможет: автоматика запомнила твой почерк.'
				)
			);
			return section;
		}

		const calmButton = new Button(
			`Сбить след: −1 шаг угрозы (${cost} данных)`,
			320,
			34
		);
		calmButton.setOnClick(() => {
			if (!this.economy.buyCalm()) return;
			this.createUI();
		});
		section.addChild(calmButton);

		if (data < cost) {
			section.addChild(
				this.hint(
					'Не хватает данных. Цифровые тела, терминалы и боссы оставляют их.'
				)
			);
		}

		return section;
	}

	/** Мелкая подсказка под кнопкой. */
	private hint(text: string): Label {
		const label = new Label(text, TEXT_WIDTH);
		label.setFontSize(11);
		label.setColor('#94a3b8');
		return label;
	}
}
