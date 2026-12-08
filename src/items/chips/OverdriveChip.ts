import Cooldown from '../../components/Cooldown';
import type Entity from '../../entities/Entity';
import type { Chip } from '../Chip';

/**
 * Чип «Разгон»: на короткое время усиливает скорость и урон.
 * Множители применяются и снимаются парно (как у рывка), поэтому
 * одновременные баффы не оставляют перманентных бонусов.
 */
export class OverdriveChip implements Chip {
	id = 'overdrive';
	name = 'Overdrive';
	type = 'chip' as const;
	isActive = true;
	cooldown = new Cooldown(900);
	/** Множитель скорости (настраивается админ-панелью). */
	public speedMultiplier = 1.6;
	/** Множитель урона (настраивается админ-панелью). */
	public damageMultiplier = 1.3;
	/** Длительность активной фазы. */
	public activeCooldown = new Cooldown(300);
	/** Носитель, на которого наложены множители. */
	private boostedEntity: Entity | null = null;

	/**
	 * Включает разгон.
	 * @param entity - Носитель
	 */
	use(entity: Entity): void {
		if (this.boostedEntity) return;
		entity.speedMultiplier *= this.speedMultiplier;
		if (entity.inventory.weapon) {
			entity.inventory.weapon.damageMultiplier *= this.damageMultiplier;
		}
		this.boostedEntity = entity;
		this.activeCooldown.start();
	}

	/**
	 * Снимает множители по окончании фазы.
	 * @param _entity - Носитель
	 */
	onUpdate(_entity: Entity): void {
		if (!this.boostedEntity) return;
		if (!this.activeCooldown.isReady()) {
			this.activeCooldown.update();
			return;
		}
		this.release();
	}

	/** Возвращает множители к исходным значениям. */
	private release(): void {
		const entity = this.boostedEntity;
		if (!entity) return;
		entity.speedMultiplier /= this.speedMultiplier;
		if (entity.inventory.weapon) {
			entity.inventory.weapon.damageMultiplier /= this.damageMultiplier;
		}
		this.boostedEntity = null;
	}

	/** Снятие чипа немедленно прекращает разгон. */
	onUnequip(): void {
		this.release();
	}

	/** Активна ли фаза разгона. */
	isInUse(): boolean {
		return this.boostedEntity !== null;
	}

	/** Временные множители активной фазы (для сейва). */
	getTransientMultipliers(): { speed?: number; damage?: number } {
		return this.boostedEntity
			? { speed: this.speedMultiplier, damage: this.damageMultiplier }
			: {};
	}
}
