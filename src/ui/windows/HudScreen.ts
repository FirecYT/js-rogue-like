import { Component } from '../Component';
import { settingsState } from '../../services/SettingsService';
import MouseInput from '../../components/MouseInput';
import Engine from '../../components/Engine';
import { PlayerProgression } from '../../systems/PlayerProgression';
import Entity from '../../entities/Entity';
import { Container } from '../Container';
import { HorizontalLayout } from '../containers/HorizontalLayout';
import { ItemSlot } from '../components/ItemSlot';
import { VerticalLayout } from '../containers/VerticalLayout';
import { Label } from '../components/Label';
import { PickupItem } from '../../entities/PickupItem';
import type { Interactable } from '../../types/Interactable';
import { StatusStrip } from '../components/StatusStrip';

/** Раскладка HUD: общие размеры панелей в полном и компактном режиме. */
interface HudMetrics {
	chipSize: number;
	chipSpacing: number;
	weaponSlotWidth: number;
	weaponSlotHeight: number;
	spellSlotSize: number;
	/** Отступ панелей от края экрана. */
	edge: number;
	/** Отступ панели оружия от низа в полной раскладке. */
	weaponBottomOffset: number;
	/** Толщина вертикальной полосы HP. */
	hpBarWidth: number;
	/** Зазор между чипами и полосой HP. */
	hpBarGap: number;
}

const DESKTOP_HUD: HudMetrics = {
	chipSize: 50,
	chipSpacing: 5,
	weaponSlotWidth: 80,
	weaponSlotHeight: 60,
	spellSlotSize: 50,
	edge: 10,
	weaponBottomOffset: 80,
	hpBarWidth: 12,
	hpBarGap: 15,
};

const COMPACT_HUD: HudMetrics = {
	chipSize: 34,
	chipSpacing: 4,
	weaponSlotWidth: 56,
	weaponSlotHeight: 42,
	spellSlotSize: 36,
	edge: 10,
	weaponBottomOffset: 0,
	hpBarWidth: 8,
	hpBarGap: 4,
};

/** Ширина канваса, после которой включается компактный HUD. */
const COMPACT_MAX_WIDTH = 700;
/** Высота канваса, после которой включается компактный HUD. */
const COMPACT_MAX_HEIGHT = 560;
/** Высота полосы опыта. */
const EXP_BAR_HEIGHT = 6;
/** Высота горизонтальной полосы HP в компактном режиме. */
const COMPACT_HP_BAR_HEIGHT = 8;
/** Зазор между чипами и горизонтальной полосой HP. */
const COMPACT_HP_BAR_GAP = 4;
/** Отступ от полосы HP до панели оружия: полоса, зазор и воздух. */
const COMPACT_WEAPON_GAP = 18;
/** Высота строки статусов и полоски механики оружия. */
const STATUS_ROW_HEIGHT = 22;
/** Зазор между рядом статусов и полосой HP. */
const STATUS_ROW_GAP = 4;
/** Высота полоски механики оружия в компактном режиме. */
const WEAPON_STATE_GAP = 16;
/** Отступ полосы HP без чипов (вертикальная раскладка). */
const HP_BAR_PADDING = 10;
/** Отступ полоски механики оружия от низа экрана в полной раскладке. */
const WEAPON_STATE_BOTTOM_OFFSET = 92;
/** Ширина полоски механики оружия. */
const WEAPON_STATE_WIDTH = 150;
/** Отступ подсказок без тача и высота строки подсказки. */
const HINT_BOTTOM_OFFSET = 90;
const HINT_TOUCH_OFFSET = 40;
const HINT_ROW_HEIGHT = 20;

/**
 * HUD: полоса опыта сверху, полоса здоровья и чипы справа внизу, оружие и модификаторы слева внизу.
 *
 * На узких экранах (телефон в портрете или ландшафте) HUD переезжает в
 * «компактный» режим: чипы выстраиваются в ряд, здоровье — горизонтальная
 * полоса, оружие — справа сверху. Низ экрана остаётся свободным под
 * сенсорные стики и кнопки.
 */
