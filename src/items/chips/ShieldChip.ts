import Cooldown from '../../components/Cooldown';
import type Entity from '../../entities/Entity';
import type { Chip } from '../Chip';
import type { PassiveEffect } from '../../passives/types';
import { addTimedEffect, hasTimedEffect } from '../../passives/runtime';
import { cancelDamage } from '../../passives/actions';
import { ticksToSeconds } from '../../combat/Status';

/**
 * Чип «Щит»: на короткую фазу носитель не получает урон. Отмена урона —
 * временный beforeDamage-хук в рантайме; база и флаг неуязвимости не трогаются.
 */
export class ShieldChip implements Chip {
	id = 'shield';
	name = 'Shield';
	type = 'chip' as const;
	isActive = true;
	cooldown = new Cooldown(1200);
	/** Длительность активной фазы, тики (настраивается админ-панелью). */
	public duration = 240;

	/** Временный эффект щита: отменяет входящий урон. */
	get boostEffect(): PassiveEffect {
		return {
			hooks: [{ event: 'beforeDamage', action: cancelDamage() }],
		};
	}

	/**
	 * Включает щит на время фазы.
	 * @param entity - Носитель чипа
	 */
	use(entity: Entity): void {
		addTimedEffect(entity, this, this.boostEffect, this.duration);
	}

	/** Активна ли фаза щита. */
	isInUse(entity: Entity): boolean {
		return hasTimedEffect(entity, this);
	}

	statsLines(): string[] {
		return [`Неуязвимость: ${ticksToSeconds(this.duration)}`];
	}
}
