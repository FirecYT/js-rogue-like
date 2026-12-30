import Entity from './Entity';
import type { Interactable } from '../types/Interactable';
import type { MechanismSink } from '../types/Mechanism';
import type { WorldService } from '../services/WorldService';

/** Параметры телепорт-плиты. */
export interface TeleportPadOptions {
	/** Подпись взаимодействия (по умолчанию — «Телепорт»). */
	label?: string;
	/**
	 * Канал сети механизмов: плита работает только при сигнале канала.
	 * Если канал не задан, плита всегда активна.
	 */
	channel?: string;
	/** Мировая координата X точки назначения. */
	targetX: number;
	/** Мировая координата Y точки назначения. */
	targetY: number;
	/** Название точки назначения (для подписи). */
	targetLabel?: string;
	/** Цвет плиты. */
	color?: string;
	/** Сервис мира для безопасной посадки после загрузки целевых чанков. */
	worldService?: WorldService;
}

/**
 * Телепорт-плита: по E переносит тело в заданную точку. Работает в
 * лаборатории, крыле телепортов и регионах. Без канала сети плита всегда
 * активна, с каналом — только при сигнале канала.
 */
export class TeleportPad
	extends Entity
	implements Interactable, MechanismSink
{
	public readonly persistent = true;
	/** Целевые координаты в мировых пикселях. */
	public readonly targetX: number;
	public readonly targetY: number;
	/** Канал сети механизмов (если задан). */
	public readonly channel: string | null;
	/** Каналы-условия потребителя сети механизмов. */
	public readonly requiredChannels: readonly string[];
	public readonly targetLabel: string | null;
	public readonly color: string;
	private readonly label?: string;
	private readonly worldService?: WorldService;
	/** Разрешён ли сейчас перенос сигналом сети. */
	private signalActive: boolean;
	/** Актёр, ожидающий безопасной посадки на следующем тике. */
	private pendingActor: Entity | null = null;
	/** Встала ли плита на проходимый тайл после загрузки её чанка. */
	private placed = false;

	/** Колбэк после переноса (обновление HUD, эффект). */
	public onTeleport: ((actor: Entity, pad: TeleportPad) => void) | null = null;

	/**
	 * @param x - Мировая координата X плиты
	 * @param y - Мировая координата Y плиты
	 * @param options - Точка назначения и подписи
	 */
	constructor(x: number, y: number, options: TeleportPadOptions) {
		super(x, y, 1);
		this.team = 'neutral';
		this.targetable = false;
		this.solid = false;
		this.width = 28;
		this.height = 28;
		this.label = options.label;
		this.channel = options.channel ?? null;
		this.requiredChannels = this.channel ? [this.channel] : [];
		this.signalActive = this.channel === null;
		this.targetLabel = options.targetLabel ?? null;
		this.color = options.color ?? '#38bdf8';
		this.worldService = options.worldService;
		this.targetX = Number.isFinite(options.targetX) ? options.targetX : x;
		this.targetY = Number.isFinite(options.targetY) ? options.targetY : y;
	}

	/** Подсказка для HUD. */
	get interactLabel(): string {
		if (this.label) return this.label;
		return this.targetLabel ? `Телепорт: ${this.targetLabel}` : 'Телепорт';
	}

	/** Плита предлагает E, только когда активна (без канала — всегда). */
	canInteract(): boolean {
		return this.signalActive;
	}

	/** Текущее состояние плиты как потребителя сети. */
	getSignalState(): boolean {
		return this.signalActive;
	}

	/** Применяет сигнал канала: true — плита активна, false — погашена. */
	applySignal(active: boolean): void {
		this.signalActive = active;
	}

	/**
	 * Переносит тело в точку назначения.
	 * @param actor - Сущность на плите
	 */
	interact(actor: Entity): void {
		if (!this.signalActive) return;
		actor.x = this.targetX;
		actor.y = this.targetY;
		// Тело не должно «повиснуть» в стене после переноса.
		actor.lastAttacker = null;
		// Целевые чанки загрузятся на следующем тике: посадку проверим в update.
		this.pendingActor = actor;
		this.onTeleport?.(actor, this);
	}

	/**
	 * После загрузки чанка ставит плиту на пол, если её точка оказалась в
	 * стене/камне, и проверяет безопасную посадку перенесённого тела.
	 */
	update(): void {
		const world = this.worldService;
		if (!world) {
			this.pendingActor = null;
			return;
		}
		if (!this.placed) {
			if (!this.isChunkReady(world, this.x, this.y)) return;
			this.placed = true;
			const safe = TeleportPad.findSafeSpot(world, this.x, this.y);
			if (safe) {
				this.x = safe.x;
				this.y = safe.y;
			}
		}
		const actor = this.pendingActor;
		if (!actor) return;
		if (!this.isChunkReady(world, actor.x, actor.y)) return;
		this.pendingActor = null;
		if (actor.isDead()) return;
		const safe = TeleportPad.findSafeSpot(world, actor.x, actor.y);
		if (safe) {
			actor.x = safe.x;
			actor.y = safe.y;
		}
	}

	/** Загружен ли чанк точки (для заглушек без проверки — да). */
	private isChunkReady(world: WorldService, x: number, y: number): boolean {
		if (typeof world.isChunkLoadedAt === 'function') {
			return world.isChunkLoadedAt(x, y);
		}
		return world.isPassable(x, y);
	}

	/**
	 * Возвращает точку, пригодную для стоянки: саму точку, если она
	 * проходима, иначе центр ближайшего проходимого тайла по кольцам.
	 * Одинаков для плиты и перенесённого тела, поэтому они оказываются в
	 * одной точке.
	 * @param world - Сервис мира
	 * @param x - Желаемая мировая координата X
	 * @param y - Желаемая мировая координата Y
	 * @returns Безопасная точка или null
	 */
	public static findSafeSpot(
		world: WorldService,
		x: number,
		y: number
	): { x: number; y: number } | null {
		if (world.isPassable(x, y)) return { x, y };
		const origin = world.worldToTile(x, y);
		for (let radius = 1; radius <= 8; radius++) {
			for (let dy = -radius; dy <= radius; dy++) {
				for (let dx = -radius; dx <= radius; dx++) {
					if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) {
						continue;
					}
					const tileX = origin.tileX + dx;
					const tileY = origin.tileY + dy;
					const point = world.tileToWorld(tileX, tileY);
					if (world.isPassable(point.x, point.y)) return point;
				}
			}
		}
		return null;
	}

	/**
	 * Отрисовка: светящаяся плита с кольцом и стрелкой направления.
	 * @param ctx - Контекст канваса
	 */
	render(ctx: CanvasRenderingContext2D): void {
		ctx.save();
		ctx.globalAlpha = 0.22;
		ctx.fillStyle = this.color;
		ctx.fillRect(this.x - 14, this.y - 14, 28, 28);
		ctx.globalAlpha = 1;
		ctx.strokeStyle = this.color;
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.arc(this.x, this.y, 11, 0, Math.PI * 2);
		ctx.stroke();
		ctx.beginPath();
		ctx.arc(this.x, this.y, 4, 0, Math.PI * 2);
		ctx.fillStyle = this.color;
		ctx.fill();
		// Уголки-скобы по краям площадки.
		ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
		ctx.lineWidth = 1;
		ctx.strokeRect(this.x - 14, this.y - 14, 28, 28);
		ctx.restore();
	}
}
