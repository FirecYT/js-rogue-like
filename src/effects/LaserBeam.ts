import { Effect } from './Effect';
import Entity from '../entities/Entity';
import type { WorldService } from '../services/WorldService';
import type { SpatialHash } from '../world/SpatialHash';

/**
 * Луч: неподвижный отрезок на duration кадров, наносит урон сущностям в полосе.
 */
export class LaserBeam extends Effect {
	private length = 500;
	private duration = 5;

	/**
	 * @param x - Начало луча X
	 * @param y - Начало луча Y
	 * @param angle - Направление в радианах
	 * @param source - Источник
	 */
	constructor(x: number, y: number, angle: number, source: Entity, damage = 25) {
		super(x, y, angle, source, damage);
	}

	/**
	 * Уменьшает duration; проверяет сущности в полосе (расстояние до линии < 10 и вдоль луча 0..length).
	 * @param entities - Список сущностей
	 * @param _world - Сервис мира (не используется, но требуется интерфейсом)
	 */
	update(
		entities: Entity[],
		_world?: WorldService,
		spatial?: SpatialHash
	): void {
		this.duration--;
		// Луч длинный: берём круг вокруг середины отрезка, а не весь мир.
		const targets = spatial
			? spatial.queryCircle(
					this.x + Math.cos(this.angle) * (this.length / 2),
					this.y + Math.sin(this.angle) * (this.length / 2),
					this.length / 2 + 10
				)
			: entities;
		for (const entity of targets) {
			if (!this.canHit(entity)) continue;
			const dx = entity.x - this.x;
			const dy = entity.y - this.y;
			const distToLine = Math.abs(
				dx * Math.sin(this.angle) - dy * Math.cos(this.angle)
			);
			const distAlong =
				dx * Math.cos(this.angle) + dy * Math.sin(this.angle);
			if (distToLine < 10 && distAlong > 0 && distAlong < this.length) {
				entity.takeDamage(this.damage, this.damageInfo());
				this.applyStatuses(entity);
				this.onHit?.(entity);
			}
		}
	}

	/**
	 * Рисует линию от (x,y) по направлению angle длиной length.
	 * @param ctx - Контекст канваса
	 */
	render(ctx: CanvasRenderingContext2D): void {
		const endX = this.x + Math.cos(this.angle) * this.length;
		const endY = this.y + Math.sin(this.angle) * this.length;
		ctx.strokeStyle = '#0ff';
		ctx.lineWidth = 3;
		ctx.beginPath();
		ctx.moveTo(this.x, this.y);
		ctx.lineTo(endX, endY);
		ctx.stroke();
	}

	isDead(): boolean {
		return this.duration <= 0;
	}
}
