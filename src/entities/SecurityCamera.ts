import Entity from './Entity';
import type { WorldService } from '../services/WorldService';
import type {
	MechanismSink,
	MechanismSource,
} from '../types/Mechanism';
import {
	BUNKER_ALARM_CHANNEL,
	BUNKER_POWER_CHANNEL,
} from './BunkerAlarm';

/** Радиус обзора камеры, px. */
const SIGHT_RANGE = 300;
/** Полуугол конуса обзора, радианы. */
const SIGHT_HALF_ANGLE = 0.42;
/** Амплитуда качания камеры, радианы. */
const SWEEP_AMPLITUDE = 0.55;
/** Сколько тиков держится тревога после обнаружения. */
export const CAMERA_ALERT_DURATION = 600;
/** Пауза между срабатываниями, чтобы камера не продлевала тревогу каждый кадр. */
export const CAMERA_ALERT_COOLDOWN = 240;

/**
 * Камера охраны бункера: качается в конусе и поднимает тревогу, заметив
 * управляемую сущность. Потребитель канала `bunker_power`: без питания
 * слепнет. Одновременно источник импульса `bunker_alarm`: при обнаружении
 * держит тревогу 600 тиков с паузой 240 тиков между срабатываниями.
 */
export class SecurityCamera
	extends Entity
	implements MechanismSink, MechanismSource
{
	public readonly persistent = true;
	public readonly requiredChannels: readonly string[] = [
		BUNKER_POWER_CHANNEL,
	];
	public readonly channels: readonly string[] = [BUNKER_ALARM_CHANNEL];
	public readonly signalMode = 'pulse';

	private frame = 0;
	private alertCooldown = 0;
	private powered: boolean;
	private pulseRemaining = 0;
	private readonly isAlarmActive?: () => boolean;

	/**
	 * @param x - Мировая координата X
	 * @param y - Мировая координата Y
	 * @param baseAngle - Направление качания, радианы
	 * @param world - Сервис мира для проверки линии видимости
	 * @param getTarget - Функция управляемой сущности
	 * @param initialPowered - Питание до первого расчёта сети
	 * @param isAlarmActive - Глобальный сигнал тревоги для отрисовки
	 */
	constructor(
		x: number,
		y: number,
		private readonly baseAngle: number,
		private readonly world: WorldService,
		private readonly getTarget: () => Entity,
		initialPowered = true,
		isAlarmActive?: () => boolean
	) {
		super(x, y, 1);
		this.team = 'neutral';
		this.targetable = false;
		this.solid = false;
		this.width = 12;
		this.height = 12;
		this.powered = initialPowered;
		this.isAlarmActive = isAlarmActive;
	}

	/** Текущий угол обзора с учётом качания. */
	private get angle(): number {
		return this.baseAngle + Math.sin(this.frame * 0.012) * SWEEP_AMPLITUDE;
	}

	/** Есть ли питание камеры (состояние потребителя сети). */
	getSignalState(): boolean {
		return this.powered;
	}

	/** Применяет сигнал канала `bunker_power`. */
	applySignal(active: boolean): void {
		this.powered = active;
	}

	/** Идёт ли импульс тревоги от этой камеры. */
	isSignalActive(): boolean {
		return this.pulseRemaining > 0;
	}

	/** Обновляет качание, импульс и проверяет обнаружение цели. */
	update(): void {
		this.frame++;
		if (this.alertCooldown > 0) this.alertCooldown--;
		if (this.pulseRemaining > 0) this.pulseRemaining--;
		if (!this.powered) return;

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
			this.alertCooldown = CAMERA_ALERT_COOLDOWN;
			this.pulseRemaining = Math.max(
				this.pulseRemaining,
				CAMERA_ALERT_DURATION
			);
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
		const active = this.powered;
		const alarm = this.isAlarmActive
			? this.isAlarmActive()
			: this.isSignalActive();
		if (active) {
			ctx.fillStyle = alarm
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
			? alarm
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
