import Entity from './Entity';
import type { WorldService } from '../services/WorldService';
import type { BunkerPowerService } from '../services/BunkerPowerService';

/** Радиус обзора камеры, px. */
const SIGHT_RANGE = 300;
/** Полуугол конуса обзора, радианы. */
const SIGHT_HALF_ANGLE = 0.42;
/** Амплитуда качания камеры, радианы. */
const SWEEP_AMPLITUDE = 0.55;
/** Сколько тиков держится тревога после обнаружения. */
const ALERT_DURATION = 600;
/** Пауза между срабатываниями, чтобы камера не продлевала тревогу каждый кадр. */
const ALERT_COOLDOWN = 240;

/**
 * Камера охраны бункера: качается в конусе и поднимает тревогу, заметив
 * управляемую сущность. Работает только при питании; после отключения
 * терминала слепнет. Тревога не мешает игроку напрямую — она лишь
 * удваивает поток подкреплений.
 */
export class SecurityCamera extends Entity {
	public readonly persistent = true;
	private frame = 0;
	private alertCooldown = 0;

	/**
	 * @param x - Мировая координата X
	 * @param y - Мировая координата Y
	 * @param baseAngle - Направление качания, радианы
	 * @param power - Состояние питания бункера
	 * @param world - Сервис мира для проверки линии видимости
	 * @param getTarget - Функция управляемой сущности
	 */
	constructor(
		x: number,
		y: number,
		private readonly baseAngle: number,
		private readonly power: BunkerPowerService,
		private readonly world: WorldService,
		private readonly getTarget: () => Entity
	) {
		super(x, y, 1);
		this.team = 'neutral';
		this.targetable = false;
		this.solid = false;
		this.width = 12;
		this.height = 12;
	}

	/** Текущий угол обзора с учётом качания. */
	private get angle(): number {
		return this.baseAngle + Math.sin(this.frame * 0.012) * SWEEP_AMPLITUDE;
	}

	/** Обновляет качание и проверяет обнаружение цели. */
	update(): void {
		this.frame++;
		if (this.alertCooldown > 0) this.alertCooldown--;
		if (!this.power.isCameraActive()) return;

		const target = this.getTarget();
		if (target.isDead()) return;
		const dx = target.x - this.x;
		const dy = target.y - this.y;
		const distance = Math.hypot(dx, dy);
		if (distance > SIGHT_RANGE) return;

		const delta = normalizeAngle(Math.atan2(dy, dx) - this.angle);
		if (Math.abs(delta) > SIGHT_HALF_ANGLE) return;
		if (!this.hasLineOfSight(target)) return;

		if (this.alertCooldown === 0) {
			this.alertCooldown = ALERT_COOLDOWN;
			this.power.raiseAlarm(ALERT_DURATION);
		}
	}

	/**
	 * Проверяет, что между камерой и целью нет стен.
	 * @param target - Наблюдаемая сущность
	 */
	private hasLineOfSight(target: Entity): boolean {
		const steps = 8;
		for (let i = 1; i < steps; i++) {
			const t = i / steps;
			const x = this.x + (target.x - this.x) * t;
			const y = this.y + (target.y - this.y) * t;
			if (!this.world.isPassable(x, y)) return false;
		}
		return true;
	}

	/**
	 * Отрисовка: корпус, объектив и конус обзора.
	 * @param ctx - Контекст канваса
	 */
	render(ctx: CanvasRenderingContext2D): void {
		const angle = this.angle;
		const active = this.power.isCameraActive();
		if (active) {
			ctx.fillStyle = this.power.isAlarmActive()
				? 'rgba(239, 68, 68, 0.16)'
				: 'rgba(148, 163, 184, 0.12)';
			ctx.beginPath();
			ctx.moveTo(this.x, this.y);
			ctx.arc(
				this.x,
				this.y,
				SIGHT_RANGE,
				angle - SIGHT_HALF_ANGLE,
				angle + SIGHT_HALF_ANGLE
			);
			ctx.closePath();
			ctx.fill();
		}

		ctx.fillStyle = '#4b5563';
		ctx.beginPath();
		ctx.arc(this.x, this.y, 5, 0, Math.PI * 2);
		ctx.fill();
		ctx.strokeStyle = '#1f2937';
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.moveTo(this.x, this.y);
		ctx.lineTo(
			this.x + Math.cos(angle) * 9,
			this.y + Math.sin(angle) * 9
		);
		ctx.stroke();
		ctx.fillStyle = active
			? this.power.isAlarmActive()
				? '#ef4444'
				: '#facc15'
			: '#374151';
		ctx.beginPath();
		ctx.arc(
			this.x + Math.cos(angle) * 9,
			this.y + Math.sin(angle) * 9,
			2.5,
			0,
			Math.PI * 2
		);
		ctx.fill();
	}
}

/**
 * Приводит угол к диапазону [-π, π].
 * @param angle - Угол в радианах
 */
function normalizeAngle(angle: number): number {
	let result = angle;
	while (result > Math.PI) result -= Math.PI * 2;
	while (result < -Math.PI) result += Math.PI * 2;
	return result;
}