export class HudScreen extends Component {
	private engine: Engine;
	private getControlledEntity: () => Entity;
	private playerProgression: PlayerProgression | null = null;

	private weaponBar: HorizontalLayout;
	private chipsBar: Container;
	private hpBarContainer: VerticalLayout;
	/** Компактная раскладка для телефонов. */
	private compact = false;
	/** Размеры панелей текущей раскладки. */
	private metrics: HudMetrics = DESKTOP_HUD;
	/** Геттер отступа снизу под сенсорное управление (0 без тача). */
	private getControlInset: (() => number) | null = null;

	private weaponSlot: ItemSlot | null = null;
	private spellSlots: ItemSlot[] = [];

	private lastWeaponId: string | null = null;
	private lastQueueLength = -1;

	private getPickupInRange: (() => PickupItem | null) | null = null;
	private readonly pickupHintLabel = new Label('[E] Подобрать');
	private zoneName = '';
	private zoneColor = '#ffffff';
	private visible = true;
	private debugGetter: (() => { chunks: number }) | null = null;
	private fps = 60;
	private lastFrameAt = 0;
	private getInteractInRange: (() => (Entity & Interactable) | null) | null =
		null;
	private readonly interactHintLabel = new Label('');
	private getHazardHint: (() => string | null) | null = null;
	private readonly hazardHintLabel = new Label('');
	private readonly statusStrip = new StatusStrip();
	/** В тач-режиме подсказки E рисует сенсорный слой, а не HUD. */
	private isTouchControlsActive: (() => boolean) | null = null;
	private scrapGetter: (() => number) | null = null;
	private dataGetter: (() => number) | null = null;
	private threatGetter: (() => number) | null = null;
	private goalGetter:
		| (() => { label: string; collected: number; total: number })
		| null = null;

	constructor(engine: Engine, getControlledEntity: () => Entity) {
		super();
		this.engine = engine;
		this.getControlledEntity = getControlledEntity;

		this.weaponBar = new HorizontalLayout();
		this.weaponBar.spacing = 8;

		this.hpBarContainer = new VerticalLayout();
		this.hpBarContainer.spacing = 10;
		this.chipsBar = new VerticalLayout();
		this.buildChips();
	}

	/**
	 * Пересобирает ряд чипов под текущий режим: столбик справа (полный HUD)
	 * или горизонтальный ряд сверху (компактный).
	 */
	private buildChips(): void {
		const horizontal = this.compact;
		const layout = horizontal
			? new HorizontalLayout()
			: new VerticalLayout();
		layout.spacing = this.metrics.chipSpacing;
		this.chipsBar = layout;
		for (let i = 0; i < 5; i++) {
			this.chipsBar.addChild(
				new ItemSlot(this.metrics.chipSize, this.metrics.chipSize)
			);
		}

		this.hpBarContainer.children = [];
		this.hpBarContainer.padding = horizontal
			? { top: 0, right: 0, bottom: 0, left: 0 }
			: {
					top: HP_BAR_PADDING,
					right: HP_BAR_PADDING,
					bottom: HP_BAR_PADDING,
					left: HP_BAR_PADDING,
				};
		this.hpBarContainer.addChild(this.chipsBar);
	}

	/**
	 * Устанавливает источник отступа снизу, занятого сенсорным управлением.
	 * @param getter - Функция, возвращающая высоту зоны стиков и кнопок
	 */
	setControlInsetGetter(getter: () => number): void {
		this.getControlInset = getter;
	}

	/**
	 * Устанавливает источник признака «сенсорный слой активен».
	 * Тогда [E]-подсказки рисует сам слой, а HUD их не дублирует.
	 * @param getter - Функция, возвращающая true, если тач-управление на экране
	 */
	setTouchControlsActiveGetter(getter: () => boolean): void {
		this.isTouchControlsActive = getter;
	}

	/**
	 * Устанавливает систему прогресса игрока (для полосы опыта).
	 * @param progression - PlayerProgression
	 */
	setPlayerProgression(progression: PlayerProgression): void {
		this.playerProgression = progression;
	}

