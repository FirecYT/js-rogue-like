import Entity from '../entities/Entity';
import type { WorldService } from '../services/WorldService';
import type { Team } from '../types/Team';
import type { SpatialHash } from '../world/SpatialHash';
import type { StatusApplication } from '../combat/Status';
import type { DamageInfo, EffectDamageKind } from '../combat/Damage';
import { eventBus } from '../events/EventBus';
import { areFactionsHostile } from '../content/factions';

/**
 * Базовый класс игрового эффекта (снаряд, луч, зона, взрыв): позиция, угол, источник, урон, update/render/isDead.
 */
export abstract class Effect {
	/**
	 * @param x - Мировая координата X
	 * @param y - Мировая координата Y
	 * @param angle - Угол в радианах
	 * @param source - Сущность-источник
	 * @param damage - Урон при попадании
	 */
	/** Фракция источника: эффект не поражает сущностей своей команды. */
	public readonly team: Team;

	constructor(
		public x: number,
		public y: number,
		public angle: number,
		public source: Entity,
		public damage: number
	) {
		this.team = source.team;
	}

	/**
	 * Проверяет, может ли эффект поразить сущность: живая, поражаемая,
	 * не источник выстрела и враждебной фракции. Игрок и нейтральные
	 * объекты сохраняют старые правила; два врага разных кланов задевают
	 * друг друга только при вражде в матрице фракций.
	 * @param entity - Кандидат на поражение
	 */
	canHit(entity: Entity): boolean {
		if (
			entity === this.source ||
			entity.isDead() ||
			!entity.targetable
		) {
			return false;
		}
		// Игрок и нейтральные объекты (угрозы регионов) бьют по старой
		// схеме команд: свои не задеваются, чужие — да.
		if (this.team === 'player' || entity.team === 'player') {
			return entity.team !== this.team;
		}
		if (this.team === 'neutral' || entity.team === 'neutral') {
			return entity.team !== this.team;
		}
		// Оба — враги: дружественный огонь разрешён только между кланами,
		// которые враждуют по матрице.
		return areFactionsHostile(this.source.faction, entity.faction);
	}

	/**
	 * Обновление эффекта за один кадр (движение, проверка попаданий и т.д.).
	 * @param entities - Список сущностей (read-only) для проверки столкновений
	 * @param world - Сервис мира для проверки коллизий с тайлами
	 * @param spatial - Пространственная сетка: запрос только ближайших целей
	 */
	abstract update(
		entities: readonly Entity[],
		world?: WorldService,
		spatial?: SpatialHash
	): void;

	/**
	 * Отрисовка эффекта на канвасе.
	 * @param ctx - Контекст канваса
	 */
	abstract render(ctx: CanvasRenderingContext2D): void;

	/**
	 * Нужно ли удалить эффект из системы.
	 * @returns true, если эффект завершил жизнь
	 */
	abstract isDead(): boolean;

	/** Вызывается при попадании в цель */
	onHit?(target: Entity): void;
	/** Вызывается при «смерти» эффекта */
	onDeath?(): void;

	/** Статусы, накладываемые на поражённую цель. */
	public statuses: StatusApplication[] = [];

	/** Проходит ли эффект сквозь цели (данные, а не переопределение метода). */
	public pierce = false;

	/** Канал урона эффекта; взрывы и зоны переопределяют его на explosion. */
	public damageKind: EffectDamageKind = 'projectile';

	/** Описание урона для `Entity.takeDamage`: источник и канал эффекта. */
	protected damageInfo(): DamageInfo {
		return { kind: this.damageKind, attacker: this.source };
	}

	/**
	 * Накладывает статусы эффекта на поражённую цель.
	 * @param target - Цель попадания
	 */
	protected applyStatuses(target: Entity): void {
		for (const status of this.statuses) {
			target.applyStatus(status, this.source);
		}
		eventBus.emit('entityHit', {
			source: this.source,
			target,
			damage: this.damage,
		});
	}

	/**
	 * Синусоидальное отклонение траектории: амплитуда (px) и частота (рад/тик).
	 * null — прямолинейное движение. Задаётся модификаторами как данные.
	 */
	public wave: { amplitude: number; frequency: number } | null = null;

	/** Фаза синусоидального отклонения (накапливается при обновлении). */
	protected wavePhase = 0;

	/**
	 * Применяет синусоидальное отклонение к позиции эффекта
	 * (перпендикулярно направлению движения). Вызывается из update() снарядов.
	 */
	protected applyWave(): void {
		if (!this.wave) return;
		const offset = Math.cos(this.wavePhase) * this.wave.amplitude;
		this.x += -Math.sin(this.angle) * offset;
		this.y += Math.cos(this.angle) * offset;
		this.wavePhase += this.wave.frequency;
	}
}
