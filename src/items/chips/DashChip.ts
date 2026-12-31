import Cooldown from '../../components/Cooldown';
import type Entity from '../../entities/Entity';
import type { Chip } from '../Chip';
import type { PassiveEffect } from '../../passives/types';
import { addTimedEffect, hasTimedEffect } from '../../passives/runtime';
import { ticksToSeconds } from '../../combat/Status';
import { num } from './chipText';

/** Множитель скорости при активном рывке (по умолчанию). */
const DASH_SPEED_MULTIPLIER = 3;

/**
 * Чип «Рывок»: при использовании временно умножает скорость сущности.
 * Множитель — временный эффект в рантайме пассивных эффектов: он не
 * мутирует базу и исчезает по таймеру или вместе с чипом.
 */
export class DashChip implements Chip {
	id = 'dash';
	name = 'Dash';
	type = 'chip' as const;
	isActive = true;
	cooldown = new Cooldown(60);
	/** Множитель скорости рывка (настраивается админ-панелью полигона). */
	public multiplier = DASH_SPEED_MULTIPLIER;
	/** Длительность активной фазы, тики (настраивается админ-панелью). */
	public duration = 30;

	/** Временный эффект активной фазы (читает текущий множитель). */
	get boostEffect(): PassiveEffect {
		return {
			stats: [{ stat: 'speed', mode: 'mul', value: this.multiplier }],
		};
	}

	/**
	 * Запускает рывок: добавляет временный множитель скорости.
	 * @param entity - Сущность
	 */
	use(entity: Entity): void {
		addTimedEffect(entity, this, this.boostEffect, this.duration);
	}

	/**
	 * Идёт ли активная фаза рывка (для последовательного запуска чипов).
	 * @param entity - Носитель
	 */
	isInUse(entity: Entity): boolean {
		return hasTimedEffect(entity, this);
	}

	statsLines(): string[] {
		return [
			`Скорость ×${num(this.multiplier)} на ${ticksToSeconds(this.duration)}`,
		];
	}
}
