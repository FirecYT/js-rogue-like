import Entity from '../entities/Entity';
import { Item } from './Item';
import Cooldown from '../components/Cooldown';
import { eventBus } from '../events/EventBus';
import type { Modifier } from './modifiers/Modifier';
import type { CastState, ProjectileSpec } from './CastState';
import { MAX_CAST_COPIES } from './CastState';
import { resolveModifierStack } from './modifiers/stack';
import { getStat } from '../passives/stats';
import type { StatusApplication } from '../combat/Status';

/** Конечное неотрицательное число: битые значения не попадают в выстрел. */
function safeNumber(value: number): number {
	return Number.isFinite(value) ? Math.max(0, value) : 0;
}

/** Состояние оружия, которое переживает сохранение и загрузку. */
export interface WeaponRuntime {
	/** Текущий интервал между выстрелами с учётом улучшений. */
	fireRate: number;
	/** Множитель урона от улучшений. */
	damageMultiplier: number;
	heat: number;
	overheated: boolean;
	spin: number;
	idleTicks: number;
	lastShotTicks: number;
	fuel: number;
	fuelLocked: boolean;
	/** Перезарядка: длительность и оставшиеся тики. */
	cooldown: { duration: number; remaining: number };
}

/**
 * Оружие-оболочка: корпус с характеристиками (fireRate, damageMultiplier),
 * СОБСТВЕННЫЙ неизменяемый снаряд и упорядоченные слоты модификаторов.
 *
 * Снаряд нельзя заменить модификаторами: пистолет всегда стреляет пулями,
 * ракетница — ракетами. Модификаторы в слотах изменяют поведение
 * этого снаряда при каждом выстреле (урон, копии, траектория, взрыв, разрушение).
 *
 * Слоты модификаторов принадлежат экземпляру оружия: подобранное оружие
 * приносит свои модификаторы с собой, выброшенное — уносит их.
 */
export abstract class Weapon implements Item {
	abstract id: string;
	abstract name: string;
	type = 'weapon' as const;
	/** Интервал между выстрелами в тиках. */
	abstract fireRate: number;
	/** Ёмкость слотов модификаторов. */
	abstract modifierSlotsCount: number;

	/** Идентификатор собственного снаряда оружия ('bullet', 'laser', …). */
	abstract projectileId: string;
	/** Название собственного снаряда (для UI). */
	abstract projectileName: string;
	/** Базовый урон собственного снаряда. */
	abstract baseDamage: number;
	/** Собственное число снарядов за выстрел (дробовик > 1). */
	shots = 1;
	/** Собственный разброс снарядов веером, радианы. */
	shotSpread = 0;

	/** Множитель урона корпуса: применяется ко всем снарядам выстрела. */
	damageMultiplier = 1;

	/** Статусы, которые снаряд оружия накладывает всегда (идентичность оружия). */
	innateStatuses: StatusApplication[] = [];

	/** Тепло за выстрел (0 — оружие не греется). */
	heatPerShot = 0;
	/** Предел тепла: дальше — перегрев и длинная перезарядка. */
	maxHeat = 100;
	/** Остывание за тик (по умолчанию 0.5; стволы со своим охлаждением переопределяют). */
	coolRate = 0.5;
	/** Штраф перезарядки при перегреве, тики. */
	overheatPenalty = 90;
	/** Текущее тепло (для HUD и тестов). */
	heat = 0;
	/** Оружие перегрето и ждёт остывания. */
	overheated = false;

	/** Сколько тиков нужно для полной раскрутки (0 — без раскрутки). */
	spinUpTime = 0;
	/** Прибавка темпа на полной раскрутке (0.5 = +50%). */
	spinBonus = 0;
	/** Тики без выстрела, после которых раскрутка спадает. */
	spinDecayDelay = 30;
	/** Текущая раскрутка 0..1. */
	spin = 0;
	private idleTicks = 0;

