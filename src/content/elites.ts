import type { DeclarativeEntity } from '../entities/DeclarativeEntity';
import type { EntityDefinition } from './entities/definitions';

/** Идентификатор элитного аффикса. */
export type EliteAffixId = 'armored' | 'ferocious' | 'swift' | 'ancient';

/** Шанс, что обычный враг родится элитой (0..1). */
export const ELITE_CHANCE = 0.12;

/**
 * Элитный аффикс: короткое имя, цвет тела и множители характеристик.
 * Аффиксы не водятся на боссах, турелях и мирных NPC.
 */
export interface EliteAffixDefinition {
	id: EliteAffixId;
	name: string;
	/** Цвет перекраски тела (визуальный маркер элиты). */
	color: string;
	maxHpMultiplier: number;
	speedMultiplier: number;
	damageMultiplier: number;
	armorBonus: number;
}

/** Реестр элитных аффиксов. */
export const ELITE_AFFIXES: readonly EliteAffixDefinition[] = [
	{
		id: 'armored',
		name: 'Бронированный',
		color: '#93c5fd',
		maxHpMultiplier: 1.8,
		speedMultiplier: 0.9,
		damageMultiplier: 1.1,
		armorBonus: 3,
	},
	{
		id: 'ferocious',
		name: 'Свирепый',
		color: '#fb7185',
		maxHpMultiplier: 1.4,
		speedMultiplier: 1.05,
		damageMultiplier: 1.4,
		armorBonus: 0,
	},
	{
		id: 'swift',
		name: 'Стремительный',
		color: '#fbbf24',
		maxHpMultiplier: 1.2,
		speedMultiplier: 1.35,
		damageMultiplier: 1.1,
		armorBonus: 0,
	},
	{
		id: 'ancient',
		name: 'Древний',
		color: '#c084fc',
		maxHpMultiplier: 2.2,
		speedMultiplier: 0.95,
		damageMultiplier: 1.25,
		armorBonus: 6,
	},
];

/** Может ли определение получить элитный аффикс. */
export function canBeElite(definition: EntityDefinition): boolean {
	return (
		definition.ai?.kind === 'enemy' &&
		!definition.boss &&
		definition.team !== 'neutral'
	);
}

/**
 * Делает сущность элитой: усиливает характеристики и перекрашивает тело.
 * @param entity - Обычный враг из конвейера
 * @param rng - Источник случайности (для тестов)
 * @returns Применённый аффикс или null, если сущность не может быть элитой
 */
export function applyRandomEliteAffix(
	entity: DeclarativeEntity,
	rng: () => number = Math.random
): EliteAffixDefinition | null {
	if (!canBeElite(entity.definition)) return null;
	const affix =
		ELITE_AFFIXES[Math.floor(rng() * ELITE_AFFIXES.length)] ??
		ELITE_AFFIXES[0];

	entity.maxHP = Math.max(1, Math.round(entity.maxHP * affix.maxHpMultiplier));
	entity.setHP(entity.maxHP);
	entity.speedMultiplier *= affix.speedMultiplier;
	entity.armor += affix.armorBonus;
	if (entity.inventory.weapon) {
		entity.inventory.weapon.damageMultiplier *= affix.damageMultiplier;
	}
	entity.colorOverride = affix.color;
	entity.eliteAffix = affix.id;
	return affix;
}
