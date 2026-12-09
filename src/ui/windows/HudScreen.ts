import { Component } from '../Component';
import { settingsState } from '../../services/SettingsService';
import MouseInput from '../../components/MouseInput';
import Engine from '../../components/Engine';
import { PlayerProgression } from '../../systems/PlayerProgression';
import Entity from '../../entities/Entity';
import { HorizontalLayout } from '../containers/HorizontalLayout';
import { ItemSlot } from '../components/ItemSlot';
import { VerticalLayout } from '../containers/VerticalLayout';
import { Label } from '../components/Label';
import { PickupItem } from '../../entities/PickupItem';
import type { Interactable } from '../../types/Interactable';
import { StatusStrip } from '../components/StatusStrip';

/**
 * HUD: полоса опыта сверху, полоса здоровья и чипы справа внизу, оружие и модификаторы слева внизу.
 */
export class HudScreen extends Component {
	private engine: Engine;
	private getControlledEntity: () => Entity;
	private playerProgression: PlayerProgression | null = null;

	private weaponBar: HorizontalLayout;
	private chipsBar: VerticalLayout;
	private hpBarContainer: VerticalLayout;

	private weaponSlot: ItemSlot | null = null;
	private spellSlots: ItemSlot[] = [];

	private readonly CHIP_SIZE = 50;
	private readonly WEAPON_SLOT_WIDTH = 80;
	private readonly WEAPON_SLOT_HEIGHT = 60;
	private readonly SPELL_SLOT_SIZE = 50;
	private readonly HP_BAR_WIDTH = 12;
	private readonly EXP_BAR_HEIGHT = 6;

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
		this.hpBarContainer.padding = {
			top: 10,
			right: 10,
			bottom: 10,
			left: 10,
		};

		this.chipsBar = new VerticalLayout();
		this.chipsBar.spacing = 5;
		this.hpBarContainer.addChild(this.chipsBar);

		for (let i = 0; i < 5; i++) {
			const slot = new ItemSlot(this.CHIP_SIZE, this.CHIP_SIZE);
			this.chipsBar.addChild(slot);
		}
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

		this.weaponBar.x = 10;
		this.weaponBar.y = this.engine.canvas.height - 80;
		this.weaponBar.update(mouse, this.weaponBar.x, this.weaponBar.y);
		this.hpBarContainer.x =
			this.engine.canvas.width - this.hpBarContainer.width - 10;
		this.hpBarContainer.y =
			this.engine.canvas.height - this.hpBarContainer.height - 10;
		this.hpBarContainer.update(
			mouse,
			this.hpBarContainer.x,
			this.hpBarContainer.y
		);

		// Ряд статусов прижат к левому краю полосы HP и растёт влево,
		// чтобы не наезжать на слоты чипов.
		this.statusStrip.x =
			this.hpBarContainer.x - this.HP_BAR_WIDTH - 15 - this.statusStrip.width;
		this.statusStrip.y = this.hpBarContainer.y - 26;
		this.statusStrip.update(
			mouse,
			this.statusStrip.x,
			this.statusStrip.y
		);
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
					this.WEAPON_SLOT_WIDTH,
					this.WEAPON_SLOT_HEIGHT,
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
					this.SPELL_SLOT_SIZE,
					this.SPELL_SLOT_SIZE,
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
		const x = 10;
		const y = this.engine.canvas.height - 92;
		const width = 150;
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

		const pickup = this.getPickupInRange?.();
		if (pickup && !pickup.isDead()) {
			this.pickupHintLabel.x = Math.floor(
				this.engine.canvas.width / 2 - this.pickupHintLabel.width / 2
			);
			this.pickupHintLabel.y = this.engine.canvas.height - 90;
			this.pickupHintLabel.render(ctx, 0, 0);
		}

		const target = this.getInteractInRange?.();
		if (target && !target.isDead()) {
			this.interactHintLabel.setText(`[E] ${target.interactLabel}`);
			this.interactHintLabel.x = Math.floor(
				this.engine.canvas.width / 2 - this.interactHintLabel.width / 2
			);
			this.interactHintLabel.y = this.engine.canvas.height - 110;
			this.interactHintLabel.render(ctx, 0, 0);
		}

		const hazardHint = this.getHazardHint?.();
		if (hazardHint) {
			this.hazardHintLabel.setText(hazardHint);
			this.hazardHintLabel.x = Math.floor(
				this.engine.canvas.width / 2 - this.hazardHintLabel.width / 2
			);
			this.hazardHintLabel.y = this.engine.canvas.height - 132;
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
			(this.zoneName && settingsState.current.hud.zoneLabel ? 46 : 26) + 18;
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
			(this.zoneName && settingsState.current.hud.zoneLabel ? 46 : 26) + 36;
		ctx.fillStyle = level <= 3 ? '#86efac' : level <= 7 ? '#fbbf24' : '#f87171';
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
			(this.zoneName && settingsState.current.hud.zoneLabel ? 46 : 26) + 54;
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
		const height = this.EXP_BAR_HEIGHT;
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
		const hpPercent = hp / maxHp;

		const barWidth = this.HP_BAR_WIDTH;
		const barHeight =
			this.chipsBar.height +
			this.hpBarContainer.padding.top +
			this.hpBarContainer.padding.bottom;
		const x = this.hpBarContainer.x;
		const y = this.hpBarContainer.y;

		ctx.fillStyle = '#1a0a0a';
		ctx.fillRect(x - barWidth - 15, y, barWidth, barHeight);

		const progressHeight = barHeight * hpPercent;

		const gradientHp = ctx.createLinearGradient(
			x - barWidth - 15,
			y + barHeight - progressHeight,
			x - 15,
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
			x - barWidth - 15,
			y + barHeight - progressHeight,
			barWidth,
			progressHeight
		);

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
