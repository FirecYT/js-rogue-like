import type { ISystem, IRenderable } from '../core/interfaces';
import { UpdatePhase } from '../core/interfaces';
import type { Effect } from '../effects/Effect';
import type Entity from '../entities/Entity';
import type { WorldService } from '../services/WorldService';
import type { EntityWorld } from '../core/EntityWorld';
import { eventBus } from '../events/EventBus';
import type { Unsubscribe } from '../events/EventBus';
import type { ProjectileSpec } from '../items/CastState';
import { BulletEffect } from '../effects/BulletEffect';
import { LaserBeam } from '../effects/LaserBeam';
import { FireZone } from '../effects/FireZone';
import { ExplosionEffect } from '../effects/ExplosionEffect';
import { RocketEffect } from '../effects/RocketEffect';
import { PlasmaBall } from '../effects/PlasmaBall';
import { SpatialHash } from '../world/SpatialHash';

/** Фабрика эффекта по спецификации снаряда и точке появления. */
type SpecFactory = (
	source: Entity,
	spec: ProjectileSpec,
	x: number,
	y: number
) => Effect;

/**
 * Система эффектов: управляет жизненным циклом снарядов, лучей, зон и взрывов.
 * Подписана на weaponFired и материализует готовые спецификации снарядов
 * (ProjectileSpec) в эффекты: об очереди заклинаний и модификаторах здесь
 * ничего не известно — только о том, что уже разрешено кастом.
 */
export class EffectSystem implements ISystem, IRenderable {
	public readonly phase = UpdatePhase.Effects;
	public enabled = true;

	private effects: Effect[] = [];

	/** Жёсткий предел активных эффектов: старые отбрасываются под нагрузкой. */
	private static readonly MAX_EFFECTS = 600;

	/** Сетка поражаемых целей: эффекты ищут только ближайших. */
	private readonly spatial = new SpatialHash(128);

	/** Функция отписки от шины событий (вызывается в dispose). */
	private unsubscribe: Unsubscribe | null = null;

	/** Реестр фабрик эффектов по идентификатору снаряда. */
	private specFactories = new Map<string, SpecFactory>();

	/**
	 * @param entityWorld - Контейнер сущностей для проверки попаданий
	 * @param world - Сервис мира для проверки коллизий эффектов с тайлами
	 */
	constructor(
		private readonly entityWorld: EntityWorld,
		private readonly world: WorldService,
		/** Колбэк «сок»: взрыв сообщает камере о тряске и звуку о позиции. */
		private readonly onExplosion?: (
			radius: number,
			x: number,
			y: number
		) => void
	) {
		this.setupEventListeners();
		this.registerDefaultFactories();
	}

	/**
	 * Регистрирует фабрики стандартных снарядов.
	 */
	private registerDefaultFactories(): void {
		this.specFactories.set('bullet', (source, spec, x, y) => {
			const effect = new BulletEffect(
				x,
				y,
				spec.angle,
				source,
				spec.damage
			);
			effect.pierce = spec.pierce;
			effect.wave = spec.wave;
			effect.destruct = spec.destruct;
			effect.explodeOnHit = spec.explodeOnHit;
			effect.homing = spec.homing;
			effect.statuses = [...(spec.statuses ?? [])];
			if (spec.explodeOnHit) {
				// Взрыв при пронзании цели…
				effect.onHit = (target) => {
					const explosion = new ExplosionEffect(
						target.x,
						target.y,
						source,
						spec.damage
					);
					explosion.statuses = [...effect.statuses];
					this.add(explosion);
				};
				// …и в конце полёта
				effect.onDeath = () => {
					const explosion = new ExplosionEffect(
						effect.x,
						effect.y,
						source,
						spec.damage
					);
					explosion.statuses = [...effect.statuses];
					this.add(explosion);
				};
			}
			this.attachPayload(effect, source, spec);
			return effect;
		});

		this.specFactories.set('laser', (source, spec, x, y) => {
			const laser = new LaserBeam(
				x,
				y,
				spec.angle,
				source,
				spec.damage
			);
			laser.statuses = [...(spec.statuses ?? [])];
			this.attachPayload(laser, source, spec);
			return laser;
		});

		this.specFactories.set('fire_zone', (source, spec, x, y) => {
			const zone = new FireZone(
				x,
				y,
				spec.angle,
				source,
				spec.damage
			);
			// Огненная зона всегда поджигает — это её идентичность.
			zone.statuses = [
				...(spec.statuses ?? []),
				{ id: 'burn', duration: 180, power: 1 },
			];
			this.attachPayload(zone, source, spec);
			return zone;
		});

		this.specFactories.set('plasma', (source, spec, x, y) => {
			const plasma = new PlasmaBall(
				x,
				y,
				spec.angle,
				source,
				spec.damage
			);
			plasma.pierce = spec.pierce;
			plasma.wave = spec.wave;
			plasma.destruct = spec.destruct;
			plasma.explodeOnHit = spec.explodeOnHit;
			plasma.homing = spec.homing;
			plasma.statuses = [...(spec.statuses ?? [])];
			if (spec.explodeOnHit) {
				plasma.onHit = (target) => {
					const explosion = new ExplosionEffect(
						target.x,
						target.y,
						source,
						spec.damage
					);
					explosion.statuses = [...plasma.statuses];
					this.add(explosion);
				};
				plasma.onDeath = () => {
					const explosion = new ExplosionEffect(
						plasma.x,
						plasma.y,
						source,
						spec.damage
					);
					explosion.statuses = [...plasma.statuses];
					this.add(explosion);
				};
			}
			this.attachPayload(plasma, source, spec);
			return plasma;
		});

		// Мгновенный взрыв в точке источника (импульсный чип)
		this.specFactories.set('explosion', (source, spec, x, y) => {
			const explosion = new ExplosionEffect(
				x,
				y,
				source,
				spec.damage,
				spec.radius ?? 40
			);
			explosion.statuses = [...(spec.statuses ?? [])];
			this.attachPayload(explosion, source, spec);
			return explosion;
		});

		this.specFactories.set('rocket', (source, spec, x, y) => {
			const rocket = new RocketEffect(
				x,
				y,
				spec.angle,
				source,
				spec.damage
			);
			rocket.statuses = [...(spec.statuses ?? [])];
			rocket.onDeath = () => {
				const explosion = new ExplosionEffect(
					rocket.x,
					rocket.y,
					source,
					rocket.damage,
					spec.radius ?? 40
				);
				explosion.statuses = [...rocket.statuses];
				this.add(explosion);
			};
			this.attachPayloadOnDeath(rocket, source, spec);
			return rocket;
		});
	}

