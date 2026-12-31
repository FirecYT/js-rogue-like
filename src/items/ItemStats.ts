import type { Item } from './Item';
import { isWeapon, type Weapon } from './Weapon';
import {
	formatModifierPrice,
	isModifier,
	type Modifier,
	type ModifierTag,
} from './modifiers/Modifier';
import { isChip, type Chip } from './Chip';
import { freshCastState } from './CastState';
import { resolveModifierStack } from './modifiers/stack';
import {
	STATUS_DEFINITIONS,
	statusEffectSummary,
	ticksToSeconds,
	type StatusApplication,
	type StatusId,
} from '../combat/Status';
import type { PassiveEffect } from '../passives/types';

/** Технические строки предмета и статусы, которые он накладывает. */
export interface ItemStatInfo {
	/** Готовые строки для тултипа/журнала: урон, темп, проценты, время. */
	lines: string[];
	/** Статусы предмета (для энциклопедии под описанием). */
	statuses: StatusApplication[];
}

/** Число без лишних нулей. */
function num(value: number): string {
	if (Number.isInteger(value)) return `${value}`;
	return `${Math.round(value * 10) / 10}`;
}

/** Проценты из множителя/доли. */
function percent(value: number): string {
	return `${Math.round(value * 100)}%`;
}

/** Угол из радиан в градусы. */
function degrees(radians: number): string {
	return `${Math.round((radians * 180) / Math.PI)}°`;
}

/** Объединяет статусы по id, сохраняя максимальную длительность и стаки. */
function mergeStatuses(applications: StatusApplication[]): StatusApplication[] {
	const merged = new Map<StatusId, StatusApplication>();
	for (const application of applications) {
		const current = merged.get(application.id);
		merged.set(application.id, {
			id: application.id,
			duration: Math.max(current?.duration ?? 0, application.duration),
			power: Math.max(current?.power ?? 1, application.power ?? 1),
			stacks: Math.max(current?.stacks ?? 1, application.stacks ?? 1),
		});
	}
	return [...merged.values()];
}

/** Короткая строка списка статусов. */
function statusSummary(applications: StatusApplication[]): string {
	return mergeStatuses(applications)
		.map((application) => {
			const definition = STATUS_DEFINITIONS[application.id];
			const stacks =
				(application.stacks ?? 1) > 1
					? ` ×${application.stacks}`
					: '';
			return `${definition.name}${stacks} (${ticksToSeconds(
				application.duration || definition.defaultDuration
			)})`;
		})
		.join(', ');
}

/** Строки самоописания пассивных эффектов. */
function effectLines(effects?: PassiveEffect[]): string[] {
	if (!effects) return [];
	return effects.flatMap((effect) => effect.describe?.() ?? []);
}

/** Русские подписи тегов карт (видны только в `ItemStats`). */
const MODIFIER_TAG_LABELS: Record<ModifierTag, string> = {
	damage: 'урон',
	projectile: 'снаряд',
	trajectory: 'траектория',
	copy: 'копии',
	status: 'статус',
	trigger: 'триггер',
	payload: 'payload',
	heat: 'тепло',
	terrain: 'местность',
	homing: 'наведение',
	support: 'поддержка',
};

/** Технические строки оружия с учётом установленных модификаторов. */
function weaponStats(weapon: Weapon): ItemStatInfo {
	const { main, payload } = resolveModifierStack(
		weapon.modifierSlots,
		weapon.baseDamage,
		weapon.innateStatuses
	);
	const baseDamage = weapon.baseDamage * weapon.damageMultiplier;
	const statuses = mergeStatuses([
		...main.statuses,
		...(payload?.statuses ?? []),
	]);

	const lines: string[] = [];
	lines.push(
		`Урон: ${num(baseDamage)}${weapon.shots > 1 ? ` × ${weapon.shots}` : ''}`
	);
	lines.push(
		`Темп: ${num(60 / weapon.fireRate)} выстр./с (интервал ${ticksToSeconds(
			weapon.fireRate
		)})`
	);
	lines.push(`Снаряд: ${weapon.projectileName}`);
	if (weapon.shots > 1) {
		lines.push(`Разброс: ${degrees(weapon.shotSpread)}`);
	}
	lines.push(`Слоты модификаторов: ${weapon.modifierSlotsCount}`);

	if (weapon.heatPerShot > 0) {
		lines.push(
			`Тепло: +${num(weapon.heatPerShot)}/выстрел, перегрев через ${ticksToSeconds(
				weapon.maxHeat / weapon.heatPerShot
			)}; штраф ${ticksToSeconds(weapon.overheatPenalty)}, остывание ${num(
				weapon.coolRate
			)}/тик`
		);
	}
	if (weapon.fuelPerShot > 0) {
		lines.push(
			`Топливо: ${num(weapon.fuelPerShot)}/выстрел; ${num(
				weapon.maxFuel
			)} макс, +${num(weapon.fuelRegen)}/тик`
		);
	}
	if (weapon.spinUpTime > 0) {
		lines.push(
			`Раскрутка: ${ticksToSeconds(
				weapon.spinUpTime
			)} до +${percent(weapon.spinBonus)} темпа`
		);
	}
	if (weapon.chargeTime > 0) {
		lines.push(
			`Заряд: до +${percent(weapon.chargeBonus)} урона за ${ticksToSeconds(
				weapon.chargeTime
			)} без выстрела`
		);
	}
	if (weapon.recoil > 0) {
		lines.push(
			`Отдача: ${num(weapon.recoil)} px; прорыв сквозь стены — намеренный`
		);
	}

	const modifierNames = weapon.modifierSlots
		.filter((modifier): modifier is Modifier => modifier !== null)
		.map((modifier) => modifier.name);
	if (modifierNames.length > 0) {
		lines.push(`Модификаторы: ${modifierNames.join(', ')}`);
	}
	if (statuses.length > 0) {
		lines.push(`Статусы: ${statusSummary(statuses)}`);
	}

	return {
		lines,
		statuses,
	};
}

