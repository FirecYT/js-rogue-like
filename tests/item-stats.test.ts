import { describe, expect, it } from 'vitest';
import {
	describeItemStats,
	statusGlossary,
} from '../src/items/ItemStats';
import {
	ITEM_DEFINITIONS,
	getItemDefinition,
} from '../src/content/items/definitions';
import { PistolWeapon } from '../src/items/weapons/PistolWeapon';
import { ShotgunWeapon } from '../src/items/weapons/ShotgunWeapon';
import { LaserGunWeapon } from '../src/items/weapons/LaserGunWeapon';
import { HealChip } from '../src/items/chips/HealChip';
import { DamagePlusModifier } from '../src/items/modifiers/catalog';

/**
 * Технические строки предметов: урон, темп, проценты, время и статусы.
 */
describe('Технические данные предметов', () => {
	it('оружие показывает урон, темп и снаряд', () => {
		const info = describeItemStats(new PistolWeapon());
		const text = info.lines.join('\n');

		expect(text).toContain('Урон: 5');
		expect(text).toContain('Темп: 4');
		expect(text).toContain('Снаряд');
		expect(text).toContain('Слоты модификаторов: 4');
	});

	it('дробовик показывает веер, отдачу и намеренный прорыв', () => {
		const text = describeItemStats(new ShotgunWeapon()).lines.join('\n');

		expect(text).toContain('Урон: 4 × 5');
		expect(text).toContain('Отдача: 6 px');
		expect(text).toContain('прорыв сквозь стены');
	});

	it('врождённые статусы попадают в строки и в энциклопедию', () => {
		const info = describeItemStats(new LaserGunWeapon());

		expect(info.lines.join('\n')).toContain('Статусы: Метка');
		expect(info.statuses.map((status) => status.id)).toContain('mark');
		expect(statusGlossary(info.statuses)[0]).toContain('+8%');
	});

	it('модификатор описывает числовой вклад', () => {
		const text = describeItemStats(new DamagePlusModifier()).lines.join('\n');
		expect(text).toContain('Урон снаряда: +3');
	});

	it('чип показывает перезарядку и величину эффекта', () => {
		const text = describeItemStats(new HealChip()).lines.join('\n');
		expect(text).toContain('Перезарядка: 15 с');
		expect(text).toContain('Лечение: 300 HP');
	});

	it('у каждого предмета реестра есть технические строки', () => {
		for (const definition of Object.values(ITEM_DEFINITIONS)) {
			const info = describeItemStats(definition.factory());
			expect(info.lines.length, definition.id).toBeGreaterThan(0);
		}
	});

	it('реестр отдаёт тот же id, что и экземпляр', () => {
		const definition = getItemDefinition('shotgun');
		expect(definition?.factory().id).toBe('shotgun');
	});
});
