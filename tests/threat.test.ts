import { describe, expect, it } from 'vitest';
import { DeclarativeEntity } from '../src/entities/DeclarativeEntity';
import { getEntityDefinition } from '../src/content/entities/definitions';
import {
	THREAT_RULES,
	applyThreatScale,
	threatLevel,
	threatLevelForTicks,
	threatScale,
} from '../src/content/threat';
import { ThreatService } from '../src/services/ThreatService';
import { ShotgunWeapon } from '../src/items/weapons/ShotgunWeapon';

/** Базовый враг из конвейера (ржавый солдат). */
function makeEnemy(): DeclarativeEntity {
	return new DeclarativeEntity(getEntityDefinition('rust_grunt'), 0, 0);
}

/**
 * Угроза долгого забега: шаг растёт по времени, множители упираются
 * в предел, а применяются только к обычным врагам.
 */
describe('Угроза долгого забега', () => {
	it('шаг растёт каждые 4 минуты и упирается в предел', () => {
		expect(threatLevelForTicks(0)).toBe(0);
		expect(threatLevelForTicks(THREAT_RULES.ticksPerLevel - 1)).toBe(0);
		expect(threatLevelForTicks(THREAT_RULES.ticksPerLevel)).toBe(1);
		expect(threatLevelForTicks(THREAT_RULES.ticksPerLevel * 5 + 10)).toBe(5);
		expect(
			threatLevelForTicks(THREAT_RULES.ticksPerLevel * 100)
		).toBe(THREAT_RULES.maxLevel);

		// Битые данные не должны давать отрицательную или NaN-угрозу.
		expect(threatLevelForTicks(-10)).toBe(0);
		expect(threatLevelForTicks(Number.NaN)).toBe(0);
	});

	it('глубина региона добавляет шаги угрозы', () => {
		expect(threatLevel(0, 0)).toBe(0);
		expect(threatLevel(0, 0.5)).toBe(2);
		expect(threatLevel(0, 1)).toBe(THREAT_RULES.depthLevels);
		// Глубокий регион на позднем забеге упирается в общий предел.
		expect(
			threatLevel(THREAT_RULES.ticksPerLevel * THREAT_RULES.maxLevel, 1)
		).toBe(THREAT_RULES.maxLevel);
		// Битая глубина не ломает кривую.
		expect(threatLevel(0, -3)).toBe(0);
		expect(threatLevel(0, Number.NaN)).toBe(0);

		const deep = threatScale(0, 1);
		expect(deep.level).toBe(4);
		expect(deep.hp).toBeCloseTo(1.4);
	});

	it('множители волны растут от нуля до предела', () => {
		const calm = threatScale(0);
		expect(calm).toEqual({
			level: 0,
			hp: 1,
			damage: 1,
			eliteChance: THREAT_RULES.eliteChanceBase,
			spawnInterval: THREAT_RULES.spawnIntervalBase,
		});

		const maxTicks = THREAT_RULES.ticksPerLevel * THREAT_RULES.maxLevel;
		const hard = threatScale(maxTicks);
		expect(hard.level).toBe(THREAT_RULES.maxLevel);
		expect(hard.hp).toBeCloseTo(2.2);
		expect(hard.damage).toBeCloseTo(1.6);
		expect(hard.eliteChance).toBe(THREAT_RULES.eliteChanceMax);
		expect(hard.spawnInterval).toBe(THREAT_RULES.spawnIntervalMin);

		// Дальше предел не растёт.
		expect(threatScale(maxTicks * 3)).toEqual(hard);
	});

	it('применяет угрозу к обычному врагу: HP и урон', () => {
		const enemy = makeEnemy();
		const weapon = new ShotgunWeapon();
		enemy.inventory.setWeapon(weapon);
		const baseHp = enemy.maxHP;
		const baseDamage = weapon.damageMultiplier;

		const level12 = threatScale(THREAT_RULES.ticksPerLevel * 12);
		expect(applyThreatScale(enemy, level12)).toBe(true);
		expect(enemy.maxHP).toBe(Math.round(baseHp * 2.2));
		expect(enemy.getHP()).toBe(enemy.maxHP);
		expect(weapon.damageMultiplier).toBeCloseTo(baseDamage * 1.6);
	});

	it('не трогает мирных и не масштабирует на нулевом шаге', () => {
		const enemy = makeEnemy();
		const baseHp = enemy.maxHP;
		expect(applyThreatScale(enemy, threatScale(0))).toBe(false);
		expect(enemy.maxHP).toBe(baseHp);

		const settler = new DeclarativeEntity(
			getEntityDefinition('settler'),
			0,
			0
		);
		const settlerHp = settler.maxHP;
		expect(
			applyThreatScale(
				settler,
				threatScale(THREAT_RULES.ticksPerLevel * 12)
			)
		).toBe(false);
		expect(settler.maxHP).toBe(settlerHp);
	});

	it('тишина брокера откатывает шаги угрозы, но не ниже нуля', () => {
		const ticks = THREAT_RULES.ticksPerLevel * 5;
		expect(threatLevel(ticks, 0, 2)).toBe(3);
		expect(threatLevel(ticks, 0, 0)).toBe(5);
		// Глубина и тишина складываются, но уровень не уходит в минус.
		expect(threatLevel(0, 1, 9)).toBe(0);
		// Битая тишина не ломает кривую.
		expect(threatLevel(ticks, 0, Number.NaN)).toBe(5);
		expect(threatLevel(ticks, 0, -4)).toBe(5);

		const relieved = threatScale(ticks, 0, 2);
		expect(relieved.level).toBe(3);
		expect(relieved.hp).toBeCloseTo(1.3);

		const threat = new ThreatService(
			() => ticks,
			() => 1
		);
		expect(threat.getLevel()).toBe(4);
		expect(threat.getScale().damage).toBeCloseTo(1.2);
	});

	it('сервис читает время забега извне и переживает загрузку', () => {
		let ticks = 0;
		const threat = new ThreatService(() => ticks);
		expect(threat.getLevel()).toBe(0);

		ticks = THREAT_RULES.ticksPerLevel * 3;
		expect(threat.getLevel()).toBe(3);
		expect(threat.getScale().hp).toBeCloseTo(1.3);
	});
});
