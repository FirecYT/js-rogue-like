import type { DeclarativeEntity } from '../entities/DeclarativeEntity';

/**
 * Кривая опасности долгого забега. Мир не становится «сложнее по уровням
 * игрока»: он просто устаёт. Чем дольше ты торчишь в пустоте, тем плотнее
 * спавн, крепче тела и злее руки у тех, кто на тебя выходит.
 *
 * Все числа — в одном месте, чтобы HUD, спавнер, тесты и документация
 * говорили одно и то же.
 */
export const THREAT_RULES = {
	/** Один шаг угрозы — 4 минуты забега (60 FPS). */
	ticksPerLevel: 4 * 60 * 60,
	/** Предел шагов: после 48 минут мир больше не звереет. */
	maxLevel: 12,
	/** Сколько шагов добавляет самый глубокий регион (danger = 1). */
	depthLevels: 4,
	/** +10% максимального HP врага за шаг (до ×2.2). */
	hpPerLevel: 0.1,
	/** +5% урона оружия врага за шаг (до ×1.6). */
	damagePerLevel: 0.05,
	/** Базовый шанс элиты и прибавка за шаг. */
	eliteChanceBase: 0.12,
	eliteChancePerLevel: 0.02,
	eliteChanceMax: 0.34,
	/** Базовый интервал волны (3 с) и ускорение с угрозой. */
	spawnIntervalBase: 180,
	spawnIntervalPerLevel: 6,
	spawnIntervalMin: 108,
} as const;

/** Готовые множители для одной волны. */
export interface ThreatScale {
	/** Номер шага угрозы (0 — начало забега). */
	level: number;
	/** Множитель максимального HP обычных врагов. */
	hp: number;
	/** Множитель урона оружия обычных врагов. */
	damage: number;
	/** Шанс, что враг родится элитой (0..1). */
	eliteChance: number;
	/** Интервал между волнами в тиках. */
	spawnInterval: number;
}

/**
 * Шаг угрозы по длительности забега.
 * @param ticks - Длительность забега в тиках (60 Гц)
 * @returns 0..THREAT_RULES.maxLevel
 */
export function threatLevelForTicks(ticks: number): number {
	if (!Number.isFinite(ticks) || ticks <= 0) return 0;
	return Math.min(
		THREAT_RULES.maxLevel,
		Math.floor(ticks / THREAT_RULES.ticksPerLevel)
	);
}

/**
 * Собирает множители волны по шагу угрозы.
 * @param ticks - Длительность забега в тиках
 * @param depth - Глубина региона (0 — безопасная пустота, 1 — самый злой)
 * @returns Готовый набор множителей
 */
export function threatScale(
	ticks: number,
	depth = 0,
	relief = 0
): ThreatScale {
	const level = threatLevel(ticks, depth, relief);
	return {
		level,
		hp: 1 + THREAT_RULES.hpPerLevel * level,
		damage: 1 + THREAT_RULES.damagePerLevel * level,
		eliteChance: Math.min(
			THREAT_RULES.eliteChanceMax,
			THREAT_RULES.eliteChanceBase +
				THREAT_RULES.eliteChancePerLevel * level
		),
		spawnInterval: Math.max(
			THREAT_RULES.spawnIntervalMin,
			THREAT_RULES.spawnIntervalBase -
				THREAT_RULES.spawnIntervalPerLevel * level
		),
	};
}

/**
 * Итоговый шаг угрозы: время забега плюс глубина региона, минус «тишина»
 * брокера. Глубокие регионы опасны сразу, не дожидаясь, пока игрок
 * состарится, а данные позволяют откатить часть давления.
 * @param ticks - Длительность забега в тиках
 * @param depth - Глубина региона (0..1)
 * @param relief - Сколько шагов угрозы уже отменено покупками тишины
 * @returns 0..THREAT_RULES.maxLevel
 */
export function threatLevel(ticks: number, depth = 0, relief = 0): number {
	const safeDepth = Number.isFinite(depth) ? Math.max(0, Math.min(1, depth)) : 0;
	const safeRelief = Number.isFinite(relief)
		? Math.max(0, Math.floor(relief))
		: 0;
	const depthBonus = Math.round(safeDepth * THREAT_RULES.depthLevels);
	return Math.min(
		THREAT_RULES.maxLevel,
		Math.max(0, threatLevelForTicks(ticks) + depthBonus - safeRelief)
	);
}

/**
 * Применяет угрозу к только что созданному врагу.
 * @param entity - Обычный враг из конвейера
 * @param scale - Множители текущей волны
 * @returns true, если характеристики изменены
 */
export function applyThreatScale(
	entity: DeclarativeEntity,
	scale: ThreatScale
): boolean {
	if (scale.level <= 0) return false;
	if (entity.definition.ai?.kind !== 'enemy') return false;

	const hp = Math.max(1, Math.round(entity.maxHP * scale.hp));
	entity.maxHP = hp;
	entity.setHP(hp);
	if (entity.inventory.weapon) {
		entity.inventory.weapon.damageMultiplier *= scale.damage;
	}
	return true;
}
