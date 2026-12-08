import type { Modifier, ModifierState } from './Modifier';
import type { CastState } from '../CastState';
import type { StatusApplication } from '../../combat/Status';
import type { TriggerSpec } from '../../combat/Triggers';

/** Конечное число из сейва или текущее значение (битые данные не ломают карту). */
function savedNumber(value: number | undefined, fallback: number): number {
	return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Карта статуса: добавляет снаряду наложение статуса при попадании. */
class StatusModifier implements Modifier {
	type = 'modifier' as const;

	constructor(
		public id: string,
		public name: string,
		public description: string,
		private readonly status: StatusApplication
	) {}

	applyToCast(state: CastState): void {
		state.statuses.push({ ...this.status });
	}
}

/** Поджиг: снаряд поджигает цель. */
export class BurnModifier extends StatusModifier {
	constructor() {
		super(
			'mod_burn',
			'Поджиг',
			'Снаряд поджигает цель: урон со временем и огонь на земле.',
			{ id: 'burn', duration: 180, power: 1 }
		);
	}
}

/** Криозаряд: снаряд замораживает и замедляет цель. */
export class FrostModifier extends StatusModifier {
	constructor() {
		super(
			'mod_frost',
			'Криозаряд',
			'Снаряд покрывает цель льдом: движение и стрельба замедляются.',
			{ id: 'freeze', duration: 120, power: 1 }
		);
	}
}

/** Разряд: снаряд бьёт шоком и цепляет соседей. */
export class ShockModifier extends StatusModifier {
	constructor() {
		super(
			'mod_shock',
			'Разряд',
			'Снаряд бьёт шоком: разряд перескакивает на соседних врагов.',
			{ id: 'shock', duration: 90, power: 1 }
		);
	}
}

/** Кислота: снаряд разъедает броню и усиливает последующий урон. */
export class CorrosionModifier extends StatusModifier {
	constructor() {
		super(
			'mod_corrosion',
			'Кислота',
			'Снаряд разъедает цель: она получает больше урона от следующих попаданий.',
			{ id: 'corrosion', duration: 240, power: 1 }
		);
	}
}

/** Метка: цель получает больше урона, пока метка держится. */
export class MarkModifier extends StatusModifier {
	constructor() {
		super(
			'mod_mark',
			'Метка',
			'Снаряд метит цель: все последующие попадания бьют больнее.',
			{ id: 'mark', duration: 240, power: 1 }
		);
	}
}

/** Базовый триггерный модификатор: снаряд не меняет, слушает бой. */
abstract class TriggerModifier implements Modifier {
	type = 'modifier' as const;
	abstract id: string;
	abstract name: string;
	abstract description: string;
	abstract trigger: TriggerSpec;

	applyToCast(_state: CastState): void {
		// Триггеры не меняют полёт снаряда
	}
}

/** Каждый третий выстрел — импульс вокруг стрелка. */
export class ThirdShotNovaModifier extends TriggerModifier {
	id = 'mod_third_shot_nova';
	name = 'Третий импульс';
	description =
		'Каждый третий выстрел вызывает импульс вокруг стрелка: осколки не спрашивают, чьи они.';
	trigger: TriggerSpec = {
		kind: 'everyNthShot',
		every: 3,
		effect: 'explosion',
		amount: 22,
		radius: 90,
	};
}

/** Убийство подлечивает носителя. */
export class KillHealModifier extends TriggerModifier {
	id = 'mod_kill_heal';
	name = 'Пир победы';
	description =
		'Каждое убийство возвращает немного здоровья. Вкус победы — металлический.';
	trigger: TriggerSpec = {
		kind: 'onKill',
		effect: 'heal',
		amount: 8,
	};
}

/** Использование чипа лечит. */
export class ChipHealModifier extends TriggerModifier {
	id = 'mod_chip_heal';
	name = 'Аварийный контур';
	description =
		'Каждое использование чипа подлечивает носителя: конденсаторы делятся остатком.';
	trigger: TriggerSpec = {
		kind: 'onChipUse',
		effect: 'heal',
		amount: 4,
	};
}

/** Попадание накладывает шок. */
export class HitShockModifier extends TriggerModifier {
	id = 'mod_hit_shock';
	name = 'Контактный разряд';
	description =
		'Попадание замыкает цель на контур: короткий шок и цепь по соседям.';
	trigger: TriggerSpec = {
		kind: 'onHit',
		effect: 'applyStatus',
		status: { id: 'shock', duration: 60, power: 1 },
	};
}

/** Убийство поджигает всех рядом. */
export class KillExplosionModifier extends TriggerModifier {
	id = 'mod_kill_explosion';
	name = 'Погребальный залп';
	description =
		'Убитый враг детонирует: осколки достают всех, кто стоял слишком близко к своему товарищу.';
	trigger: TriggerSpec = {
		kind: 'onKill',
		effect: 'explosion',
		amount: 28,
		radius: 100,
		cooldown: 20,
	};
}

/** Убийство даёт короткий разгон. */
export class KillHasteModifier extends TriggerModifier {
	id = 'mod_kill_haste';
	name = 'Импульс охоты';
	description =
		'Каждое убийство разгоняет носителя на несколько секунд. Чем быстрее сеешь, тем быстрее бежишь.';
	trigger: TriggerSpec = {
		kind: 'onKill',
		effect: 'selfStatus',
		status: { id: 'haste', duration: 180, power: 1 },
	};
}

/** Использование чипа оставляет импульс. */
export class ChipNovaModifier extends TriggerModifier {
	id = 'mod_chip_nova';
	name = 'Эхо чипа';
	description =
		'Каждый чип оставляет после себя импульс. Инженер, проектировавший это, считал побочный эффект функцией.';
	trigger: TriggerSpec = {
		kind: 'onChipUse',
		effect: 'explosion',
		amount: 30,
		radius: 120,
	};
}

/** Попадание поджигает. */
export class HitBurnModifier extends TriggerModifier {
	id = 'mod_hit_burn';
	name = 'Тлеющий контакт';
	description =
		'Любое попадание оставляет на цели тлеющий след: огонь догоняет убегающих.';
	trigger: TriggerSpec = {
		kind: 'onHit',
		effect: 'applyStatus',
		status: { id: 'burn', duration: 150, power: 1 },
	};
}

/** Попадание разъедает броню. */
export class HitCorrosionModifier extends TriggerModifier {
	id = 'mod_hit_corrosion';
	name = 'Кислотный след';
	description =
		'Попадание покрывает цель кислотой: чем дольше она живёт, тем хуже держится её броня.';
	trigger: TriggerSpec = {
		kind: 'onHit',
		effect: 'applyStatus',
		status: { id: 'corrosion', duration: 200, power: 1 },
	};
}

/** Каждый пятый выстрел — импульс. */
export class FifthShotNovaModifier extends TriggerModifier {
	id = 'mod_fifth_shot_nova';
	name = 'Пятый удар';
	description =
		'Каждый пятый выстрел срывается в импульс вокруг стрелка. Считайте сами — или не считайте.';
	trigger: TriggerSpec = {
		kind: 'everyNthShot',
		every: 5,
		effect: 'explosion',
		amount: 35,
		radius: 140,
	};
}

/** Попадание замедляет цель. */
export class HitSlowModifier extends TriggerModifier {
	id = 'mod_hit_slow';
	name = 'Тяжёлый контакт';
	description =
		'Попадание налипает на сочленения: цель двигается и стреляет медленнее. Чем чаще бьёшь, тем тяжелее ей даётся каждый шаг.';
	trigger: TriggerSpec = {
		kind: 'onHit',
		effect: 'applyStatus',
		status: { id: 'slow', duration: 90, power: 1 },
	};
}

/** Использование чипа разгоняет носителя. */
export class ChipHasteModifier extends TriggerModifier {
	id = 'mod_chip_haste';
	name = 'Разгон контура';
	description =
		'Каждый чип на несколько секунд разгоняет носителя. Конденсаторы не одобряют, но кто их спрашивает.';
	trigger: TriggerSpec = {
		kind: 'onChipUse',
		effect: 'selfStatus',
		status: { id: 'haste', duration: 150, power: 1 },
	};
}

/** Каждый третий выстрел подлечивает носителя. */
export class ThirdShotHealModifier extends TriggerModifier {
	id = 'mod_third_shot_heal';
	name = 'Ровный ритм';
	description =
		'Каждый третий выстрел возвращает немного здоровья. Стрельба в ритм — почти медитация, только громче.';
	trigger: TriggerSpec = {
		kind: 'everyNthShot',
		every: 3,
		effect: 'heal',
		amount: 10,
	};
}

/**
 * Каталог карт модификаторов. Каждая карта изменяет поведение собственного
 * снаряда оружия; сам снаряд заменить нельзя.
 */

/** Плоская прибавка к урону снаряда. */
export class DamagePlusModifier implements Modifier {
	id = 'mod_damage_plus';
	name = 'Урон +3';
	type = 'modifier' as const;
	description = 'Снаряд оружия получает +3 к урону.';
	/** Прибавка урона (настраивается админ-панелью полигона). */
	public bonus = 3;

	applyToCast(state: CastState): void {
		state.damageAdd += this.bonus;
	}

	/** @returns Прибавка урона для сейва */
	snapshotState(): ModifierState {
		return { bonus: this.bonus };
	}

	/** @param state - Сохранённая прибавка урона */
	restoreState(state: ModifierState | undefined): void {
		this.bonus = savedNumber(state?.bonus, this.bonus);
	}
}

/** Множитель урона снаряда. */
export class DamageMultModifier implements Modifier {
	id = 'mod_damage_mult';
	name = 'Урон ×2';
	type = 'modifier' as const;
	description = 'Урон снаряда оружия удваивается.';
	/** Множитель урона (настраивается админ-панелью полигона). */
	public factor = 2;

	applyToCast(state: CastState): void {
		state.damageMult *= this.factor;
	}

	/** @returns Множитель урона для сейва */
	snapshotState(): ModifierState {
		return { factor: this.factor };
	}

	/** @param state - Сохранённый множитель урона */
	restoreState(state: ModifierState | undefined): void {
		this.factor = savedNumber(state?.factor, this.factor);
	}
}

/** Пронзание: снаряд не застревает в первой цели. */
export class PierceModifier implements Modifier {
	id = 'mod_pierce';
	name = 'Пронзание';
	type = 'modifier' as const;
	description = 'Снаряд проходит сквозь цели, поражая всех на линии.';

	applyToCast(state: CastState): void {
		state.pierce = true;
	}
}

/** Синусоидальная траектория снаряда. */
export class SinusoidalModifier implements Modifier {
	id = 'mod_sinusoidal';
	name = 'Синусоида';
	type = 'modifier' as const;
	description = 'Траектория снаряда колеблется перпендикулярно курсу.';
	/** Амплитуда волны, px (настраивается админ-панелью полигона). */
	public amplitude = 24;
	/** Частота волны (настраивается админ-панелью полигона). */
	public frequency = 0.15;

	applyToCast(state: CastState): void {
		state.wave = { amplitude: this.amplitude, frequency: this.frequency };
	}

	/** @returns Параметры волны для сейва */
	snapshotState(): ModifierState {
		return { amplitude: this.amplitude, frequency: this.frequency };
	}

	/** @param state - Сохранённые амплитуда и частота */
	restoreState(state: ModifierState | undefined): void {
		this.amplitude = savedNumber(state?.amplitude, this.amplitude);
		this.frequency = savedNumber(state?.frequency, this.frequency);
	}
}

/**
 * Мультикаст: снаряд выпускается веером из нескольких копий.
 * Копии от нескольких карт перемножаются, разброс складывается.
 */
export class MulticastModifier implements Modifier {
	id = 'mod_multicast';
	type = 'modifier' as const;

	/**
	 * @param count - Количество копий снаряда
	 * @param spread - Разброс копий веером в радианах
	 */
	constructor(
		public count = 3,
		public spread = 0.4,
		public name = `Мультикаст ×${count}`,
		public description = `Снаряд выпускается веером из ${count} копий.`
	) {}

	applyToCast(state: CastState): void {
		state.copies *= this.count;
		state.spread += this.spread;
	}

	/** @returns Число копий и разброс для сейва */
	snapshotState(): ModifierState {
		return { count: this.count, spread: this.spread };
	}

	/** @param state - Сохранённые число копий и разброс */
	restoreState(state: ModifierState | undefined): void {
		this.count = Math.max(1, Math.round(savedNumber(state?.count, this.count)));
		this.spread = Math.max(0, savedNumber(state?.spread, this.spread));
		// Имя собирается из числа копий: иначе карта с босса (×3) после
		// загрузки показывалась бы как базовая ×2.
		this.name = `Мультикаст ×${this.count}`;
		this.description = `Снаряд выпускается веером из ${this.count} копий.`;
	}
}

/** Взрыв при пронзании цели и в конце полёта снаряда. */
export class ExplosiveEndModifier implements Modifier {
	id = 'mod_explosive_end';
	name = 'Разрывной снаряд';
	type = 'modifier' as const;
	description = 'Снаряд взрывается при пронзании цели и в конце полёта.';

	applyToCast(state: CastState): void {
		state.explodeOnHit = true;
	}
}

/** Снаряд разрушает непроходимые тайлы (стены, укрытия) на своём пути. */
export class DestructModifier implements Modifier {
	id = 'mod_destruct';
	name = 'Разрушение';
	type = 'modifier' as const;
	description = 'Снаряд разрушает стены и укрытия на своём пути.';

	applyToCast(state: CastState): void {
		state.destruct = true;
	}
}

/** Самонаведение: снаряд доворачивает курс к ближайшей враждебной цели. */
export class HomingModifier implements Modifier {
	id = 'mod_homing';
	name = 'Самонаведение';
	type = 'modifier' as const;
	description = 'Снаряд доворачивает курс к ближайшей враждебной цели.';

	applyToCast(state: CastState): void {
		state.homing = true;
	}
}

/** Расщепление: широкий веер из трёх копий снаряда. */
export class SplitModifier implements Modifier {
	id = 'mod_split';
	name = 'Расщепление';
	type = 'modifier' as const;
	description = 'Снаряд расщепляется на три копии в широком веере.';
	/** Число копий (настраивается админ-панелью полигона). */
	public count = 3;
	/** Разброс веера, радианы (настраивается админ-панелью полигона). */
	public spread = 1.4;

	applyToCast(state: CastState): void {
		state.copies *= this.count;
		state.spread += this.spread;
	}

	/** @returns Число копий и разброс для сейва */
	snapshotState(): ModifierState {
		return { count: this.count, spread: this.spread };
	}

	/** @param state - Сохранённые число копий и разброс */
	restoreState(state: ModifierState | undefined): void {
		this.count = Math.max(1, Math.round(savedNumber(state?.count, this.count)));
		this.spread = Math.max(0, savedNumber(state?.spread, this.spread));
	}
}
