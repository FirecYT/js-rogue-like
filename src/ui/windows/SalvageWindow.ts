import { Window } from '../Window';
import type Entity from '../../entities/Entity';
import type { SlotRef } from '../../components/Inventory';
import type { Item } from '../../items/Item';
import type { EconomyService } from '../../services/EconomyService';
import { salvageValue } from '../../content/economy';
import { Button } from '../components/Button';
import { Label } from '../components/Label';
import { HorizontalLayout } from '../containers/HorizontalLayout';
import { VerticalLayout } from '../containers/VerticalLayout';
import { ScrollView } from '../containers/ScrollView';

/** Русские подписи видов предметов. */
const KIND_TITLES: Record<Item['type'], string> = {
	weapon: 'оружие',
	modifier: 'модификатор',
	chip: 'чип',
};

/** Ширина списка (с запасом под ползунок). */
const LIST_WIDTH = 356;

/**
 * Окно городского скупщика: «банк добычи». Показывает всё, что лежит в
 * инвентаре, цену в ломе и позволяет разобрать вещь. Список
 * прокручивается через переиспользуемый `ScrollView`.
 *
 * Если разобрать последний ствол, скупщик оставляет табельный пистолет,
 * поэтому окно никогда не оставляет игрока без оружия.
 */
export class SalvageWindow extends Window {
	private onCloseCallback: (() => void) | null = null;
	private readonly lastCanvasWidth: number;
	private readonly lastCanvasHeight: number;
	private listScrollY = 0;
	private listView: ScrollView | null = null;

	/**
	 * @param actor - Управляемое тело
	 * @param economy - Экономика забега
	 * @param canvasWidth - Ширина канваса
	 * @param canvasHeight - Высота канваса
	 */
	constructor(
		private readonly actor: Entity,
		private readonly economy: EconomyService,
		canvasWidth: number,
		canvasHeight: number
	) {
		super();
		this.title = 'Скупщик лома';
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

	/** Пересобирает список после каждой продажи. */
	private createUI(): void {
		this.root.children = [];

		const layout = new VerticalLayout();
		layout.spacing = 8;
		layout.padding = { top: 38, right: 16, bottom: 14, left: 16 };

		const intro = new Label(
			'Скупщик платит ломом за всё, что ещё можно переплавить. Стволы он забирает тоже — но оставляет тебе табельный пистолет, чтобы пустота не застала тебя с пустыми руками.',
			LIST_WIDTH - 12
		);
		intro.setFontSize(11);
		intro.setColor('#cbd5e1');
		layout.addChild(intro);

		const balance = new Label(
			`Лом: ${this.economy.getScrap()} · репутация ${this.economy.getReputation()}`
		);
		balance.setFontSize(14);
		balance.setColor('#fbbf24');
		layout.addChild(balance);

		const list = new VerticalLayout();
		list.spacing = 4;
		const entries = this.collectEntries();

		if (entries.length === 0) {
			list.addChild(new Label('Сдавать нечего: инвентарь пуст.'));
		}

		for (const entry of entries) {
			const row = new HorizontalLayout();
			row.spacing = 6;

			const name = new Label(entry.item.name, 168);
			name.setFontSize(12);
			row.addChild(name);

			const kind = new Label(KIND_TITLES[entry.item.type], 86);
			kind.setFontSize(10);
			kind.setColor('#94a3b8');
			row.addChild(kind);

			const value = new Label(`+${salvageValue(entry.item)}`);
			value.setFontSize(12);
			value.setColor('#fbbf24');
			value.width = 34;
			row.addChild(value);

			const sell = new Button('Сдать', 66, 22);
			sell.setOnClick(() => {
				this.listScrollY = this.listView?.scrollY ?? 0;
				if (!this.economy.sellFromInventory(this.actor, entry.ref)) {
					return;
				}
				this.createUI();
			});
			row.addChild(sell);

			list.addChild(row);
		}

		const bodyHeight = Math.max(
			120,
			Math.min(280, this.lastCanvasHeight - 300)
		);
		const listView = new ScrollView(LIST_WIDTH, bodyHeight);
		listView.setContent(list);
		listView.scrollTo(this.listScrollY);
		this.listView = listView;
		layout.addChild(listView);

		const close = new Button('Закрыть', 160, 32);
		close.setOnClick(() => this.onCloseCallback?.());
		layout.addChild(close);

		this.root.addChild(layout);
		this.autoSize();
		this.centerWindow(this.lastCanvasWidth, this.lastCanvasHeight);
	}

	/** Все предметы инвентаря со ссылками на слоты. */
	private collectEntries(): { ref: SlotRef; item: Item }[] {
		const entries: { ref: SlotRef; item: Item }[] = [];
		const weapon = this.actor.inventory.weapon;
		if (weapon) {
			entries.push({ ref: { type: 'weapon', index: 0 }, item: weapon });
			weapon.modifierSlots.forEach((modifier, index) => {
				if (modifier) {
					entries.push({
						ref: { type: 'modifier', index },
						item: modifier,
					});
				}
			});
		}
		this.actor.inventory.chips.forEach((chip, index) => {
			if (chip) {
				entries.push({ ref: { type: 'chip', index }, item: chip });
			}
		});
		return entries;
	}
}
