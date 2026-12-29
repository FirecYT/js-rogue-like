import { Effect } from './Effect';
import type { EffectDamageKind } from '../combat/Damage';
import Entity from '../entities/Entity';
import type { WorldService } from '../services/WorldService';
import type { SpatialHash } from '../world/SpatialHash';

/**
 * Зона огня: круг с периодическим уроном по сущностям внутри радиуса.
 */
export class FireZone extends Effect {
	private radius = 30;
	private duration = 180;
	private damageTick = 0;
	/** Огненная зона бьёт как взрыв. */
	public damageKind: EffectDamageKind = 'explosion';

	/**
	 * Центр зоны смещён от (x, y) на 40 единиц по направлению angle.
	 * @param x - Базовая X
	 * @param y - Базовая Y
	 * @param angle - Направление смещения
	 * @param source - Источник
	 */
	constructor(x: number, y: number, angle: number, source: Entity, damage = 3) {
		const offsetX = Math.cos(angle) * 40;
		const offsetY = Math.sin(angle) * 40;
		super(x + offsetX, y + offsetY, angle, source, damage);
	}

	/**
	 * Каждые 20 кадров наносит урон зоны сущностям в радиусе.
	 * @param entities - Список сущностей
	 * @param _world - Сервис мира (не используется, но требуется интерфейсом)
	 * @param spatial - Пространственная сетка целей
	 */
	update(
		entities: Entity[],
		_world?: WorldService,
		spatial?: SpatialHash
	): void {
		this.duration--;
		this.damageTick++;
		if (this.damageTick % 20 === 0) {
			const targets = spatial
				? spatial.queryCircle(this.x, this.y, this.radius)
				: entities;
			for (const entity of targets) {
				if (!this.canHit(entity)) continue;
				const dx = entity.x - this.x;
				const dy = entity.y - this.y;
				const dist = Math.sqrt(dx * dx + dy * dy);
				if (dist < this.radius) {
					entity.takeDamage(this.damage, this.damageInfo());
					this.applyStatuses(entity);
					this.onHit?.(entity);
				}
			}
		}
	}

	/**
	 * Рисует полупрозрачный оранжевый круг.
	 * @param ctx - Контекст канваса
	 */
	render(ctx: CanvasRenderingContext2D): void {
		const alpha = Math.min(1, this.duration / 60);
		ctx.fillStyle = `rgba(255, 100, 0, ${alpha})`;
		ctx.beginPath();
		ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
		ctx.fill();
	}

	isDead(): boolean {
		return this.duration <= 0;
	}
}
