import Entity from './Entity';
import type { Interactable } from '../types/Interactable';
import type { MechanismSink } from '../types/Mechanism';
import type { WorldService } from '../services/WorldService';
import type { WorldStateService } from '../services/WorldStateService';
import { TILES } from '../map/Types';

/** Прямоугольник проёма в глобальных тайловых координатах. */
export interface DoorTileRect {
	/** Левый тайл X */
	tileX: number;
	/** Верхний тайл Y */
	tileY: number;
	/** Ширина в тайлах */
	width: number;
	/** Высота в тайлах */
	height: number;
}

/** Параметры двери. */
export interface DoorOptions {
	/** Стабильный ключ состояния в сейве. */
	key: string;
	/** Канал переключателя (необязательно). */
	channel?: string;
	/** Подпись для HUD (например, «Ворота бункера»). */
	label?: string;
	/** Открыта ли дверь по умолчанию, если состояния ещё нет в сейве. */
	defaultOpen?: boolean;
	/** Сервис мира для перекрытия проёма тайлами. */
	worldService: WorldService;
	/** Состояние мира для сохранения открытости. */
	worldState?: WorldStateService;
	/** Поставщик сущностей для проверки занятости проёма. */
	occupants?: () => readonly Entity[];
}

/**
 * Интерактивная дверь: перекрывает проём тайлами `WALL` при закрытии и
 * возвращает `FLOOR` при открытии. Не пишет `tileDeltas` (изменения
 * обратимы), не запирает тела в проёме и хранит состояние в сейве мира.
 */
export class Door extends Entity implements Interactable, MechanismSink {
	public readonly persistent = true;

	/** Стабильный ключ состояния двери. */
	public readonly worldKey: string;
	/** Канал переключателя, если дверь привязана к рычагу/кнопке. */
	public readonly channel: string | null;
	/** Каналы-условия потребителя сети механизмов. */
	public readonly requiredChannels: readonly string[];

	private openState: boolean;
	private readonly worldService: WorldService;
	private readonly worldState?: WorldStateService;
	private readonly occupants?: () => readonly Entity[];
	private readonly label?: string;

	/** Колбэк смены состояния (звук и внешние эффекты). */
	public onStateChange: ((open: boolean, door: Door) => void) | null = null;

	/**
	 * @param rect - Проём в тайловых координатах
	 * @param options - Параметры двери и её состояния
	 */
	constructor(
		public readonly rect: DoorTileRect,
		options: DoorOptions
	) {
		const size = options.worldService.config.tileSize;
		const width = Math.max(1, Math.floor(rect.width));
		const height = Math.max(1, Math.floor(rect.height));
		const x = (rect.tileX + width / 2) * size;
		const y = (rect.tileY + height / 2) * size;
		super(x, y, 1);
		this.team = 'neutral';
		this.targetable = false;
		this.solid = false;
		this.width = width * size;
		this.height = height * size;
		this.worldKey = options.key;
		this.channel = options.channel ?? null;
		this.requiredChannels = this.channel ? [this.channel] : [];
		this.label = options.label;
		this.worldService = options.worldService;
		this.worldState = options.worldState;
		this.occupants = options.occupants;
		const saved = options.worldState?.getDoorOpen(options.key);
		this.openState = saved ?? options.defaultOpen ?? false;
		this.syncTiles();
	}

	/** Радиус взаимодействия: широкие ворота доступны по всей ширине. */
	get interactRadius(): number {
		return Math.max(this.width, this.height) / 2 + 24;
	}

	/**
	 * Дверь на канале управляется переключателем/кнопкой, а не клавишей E:
	 * иначе она перекрывает подсказки соседних объектов (записка у входа).
	 */
	canInteract(): boolean {
		return this.channel === null;
	}

	/** Подсказка для HUD зависит от состояния. */
	get interactLabel(): string {
		if (this.label) {
			return this.openState
				? `Закрыть: ${this.label}`
				: `Открыть: ${this.label}`;
		}
		return this.openState ? 'Закрыть дверь' : 'Открыть дверь';
	}

	/** Открыта ли дверь. */
	isOpen(): boolean {
		return this.openState;
	}

	/** Закрыта ли дверь. */
	isClosed(): boolean {
		return !this.openState;
	}

