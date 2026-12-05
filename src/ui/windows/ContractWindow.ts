import { Window } from '../Window';
import { Button } from '../components/Button';
import { Label } from '../components/Label';
import { VerticalLayout } from '../containers/VerticalLayout';
import { BLACK_BOX_CONTRACT, type ContractStage } from '../../content/contracts';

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

/**
 * Окно городского контракта: брокер предлагает вынести чёрный ящик из
 * бункера, а потом принимает его. Текст и доступное действие зависят от
 * этапа; сама логика — в `RegionFeatureSystem`.
 */
export class ContractWindow extends Window {
	private onCloseCallback: (() => void) | null = null;

	/**
	 * @param stage - Текущий этап контракта
	 * @param canvasWidth - Ширина канваса
	 * @param canvasHeight - Высота канваса
	 * @param onAction - Действие главной кнопки (взять/сдать)
	 */
	constructor(
		stage: ContractStage,
		canvasWidth: number,
		canvasHeight: number,
		private readonly onAction: (() => void) | null
	) {
		super();
		this.title = BLACK_BOX_CONTRACT.title;
		this.causesPause = true;

		const layout = new VerticalLayout();
		layout.spacing = 12;
		layout.padding = { top: 40, right: 24, bottom: 20, left: 24 };

		layout.addChild(new Label(`Брокер: «${BLACK_BOX_CONTRACT.giver}»`));
		layout.addChild(new Label(STAGE_TEXT[stage], 460));

		const actionLabel = STAGE_ACTION[stage];
		if (actionLabel && this.onAction) {
			const action = new Button(actionLabel, 220, 40);
			action.setOnClick(() => {
				this.onAction?.();
				this.onCloseCallback?.();
			});
			layout.addChild(action);
		}

		const close = new Button('Закрыть', 160, 36);
		close.setOnClick(() => this.onCloseCallback?.());
		layout.addChild(close);

		this.root.addChild(layout);
		this.autoSize();
		this.centerWindow(canvasWidth, canvasHeight);
	}

	/**
	 * Обработчик закрытия окна (система убирает его с экрана).
	 * @param callback - Колбэк закрытия
	 */
	setOnClose(callback: () => void): void {
		this.onCloseCallback = callback;
	}
}
