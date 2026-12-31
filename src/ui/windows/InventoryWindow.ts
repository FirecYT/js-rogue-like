import { Window } from '../Window';
import type Entity from '../../entities/Entity';
import type { SlotRef } from '../../components/Inventory';
import { Button } from '../components/Button';
import { Label } from '../components/Label';
import { ItemSlot } from '../components/ItemSlot';
import { VerticalLayout } from '../containers/VerticalLayout';
import { HorizontalLayout } from '../containers/HorizontalLayout';
import type { Item } from '../../items/Item';
import type { PickupItem } from '../../entities/PickupItem';
import { createPickupFromItem } from '../../utils';
import type MouseInput from '../../components/MouseInput';
import { StatusStrip } from '../components/StatusStrip';
import { MUTATIONS, type MutationId } from '../../content/mutations';
import { getStat, effectiveArmor } from '../../passives/stats';

/** Слот окна вместе со ссылкой на слот инвентаря. */
interface BoundSlot {
	slot: ItemSlot;
	ref: SlotRef;
}

/** Раскладка окна инвентаря под высоту экрана. */
interface InventoryMetrics {
	slotSize: number;
	weaponSlotSize: number;
	columnGap: number;
	rowGap: number;
	padding: { top: number; right: number; bottom: number; left: number };
	/** Отступ между крупными блоками окна. */
	layoutSpacing: number;
	closeButtonHeight: number;
	/** Сколько слотов чипов в одном столбце сетки (`null` — один столбец). */
	chipColumnLength: number | null;
}

const DESKTOP_INVENTORY: InventoryMetrics = {
	slotSize: 56,
	weaponSlotSize: 80,
	columnGap: 28,
	rowGap: 8,
	padding: { top: 40, right: 20, bottom: 20, left: 20 },
	layoutSpacing: 10,
	closeButtonHeight: 40,
	chipColumnLength: null,
};

const COMPACT_INVENTORY: InventoryMetrics = {
	slotSize: 40,
	weaponSlotSize: 56,
	columnGap: 12,
	rowGap: 6,
	padding: { top: 34, right: 12, bottom: 10, left: 12 },
	layoutSpacing: 6,
	closeButtonHeight: 34,
	chipColumnLength: 3,
};

/** Высота экрана, после которой окно переходит в компактную раскладку. */
const COMPACT_MAX_HEIGHT = 560;

/**
 * Строка характеристик текущего тела: HP, скорость и броня.
 * @param entity - Тело, чей инвентарь открыт
 */
export function formatBodyStats(entity: Entity): string {
	const hp = Math.ceil(entity.getHP());
	const speed = getStat(entity, 'speed').toFixed(1);
	return `HP ${hp}/${entity.maxHP} · скорость ${speed} · броня ${effectiveArmor(entity)}`;
}

/**
 * Окно инвентаря с перетаскиванием предметов.
 * Раскладка — три колонки: оружие | модификаторы оружия | чипы.
 * Слоты окна — чистое представление инвентаря сущности (single source of truth):
 * содержимое читается каждый кадр через inventory.getAt, а все изменения
 * выполняются доменными методами (swapSlots/removeAt). Локальной копии предметов нет.
 */
export class InventoryWindow extends Window {
	private onCloseCallback: (() => void) | null = null;
	private onItemDropped: ((pickup: PickupItem) => void) | null = null;

	private boundSlots: BoundSlot[] = [];

	/** Ссылка на слот, из которого начато перетаскивание, и сам предмет. */
	private dragRef: SlotRef | null = null;
	private dragItem: Item | null = null;
	/** Слот-цель под курсором (для подсветки). */
	private dropTarget: BoundSlot | null = null;

	/** Позиция курсора на последний update (для отрисовки «в руке»). */
	private lastMousePos = { x: 0, y: 0 };

