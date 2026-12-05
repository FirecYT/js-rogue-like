import type Entity from '../entities/Entity';
import type { PlayerController } from '../controllers/PlayerController';
import type { IController } from '../controllers/Controller';
import type { Controllable } from '../types/EntityTraits';
import type { Team } from '../types/Team';

/**
 * Сервис переключения управления: хранит текущую управляемую сущность
 * и передаёт контроллер игрока другой сущности (например, после перерождения).
 */
export class ControlSwitchService {
	private currentControlled: Entity & Controllable;
	/**
	 * Исходные команды тел, в которые вселялись. Нужны, чтобы при выходе
	 * из тела вернуть его прежней фракции, а не оставлять навсегда «игроком».
	 */
	private readonly originalTeams = new WeakMap<Entity, Team>();

	/**
	 * @param player - Начальная управляемая сущность (игрок)
	 * @param playerController - Контроллер игрока (при переключании передаётся новой сущности)
	 */
	constructor(
		player: Entity & Controllable,
		private readonly playerController: PlayerController,
		private readonly controllerFor?: (
			entity: Entity & Controllable
		) => IController
	) {
		this.currentControlled = player;
	}

	/**
	 * Возвращает текущую управляемую сущность.
	 */
	getCurrentControlled(): Entity {
		return this.currentControlled;
	}

	/**
	 * Переключает управление на другую сущность: у текущей забирает контроллер,
	 * новой ставит контроллер игрока.
	 * @param entity - Новая сущность под управлением
	 */
	switchTo(entity: Entity & Controllable): void {
		if (entity === this.currentControlled || entity.isDead()) return;

		// Покинутое тело возвращается своей фракции: иначе вселённый враг
		// навсегда остаётся «игроком» и перестаёт быть целью для своих.
		const previous = this.currentControlled;
		const previousTeam = this.originalTeams.get(previous);
		if (previousTeam !== undefined) {
			previous.team = previousTeam;
			this.originalTeams.delete(previous);
		}

		// Новое тело становится игроком: эффекты и ИИ считают его своим,
		// а прежние союзники — врагами. Исходную команду запоминаем.
		if (entity.team !== 'player') {
			this.originalTeams.set(entity, entity.team);
		}
		entity.team = 'player';
		// Снимаем боевые флаги прежнего хозяина: иначе вселение в босса
		// в закрытой фазе оставляет игрока навсегда неуязвимым.
		entity.invulnerable = false;

		previous.controller = null;
		this.currentControlled = entity;
		this.currentControlled.controller = this.controllerFor
			? this.controllerFor(entity)
			: this.playerController;
	}
}
