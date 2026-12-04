import Cooldown from '../../components/Cooldown';
import type Entity from '../../entities/Entity';
import type { Chip } from '../Chip';

/**
 * Чип «Укрепление»: временно наращивает броню носителя. Бонус снимается
 * по таймеру и при снятии чипа — броня не остаётся навсегда.
 */
export class FortifyChip implements Chip {
	id = 'fortify';
	name = 'Fortify';
	type = 'chip' as const;
	isActive = true;
	cooldown = new Cooldown(900);
	/** Прибавка брони (настраивается админ-панелью). */
	public armorBonus = 8;
	/** Длительность фазы, тики (настраивается админ-панелью). */
	public duration = 300;

	/** Таймер активной фазы. */
	public activeCooldown = new Cooldown(300);
	/** Носитель, которому выдали броню. */
	private target: Entity | null = null;
	/** Сколько брони добавили (для точного снятия). */
	private applied = 0;

	/** Снимает броню по таймеру. */
	onUpdate(): void {
		if (this.target && this.activeCooldown.isReady()) {
			this.target.armor -= this.applied;
			this.target = null;
			this.applied = 0;
		}
		this.activeCooldown.update();
	}

	/**
	 * Выдаёт броню на время фазы.
	 * @param entity - Носитель
	 */
	use(entity: Entity): void {
		if (this.target) {
			this.target.armor -= this.applied;
		}
		this.activeCooldown.setDuration(this.duration);
		this.activeCooldown.start();
		entity.armor += this.armorBonus;
		this.target = entity;
		this.applied = this.armorBonus;
	}

	/** Снятие чипа убирает незавершённый бонус. */
	onUnequip(): void {
		if (this.target) {
			this.target.armor -= this.applied;
			this.target = null;
			this.applied = 0;
		}
	}
}
