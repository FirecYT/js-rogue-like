import { describe, expect, it } from 'vitest';
import { DeclarativeEntity } from '../src/entities/DeclarativeEntity';
import { getEntityDefinition } from '../src/content/entities/definitions';
import {
	applyRandomEliteAffix,
	canBeElite,
	ELITE_AFFIXES,
} from '../src/content/elites';
import { ShotgunWeapon } from '../src/items/weapons/ShotgunWeapon';

/**
 * Элитные аффиксы: редкие усиленные враги с визуальным маркером.
 */
describe('Элитные аффиксы', () => {
	it('обычный враг может быть элитой, босс и NPC — нет', () => {
		expect(canBeElite(getEntityDefinition('rust_grunt'))).toBe(true);
		expect(canBeElite(getEntityDefinition('bunker_warden'))).toBe(false);
		expect(canBeElite(getEntityDefinition('settler'))).toBe(false);
	});

	it('аффикс усиливает врага и перекрашивает тело', () => {
		const entity = new DeclarativeEntity(
			getEntityDefinition('rust_grunt'),
			0,
			0
		);
		const weapon = new ShotgunWeapon();
		entity.inventory.setWeapon(weapon);
		const maxHp = entity.maxHP;
		const speed = entity.speedMultiplier;
		const damage = weapon.damageMultiplier;

		const affix = applyRandomEliteAffix(entity, () => 0);

		expect(affix).toBe(ELITE_AFFIXES[0]);
		expect(entity.maxHP).toBe(
			Math.round(maxHp * affix!.maxHpMultiplier)
		);
		expect(entity.speedMultiplier).toBeCloseTo(
			speed * affix!.speedMultiplier,
			5
		);
		expect(entity.armor).toBe(affix!.armorBonus);
		expect(weapon.damageMultiplier).toBeCloseTo(
			damage * affix!.damageMultiplier,
			5
		);
		expect(entity.colorOverride).toBe(affix!.color);
		expect(entity.eliteAffix).toBe(affix!.id);
	});

	it('элитный аффикс не применяется к боссу', () => {
		const boss = new DeclarativeEntity(
			getEntityDefinition('bunker_warden'),
			0,
			0
		);

		expect(applyRandomEliteAffix(boss, () => 0)).toBeNull();
		expect(boss.eliteAffix).toBeNull();
	});
});
