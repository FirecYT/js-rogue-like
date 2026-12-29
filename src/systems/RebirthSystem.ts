import type { ISystem } from '../core/interfaces';
import { UpdatePhase } from '../core/interfaces';
import type { EntityWorld } from '../core/EntityWorld';
import type Entity from '../entities/Entity';
import type { ControlSwitchService } from '../services/ControlSwitchService';
import type { Controllable } from '../types/EntityTraits';
import { isControllable } from '../types/EntityTraits';
import { eventBus } from '../events/EventBus';
import type { Unsubscribe } from '../events/EventBus';
import { areHostile } from '../types/Team';

/**
 * Система перерождения: если у умершей сущности есть чип Rebirth,
 * управление передаётся ближайшему живому управляемому ВРАГУ
 * (враждебная команда: рядовые мобы, боссы). Мирные NPC кандидатами
 * не являются; если врагов рядом нет — смерть остаётся смертью.
 * Чисто событийная система: update() пуст, вся логика в подписке на entityKilled.
 */
export class RebirthSystem implements ISystem {
	public readonly phase = UpdatePhase.Combat;
	public enabled = true;

	private unsubscribe: Unsubscribe | null = null;

	/**
	 * @param entityWorld - Контейнер сущностей (поиск кандидатов на перерождение)
	 * @param controlSwitch - Сервис переключения управления
	 */
	constructor(
		private readonly entityWorld: EntityWorld,
		private readonly controlSwitch: ControlSwitchService
	) {
		// entityDied, а не entityKilled: перерождение работает и без атакующего
		this.unsubscribe = eventBus.on('entityDied', ({ entity }) =>
			this.handleDeath(entity)
		);
	}

	update(): void {
		// Логика полностью событийная
	}

	/**
	 * Обрабатывает смерть сущности: при наличии чипа rebirth передаёт управление
	 * ближайшей живой управляемой сущности и расходует чип.
	 * @param victim - Умершая сущность
	 */
	private handleDeath(victim: Entity): void {
		// Перерождение — свойство сознания игрока, а не любого тела с чипом.
		// Иначе смерть босса с таким чипом угоняет управление у игрока.
		if (victim !== this.controlSwitch.getCurrentControlled()) return;

		const chipIdx = victim.inventory.chips.findIndex(
			(c) => c?.id === 'rebirth'
		);
		if (chipIdx === -1) return;

		// Перерождение — лор-хак сознания: новое тело всегда враждебное
		// (мобы и боссы), мирные поселенцы и мусорщики не подходят
		const candidates = this.entityWorld.all.filter(
			(e): e is Entity & Controllable =>
				e !== victim &&
				e !== this.controlSwitch.getCurrentControlled() &&
				!e.isDead() &&
				isControllable(e) &&
				e.controller !== null &&
				areHostile(e.team, victim.team)
		);

		if (candidates.length === 0) return;

		const nearest = candidates.reduce((a, b) =>
			Math.hypot(a.x - victim.x, a.y - victim.y) <
			Math.hypot(b.x - victim.x, b.y - victim.y)
				? a
				: b
		);

		if (isControllable(victim)) {
			nearest.controller = victim.controller;
		}

		victim.inventory.chips[chipIdx] = null;
		// Новое тело начинает жизнь без чужой причины смерти.
		nearest.lastDamage = null;

		if (victim === this.controlSwitch.getCurrentControlled()) {
			this.controlSwitch.switchTo(nearest);
		}
	}

	/**
	 * Освобождает ресурсы: отписывается от шины событий.
	 */
	dispose(): void {
		this.unsubscribe?.();
		this.unsubscribe = null;
	}
}