	/** Заряд после простоя: прибавка урона на полном заряде. */
	chargeBonus = 0;
	/** Тики простоя до полного заряда. */
	chargeTime = 0;
	private lastShotTicks = 0;

	/** Отдача: сдвиг стрелка назад при выстреле, px. */
	recoil = 0;

	/** Топливо: расход за выстрел (0 — без топлива). */
	fuelPerShot = 0;
	/** Максимум и регенерация топлива за тик. */
	maxFuel = 0;
	fuelRegen = 0;
	/** Порог, ниже которого оружие не стреляет, пока не наберёт топливо. */
	fuelRefillThreshold = 0;
	/** Текущее топливо. */
	fuel = 0;
	private fuelLocked = false;
	private fuelInitialized = false;

	/** Перезарядка между выстрелами; длительность синхронизируется с fireRate при выстреле. */
	cooldown = new Cooldown(20);

	private slots: (Modifier | null)[] | null = null;

	/** Слоты модификаторов оружия (лениво создаются под modifierSlotsCount). */
	get modifierSlots(): (Modifier | null)[] {
		if (this.slots === null) {
			this.slots = Array<Modifier | null>(this.modifierSlotsCount).fill(null);
		}
		return this.slots;
	}

	/**
	 * Заполняет слоты стартовым набором модификаторов (конструкторы конкретных оружий).
	 * @param modifiers - Модификаторы по порядку слотов
	 */
	protected setDefaultModifiers(modifiers: Modifier[]): void {
		const slots = this.modifierSlots;
		modifiers.forEach((modifier, i) => {
			if (i < slots.length) {
				slots[i] = modifier;
			}
		});
	}

	/**
	 * Производит выстрел: все модификаторы слотов (по порядку) накапливают
	 * состояние каста, затем собственный снаряд оружия выпускается с учётом
	 * состояния (копии веером, урон, пронзание, волна, взрыв, разрушение,
	 * payload). Эмитит weaponFired со спецификациями снарядов.
	 * @param source - Сущность-источник
	 * @param angle - Угол выстрела в радианах
	 * @returns Тепло от карт модификаторов за этот выстрел
	 */
	fire(source: Entity, angle: number): number {
		const { specs, heat } = this.resolveShot(angle, source);
		if (specs.length > 0) {
			eventBus.emit('weaponFired', { source, specs });
		}
		// Отдача толкает стрелка от направления выстрела.
		// Это намеренный «прорыв»: смещение не проверяет коллизии, поэтому
		// дробовик в упор может протащить стрелка в стену или сквозь неё.
		if (this.recoil > 0) {
			const fromX = source.x;
			const fromY = source.y;
			source.x -= Math.cos(angle) * this.recoil;
			source.y -= Math.sin(angle) * this.recoil;
			eventBus.emit('weaponRecoil', {
				source,
				fromX,
				fromY,
				toX: source.x,
				toY: source.y,
				distance: this.recoil,
			});
		}
		return heat;
	}

	/**
	 * Эффективный интервал между выстрелами с учётом раскрутки.
	 * @returns Тики перезарядки
	 */
	effectiveFireRate(): number {
		if (this.spinUpTime <= 0 || this.spinBonus <= 0) return this.fireRate;
		return this.fireRate * (1 - this.spinBonus * this.spin);
	}

	/**
	 * Учитывает выстрел: тепло, топливо, раскрутка, сброс заряда.
	 * Вызывается инвентарём сразу после разрешения выстрела.
	 * @param extraHeat - Тепло от карт модификаторов (греет любой ствол)
	 */
	registerShot(extraHeat = 0): void {
		this.lastShotTicks = 0;
		this.idleTicks = 0;

		if (this.spinUpTime > 0) {
			this.spin = Math.min(1, this.spin + 1 / this.spinUpTime);
		}

		if (this.fuelPerShot > 0) {
			this.fuel = Math.max(0, this.fuel - this.fuelPerShot);
			if (this.fuel <= 0) this.fuelLocked = true;
		}

		const addedHeat =
			safeNumber(this.heatPerShot) + safeNumber(extraHeat);
		if (addedHeat > 0) {
			this.heat += addedHeat;
			if (this.heat >= this.maxHeat && !this.overheated) {
				this.overheated = true;
				this.heat = this.maxHeat;
				// Перегрев перебивает обычную перезарядку длинным штрафом.
				this.cooldown.setDuration(this.overheatPenalty);
				this.cooldown.start();
			}
		}
	}