	/**
	 * Устанавливает геттер для пикапа в радиусе (для подсказки подбора).
	 */
	setPickupInRangeGetter(getter: () => PickupItem | null): void {
		this.getPickupInRange = getter;
	}

	/**
	 * Устанавливает метку текущей зоны биома (имя и цвет).
	 * @param name - Имя биома
	 * @param color - Цвет метки
	 */
	/**
	 * Показывать/скрывать HUD (в главном меню скрыт).
	 * @param value - Флаг видимости
	 */
	setVisible(value: boolean): void {
		this.visible = value;
	}

	/**
	 * Регистрирует источник данных debug-оверлея (счётчик чанков).
	 * @param getter - Функция получения числа загруженных чанков
	 */
	setDebugGetter(getter: () => { chunks: number }): void {
		this.debugGetter = getter;
	}

	setZoneName(name: string, color: string): void {
		this.zoneName = name;
		this.zoneColor = color;
	}

	/**
	 * Устанавливает геттер запаса лома (валюта города).
	 * @param getter - Функция, возвращающая текущий лом
	 */
	setScrapGetter(getter: () => number): void {
		this.scrapGetter = getter;
	}

	/**
	 * Устанавливает геттер запаса данных (второй ресурс города).
	 * @param getter - Функция, возвращающая текущие данные
	 */
	setDataGetter(getter: () => number): void {
		this.dataGetter = getter;
	}

	/**
	 * Устанавливает геттер шага угрозы забега.
	 * @param getter - Функция, возвращающая текущий шаг (0..12)
	 */
	setThreatGetter(getter: () => number): void {
		this.threatGetter = getter;
	}

	/**
	 * Устанавливает геттер прогресса цели забега.
	 * @param getter - Функция, возвращающая метку, счётчик и цель
	 */
	setGoalGetter(
		getter: () => { label: string; collected: number; total: number }
	): void {
		this.goalGetter = getter;
	}

	/**
	 * Устанавливает геттер объекта взаимодействия в радиусе (подсказка алтарей и т.п.).
	 */
	setInteractInRangeGetter(
		getter: () => (Entity & Interactable) | null
	): void {
		this.getInteractInRange = getter;
	}

	/**
	 * Устанавливает источник подсказки об опасной угрозе рядом (например,
	 * о взрывающемся ржавом обломке в руинах).
	 * @param getter - Функция, возвращающая текст или null
	 */
	setHazardHintGetter(getter: () => string | null): void {
		this.getHazardHint = getter;
		this.hazardHintLabel.setColor('#f97316');
		this.hazardHintLabel.setFontSize(13);
	}