	/** Ряд статусов с раскрывающимися подсказками. */
	private readonly statusStrip = new StatusStrip();
	private statusHint: Label | null = null;
	/** Сводка характеристик текущего тела (HP, скорость, броня). */
	private bodyStatsLabel: Label | null = null;
	/** Размер канваса на момент открытия (для компактной раскладки). */
	private lastCanvasHeight = 0;

	/**
	 * @param entity - Сущность, чей инвентарь отображается
	 * @param canvasWidth - Ширина канваса
	 * @param canvasHeight - Высота канваса
	 */
	constructor(
		private readonly entity: Entity,
		canvasWidth: number,
		canvasHeight: number
	) {
		super();

		this.title = 'Инвентарь';
		this.causesPause = true;
		this.lastCanvasHeight = canvasHeight;

		this.createUI();
		this.autoSize();
		this.centerWindow(canvasWidth, canvasHeight);
	}

	/**
	 * Создаёт три колонки: оружие (со справкой о снаряде), модификаторы
	 * текущего оружия и чипы.
	 */
	private createUI(): void {
		this.root.children = [];
		this.boundSlots = [];

		// На телефоне в ландшафте окно должно влезть в 390 px по высоте:
		// слоты и отступы компактнее, иначе «Закрыть» уезжает за экран.
		const compact = this.lastCanvasHeight < COMPACT_MAX_HEIGHT;
		const metrics = compact ? COMPACT_INVENTORY : DESKTOP_INVENTORY;
		const { slotSize, weaponSlotSize } = metrics;

		const layout = new VerticalLayout();
		layout.spacing = metrics.layoutSpacing;
		layout.padding = { ...metrics.padding };

		// Характеристики текущего тела: после вселения это может быть не
		// стартовый игрок, поэтому цифры берутся из живой сущности.
		const bodyRow = new HorizontalLayout();
		bodyRow.spacing = 10;
		bodyRow.addChild(new Label('Тело:'));
		this.bodyStatsLabel = new Label(this.bodyStatsText());
		this.bodyStatsLabel.setColor('#cbd5e1');
		bodyRow.addChild(this.bodyStatsLabel);
		layout.addChild(bodyRow);

		const inventory = this.entity.inventory;
		const columns = new HorizontalLayout();
		columns.spacing = metrics.columnGap;

		// === КОЛОНКА 1: ОРУЖИЕ ===
		const weaponColumn = new VerticalLayout();
		weaponColumn.spacing = metrics.rowGap;
		weaponColumn.addChild(new Label('Оружие:'));
		const weaponSlot = new ItemSlot(weaponSlotSize, weaponSlotSize);
		weaponColumn.addChild(weaponSlot);
		this.boundSlots.push({
			slot: weaponSlot,
			ref: { type: 'weapon', index: -1 },
		});
		const projectileLabel = new Label(
			`Снаряд: ${inventory.weapon?.projectileName ?? '—'}`
		);
		weaponColumn.addChild(projectileLabel);
		columns.addChild(weaponColumn);

		// === КОЛОНКА 2: МОДИФИКАТОРЫ ОРУЖИЯ ===
		const modifierColumn = new VerticalLayout();
		modifierColumn.spacing = metrics.rowGap;
		modifierColumn.addChild(new Label('Модификаторы:'));
		const modifierSlots = inventory.weapon?.modifierSlots ?? [];
		for (let i = 0; i < modifierSlots.length; i++) {
			const slot = new ItemSlot(slotSize, slotSize);
			modifierColumn.addChild(slot);
			this.boundSlots.push({ slot, ref: { type: 'modifier', index: i } });
		}
		if (modifierSlots.length === 0) {
			modifierColumn.addChild(new Label('нет оружия'));
		}
		columns.addChild(modifierColumn);

		// === КОЛОНКА 3: ЧИПЫ ===
		const chipColumn = new VerticalLayout();
		chipColumn.spacing = metrics.rowGap;
		chipColumn.addChild(new Label('Чипы:'));
		// В компактном режиме чипы идут сеткой 3×2, иначе окно не влезает
		// в ландшафтный экран телефона по высоте.
		const chipGrid = new HorizontalLayout();
		chipGrid.spacing = metrics.rowGap;
		const chipColumns: VerticalLayout[] = [];
		let chipSubColumn: VerticalLayout | null = null;
		const chipsPerColumn = metrics.chipColumnLength;
		for (let i = 0; i < inventory.chips.length; i++) {
			if (
				!chipSubColumn ||
				(chipsPerColumn !== null && i % chipsPerColumn === 0)
			) {
				chipSubColumn = new VerticalLayout();
				chipSubColumn.spacing = metrics.rowGap;
				chipColumns.push(chipSubColumn);
			}
			const slot = new ItemSlot(slotSize, slotSize);
			chipSubColumn.addChild(slot);
			this.boundSlots.push({ slot, ref: { type: 'chip', index: i } });
		}
		// Колонки добавляем после заполнения: их высота уже посчитана,
		// иначе сетка получит нулевую высоту до первого update.
		for (const column of chipColumns) chipGrid.addChild(column);
		chipColumn.addChild(chipGrid);
		columns.addChild(chipColumn);

		layout.addChild(columns);

		const statusRow = new HorizontalLayout();
		statusRow.spacing = 8;
		statusRow.addChild(new Label('Статусы:'));
		// Заполняем до раскладки: ширина ряда должна учесть иконки сразу.
		this.statusStrip.setStatuses(this.entity.statuses);
		statusRow.addChild(this.statusStrip);
		this.statusHint = new Label(
			this.entity.statuses.size > 0 ? '' : 'нет активных'
		);
		this.statusHint.setColor('#94a3b8');
		statusRow.addChild(this.statusHint);
		layout.addChild(statusRow);

		const mutationRow = new HorizontalLayout();
		mutationRow.spacing = 8;
		mutationRow.addChild(new Label('Мутации:'));
		const mutationNames = [...this.entity.mutations]
			.map((id) => MUTATIONS[id as MutationId]?.name ?? id)
			.join(', ');
		const mutationLabel = new Label(mutationNames || 'нет');
		mutationLabel.setColor(mutationNames ? '#c4b5fd' : '#94a3b8');
		mutationRow.addChild(mutationLabel);
		layout.addChild(mutationRow);

		const closeButton = new Button(
			'Закрыть',
			layout.width - layout.padding.left - layout.padding.right,
			metrics.closeButtonHeight
		);
		closeButton.setOnClick(() => {
			this.onCloseCallback?.();
		});
		layout.addChild(closeButton);

		this.root.addChild(layout);
	}