	/**
	 * Вешает payload на попадание эффекта: срабатывает один раз на цель
	 * (пронзающий снаряд — на каждой новой цели).
	 * @param effect - Основной эффект
	 * @param source - Источник выстрела
	 * @param spec - Спецификация основного снаряда
	 */
	private attachPayload(
		effect: Effect,
		source: Entity,
		spec: ProjectileSpec
	): void {
		const payload = spec.payload;
		if (
			!payload ||
			payload.length === 0 ||
			spec.payloadTrigger !== 'onHit'
		) {
			return;
		}
		const baseOnHit = effect.onHit;
		const triggered = new Set<Entity>();
		effect.onHit = (target: Entity) => {
			baseOnHit?.(target);
			if (triggered.has(target)) return;
			triggered.add(target);
			this.spawnPayload(source, payload, target.x, target.y);
		};
	}

	/**
	 * Вешает payload на гибель эффекта (ракета детонирует при столкновении
	 * или в конце полёта).
	 * @param effect - Основной эффект
	 * @param source - Источник выстрела
	 * @param spec - Спецификация основного снаряда
	 */
	private attachPayloadOnDeath(
		effect: Effect,
		source: Entity,
		spec: ProjectileSpec
	): void {
		const payload = spec.payload;
		if (
			!payload ||
			payload.length === 0 ||
			spec.payloadTrigger !== 'onHit'
		) {
			return;
		}
		const baseOnDeath = effect.onDeath;
		let fired = false;
		effect.onDeath = () => {
			baseOnDeath?.();
			if (fired) return;
			fired = true;
			this.spawnPayload(source, payload, effect.x, effect.y);
		};
	}

	/**
	 * Материализует payload-снаряды в точке срабатывания триггера.
	 * @param source - Источник выстрела
	 * @param payload - Спецификации payload (глубина 1)
	 * @param x - Мировая X точки срабатывания
	 * @param y - Мировая Y точки срабатывания
	 */
	private spawnPayload(
		source: Entity,
		payload: readonly ProjectileSpec[],
		x: number,
		y: number
	): void {
		for (const payloadSpec of payload) {
			this.materialize(source, payloadSpec, x, y);
		}
	}

	/**
	 * Подписывается на weaponFired и материализует спецификации снарядов.
	 */
	private setupEventListeners(): void {
		this.unsubscribe = eventBus.on('weaponFired', ({ source, specs }) => {
			for (const spec of specs) {
				this.materialize(source, spec);
			}
		});
	}

	/**
	 * Создаёт эффект по спецификации; неизвестный снаряд становится обычной пулей.
	 * @param source - Сущность-источник выстрела
	 * @param spec - Спецификация снаряда
	 * @param x - Точка появления (по умолчанию — позиция источника)
	 * @param y - Точка появления (по умолчанию — позиция источника)
	 */
	private materialize(
		source: Entity,
		spec: ProjectileSpec,
		x = source.x,
		y = source.y
	): void {
		const factory =
			this.specFactories.get(spec.projectileId) ??
			this.specFactories.get('bullet');
		if (!factory) {
			console.warn(`No effect factory for projectile "${spec.projectileId}"`);
			return;
		}
		this.add(factory(source, spec, x, y));
	}

	/**
	 * Добавляет эффект в систему.
	 * @param effect - Эффект для добавления
	 */
	add(effect: Effect): void {
		if (this.effects.length >= EffectSystem.MAX_EFFECTS) {
			this.effects.shift();
		}
		this.effects.push(effect);
		if (effect instanceof ExplosionEffect) {
			this.onExplosion?.(effect.radius, effect.x, effect.y);
		}
	}

	/**
	 * Обновляет все эффекты и удаляет завершившиеся.
	 */
	update(): void {
		const entities = this.entityWorld.all;
		this.spatial.rebuild(
			entities.filter((entity) => !entity.isDead() && entity.targetable)
		);
		for (let i = this.effects.length - 1; i >= 0; i--) {
			this.effects[i].update(entities, this.world, this.spatial);
			if (this.effects[i].isDead()) {
				this.effects[i].onDeath?.();
				this.effects.splice(i, 1);
			}
		}
	}

	/**
	 * Отрисовывает все активные эффекты.
	 * @param ctx - Контекст канваса
	 */
	render(ctx: CanvasRenderingContext2D): void {
		for (const effect of this.effects) {
			effect.render(ctx);
		}
	}

	/**
	 * Возвращает количество активных эффектов (для отладки).
	 */
	get count(): number {
		return this.effects.length;
	}

	/**
	 * Удаляет все эффекты (при уничтожении мира или сбросе уровня).
	 */
	clear(): void {
		this.effects.length = 0;
	}

	/**
	 * Освобождение ресурсов: отписка от событий и удаление всех эффектов.
	 */
	dispose(): void {
		this.unsubscribe?.();
		this.unsubscribe = null;
		this.clear();
	}
}
