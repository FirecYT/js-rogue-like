import Cooldown from '../../components/Cooldown';
import type Entity from '../../entities/Entity';
import type { Chip } from '../Chip';
import type { StatusId } from '../../combat/Status';
import { ticksToSeconds } from '../../combat/Status';
import { num } from './chipText';

/** Статусы, которые перегонка превращает в топливо. */
const SIPHONABLE: StatusId[] = [
	'burn',
	'corrosion',
	'shock',
	'freeze',
	'slow',
	'mark',
];

/**
 * Чип «Перегонка»: снимает с носителя накопленные дебаффы и превращает
 * каждый стак в здоровье и короткий разгон. Чем хуже дела — тем больше топлива.
 * Без статусов чип не делает ничего, но всё равно уходит в перезарядку.
 */
export class SiphonChip implements Chip {
	id = 'siphon';
	name = 'Siphon';
	type = 'chip' as const;
	isActive = true;
	cooldown = new Cooldown(720);
	/** Лечение за каждый снятый стак (настраивается админ-панелью). */
	public healPerStack = 6;
	/** Длительность разгона за каждый стак, тики (настраивается). */
	public hastePerStack = 30;
	/** Предел длительности разгона, тики (настраивается). */
	public maxHaste = 300;

	/**
	 * Снимает дебаффы и обменивает их стаки на лечение и разгон.
	 * @param entity - Носитель
	 */
	use(entity: Entity): void {
		let stacks = 0;
		for (const id of SIPHONABLE) {
			const instance = entity.statuses.get(id);
			if (!instance) continue;
			stacks += instance.stacks;
			entity.removeStatus(id);
		}
		if (stacks === 0) return;

		entity.heal(stacks * this.healPerStack);
		entity.applyStatus(
			{
				id: 'haste',
				duration: Math.min(this.maxHaste, stacks * this.hastePerStack),
				power: 1,
			},
			entity
		);
	}

	statsLines(): string[] {
		return [
			`Лечение: ${num(this.healPerStack)} HP за снятый стак`,
			`Разгон: ${ticksToSeconds(
				this.hastePerStack
			)} за стак, максимум ${ticksToSeconds(this.maxHaste)}`,
			'Снимает горение, заморозку, шок, кислоту, замедление и метку',
		];
	}
}
