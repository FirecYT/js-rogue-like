import { Window } from '../Window';
import { PickupItem } from '../../entities/PickupItem';
import type Entity from '../../entities/Entity';
import { Button } from '../components/Button';
import { Label } from '../components/Label';
import { ItemSlot } from '../components/ItemSlot';
import { isChip } from '../../items/Chip';
import { isWeapon } from '../../items/Weapon';
import { isModifier } from '../../items/modifiers/Modifier';
import { Item } from '../../items/Item';
import { VerticalLayout } from '../containers/VerticalLayout';
import { HorizontalLayout } from '../containers/HorizontalLayout';
import {
	describeItemStats,
	statusGlossary,
} from '../../items/ItemStats';
import { getItemDefinition } from '../../content/items/definitions';

/** Русские подписи видов предметов. */
const KIND_TITLES: Record<Item['type'], string> = {
	weapon: 'оружие',
	modifier: 'модификатор',
	chip: 'чип',
};

/**
 * Окно выбора слота для подбираемого предмета
 */
export class PickupWindow extends Window {
	private pickupItem: PickupItem;
	private entity: Entity;
	private onConfirmCallback: ((slotIndex: number) => void) | null = null;
	private onCancelCallback: (() => void) | null = null;
	private slots: ItemSlot[] = [];

	/**
	 * Создать окно подбора предмета
	 * @param pickupItem Подбираемый предмет
	 * @param entity Управляемая сущность
	 * @param canvasWidth Ширина канваса
	 * @param canvasHeight Высота канваса
	 */
	constructor(
		pickupItem: PickupItem,
		entity: Entity,
		canvasWidth: number,
		canvasHeight: number
	) {
		super();

		this.pickupItem = pickupItem;
		this.entity = entity;

		this.x = (canvasWidth - 400) / 2;
		this.y = (canvasHeight - 300) / 2;
		this.width = 400;
		this.height = 300;
		this.title = 'Выбор слота';
		this.causesPause = true;

		this.createUI();
		this.autoSize();
		this.centerWindow(canvasWidth, canvasHeight);
	}

	/**
	 * Создаёт элементы окна: метка, слоты текущих предметов, слот подбираемого предмета, кнопка «Пропустить».
	 */
	private createUI(): void {
		this.root.children = [];

		const layout = new VerticalLayout();
		layout.spacing = 10;
		layout.padding = { top: 40, right: 12, bottom: 16, left: 12 };

		const instructionLabel = new Label(
			`Выберите слот для размещения: ${KIND_TITLES[this.pickupItem.item.type]}`
		);
		layout.addChild(instructionLabel);

		const body = new HorizontalLayout();
		body.spacing = 10;

		// Левая колонка: слоты и кнопка отказа.
		const choiceLayout = new VerticalLayout();
		choiceLayout.spacing = 4;

		const currentLabel = new Label(`Текущие слоты:`);
		choiceLayout.addChild(currentLabel);

		const currentSlotsLayout = new HorizontalLayout();
		currentSlotsLayout.spacing = 4;
		let numSlots = 0;
		if (isWeapon(this.pickupItem.item)) {
			numSlots = 1;
		} else if (isModifier(this.pickupItem.item)) {
			numSlots = this.entity.inventory.weapon?.modifierSlots.length || 0;
		} else if (isChip(this.pickupItem.item)) {
			numSlots = 5;
		}

		this.slots = [];
		for (let i = 0; i < numSlots; i++) {
			let item: Item | null = null;

			if (isWeapon(this.pickupItem.item)) {
				item = this.entity.inventory.weapon;
			} else if (isModifier(this.pickupItem.item)) {
				item = this.entity.inventory.weapon?.modifierSlots[i] ?? null;
			} else if (isChip(this.pickupItem.item)) {
				item = this.entity.inventory.chips[i];
			}

			const slot = new ItemSlot(44, 44, item);

			currentSlotsLayout.addChild(slot);

			this.slots.push(slot);
		}

		choiceLayout.addChild(currentSlotsLayout);

		const pickupLabel = new Label(`Подбираемый предмет:`);
		choiceLayout.addChild(pickupLabel);

		const pickupSlot = new ItemSlot(44, 44, this.pickupItem.item);

		choiceLayout.addChild(pickupSlot);

		const skipButton = new Button(
			'Пропустить',
			Math.max(140, choiceLayout.width),
			32
		);
		skipButton.setOnClick(() => {
			if (this.onCancelCallback) {
				this.onCancelCallback();
			}
		});
		choiceLayout.addChild(skipButton);

		body.addChild(choiceLayout);

		// Правая колонка: лор и технические данные — игрок видит, что берёт.
		const info = new VerticalLayout();
		info.spacing = 4;

		const item = this.pickupItem.item;
		const itemName = new Label(item.name, 220);
		itemName.setFontSize(16);
		info.addChild(itemName);

		const lore = getItemDefinition(item.id)?.description;
		if (lore) {
			const loreLabel = new Label(lore, 220);
			loreLabel.setFontSize(11);
			loreLabel.setColor('#cbd5e1');
			info.addChild(loreLabel);
		}

		const stats = describeItemStats(item);
		if (stats.lines.length > 0) {
			const statsLabel = new Label(stats.lines.join('\n'), 220);
			statsLabel.setFontSize(11);
			statsLabel.setColor('#e2e8f0');
			info.addChild(statsLabel);
		}

		const glossary = statusGlossary(stats.statuses);
		if (glossary.length > 0) {
			const glossaryLabel = new Label(glossary.join('\n'), 220);
			glossaryLabel.setFontSize(10);
			glossaryLabel.setColor('#94a3b8');
			info.addChild(glossaryLabel);
		}

		body.addChild(info);
		layout.addChild(body);

		this.root.addChild(layout);
	}

	/**
	 * Установить обработчик подтверждения выбора слота
	 * @param callback Функция, вызываемая при подтверждении (получает индекс слота)
	 */
	setOnConfirm(callback: (slotIndex: number) => void): void {
		this.onConfirmCallback = callback;
	}

	/**
	 * Установить обработчик отмены
	 * @param callback Функция, вызываемая при отмене
	 */
	setOnCancel(callback: () => void): void {
		this.onCancelCallback = callback;
	}

	/**
	 * Обработка клика внутри окна
	 * @param mouseX Координата клика по оси X
	 * @param mouseY Координата клика по оси Y
	 */
	handleClick(mouseX: number, mouseY: number): void {
		for (let i = 0; i < this.slots.length; i++) {
			const slot = this.slots[i];
			const { x: slotX, y: slotY } = slot.getGlobalPosition();

			if (
				mouseX >= slotX &&
				mouseX <= slotX + slot.width &&
				mouseY >= slotY &&
				mouseY <= slotY + slot.height
			) {
				if (this.onConfirmCallback) {
					this.onConfirmCallback(i);
				}
				break;
			}
		}
	}
}