	update(mouse: MouseInput): void {
		super.update(mouse);
		this.lastMousePos = { x: mouse.x, y: mouse.y };

		// Синхронизация слотов с инвентарём (источник перетаскивания показываем пустым)
		for (const { slot, ref } of this.boundSlots) {
			const isDragSource =
				this.dragRef !== null &&
				this.dragRef.type === ref.type &&
				this.dragRef.index === ref.index;
			slot.setItem(
				isDragSource ? null : this.entity.inventory.getAt(ref)
			);
		}

		this.statusStrip.setStatuses(this.entity.statuses);
		this.statusHint?.setText(
			this.entity.statuses.size > 0 ? '' : 'нет активных'
		);
		this.bodyStatsLabel?.setText(this.bodyStatsText());

		if (mouse.pressed && !this.dragItem) {
			this.startDrag(mouse);
		}
		if (this.dragItem) {
			this.dropTarget = this.findDropTarget(mouse);
		}
		if (!mouse.pressed && this.dragItem) {
			this.handleDrop();
		}
	}

	/**
	 * Строка характеристик текущего тела: HP, скорость и броня.
	 * Мутации и статусы выводятся отдельными рядами.
	 */
	private bodyStatsText(): string {
		return formatBodyStats(this.entity);
	}

	/** Начинает перетаскивание, если курсор над непустым слотом. */
	private startDrag(mouse: MouseInput): void {
		for (const bound of this.boundSlots) {
			if (!this.isOverSlot(bound.slot, mouse)) continue;
			const item = this.entity.inventory.getAt(bound.ref);
			if (!item) continue;
			this.dragRef = bound.ref;
			this.dragItem = item;
			break;
		}
	}

