import type { ISystem } from '../core/interfaces';
import { UpdatePhase } from '../core/interfaces';
import type Entity from '../entities/Entity';
import type { Modifier } from '../items/modifiers/Modifier';
import type { TriggerSpec } from '../combat/Triggers';
import { eventBus, type Unsubscribe } from '../events/EventBus';

/** Колбэк материализации взрыва (даёт EffectSystem). */
export type ExplosionSpawner = (
	x: number,
	y: number,
	source: Entity,
	damage: number,
	radius: number
) => void;

/**
 * Система триггеров предметов: слушает боевые события и запускает эффекты
 * модификаторов с декларацией `trigger`. Сами модификаторы не знают,
 * как создавать взрывы или лечить — это делают эффекты триггера.
 */
export class TriggerSystem implements ISystem {
	public readonly phase = UpdatePhase.Combat;
	public enabled = true;

	private tick = 0;
	private readonly unsubscribes: Unsubscribe[] = [];
	/** Счётчик выстрелов для eachNthShot по каждому модификатору. */
	private readonly shotCounts = new WeakMap<Modifier, number>();
	/** Тик, до которого триггер на перезарядке. */
	private readonly readyAt = new WeakMap<Modifier, number>();

	/**
	 * @param spawnExplosion - Создание взрыва в мире
	 */
	constructor(private readonly spawnExplosion: ExplosionSpawner) {
		this.unsubscribes.push(
			eventBus.on('entityKilled', ({ killer, victim }) => {
				this.fire(killer, 'onKill', victim);
			}),
			eventBus.on('entityHit', ({ source, target }) => {
				this.fire(source, 'onHit', target);
			}),
			eventBus.on('chipUsed', ({ entity }) => {
				this.fire(entity, 'onChipUse', null);
			}),
			eventBus.on('weaponFired', ({ source }) => {
				this.fireShots(source);
			})
		);
	}

	update(): void {
		this.tick++;
	}

	/**
	 * Запускает триггеры сущности указанного типа.
	 * @param entity - Носитель триггеров
	 * @param kind - Тип события
	 * @param target - Цель события (может отсутствовать)
	 */
	private fire(
		entity: Entity,
		kind: TriggerSpec['kind'],
		target: Entity | null
	): void {
		if (entity.isDead()) return;
		for (const modifier of this.modifiersOf(entity)) {
			const trigger = modifier.trigger;
			if (!trigger || trigger.kind !== kind) continue;
			if (!this.isReady(modifier, trigger)) continue;
			this.execute(entity, target, trigger);
		}
	}

	/**
	 * Обрабатывает триггеры everyNthShot на событии выстрела.
	 * @param entity - Стрелок
	 */
	private fireShots(entity: Entity): void {
		if (entity.isDead()) return;
		for (const modifier of this.modifiersOf(entity)) {
			const trigger = modifier.trigger;
			if (!trigger || trigger.kind !== 'everyNthShot') continue;
			const count = (this.shotCounts.get(modifier) ?? 0) + 1;
			this.shotCounts.set(modifier, count);
			const every = Math.max(1, trigger.every ?? 3);
			if (count % every !== 0) continue;
			if (!this.isReady(modifier, trigger)) continue;
			this.execute(entity, null, trigger);
		}
	}

	/**
	 * Применяет эффект сработавшего триггера.
	 * @param entity - Носитель
	 * @param target - Цель
	 * @param trigger - Декларация
	 */
	private execute(
		entity: Entity,
		target: Entity | null,
		trigger: TriggerSpec
	): void {
		switch (trigger.effect) {
			case 'heal':
				entity.heal(trigger.amount ?? 0);
				break;
			case 'explosion':
				this.spawnExplosion(
					entity.x,
					entity.y,
					entity,
					trigger.amount ?? 10,
					trigger.radius ?? 60
				);
				break;
			case 'applyStatus':
				if (target && trigger.status) {
					target.applyStatus(trigger.status, entity);
				}
				break;
			case 'selfStatus':
				if (trigger.status) {
					entity.applyStatus(trigger.status, entity);
				}
				break;
		}
	}

	/**
	 * Проверяет кулдаун триггера и ставит его на перезарядку.
	 * @param modifier - Модификатор-носитель
	 * @param trigger - Декларация
	 */
	private isReady(modifier: Modifier, trigger: TriggerSpec): boolean {
		const cooldown = trigger.cooldown ?? 0;
		if (cooldown <= 0) return true;
		const readyAt = this.readyAt.get(modifier) ?? 0;
		if (this.tick < readyAt) return false;
		this.readyAt.set(modifier, this.tick + cooldown);
		return true;
	}

	/**
	 * Все модификаторы, установленные в оружии сущности.
	 * @param entity - Носитель
	 */
	private modifiersOf(entity: Entity): readonly Modifier[] {
		const slots = entity.inventory.weapon?.modifierSlots ?? [];
		return slots.filter((modifier): modifier is Modifier => modifier !== null);
	}

	dispose(): void {
		for (const unsubscribe of this.unsubscribes) unsubscribe();
		this.unsubscribes.length = 0;
	}
}