	/** Тик механик оружия: остывание, регенерация топлива, спад раскрутки. */
	tick(): void {
		this.lastShotTicks++;
		this.idleTicks++;

		if (this.maxFuel > 0 && !this.fuelInitialized) {
			this.fuel = this.maxFuel;
			this.fuelInitialized = true;
		}

		if (this.coolRate > 0 && this.heat > 0 && !this.overheated) {
			this.heat = Math.max(0, this.heat - this.coolRate);
		}
		if (this.overheated && this.cooldown.isReady()) {
			this.overheated = false;
			this.heat = 0;
		}

		if (this.fuelRegen > 0 && this.fuel < this.maxFuel) {
			this.fuel = Math.min(this.maxFuel, this.fuel + this.fuelRegen);
		}
		if (this.fuelLocked && this.fuel >= this.fuelRefillThreshold) {
			this.fuelLocked = false;
		}

		if (this.spin > 0 && this.idleTicks > this.spinDecayDelay) {
			this.spin = Math.max(0, this.spin - 1 / Math.max(1, this.spinUpTime));
		}
	}

	/**
	 * Может ли оружие выстрелить с учётом механик (перегрев, топливо).
	 * @returns true, если механики не блокируют выстрел
	 */
	mechanicReady(): boolean {
		if (this.overheated) return false;
		if (this.fuelPerShot > 0 && this.fuelLocked) return false;
		return true;
	}

	/** Множитель урона от заряда после простоя. */
	private chargeMultiplier(): number {
		if (this.chargeTime <= 0 || this.chargeBonus <= 0) return 1;
		return 1 + this.chargeBonus * this.chargeFraction();
	}

	/** Доля заряда 0..1 после простоя (для HUD). */
	chargeFraction(): number {
		if (this.chargeTime <= 0) return 0;
		return Math.min(1, this.lastShotTicks / this.chargeTime);
	}

	/**
	 * Разрешает выстрел: сворачивает упорядоченный стек слотов в основной
	 * и payload-касты и строит спецификации снарядов (копии распределяются
	 * веером вокруг угла выстрела).
	 * @param angle - Базовый угол выстрела
	 * @returns Спецификации снарядов и тепло от карт
	 */
	private resolveShot(
		angle: number,
		source?: Entity
	): {
		specs: ProjectileSpec[];
		heat: number;
	} {
		const { main, payload, heat } = resolveModifierStack(
			this.modifierSlots,
			this.baseDamage,
			this.innateStatuses
		);
		const weaponMult =
			this.damageMultiplier *
			this.chargeMultiplier() *
			(source ? getStat(source, 'weaponDamage') : 1);
		const damage = safeNumber(main.damage * weaponMult);
		const shots = Number.isFinite(this.shots) ? this.shots : 1;
		const copies = Math.min(
			MAX_CAST_COPIES,
			Math.max(1, Math.floor(shots * main.copies))
		);
		const spread = safeNumber(this.shotSpread) + safeNumber(main.spread);

		const specs: ProjectileSpec[] = [];
		for (let i = 0; i < copies; i++) {
			const offset =
				copies > 1 ? -spread / 2 + (spread * i) / (copies - 1) : 0;
			const specAngle = angle + offset;
			const spec: ProjectileSpec = {
				projectileId: this.projectileId,
				angle: specAngle,
				damage,
				pierce: main.pierce,
				wave: main.wave,
				explodeOnHit: main.explodeOnHit,
				destruct: main.destruct,
				homing: main.homing,
				statuses: [...main.statuses],
			};
			if (payload) {
				spec.payload = this.buildPayloadSpecs(
					payload,
					specAngle,
					weaponMult
				);
				spec.payloadTrigger = 'onHit';
			}
			specs.push(spec);
		}
		return { specs, heat: safeNumber(heat) };
	}