	/**
	 * Обновляет панели оружия, модификаторов и чипов, позиции контейнеров и состояние мыши.
	 * @param mouse - Состояние мыши
	 */
	update(mouse: MouseInput): void {
		const now = performance.now();
		if (this.lastFrameAt) {
			const instant = 1000 / Math.max(now - this.lastFrameAt, 1);
			this.fps = this.fps * 0.9 + instant * 0.1;
		}
		this.lastFrameAt = now;
		const entity = this.getControlledEntity();
		if (!entity) return;

		// Телефон/небольшое окно — компактная раскладка: HUD уходит наверх,
		// низ экрана остаётся под сенсорные стики и кнопки.
		const compact =
			this.engine.canvas.width < COMPACT_MAX_WIDTH ||
			this.engine.canvas.height < COMPACT_MAX_HEIGHT;
		if (compact !== this.compact) {
			this.compact = compact;
			this.metrics = compact ? COMPACT_HUD : DESKTOP_HUD;
			this.buildChips();
			// Слоты оружия другого размера — пересобрать ряд.
			this.lastWeaponId = null;
			this.lastQueueLength = -1;
		}

		this.updateWeaponBar(entity);
		this.statusStrip.setStatuses(entity.statuses);

		const chipSlots = this.chipsBar.children as ItemSlot[];
		for (
			let i = 0;
			i < Math.min(chipSlots.length, entity.inventory.chips.length);
			i++
		) {
			chipSlots[i].setItem(entity.inventory.chips[i]);
		}

		const { edge } = this.metrics;
		if (this.compact) {
			const right = this.engine.canvas.width - edge;
			this.hpBarContainer.x = right - this.chipsBar.width;
			this.hpBarContainer.y = edge;
			this.hpBarContainer.update(
				mouse,
				this.hpBarContainer.x,
				this.hpBarContainer.y
			);

			this.weaponBar.x = right - this.weaponBar.width;
			this.weaponBar.y = edge + this.chipsBar.height + COMPACT_WEAPON_GAP;
			this.weaponBar.update(mouse, this.weaponBar.x, this.weaponBar.y);

			// Статусы — под строкой механики оружия, по правому краю.
			this.statusStrip.x = right - this.statusStrip.width;
			this.statusStrip.y =
				this.weaponBar.y +
				this.weaponBar.height +
				WEAPON_STATE_GAP +
				STATUS_ROW_HEIGHT;
			this.statusStrip.update(
				mouse,
				this.statusStrip.x,
				this.statusStrip.y
			);
			return;
		}

		this.weaponBar.x = edge;
		this.weaponBar.y =
			this.engine.canvas.height - this.metrics.weaponBottomOffset;
		this.weaponBar.update(mouse, this.weaponBar.x, this.weaponBar.y);
		this.hpBarContainer.x =
			this.engine.canvas.width - this.hpBarContainer.width - edge;
		this.hpBarContainer.y =
			this.engine.canvas.height - this.hpBarContainer.height - edge;
		this.hpBarContainer.update(
			mouse,
			this.hpBarContainer.x,
			this.hpBarContainer.y
		);

		// Ряд статусов прижат к левому краю полосы HP и растёт влево,
		// чтобы не наезжать на слоты чипов.
		this.statusStrip.x =
			this.hpBarContainer.x -
			this.metrics.hpBarWidth -
			this.metrics.hpBarGap -
			this.statusStrip.width;
		this.statusStrip.y =
			this.hpBarContainer.y - STATUS_ROW_HEIGHT - STATUS_ROW_GAP;
		this.statusStrip.update(mouse, this.statusStrip.x, this.statusStrip.y);
	}

	/**
	 * Пересоздаёт или обновляет слоты оружия и очереди заклинаний в зависимости от инвентаря.
	 * @param entity - Управляемая сущность
	 */
	private updateWeaponBar(entity: Entity): void {
		const currentWeapon = entity.inventory.weapon;
		const queue = currentWeapon?.modifierSlots ?? [];

		const weaponChanged = currentWeapon?.id !== this.lastWeaponId;
		const queueChanged = queue.length !== this.lastQueueLength;

		if (weaponChanged || queueChanged) {
			this.weaponBar.children = [];
			this.spellSlots = [];

			if (currentWeapon) {
				this.weaponSlot = new ItemSlot(
					this.metrics.weaponSlotWidth,
					this.metrics.weaponSlotHeight,
					currentWeapon
				);
				this.weaponBar.addChild(this.weaponSlot);
				this.lastWeaponId = currentWeapon.id;
			} else {
				this.weaponSlot = null;
				this.lastWeaponId = null;
			}

			for (const modifier of queue) {
				const modifierSlot = new ItemSlot(
					this.metrics.spellSlotSize,
					this.metrics.spellSlotSize,
					modifier
				);
				this.weaponBar.addChild(modifierSlot);
				this.spellSlots.push(modifierSlot);
			}

			this.lastQueueLength = queue.length;
		} else {
			if (this.weaponSlot && currentWeapon) {
				this.weaponSlot.setItem(currentWeapon);
			}

			for (let i = 0; i < this.spellSlots.length; i++) {
				this.spellSlots[i].setItem(queue[i] ?? null);
			}
		}
	}

