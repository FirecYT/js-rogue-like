import type { Modifier, ModifierPrice, ModifierState, ModifierTag } from './Modifier';
import { withModifierPrice } from './Modifier';
import { MAX_CAST_COPIES, type CastState } from '../CastState';
import type { StatusApplication } from '../../combat/Status';
import type { TriggerSpec } from '../../combat/Triggers';

/** Конечное число из сейва или текущее значение (битые данные не ломают карту). */
function savedNumber(value: number | undefined, fallback: number): number {
	return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Число копий с учётом потолка и конечности. */
function clampCopies(value: number): number {
	if (!Number.isFinite(value)) return 1;
	return Math.max(1, Math.min(MAX_CAST_COPIES, Math.floor(value)));
}

/** Карта статуса: добавляет снаряду наложение статуса при попадании. */
class StatusModifier implements Modifier {
	type = 'modifier' as const;

	constructor(
		public id: string,
		public name: string,
		public description: string,
		private readonly status: StatusApplication,
		public tags: ModifierTag[],
		public price: ModifierPrice
	) {}

	applyToCast(state: CastState): void {
		state.statuses.push({ ...this.status });
	}
}

/** Поджиг: снаряд поджигает цель. */
export class BurnModifier extends StatusModifier {
	constructor() {
		const price: ModifierPrice = { heat: 2 };
		super(
			'mod_burn',
			'Поджиг',
			withModifierPrice(
				'Снаряд поджигает цель: Горение 3 с (180 тиков).',
				price
			),
			{ id: 'burn', duration: 180, power: 1 },
			['status'],
			price
		);
	}
}

/** Криозаряд: снаряд замораживает и замедляет цель. */
export class FrostModifier extends StatusModifier {
	constructor() {
		const price: ModifierPrice = { heat: 2 };
		super(
			'mod_frost',
			'Криозаряд',
			withModifierPrice(
				'Снаряд покрывает цель льдом: Заморозка 2 с (120 тиков).',
				price
			),
			{ id: 'freeze', duration: 120, power: 1 },
			['status'],
			price
		);
	}
}

/** Разряд: снаряд бьёт шоком и цепляет соседей. */
export class ShockModifier extends StatusModifier {
	constructor() {
		const price: ModifierPrice = { heat: 3 };
		super(
			'mod_shock',
			'Разряд',
			withModifierPrice(
				'Снаряд бьёт шоком и цепляет соседей: Шок 1.5 с (90 тиков).',
				price
			),
			{ id: 'shock', duration: 90, power: 1 },
			['status'],
			price
		);
	}
}

/** Кислота: снаряд разъедает броню и усиливает последующий урон. */
export class CorrosionModifier extends StatusModifier {
	constructor() {
		const price: ModifierPrice = { heat: 4 };
		super(
			'mod_corrosion',
			'Кислота',
			withModifierPrice(
				'Снаряд разъедает цель: Коррозия 4 с (240 тиков), +12% получаемого урона за стак.',
				price
			),
			{ id: 'corrosion', duration: 240, power: 1 },
			['status'],
			price
		);
	}
}

/** Метка: цель получает больше урона, пока метка держится. */
export class MarkModifier extends StatusModifier {
	constructor() {
		const price: ModifierPrice = { heat: 3 };
		super(
			'mod_mark',
			'Метка',
			withModifierPrice(
				'Снаряд метит цель: Метка 4 с (240 тиков), +8% получаемого урона за стак.',
				price
			),
			{ id: 'mark', duration: 240, power: 1 },
			['status'],
			price
		);
	}
}

/** Замедление: снаряд замедляет цель при попадании. */
export class SlowModifier extends StatusModifier {
	constructor() {
		const price: ModifierPrice = { heat: 2 };
		super(
			'mod_hit_slow',
			'Замедление',
			withModifierPrice(
				'Снаряд налипает на сочленения: Замедление 1.5 с (90 тиков).',
				price
			),
			{ id: 'slow', duration: 90, power: 1 },
			['status'],
			price
		);
	}
}

/** Базовый триггерный модификатор: снаряд не меняет, слушает бой. */
abstract class TriggerModifier implements Modifier {
	type = 'modifier' as const;
	abstract id: string;
	abstract name: string;
	abstract description: string;
	abstract tags: ModifierTag[];
	abstract price: ModifierPrice;
	abstract trigger: TriggerSpec;

	applyToCast(_state: CastState): void {
		// Триггеры не меняют полёт снаряда; их цена идёт в тепло выстрела.
	}
}

/** Каждый третий выстрел — импульс вокруг стрелка. */
export class ThirdShotNovaModifier extends TriggerModifier {
	id = 'mod_third_shot_nova';
	name = 'Третий импульс';
	tags: ModifierTag[] = ['trigger', 'damage'];
	price: ModifierPrice = { heat: 2 };
	description = withModifierPrice(
		'Каждый 3-й выстрел: взрыв 22 урона, радиус 90 px вокруг стрелка.',
		this.price
	);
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
	tags: ModifierTag[] = ['trigger', 'support'];
	price: ModifierPrice = { heat: 3 };
	description = withModifierPrice(
		'Каждое убийство возвращает 8 HP. Вкус победы — металлический.',
		this.price
	);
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
	tags: ModifierTag[] = ['trigger', 'support'];
	price: ModifierPrice = { heat: 1 };
	description = withModifierPrice(
		'Каждое использование чипа лечит на 4 HP.',
		this.price
	);
	trigger: TriggerSpec = {
		kind: 'onChipUse',
		effect: 'heal',
		amount: 4,
	};
}

/** Убийство поджигает всех рядом. */
export class KillExplosionModifier extends TriggerModifier {
	id = 'mod_kill_explosion';
	name = 'Погребальный залп';
	tags: ModifierTag[] = ['trigger', 'damage'];
	price: ModifierPrice = { heat: 3 };
	description = withModifierPrice(
		'Убийство: взрыв 28 урона, радиус 100 px, не чаще раза в 0.33 с (20 тиков).',
		this.price
	);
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
	tags: ModifierTag[] = ['trigger', 'support'];
	price: ModifierPrice = { heat: 2 };
	description = withModifierPrice(
		'Каждое убийство даёт Разгон 3 с (180 тиков).',
		this.price
	);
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
	tags: ModifierTag[] = ['trigger', 'damage'];
	price: ModifierPrice = { heat: 2 };
	description = withModifierPrice(
		'Каждый чип оставляет взрыв 30 урона, радиус 120 px.',
		this.price
	);
	trigger: TriggerSpec = {
		kind: 'onChipUse',
		effect: 'explosion',
		amount: 30,
		radius: 120,
	};
}

/** Каждый пятый выстрел — импульс. */
export class FifthShotNovaModifier extends TriggerModifier {
	id = 'mod_fifth_shot_nova';
	name = 'Пятый удар';
	tags: ModifierTag[] = ['trigger', 'damage'];
	price: ModifierPrice = { heat: 2 };
	description = withModifierPrice(
		'Каждый 5-й выстрел: взрыв 35 урона, радиус 140 px вокруг стрелка.',
		this.price
	);
	trigger: TriggerSpec = {
		kind: 'everyNthShot',
		every: 5,
		effect: 'explosion',
		amount: 35,
		radius: 140,
	};
}

/** Использование чипа разгоняет носителя. */
export class ChipHasteModifier extends TriggerModifier {
	id = 'mod_chip_haste';
	name = 'Разгон контура';
	tags: ModifierTag[] = ['trigger', 'support'];
	price: ModifierPrice = { heat: 1 };
	description = withModifierPrice(
		'Каждый чип даёт Разгон 2.5 с (150 тиков).',
		this.price
	);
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
	tags: ModifierTag[] = ['trigger', 'support'];
	price: ModifierPrice = { heat: 4 };
	description = withModifierPrice(
		'Каждый 3-й выстрел возвращает 10 HP.',
		this.price
	);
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
	tags: ModifierTag[] = ['damage'];
	price: ModifierPrice = { heat: 2 };
	description = withModifierPrice('Снаряд получает +3 к урону.', this.price);
	/** Прибавка урона (настраивается админ-панелью полигона). */
	public bonus = 3;

	applyToCast(state: CastState): void {
		if (Number.isFinite(this.bonus)) state.damage += this.bonus;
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
	tags: ModifierTag[] = ['damage'];
	price: ModifierPrice = { heat: 6 };
	description = withModifierPrice(
		'Урон снаряда умножается на 2.',
		this.price
	);
	/** Множитель урона (настраивается админ-панелью полигона). */
	public factor = 2;

	applyToCast(state: CastState): void {
		if (Number.isFinite(this.factor)) state.damage *= this.factor;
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
	tags: ModifierTag[] = ['damage', 'projectile'];
	price: ModifierPrice = { damagePenalty: 0.1 };
	description = withModifierPrice(
		'Снаряд проходит сквозь цели, поражая всех на линии.',
		this.price
	);

	applyToCast(state: CastState): void {
		state.pierce = true;
		state.damage *= 0.9;
	}
}

/** Синусоидальная траектория снаряда. */
export class SinusoidalModifier implements Modifier {
	id = 'mod_sinusoidal';
	name = 'Синусоида';
	type = 'modifier' as const;
	tags: ModifierTag[] = ['trajectory'];
	price: ModifierPrice = { heat: 1 };
	description = withModifierPrice(
		'Траектория снаряда колеблется: амплитуда 4 px, частота 0.35.',
		this.price
	);
	/** Амплитуда волны, px (настраивается админ-панелью полигона). */
	public amplitude = 4;
	/** Частота волны (настраивается админ-панелью полигона). */
	public frequency = 0.35;

	applyToCast(state: CastState): void {
		if (
			Number.isFinite(this.amplitude) &&
			Number.isFinite(this.frequency)
		) {
			state.wave = {
				amplitude: this.amplitude,
				frequency: this.frequency,
			};
		}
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

/** Описание мультикаста с текущими числом копий и разбросом. */
function multicastDescription(count: number, spread: number): string {
	const price: ModifierPrice = { heat: count * 2, spread };
	return withModifierPrice(
		`Снаряд выпускается веером из ${count} копий, разброс +${spread}.`,
		price
	);
}

/**
 * Мультикаст: снаряд выпускается веером из нескольких копий.
 * Копии от нескольких карт перемножаются, разброс складывается.
 * Цена — 2 тепла за копию и собственный разброс.
 */
export class MulticastModifier implements Modifier {
	id = 'mod_multicast';
	type = 'modifier' as const;
	tags: ModifierTag[] = ['copy', 'projectile'];

	/**
	 * @param count - Количество копий снаряда
	 * @param spread - Разброс копий веером в радианах
	 */
	constructor(
		public count = 3,
		public spread = 0.4,
		public name = `Мультикаст ×${count}`,
		public description = multicastDescription(count, spread)
	) {}

	/** Тепло 2 за копию; разброс — как у карты. */
	get price(): ModifierPrice {
		return { heat: this.count * 2, spread: this.spread };
	}

	applyToCast(state: CastState): void {
		state.copies = clampCopies(state.copies * this.count);
		if (Number.isFinite(this.spread)) {
			state.spread += Math.max(0, this.spread);
		}
	}

	/** @returns Число копий и разброс для сейва */
	snapshotState(): ModifierState {
		return { count: this.count, spread: this.spread };
	}

	/** @param state - Сохранённые число копий и разброс */
	restoreState(state: ModifierState | undefined): void {
		this.count = clampCopies(savedNumber(state?.count, this.count));
		this.spread = Math.max(0, savedNumber(state?.spread, this.spread));
		// Имя собирается из числа копий: иначе карта с босса (×3) после
		// загрузки показывалась бы как базовая ×2.
		this.name = `Мультикаст ×${this.count}`;
		this.description = multicastDescription(this.count, this.spread);
	}
}

/** Взрыв при пронзании цели и в конце полёта снаряда. */
export class ExplosiveEndModifier implements Modifier {
	id = 'mod_explosive_end';
	name = 'Разрывной снаряд';
	type = 'modifier' as const;
	tags: ModifierTag[] = ['projectile', 'damage'];
	price: ModifierPrice = {
		heat: 4,
		note: 'само-сплэш при тотальном FF',
	};
	description = withModifierPrice(
		'Взрыв уроном снаряда (радиус 40 px) при пронзании и в конце полёта.',
		this.price
	);

	applyToCast(state: CastState): void {
		state.explodeOnHit = true;
	}
}

/** Снаряд разрушает непроходимые тайлы (стены, укрытия) на своём пути. */
export class DestructModifier implements Modifier {
	id = 'mod_destruct';
	name = 'Разрушение';
	type = 'modifier' as const;
	tags: ModifierTag[] = ['terrain'];
	price: ModifierPrice = { heat: 4, note: 'шум привлекает врагов' };
	description = withModifierPrice(
		'Снаряд ломает один непроходимый тайл за шаг и летит дальше.',
		this.price
	);

	applyToCast(state: CastState): void {
		state.destruct = true;
	}
}

/** Самонаведение: снаряд доворачивает курс к ближайшей враждебной цели. */
export class HomingModifier implements Modifier {
	id = 'mod_homing';
	name = 'Самонаведение';
	type = 'modifier' as const;
	tags: ModifierTag[] = ['homing', 'trajectory'];
	price: ModifierPrice = { heat: 2, damagePenalty: 0.15 };
	description = withModifierPrice(
		'Снаряд доворачивает курс к ближайшей враждебной цели.',
		this.price
	);

	applyToCast(state: CastState): void {
		state.homing = true;
		state.damage *= 0.85;
	}
}

/** Расщепление: широкий веер из трёх копий снаряда. */
export class SplitModifier implements Modifier {
	id = 'mod_split';
	name = 'Расщепление';
	type = 'modifier' as const;
	tags: ModifierTag[] = ['copy', 'projectile'];
	price: ModifierPrice = { heat: 4, damagePenalty: 0.2, spread: 1.4 };
	description = withModifierPrice(
		'Три копии широким веером (разброс +1.4 рад), урон каждой −20%.',
		this.price
	);
	/** Число копий (настраивается админ-панелью полигона). */
	public count = 3;
	/** Разброс веера, радианы (настраивается админ-панелью полигона). */
	public spread = 1.4;

	applyToCast(state: CastState): void {
		state.copies = clampCopies(state.copies * this.count);
		if (Number.isFinite(this.spread)) {
			state.spread += Math.max(0, this.spread);
		}
		state.damage *= 0.8;
	}

	/** @returns Число копий и разброс для сейва */
	snapshotState(): ModifierState {
		return { count: this.count, spread: this.spread };
	}

	/** @param state - Сохранённые число копий и разброс */
	restoreState(state: ModifierState | undefined): void {
		this.count = clampCopies(savedNumber(state?.count, this.count));
		this.spread = Math.max(0, savedNumber(state?.spread, this.spread));
	}
}

/** Детонатор: разделитель стека, payload при попадании (глубина 1). */
export class DetonatorModifier implements Modifier {
	id = 'mod_detonator';
	name = 'Детонатор';
	type = 'modifier' as const;
	tags: ModifierTag[] = ['payload', 'trigger'];
	price: ModifierPrice = { heat: 2 };
	description = withModifierPrice(
		'Снаряды правее запускаются payload при попадании: 50% урона, +50% тепла, глубина 1.',
		this.price
	);

	applyToCast(_state: CastState): void {
		// Разделение стека выполняет разрешение выстрела (Weapon/stack).
	}
}

/** Вентиль: обнуляет тепло карт левее, своё тепло остаётся. */
export class ValveModifier implements Modifier {
	id = 'mod_valve';
	name = 'Вентиль';
	type = 'modifier' as const;
	tags: ModifierTag[] = ['heat'];
	price: ModifierPrice = { heat: 2 };
	description = withModifierPrice(
		'Обнуляет накопленное тепло карт левее; своё тепло остаётся.',
		this.price
	);

	applyToCast(state: CastState): void {
		state.heat = 0;
	}
}

/** Эхо: повторяет следующую карту; цепочка Эхо складывается. */
export class EchoModifier implements Modifier {
	id = 'mod_echo';
	name = 'Эхо';
	type = 'modifier' as const;
	tags: ModifierTag[] = ['copy'];
	price: ModifierPrice = { heat: 2 };
	description = withModifierPrice(
		'Повторяет следующую карту ещё раз; несколько Эхо подряд складываются, тепло карты платится один раз. Детонатор не копирует.',
		this.price
	);

	applyToCast(_state: CastState): void {
		// Повтор выполняет разрешение стека (Weapon/stack).
	}
}