/** Технические строки карты модификатора: что именно она меняет. */
function modifierStats(modifier: Modifier): ItemStatInfo {
	const before = freshCastState(1);
	const after = freshCastState(1);
	modifier.applyToCast(after);

	const lines: string[] = [];
	if (modifier.id === 'mod_damage_plus') {
		const diff = after.damage - before.damage;
		if (diff !== 0) {
			lines.push(`Урон снаряда: ${diff > 0 ? '+' : ''}${num(diff)}`);
		}
	} else if (modifier.id === 'mod_damage_mult') {
		const ratio = after.damage / before.damage;
		if (ratio !== 1) {
			lines.push(`Урон снаряда: ×${num(ratio)}`);
		}
	} else if ((modifier.price.damagePenalty ?? 0) > 0) {
		lines.push(
			`Урон снаряда: −${percent(modifier.price.damagePenalty ?? 0)}`
		);
	}
	if (after.copies !== before.copies) {
		lines.push(`Снарядов за выстрел: ×${num(after.copies / before.copies)}`);
	}
	if (after.spread !== before.spread) {
		lines.push(`Разброс: +${degrees(after.spread - before.spread)}`);
	}
	if (after.pierce && !before.pierce) lines.push('Пронзает цели насквозь');
	if (after.wave) {
		lines.push(
			`Волна: амплитуда ${num(after.wave.amplitude)} px, частота ${num(
				after.wave.frequency
			)}`
		);
	}
	if (after.explodeOnHit && !before.explodeOnHit) {
		lines.push('Взрыв при попадании и в конце полёта');
	}
	if (after.destruct && !before.destruct) {
		lines.push('Разрушает стены и укрытия на пути');
	}
	if (after.homing && !before.homing) {
		lines.push('Самонаведение на ближайшую цель');
	}
	if (modifier.id === 'mod_detonator') {
		lines.push('Payload при попадании: 50% урона, +50% тепла, глубина 1');
	}
	if (modifier.id === 'mod_valve') {
		lines.push('Обнуляет тепло карт левее');
	}
	if (modifier.id === 'mod_echo') {
		lines.push('Повторяет следующую карту; несколько Эхо складываются; тепло карты — один раз');
	}
	lines.push(...effectLines(modifier.effects));
	if (after.statuses.length > 0) {
		lines.push(`Статусы: ${statusSummary(after.statuses)}`);
	}
	if (lines.length === 0) {
		lines.push('Не меняет снаряд напрямую');
	}
	const price = formatModifierPrice(modifier.price);
	if (price) lines.push(`Цена: ${price}`);
	if (modifier.tags.length > 0) {
		lines.push(
			`Теги: ${modifier.tags
				.map((tag) => MODIFIER_TAG_LABELS[tag])
				.join(', ')}`
		);
	}

	return {
		lines,
		statuses: mergeStatuses(after.statuses),
	};
}

/** Технические строки чипа: перезарядка, длительность, урон, радиус. */
function chipStats(chip: Chip): ItemStatInfo {
	const lines: string[] = [];
	if (chip.cooldown) {
		lines.push(`Перезарядка: ${ticksToSeconds(chip.cooldown.getMaximum())}`);
	}
	if (chip.statsLines) {
		lines.push(...chip.statsLines());
	}
	lines.push(...effectLines(chip.effects));
	if (lines.length === 0) {
		lines.push('Пассивный чип');
	}
	return { lines, statuses: [] };
}

/**
 * Технические данные предмета для окна подбора, журнала и тултипов.
 * @param item - Экземпляр предмета
 * @returns Строки с числами и статусы для энциклопедии
 */
export function describeItemStats(item: Item): ItemStatInfo {
	if (isWeapon(item)) return weaponStats(item);
	if (isModifier(item)) return modifierStats(item);
	if (isChip(item)) return chipStats(item);
	return { lines: [], statuses: [] };
}

/**
 * Расшифровка статусов предмета: механика, длительность, предел стаков.
 * @param statuses - Статусы предмета
 * @returns Строки энциклопедии
 */
export function statusGlossary(statuses: StatusApplication[]): string[] {
	return mergeStatuses(statuses).map((application) => {
		const definition = STATUS_DEFINITIONS[application.id];
		return `${definition.name}: ${statusEffectSummary(
			application.id
		)}; ${ticksToSeconds(
			application.duration || definition.defaultDuration
		)}, до ${definition.maxStacks} стаков.`;
	});
}