	/**
	 * Показывает состояние механик оружия: тепло, топливо, раскрутку, заряд.
	 * @param ctx - Контекст канваса
	 * @param entity - Управляемая сущность
	 */
	private renderWeaponState(
		ctx: CanvasRenderingContext2D,
		entity: Entity
	): void {
		const weapon = entity.inventory.weapon;
		if (!weapon) return;

		let label = '';
		let fraction = 0;
		let color = '#94a3b8';
		if (weapon.maxHeat > 0) {
			label = weapon.overheated ? 'ПЕРЕГРЕВ' : 'ТЕПЛО';
			fraction = weapon.heat / weapon.maxHeat;
			color = weapon.overheated
				? '#ef4444'
				: fraction > 0.7
					? '#f97316'
					: '#facc15';
		} else if (weapon.maxFuel > 0) {
			label = 'ТОПЛИВО';
			fraction = weapon.fuel / weapon.maxFuel;
			color = fraction < 0.25 ? '#ef4444' : '#38bdf8';
		} else if (weapon.spinUpTime > 0) {
			label = 'РАСКРУТКА';
			fraction = weapon.spin;
			color = '#f472b6';
		} else if (weapon.chargeTime > 0) {
			label = 'ЗАРЯД';
			fraction = weapon.chargeFraction();
			color = '#a78bfa';
		}

		if (!label) return;
		let x = this.metrics.edge;
		let y = this.engine.canvas.height - WEAPON_STATE_BOTTOM_OFFSET;
		let width = WEAPON_STATE_WIDTH;
		if (this.compact) {
			// В компактном HUD полоска механики живёт под панелью оружия.
			width = Math.min(
				WEAPON_STATE_WIDTH,
				this.weaponBar.width || WEAPON_STATE_WIDTH
			);
			x = this.engine.canvas.width - this.metrics.edge - width;
			y = this.weaponBar.y + this.weaponBar.height + WEAPON_STATE_GAP;
		}
		ctx.font = '10px Arial';
		ctx.textAlign = 'left';
		ctx.textBaseline = 'bottom';
		ctx.fillStyle = color;
		ctx.fillText(label, x, y - 2);
		ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
		ctx.fillRect(x, y, width, 4);
		ctx.fillStyle = color;
		ctx.fillRect(x, y, width * Math.max(0, Math.min(1, fraction)), 4);
	}

	/**
	 * Отрисовывает полосу опыта, полосу здоровья с чипами и панель оружия/модификаторов.
	 * @param ctx - Контекст канваса
	 */
	render(ctx: CanvasRenderingContext2D): void {
		if (!this.visible) return;
		const entity = this.getControlledEntity();
		if (!entity) return;

		if (this.zoneName && settingsState.current.hud.zoneLabel) {
			ctx.fillStyle = this.zoneColor;
			ctx.font = '14px Arial';
			ctx.textAlign = 'left';
			ctx.textBaseline = 'top';
			ctx.fillText(this.zoneName, 12, 26);
		}

		this.renderExperienceBar(ctx);
		this.renderHealthBar(ctx, entity);
		this.renderScrap(ctx);
		this.renderData(ctx);
		this.renderThreat(ctx);
		this.renderGoal(ctx);
		this.renderWeaponState(ctx, entity);
		this.weaponBar.render(ctx, 0, 0);

		// Подсказки не должны прятаться под сенсорными кнопками: при активном
		// таче поднимаем их над зоной стиков и действий.
		const touchControls = this.isTouchControlsActive?.() ?? false;
		const inset = this.getControlInset?.() ?? 0;
		const hintBottom = this.engine.canvas.height - inset;
		const hintOffset = inset > 0 ? HINT_TOUCH_OFFSET : HINT_BOTTOM_OFFSET;

		const pickup = touchControls ? null : this.getPickupInRange?.();
		if (pickup && !pickup.isDead()) {
			this.pickupHintLabel.x = Math.floor(
				this.engine.canvas.width / 2 - this.pickupHintLabel.width / 2
			);
			this.pickupHintLabel.y = hintBottom - hintOffset;
			this.pickupHintLabel.render(ctx, 0, 0);
		}

		const target = touchControls ? null : this.getInteractInRange?.();
		if (target && !target.isDead()) {
			this.interactHintLabel.setText(`[E] ${target.interactLabel}`);
			this.interactHintLabel.x = Math.floor(
				this.engine.canvas.width / 2 - this.interactHintLabel.width / 2
			);
			this.interactHintLabel.y =
				hintBottom - hintOffset - HINT_ROW_HEIGHT;
			this.interactHintLabel.render(ctx, 0, 0);
		}

		const hazardHint = this.getHazardHint?.();
		if (hazardHint) {
			this.hazardHintLabel.setText(hazardHint);
			this.hazardHintLabel.x = Math.floor(
				this.engine.canvas.width / 2 - this.hazardHintLabel.width / 2
			);
			this.hazardHintLabel.y =
				hintBottom - hintOffset - HINT_ROW_HEIGHT * 2 - 2;
			this.hazardHintLabel.render(ctx, 0, 0);
		}
	}