	/** Ищет слот-цель под курсором, совместимый с перетаскиваемым предметом. */
	private findDropTarget(mouse: MouseInput): BoundSlot | null {
		if (!this.dragItem) return null;
		for (const bound of this.boundSlots) {
			if (!this.isOverSlot(bound.slot, mouse)) continue;
			if (bound.ref.type !== this.dragItem.type) return null;
			if (
				this.dragRef &&
				this.dragRef.type === bound.ref.type &&
				this.dragRef.index === bound.ref.index
			) {
				return null; // тот же слот
			}
			return bound;
		}
		return null;
	}

	/**
	 * Завершает перетаскивание: обмен со слотом-целью (подсвеченным на этом
	 * кадре), выброс наружу или отмена. Цель берётся из dropTarget, пока
	 * состояние перетаскивания ещё не сброшено.
	 */
	private handleDrop(): void {
		const ref = this.dragRef;
		const item = this.dragItem;
		const target = this.dropTarget;
		const mouse = this.lastMousePos;

		this.dragRef = null;
		this.dragItem = null;
		this.dropTarget = null;
		if (!ref || !item) return;

		// Цель — совместимый слот: обмен содержимым
		if (target) {
			this.entity.inventory.swapSlots(ref, target.ref);
			return;
		}

		// Бросок за пределы окна — выброс предмета в мир
		if (!this.isPointInsideWindow(mouse.x, mouse.y)) {
			const dropped = this.entity.inventory.removeAt(ref);
			if (dropped) {
				this.onItemDropped?.(
					createPickupFromItem(dropped, this.entity.x, this.entity.y)
				);
			}
		}
		// Иначе (внутри окна, не над слотом) — отмена, предмет остаётся в слоте
	}

	private isOverSlot(slot: ItemSlot, mouse: MouseInput): boolean {
		const pos = slot.getGlobalPosition();
		return (
			mouse.x >= pos.x &&
			mouse.x <= pos.x + slot.width &&
			mouse.y >= pos.y &&
			mouse.y <= pos.y + slot.height
		);
	}

	private isPointInsideWindow(x: number, y: number): boolean {
		return (
			x >= this.x &&
			x <= this.x + this.width &&
			y >= this.y &&
			y <= this.y + this.height
		);
	}

	render(ctx: CanvasRenderingContext2D): void {
		super.render(ctx);

		// Перетаскиваемый предмет рисуется поверх окна
		if (this.dragItem) {
			this.renderDraggedItem(ctx, this.dropTarget);
		}
	}

	private renderDraggedItem(
		ctx: CanvasRenderingContext2D,
		target: BoundSlot | null
	): void {
		const item = this.dragItem as Item;

		// Подсветка слота-цели
		if (target) {
			const pos = target.slot.getGlobalPosition();
			ctx.strokeStyle = '#6ff';
			ctx.lineWidth = 2;
			ctx.strokeRect(
				pos.x - 2,
				pos.y - 2,
				target.slot.width + 4,
				target.slot.height + 4
			);
		}

		// Предмет «в руке» следует за курсором
		const { x, y } = this.lastMousePos;
		ctx.globalAlpha = 0.9;
		ctx.fillStyle = '#2a4a2a';
		ctx.fillRect(x - 30, y - 30, 60, 60);
		ctx.strokeStyle = '#6ff';
		ctx.lineWidth = 2;
		ctx.strokeRect(x - 30, y - 30, 60, 60);
		ctx.fillStyle = '#fff';
		ctx.font = '12px Arial';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillText(item.name, x, y);
		ctx.globalAlpha = 1.0;
	}

	setOnClose(callback: () => void): void {
		this.onCloseCallback = callback;
	}

	setOnItemDropped(callback: (pickup: PickupItem) => void): void {
		this.onItemDropped = callback;
	}
}
