import Cooldown from '../../components/Cooldown';
import type Entity from '../../entities/Entity';
import type { Chip } from '../Chip';

/**
 * Чип «Кровавый контур»: перекачивает часть крови в боевой контур.
 * Даёт заметный прирост урона на несколько секунд, но платить приходится
 * собственным HP. Не убивает носителя: при нехватке здоровья оставляет 1 HP.
 */
export class BloodCircuitChip implements Chip {
	id = 'blood_circuit';
	name = 'Blood Circuit';
	type = 'chip' as const;
	isActive = true;
	cooldown = new Cooldown(840);
	/** Доля максимального HP, уходящая в контур (настраивается). */
	public healthCost = 0.15;
	/** Множитель урона оружия (настраивается админ-панелью). */
	public damageMultiplier = 1.45;
	/** Длительность активной фазы, тики (настраивается). */
	public activeCooldown = new Cooldown(360);
	/** Носитель, на которого наложены множители. */
	private boostedEntity: Entity | null = null;

	/**
	 * Платит здоровьем и усиливает оружие.
	 * @param entity - Носитель
	 */
	use(entity: Entity): void {
		if (this.boostedEntity) return;

		const cost = Math.max(1, Math.round(entity.maxHP * this.healthCost));
		entity.setHP(Math.max(1, entity.getHP() - cost));

		if (entity.inventory.weapon) {
			entity.inventory.weapon.damageMultiplier *=
				this.damageMultiplier;
		}
		this.boostedEntity = entity;
		this.activeCooldown.start();
	}

	/**
	 * Снимает множитель по окончании активной фазы.
	 */
	onUpdate(): void {
		if (!this.boostedEntity) return;
		if (!this.activeCooldown.isReady()) {
			this.activeCooldown.update();
			return;
		}
		this.release();
	}

	/** Возвращает множитель урона к исходному. */
	private release(): void {
		const entity = this.boostedEntity;
		if (!entity) return;
		if (entity.inventory.weapon) {
			entity.inventory.weapon.damageMultiplier /=
				this.damageMultiplier;
		}
		this.boostedEntity = null;
	}

	/** Снятие чипа немедленно прекращает усиление. */
	onUnequip(): void {
		this.release();
	}

	/** Активна ли фаза усиления. */
	isInUse(): boolean {
		return this.boostedEntity !== null;
	}

	/** Временный множитель урона активной фазы (для сейва). */
	getTransientMultipliers(): { damage?: number } {
		return this.boostedEntity ? { damage: this.damageMultiplier } : {};
	}
}
