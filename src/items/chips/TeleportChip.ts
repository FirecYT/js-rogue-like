import Cooldown from '../../components/Cooldown';
import Entity from '../../entities/Entity';
import { Chip, type ChipUseContext } from '../Chip';
import { num } from './chipText';

/**
 * Чип «Квантовый прыжок»: переносит владельца к точке прицеливания.
 * Если точка в стене или курсора нет — прыжок к ней не выполняется
 * (никакого случайного телепорта в пустоту).
 */
export class TeleportChip implements Chip {
	id = 'teleport';
	name = 'Quantum Leap';
	type = 'chip' as const;
	isActive = true;
	cooldown = new Cooldown(120);
	/** Дальность прыжка в пикселях (настраивается админ-панелью полигона). */
	public distance = 100;

	/**
	 * Переносит сущность в точку прицеливания (с проверкой проходимости).
	 * @param entity - Сущность
	 * @param context - Прицел и мир
	 */
	use(entity: Entity, context?: ChipUseContext): void {
		const aim = context?.aim;
		if (!aim) return;

		const dx = aim.x - entity.x;
		const dy = aim.y - entity.y;
		const length = Math.hypot(dx, dy);
		if (length < 1) return;

		// Не дальше дальности прыжка: иначе чип превращается в телепорт через карту.
		const ratio = Math.min(1, this.distance / length);
		const targetX = entity.x + dx * ratio;
		const targetY = entity.y + dy * ratio;

		// Пробуем точку прицела, затем отступаем к владельцу, пока не найдём
		// проходимое место: в стену не вселяемся.
		const world = context?.world;
		if (world && !world.isPassable(targetX, targetY)) {
			for (let step = 8; step <= length; step += 8) {
				const back = Math.max(0, 1 - step / length);
				const x = entity.x + dx * ratio * back;
				const y = entity.y + dy * ratio * back;
				if (world.isPassable(x, y)) {
					entity.x = x;
					entity.y = y;
					return;
				}
			}
			return;
		}

		entity.x = targetX;
		entity.y = targetY;
	}

	statsLines(): string[] {
		return [`Дистанция: ${num(this.distance)}`];
	}
}