	/**
	 * Строит спецификации payload-снарядов (глубина 1, без вложенности).
	 * @param payload - Состояние payload-сегмента
	 * @param angle - Угол основного снаряда
	 * @param weaponMult - Множитель урона ствола и заряда
	 */
	private buildPayloadSpecs(
		payload: CastState,
		angle: number,
		weaponMult: number
	): ProjectileSpec[] {
		const damage = safeNumber(payload.damage * weaponMult);
		const copies = Math.min(
			MAX_CAST_COPIES,
			Math.max(1, Math.floor(payload.copies))
		);
		const spread = safeNumber(payload.spread);
		const specs: ProjectileSpec[] = [];
		for (let i = 0; i < copies; i++) {
			const offset =
				copies > 1 ? -spread / 2 + (spread * i) / (copies - 1) : 0;
			specs.push({
				projectileId: this.projectileId,
				angle: angle + offset,
				damage,
				pierce: payload.pierce,
				wave: payload.wave,
				explodeOnHit: payload.explodeOnHit,
				destruct: payload.destruct,
				homing: payload.homing,
				statuses: [...payload.statuses],
			});
		}
		return specs;
	}

	/**
	 * Снимок изменяемого состояния оружия для сейва: улучшения, тепло,
	 * топливо, раскрутка, заряд и текущая перезарядка.
	 */
	snapshotRuntime(): WeaponRuntime {
		return {
			fireRate: this.fireRate,
			damageMultiplier: this.damageMultiplier,
			heat: this.heat,
			overheated: this.overheated,
			spin: this.spin,
			idleTicks: this.idleTicks,
			lastShotTicks: this.lastShotTicks,
			fuel: this.fuel,
			fuelLocked: this.fuelLocked,
			cooldown: this.cooldown.snapshot(),
		};
	}

	/**
	 * Восстанавливает состояние оружия после загрузки. Отсутствующие/битые
	 * поля остаются текущими — старый сейв не ломает механику.
	 * @param data - Снимок из сейва
	 */
	restoreRuntime(data?: Partial<WeaponRuntime> | null): void {
		if (!data) return;
		const num = (value: unknown, fallback: number): number =>
			typeof value === 'number' && Number.isFinite(value) ? value : fallback;
		this.fireRate = Math.max(1, num(data.fireRate, this.fireRate));
		this.damageMultiplier = Math.max(
			0,
			num(data.damageMultiplier, this.damageMultiplier)
		);
		this.heat = Math.max(0, Math.min(num(data.heat, this.heat), this.maxHeat));
		this.overheated =
			typeof data.overheated === 'boolean' ? data.overheated : this.overheated;
		this.spin = Math.max(0, Math.min(1, num(data.spin, this.spin)));
		this.idleTicks = Math.max(0, num(data.idleTicks, this.idleTicks));
		this.lastShotTicks = Math.max(
			0,
			num(data.lastShotTicks, this.lastShotTicks)
		);
		if (this.maxFuel > 0) {
			this.fuel = Math.max(
				0,
				Math.min(num(data.fuel, this.fuel), this.maxFuel)
			);
			this.fuelInitialized = true;
		}
		if (typeof data.fuelLocked === 'boolean') {
			this.fuelLocked = data.fuelLocked;
		}
		this.cooldown.restore(data.cooldown);
	}
}

/**
 * Type guard: проверяет, является ли предмет оружием.
 * @param item - Предмет
 * @returns true, если item.type === 'weapon'
 */
export function isWeapon(item: Item): item is Weapon {
	return item.type === 'weapon';
}