	/**
	 * Подсказка по статусу под курсором (HUD не является окном,
	 * поэтому ScreenManager спрашивает её отдельно).
	 * @returns Текст и позиция или null
	 */
	getTooltip(): { text: string; x: number; y: number } | null {
		return this.visible ? this.statusStrip.getTooltip() : null;
	}

	/**
	 * Запас лома под меткой региона: единственная валюта города.
	 * @param ctx - Контекст канваса
	 */
	private renderScrap(ctx: CanvasRenderingContext2D): void {
		if (!this.scrapGetter) return;
		const y =
			this.zoneName && settingsState.current.hud.zoneLabel ? 46 : 26;
		ctx.fillStyle = '#fbbf24';
		ctx.font = '13px Arial';
		ctx.textAlign = 'left';
		ctx.textBaseline = 'top';
		ctx.fillText(`Лом: ${this.scrapGetter()}`, 12, y);
	}

	/**
	 * Запас данных под запасом лома: второй ресурс, снятый с цифровых тел.
	 * @param ctx - Контекст канваса
	 */
	private renderData(ctx: CanvasRenderingContext2D): void {
		if (!this.dataGetter) return;
		const y =
			(this.zoneName && settingsState.current.hud.zoneLabel ? 46 : 26) +
			18;
		ctx.fillStyle = '#67e8f9';
		ctx.font = '13px Arial';
		ctx.textAlign = 'left';
		ctx.textBaseline = 'top';
		ctx.fillText(`Данные: ${this.dataGetter()}`, 12, y);
	}

	/**
	 * Шаг угрозы под запасом данных: чем дольше забег, тем злее мир.
	 * @param ctx - Контекст канваса
	 */
	private renderThreat(ctx: CanvasRenderingContext2D): void {
		if (!this.threatGetter) return;
		const level = this.threatGetter();
		const y =
			(this.zoneName && settingsState.current.hud.zoneLabel ? 46 : 26) +
			36;
		ctx.fillStyle =
			level <= 3 ? '#86efac' : level <= 7 ? '#fbbf24' : '#f87171';
		ctx.font = '13px Arial';
		ctx.textAlign = 'left';
		ctx.textBaseline = 'top';
		ctx.fillText(`Угроза: ${level} / 12`, 12, y);
	}

	/**
	 * Счётчик прогресса цели забега: повод идти в глубину.
	 * @param ctx - Контекст канваса
	 */
	private renderGoal(ctx: CanvasRenderingContext2D): void {
		if (!this.goalGetter) return;
		const { label, collected, total } = this.goalGetter();
		const y =
			(this.zoneName && settingsState.current.hud.zoneLabel ? 46 : 26) +
			54;
		ctx.fillStyle = collected >= total ? '#f8fafc' : '#a5b4fc';
		ctx.font = '13px Arial';
		ctx.textAlign = 'left';
		ctx.textBaseline = 'top';
		ctx.fillText(`${label}: ${collected} / ${total}`, 12, y);
	}