	/**
	 * Меняет состояние двери. При закрытии проверяет, что проём свободен:
	 * если в нём стоит тело, дверь остаётся открытой.
	 * @param open - Новое состояние (true — открыта)
	 * @param actor - Кто взаимодействует (для колбэка)
	 * @returns true, если состояние изменилось
	 */
	setOpen(open: boolean, actor: Entity | null = null): boolean {
		if (open === this.openState) return false;
		if (!open && this.isBlockedByOccupant()) return false;
		this.openState = open;
		this.syncTiles();
		this.worldState?.setDoorOpen(this.worldKey, open);
		this.onStateChange?.(open, this);
		void actor;
		return true;
	}

	/**
	 * Взаимодействие клавишей E: открыть или закрыть.
	 * @param actor - Управляемая сущность
	 */
	interact(actor: Entity): void {
		this.setOpen(!this.openState, actor);
	}

	/** Текущее состояние двери как потребителя сети (открыта ли). */
	getSignalState(): boolean {
		return this.openState;
	}

	/**
	 * Применяет сигнал канала: 1 — открыто, 0 — закрыто.
	 * Если проём занят телом, состояние не меняется, и система повторит
	 * попытку на следующем тике.
	 * @param active - Сигнал сети
	 */
	applySignal(active: boolean): void {
		this.setOpen(active, null);
	}

	/** Применяет состояние двери к тайлам проёма (без дельт мира). */
	syncTiles(): void {
		const tile = this.openState ? TILES.FLOOR : TILES.WALL;
		const width = Math.max(1, Math.floor(this.rect.width));
		const height = Math.max(1, Math.floor(this.rect.height));
		for (let dy = 0; dy < height; dy++) {
			for (let dx = 0; dx < width; dx++) {
				this.worldService.setTileAtTile(
					this.rect.tileX + dx,
					this.rect.tileY + dy,
					tile
				);
			}
		}
	}

	/** Проверяет, перекрыт ли проём живым телом. */
	private isBlockedByOccupant(): boolean {
		if (!this.occupants) return false;
		const size = this.worldService.config.tileSize;
		const left = this.rect.tileX * size;
		const top = this.rect.tileY * size;
		const right = left + Math.max(1, this.rect.width) * size;
		const bottom = top + Math.max(1, this.rect.height) * size;
		for (const entity of this.occupants()) {
			if (entity === this || entity.isDead() || !entity.solid) continue;
			if (
				entity.x + entity.width / 2 > left &&
				entity.x - entity.width / 2 < right &&
				entity.y + entity.height / 2 > top &&
				entity.y - entity.height / 2 < bottom
			) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Отрисовка: закрытая створка с рёбрами или открытый проём с рамой.
	 * @param ctx - Контекст канваса
	 */
	render(ctx: CanvasRenderingContext2D): void {
		const size = this.worldService.config.tileSize;
		const width = Math.max(1, this.rect.width) * size;
		const height = Math.max(1, this.rect.height) * size;
		const left = this.x - width / 2;
		const top = this.y - height / 2;
		if (this.openState) {
			// Открытая дверь: только рама по краям проёма.
			ctx.strokeStyle = '#475569';
			ctx.lineWidth = 3;
			ctx.strokeRect(left + 1, top + 1, width - 2, height - 2);
			ctx.fillStyle = 'rgba(148, 163, 184, 0.18)';
			ctx.fillRect(left + 4, top + 4, width - 8, height - 8);
			return;
		}
		ctx.fillStyle = '#334155';
		ctx.fillRect(left + 2, top + 2, width - 4, height - 4);
		ctx.strokeStyle = '#94a3b8';
		ctx.lineWidth = 2;
		ctx.strokeRect(left + 2, top + 2, width - 4, height - 4);
		// Плиты створки: деление по длинной стороне.
		ctx.strokeStyle = '#64748b';
		ctx.lineWidth = 1;
		ctx.beginPath();
		if (width >= height) {
			for (let px = left + size; px < left + width - 2; px += size) {
				ctx.moveTo(px, top + 3);
				ctx.lineTo(px, top + height - 3);
			}
		} else {
			for (let py = top + size; py < top + height - 2; py += size) {
				ctx.moveTo(left + 3, py);
				ctx.lineTo(left + width - 3, py);
			}
		}
		ctx.stroke();
		// Индикатор замка в центре.
		ctx.fillStyle = '#f59e0b';
		ctx.beginPath();
		ctx.arc(this.x, this.y, Math.min(4, Math.min(width, height) / 4), 0, Math.PI * 2);
		ctx.fill();
	}
}
