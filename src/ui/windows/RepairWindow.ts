import { Window } from '../Window';
import type Entity from '../../entities/Entity';
import { Button } from '../components/Button';
import { Label } from '../components/Label';
import { VerticalLayout } from '../containers/VerticalLayout';
import type { EconomyService } from '../../services/EconomyService';

/** Ширина текстовой колонки окна. */
const TEXT_WIDTH = 320;

/**
 * Окно городского ремонтника: полный ремонт тела за лом и покупка
 * постоянного укрепления корпуса. Цены и действия живут в
 * `EconomyService`, окно только показывает их и пересобирается после
 * каждой операции.
 */
export class RepairWindow extends Window {
	private onCloseCallback: (() => void) | null = null;
	private readonly lastCanvasWidth: number;
	private readonly lastCanvasHeight: number;

	/**
	 * @param actor - Управляемое тело
	 * @param economy - Экономика забега
	 * @param canvasWidth - Ширина канваса
	 * @param canvasHeight - Высота канваса
	 * @param threat - Текущий шаг угрозы: город берёт военный сбор
	 */
	constructor(
		private readonly actor: Entity,
		private readonly economy: EconomyService,
		canvasWidth: number,
		canvasHeight: number,
		private readonly threat = 0
	) {
		super();
		this.title = 'Ремонтник';
		this.causesPause = true;
		this.lastCanvasWidth = canvasWidth;
		this.lastCanvasHeight = canvasHeight;
		this.createUI();
	}

	/**
	 * Обработчик закрытия окна.
	 * @param callback - Колбэк закрытия
	 */
	setOnClose(callback: () => void): void {
		this.onCloseCallback = callback;
	}

	/** Пересобирает окно под текущее HP и запас лома. */
	private createUI(): void {
		this.root.children = [];

		const layout = new VerticalLayout();
		layout.spacing = 8;
		layout.padding = { top: 38, right: 20, bottom: 16, left: 20 };

		layout.addChild(
			new Label(
				'Ремонтник обходит корпус без сантиментов: сначала считает царапины, потом — сколько лома у тебя есть.',
				TEXT_WIDTH
			)
		);

		const hp = this.actor.getHP();
		const missing = Math.max(0, this.actor.maxHP - hp);
		const scrap = this.economy.getScrap();
		const surcharge = this.economy.getThreatSurcharge(this.threat);

		const stats = new Label(
			`Корпус: ${hp} / ${this.actor.maxHP} HP\n` +
				`Лом: ${scrap}\n` +
				`Укреплений куплено: ${this.economy.getUpgrades()}\n` +
				`Репутация: ${this.economy.getReputation()} · скидка ${Math.round(
					this.economy.getDiscount() * 100
				)}%` +
				(surcharge > 0
					? `\nОсада: +${Math.round(surcharge * 100)}% к ценам города`
					: ''),
			TEXT_WIDTH
		);
		stats.setFontSize(12);
		stats.setColor('#e2e8f0');
		layout.addChild(stats);

		const repairCost = this.economy.repairCost(missing, this.threat);
		if (missing > 0) {
			const repair = new Button(
				`Ремонт: ${repairCost} лома (+${missing} HP)`,
				280,
				34
			);
			repair.setOnClick(() => {
				if (this.economy.repair(this.actor, this.threat) <= 0) return;
				this.createUI();
			});
			layout.addChild(repair);
			if (scrap < repairCost) {
				layout.addChild(this.hint('Не хватает лома. Скупщик принимает добычу.'));
			}
		} else {
			layout.addChild(this.hint('Корпус цел: ремонтировать нечего.'));
		}

		const reinforceCost = this.economy.reinforceCost(this.threat);
		const gain = this.economy.reinforceGain(this.actor);
		const reinforce = new Button(
			`Укрепить корпус: ${reinforceCost} лома (+${gain} max HP)`,
			280,
			34
		);
		reinforce.setOnClick(() => {
			if (this.economy.reinforce(this.actor, this.threat) <= 0) return;
			this.createUI();
		});
		layout.addChild(reinforce);
		if (scrap < reinforceCost) {
			layout.addChild(this.hint('На укрепление пока не хватает.'));
		}

		const close = new Button('Закрыть', 160, 32);
		close.setOnClick(() => this.onCloseCallback?.());
		layout.addChild(close);

		this.root.addChild(layout);
		this.autoSize();
		this.centerWindow(this.lastCanvasWidth, this.lastCanvasHeight);
	}

	/** Мелкая подсказка под кнопкой. */
	private hint(text: string): Label {
		const label = new Label(text, TEXT_WIDTH);
		label.setFontSize(11);
		label.setColor('#94a3b8');
		return label;
	}
}