	/**
	 * Рисует полосу опыта вверху экрана.
	 * @param ctx - Контекст канваса
	 */
	private renderExperienceBar(ctx: CanvasRenderingContext2D): void {
		if (!this.playerProgression) return;

		const width = this.engine.canvas.width;
		const height = EXP_BAR_HEIGHT;
		const y = 0;

		const gradientBg = ctx.createLinearGradient(0, y, width, y);
		gradientBg.addColorStop(0, '#1a3a1a');
		gradientBg.addColorStop(1, '#0a2a0a');
		ctx.fillStyle = gradientBg;
		ctx.fillRect(0, y, width, height);

		const progress =
			this.playerProgression.experience /
			this.playerProgression.experienceToNext;
		const progressWidth = width * progress;

		const gradientProgress = ctx.createLinearGradient(
			0,
			y,
			progressWidth,
			y
		);
		gradientProgress.addColorStop(0, '#4caf50');
		gradientProgress.addColorStop(1, '#8bc34a');
		ctx.fillStyle = gradientProgress;
		ctx.fillRect(0, y, progressWidth, height);
	}

	/**
	 * Рисует вертикальную полосу здоровья и контейнер чипов справа внизу.
	 * @param ctx - Контекст канваса
	 * @param entity - Сущность (HP)
	 */
	private renderHealthBar(
		ctx: CanvasRenderingContext2D,
		entity: Entity
	): void {
		const hp = entity.getHP();
		const maxHp = entity.maxHP;
		const hpPercent = Math.max(0, Math.min(1, hp / maxHp));

		const x = this.hpBarContainer.x;
		const y = this.hpBarContainer.y;

		if (this.compact) {
			// Горизонтальная полоса здоровья под рядом чипов.
			const barX = x;
			const barY =
				this.metrics.edge + this.chipsBar.height + COMPACT_HP_BAR_GAP;
			const barWidth = this.chipsBar.width;
			const barHeight = COMPACT_HP_BAR_HEIGHT;
			ctx.fillStyle = '#1a0a0a';
			ctx.fillRect(barX, barY, barWidth, barHeight);
			ctx.fillStyle =
				hpPercent > 0.6
					? '#4caf50'
					: hpPercent > 0.3
						? '#ff9800'
						: '#f44336';
			ctx.fillRect(barX, barY, barWidth * hpPercent, barHeight);
			ctx.fillStyle = '#f8fafc';
			ctx.font = '9px Arial';
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			ctx.fillText(
				`${Math.ceil(hp)} / ${maxHp}`,
				barX + barWidth / 2,
				barY + barHeight / 2
			);
			ctx.textAlign = 'left';
		} else {
			const barWidth = this.metrics.hpBarWidth;
			const barHeight =
				this.chipsBar.height +
				this.hpBarContainer.padding.top +
				this.hpBarContainer.padding.bottom;
			const barX = x - barWidth - this.metrics.hpBarGap;

			ctx.fillStyle = '#1a0a0a';
			ctx.fillRect(barX, y, barWidth, barHeight);

			const progressHeight = barHeight * hpPercent;

			const gradientHp = ctx.createLinearGradient(
				barX,
				y + barHeight - progressHeight,
				x - this.metrics.hpBarGap,
				y + barHeight
			);

			if (hpPercent > 0.6) {
				gradientHp.addColorStop(0, '#4caf50');
				gradientHp.addColorStop(1, '#8bc34a');
			} else if (hpPercent > 0.3) {
				gradientHp.addColorStop(0, '#ff9800');
				gradientHp.addColorStop(1, '#ffc107');
			} else {
				gradientHp.addColorStop(0, '#f44336');
				gradientHp.addColorStop(1, '#e91e63');
			}

			ctx.fillStyle = gradientHp;
			ctx.fillRect(
				barX,
				y + barHeight - progressHeight,
				barWidth,
				progressHeight
			);
		}

		this.chipsBar.render(ctx, x, y);
		this.statusStrip.render(ctx, 0, 0);

		if (settingsState.current.debugOverlay && this.debugGetter) {
			ctx.fillStyle = '#0f0';
			ctx.font = '12px monospace';
			ctx.textAlign = 'right';
			ctx.fillText(
				`FPS ${Math.round(this.fps)} | чанков ${this.debugGetter().chunks}`,
				ctx.canvas.width - 12,
				16
			);
			ctx.textAlign = 'left';
		}
	}
}
