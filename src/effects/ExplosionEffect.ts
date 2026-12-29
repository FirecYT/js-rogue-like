import { Effect } from './Effect';
import type { EffectDamageKind } from '../combat/Damage';
import Entity from '../entities/Entity';
import type { WorldService } from '../services/WorldService';
import type { SpatialHash } from '../world/SpatialHash';

/**
 * Взрыв: в середине длительности наносит урон всем сущностям в радиусе, визуально сжимается.
 */
export class ExplosionEffect extends Effect {
	public readonly radius: number;
	private duration = 12;
	/** Взрыв по умолчанию бьёт как explosion; система угроз ставит hazard. */
	public damageKind: EffectDamageKind = 'explosion';

	/**
	 * @param x - Центр взрыва X
	 * @param y - Центр взрыва Y
	 * @param source - Источник
	 * @param damage - Урон взрыва (по умолчанию 15)
	 * @param radius - Радиус поражения (по умолчанию 40)
	 */
	constructor(x: number, y: number, source: Entity, damage = 15, radius = 40) {
		super(x, y, 0, source, damage);
		this.radius = radius;
	}

	/**
	 * На 6-м кадре до конца наносит урон сущностям в радиусе.
	 * @param entities - Список сущностей
	 * @param _world - Сервис мира (не используется, но требуется интерфейсом)
	 */
	update(
		entities: Entity[],
		_world?: WorldService,
		spatial?: SpatialHash
	): void {
		this.duration--;
		if (this.duration === 6) {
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
					// Любой взрыв контузит: короткое оглушение поверх
					// статусов источника. Это делает ракеты и гранаты
					// инструментом контроля, а не только уроном.
					entity.applyStatus(
						{ id: 'stun', duration: 20, power: 1 },
						this.source
					);
					this.onHit?.(entity);
				}
			}
		}
	}

	/**
	 * Рисует оранжевый круг с уменьшающимся радиусом и затуханием.
	 * @param ctx - Контекст канваса
	 */
	render(ctx: CanvasRenderingContext2D): void {
		const alpha = this.duration / 12;
		ctx.fillStyle = `rgba(255, 100, 0, ${alpha})`;
		ctx.beginPath();
		ctx.arc(this.x, this.y, this.radius * (1 - alpha), 0, Math.PI * 2);
		ctx.fill();
	}

	isDead(): boolean {
		return this.duration <= 0;
	}
}
