import type { IController } from './Controller';
import type Entity from '../entities/Entity';
import type { WorldService } from '../services/WorldService';
import type { AiProfile, AiPhase } from '../content/entities/definitions';
import type { DeclarativeEntity } from '../entities/DeclarativeEntity';
import { eventBus } from '../events/EventBus';

/** Скорость поворота ствола, радиан за кадр. */
const TURN_RATE = 0.03;

/** Сколько тиков длится телеграф перед выстрелом турели или босса. */
const TELEGRAPH_TICKS = 18;

/**
 * Контроллер турели: не движется, поворачивает ствол к цели в аггро-радиусе
 * и бьёт очередью заклинаний оружия по линии видимости. Второй эталон
 * поведения боссов на конвейере (первый — червь).
 */
export class TurretController implements IController {
	private heading = 0;
	/** Индекс текущей фазы босса (0 — базовая; для отладки и смоука). */
	public phaseIndex = 0;
	/** Остаток телеграфа: пока > 0, ствол зафиксирован и выстрела ещё нет. */
	private telegraphTicks = 0;
	/** Угол, в котором прогреется выстрел. */
	private telegraphAngle = 0;
	/** Базовые характеристики оружия, захваченные до первых модификаций фаз. */
	private baseWeapon: {
		fireRate: number;
		shots: number;
		shotSpread: number;
	} | null = null;

	/** Стадия окна уязвимости; null — у босса нет такого окна. */
	private windowStage: 'closed' | 'telegraph' | 'open' | null = null;
	/** Остаток текущей стадии окна, тиков. */
	private windowTicks = 0;
	/** Цвет текущей фазы — возвращается после закрытия окна. */
	private phaseColor: string | null = null;

	/**
	 * @param getTarget - Функция получения текущей цели
	 * @param profile - Профиль поведения из определения сущности
	 */
	constructor(
		private readonly getTarget: () => Entity,
		public readonly profile: AiProfile
	) {
		const window = profile.vulnerabilityWindow;
		if (window) {
			this.windowStage = 'closed';
			this.windowTicks = window.closedTicks;
		}
	}

	/**
	 * Поворот к цели и залп при линии видимости.
	 * @param entity - Сущность турели
	 * @param world - Сервис мира для проверки видимости
	 */
	update(entity: Entity, world: WorldService): void {
		this.updatePhase(entity);
		this.updateVulnerability(entity);

		// В телеграфе и открытом окне босс молчит: окно — время игрока.
		if (this.windowStage === 'open' || this.windowStage === 'telegraph') {
			this.telegraphTicks = 0;
			return;
		}

		// Телеграф: ствол уже наведён, выстрел случится в конце замаха.
		if (this.telegraphTicks > 0) {
			this.telegraphTicks--;
			if (this.telegraphTicks === 0) {
				if (entity.inventory.weapon && entity.inventory.isWeaponReady()) {
					entity.inventory.fire(this.telegraphAngle);
				}
			}
			return;
		}

		const target = this.getTarget();
		const dx = target.x - entity.x;
		const dy = target.y - entity.y;
		const distance = Math.hypot(dx, dy);
		const fireRange = this.profile.fireRange ?? 450;

		if (distance > fireRange || target.isDead()) return;

		const desired = Math.atan2(dy, dx);
		let delta = desired - this.heading;
		while (delta > Math.PI) delta -= Math.PI * 2;
		while (delta < -Math.PI) delta += Math.PI * 2;
		this.heading += Math.max(-TURN_RATE, Math.min(TURN_RATE, delta));

		const canSee = world.hasLineOfSight(
			entity.x,
			entity.y,
			target.x,
			target.y,
			fireRange
		);
		if (!canSee) return;

		if (entity.inventory.weapon && entity.inventory.isWeaponReady()) {
			this.telegraphAngle = this.heading;
			this.telegraphTicks = TELEGRAPH_TICKS;
			eventBus.emit('attackTelegraph', {
				x: entity.x,
				y: entity.y,
				angle: this.heading,
				ticks: TELEGRAPH_TICKS,
			});
		}
	}

	/**
	 * Возвращает текущий курс ствола (наследование при переходе управления).
	 * @returns Курс в радианах
	 */
	getHeading(): number {
		return this.heading;
	}

	/**
	 * Фазы босса: выбирает последнюю фазу, чей порог hpBelow достигнут,
	 * и при переключении применяет её паттерн к оружию и внешности.
	 * Фазы только усиливают турель по мере падения HP — образец конвейера.
	 * @param entity - Сущность турели
	 */
	private updatePhase(entity: Entity): void {
		const phases = this.profile.phases;
		if (!phases || phases.length === 0) return;

		const fraction = entity.getHP() / entity.maxHP;
		let index = 0;
		for (let i = 0; i < phases.length; i++) {
			if (fraction <= phases[i].hpBelow) index = i;
		}
		if (index === this.phaseIndex && this.baseWeapon) return;

		const weapon = entity.inventory.weapon;
		if (!weapon) return;
		if (!this.baseWeapon) {
			this.baseWeapon = {
				fireRate: weapon.fireRate,
				shots: weapon.shots,
				shotSpread: weapon.shotSpread,
			};
		}
		this.phaseIndex = index;
		const phase: AiPhase = phases[index];
		weapon.fireRate = this.baseWeapon.fireRate * (phase.fireRateMult ?? 1);
		weapon.shots = phase.shots ?? this.baseWeapon.shots;
		weapon.shotSpread = phase.spread ?? this.baseWeapon.shotSpread;
		weapon.damageMultiplier = phase.damageMult ?? 1;
		const decl = entity as DeclarativeEntity;
		if ('colorOverride' in decl) {
			this.phaseColor = phase.color ?? null;
			decl.colorOverride = this.phaseColor;
		}
	}

	/**
	 * Ведёт цикл окна уязвимости: закрыт → телеграф → открыт → закрыт.
	 * В открытом окне босс теряет неуязвимость и молчит.
	 * @param entity - Сущность босса
	 */
	private updateVulnerability(entity: Entity): void {
		const window = this.profile.vulnerabilityWindow;
		if (!window || !this.windowStage) return;

		if (this.windowTicks > 0) this.windowTicks--;
		if (this.windowTicks <= 0) {
			if (this.windowStage === 'closed') {
				this.windowStage = 'telegraph';
				this.windowTicks = window.telegraphTicks;
				this.telegraphTicks = 0;
			} else if (this.windowStage === 'telegraph') {
				this.windowStage = 'open';
				this.windowTicks = window.openTicks;
			} else {
				this.windowStage = 'closed';
				this.windowTicks = window.closedTicks;
			}
			eventBus.emit('bossWindow', {
				x: entity.x,
				y: entity.y,
				stage: this.windowStage,
				ticks: this.windowTicks,
			});
		}

		const open = this.windowStage === 'open';
		entity.invulnerable = !open;
		const decl = entity as DeclarativeEntity;
		if ('colorOverride' in decl) {
			decl.colorOverride = open ? '#fbbf24' : this.phaseColor;
		}
	}

	/** Открыто ли окно уязвимости (для тестов и отладки). */
	get isVulnerable(): boolean {
		return this.windowStage === 'open';
	}
}
