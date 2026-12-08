import Entity from './Entity';
import type { WorldService } from '../services/WorldService';
import type { BunkerPowerService } from '../services/BunkerPowerService';

/** Радиус, в котором игрок будит спавнер, px. */
const ACTIVATION_RADIUS = 420;
/** Радиус поиска точки появления вокруг спавнера, px. */
const SPAWN_RADIUS_MIN = 48;
const SPAWN_RADIUS_MAX = 140;
/** Сколько охраны спавнер держит одновременно. */
const MAX_GUARDS = 4;
/** Пауза между появлениями охраны, тики. */
const SPAWN_COOLDOWN = 90;
/** Радиус подсчёта своей охраны, px. */
const GUARD_RADIUS = 280;

/**
 * Комнатный спавнер бункера: работает как спавнер в Minecraft — стоит на
 * месте и создаёт охрану вокруг себя, пока активна тревога и игрок рядом.
 * Камеры поднимают тревогу, гермодвери запирают комнату (см.
 * `BunkerDoorSystem`), а спавнер наполняет её врагами. Спавнер не хранится
 * в чанковом сейве: его место детерминировано комнатой.
 */
export class BunkerSpawner extends Entity {
	public readonly persistent = true;
	private cooldown = 0;
	private frame = 0;

	/**
	 * @param x - Мировая координата X
	 * @param y - Мировая координата Y
	 * @param power - Питание и тревога бункера
	 * @param world - Проверка проходимости точек спавна
	 * @param getTarget - Управляемое тело (игрок)
	 * @param spawnGuard - Фабрика охраны: спавнит врага, возвращает успех
	 * @param getEntities - Все сущности для подсчёта своей охраны
	 */
	constructor(
		x: number,
		y: number,
		private readonly power: BunkerPowerService,
		private readonly world: WorldService,
		private readonly getTarget: () => Entity,
		private readonly spawnGuard: (x: number, y: number) => boolean,
		private readonly getEntities: () => readonly Entity[]
	) {
		super(x, y, 1);
		this.team = 'neutral';
		this.targetable = false;
		this.solid = false;
		this.width = 16;
		this.height = 16;
	}

	/** Спавнит охрану, пока тревога активна и игрок в комнате. */
	update(): void {
		this.frame++;
		if (!this.power.powered || !this.power.isAlarmActive()) {
			this.cooldown = 0;
			return;
		}
		const target = this.getTarget();
		if (target.isDead()) return;
		if (Math.hypot(target.x - this.x, target.y - this.y) > ACTIVATION_RADIUS) {
			return;
		}

		if (this.cooldown > 0) {
			this.cooldown--;
			return;
		}
		if (this.guardCount() >= MAX_GUARDS) {
			this.cooldown = 30;
			return;
		}
		if (this.trySpawnNear()) this.cooldown = SPAWN_COOLDOWN;
	}

	/** Сколько живой охраны рядом со спавнером. */
	private guardCount(): number {
		let count = 0;
		for (const entity of this.getEntities()) {
			if (entity.isDead()) continue;
			if (entity.team !== 'enemy') continue;
			if (
				Math.hypot(entity.x - this.x, entity.y - this.y) <= GUARD_RADIUS
			) {
				count++;
			}
		}
		return count;
	}

	/** Пытается поставить одного врага на проходимую точку вокруг. */
	private trySpawnNear(): boolean {
		for (let attempt = 0; attempt < 8; attempt++) {
			const angle = Math.random() * Math.PI * 2;
			const distance =
				SPAWN_RADIUS_MIN +
				Math.random() * (SPAWN_RADIUS_MAX - SPAWN_RADIUS_MIN);
			const x = this.x + Math.cos(angle) * distance;
			const y = this.y + Math.sin(angle) * distance;
			if (!this.world.isPassable(x, y)) continue;
			if (this.spawnGuard(x, y)) return true;
		}
		return false;
	}

	/** Отрисовка: люк спавнера с пульсирующим индикатором тревоги. */
	render(ctx: CanvasRenderingContext2D): void {
		const alarm = this.power.powered && this.power.isAlarmActive();
		ctx.fillStyle = '#374151';
		ctx.fillRect(this.x - 8, this.y - 8, 16, 16);
		ctx.strokeStyle = '#111827';
		ctx.lineWidth = 2;
		ctx.strokeRect(this.x - 8, this.y - 8, 16, 16);

		const pulse = 2 + Math.abs(Math.sin(this.frame * 0.08)) * 3;
		ctx.fillStyle = alarm
			? this.power.powered
				? '#ef4444'
				: '#4b5563'
			: '#6b7280';
		ctx.beginPath();
		ctx.arc(this.x, this.y, pulse, 0, Math.PI * 2);
		ctx.fill();

		// Решётка люка: две перекладины.
		ctx.strokeStyle = '#1f2937';
		ctx.lineWidth = 1;
		ctx.beginPath();
		ctx.moveTo(this.x - 6, this.y - 3);
		ctx.lineTo(this.x + 6, this.y - 3);
		ctx.moveTo(this.x - 6, this.y + 3);
		ctx.lineTo(this.x + 6, this.y + 3);
		ctx.stroke();
	}
}
