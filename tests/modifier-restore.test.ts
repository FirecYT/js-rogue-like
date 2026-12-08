import { describe, expect, it } from 'vitest';
import { restoreModifier } from '../src/items/modifiers/restore';
import { MulticastModifier } from '../src/items/modifiers/catalog';
import { BossCannonWeapon } from '../src/items/weapons/BossCannonWeapon';
import { PistolWeapon } from '../src/items/weapons/PistolWeapon';

/**
 * Восстановление карт из сейва: состояние важнее заводских значений,
 * но старый сейв без состояния не должен ломать встроенные карты оружия.
 */
describe('restoreModifier', () => {
	it('восстанавливает число копий мультикаста из состояния', () => {
		const restored = restoreModifier({
			id: 'mod_multicast',
			state: { count: 3, spread: 0.5 },
		});
		expect(restored).toBeInstanceOf(MulticastModifier);
		if (!(restored instanceof MulticastModifier)) return;
		expect(restored.count).toBe(3);
		expect(restored.name).toBe('Мультикаст ×3');
	});

	it('оставляет встроенный мультикаст ×3, если в старом сейве нет состояния', () => {
		const cannon = new BossCannonWeapon();
		const builtIn = cannon.modifierSlots[1];
		expect(builtIn).toBeInstanceOf(MulticastModifier);

		const restored = restoreModifier({ id: 'mod_multicast' }, builtIn);
		expect(restored).toBe(builtIn);
		if (!(restored instanceof MulticastModifier)) return;
		expect(restored.count).toBe(3);
	});

	it('заменяет встроенную карту, если в сейве есть другое состояние', () => {
		const cannon = new BossCannonWeapon();
		const restored = restoreModifier(
			{ id: 'mod_multicast', state: { count: 2 } },
			cannon.modifierSlots[1]
		);
		expect(restored).not.toBe(cannon.modifierSlots[1]);
		if (!(restored instanceof MulticastModifier)) return;
		expect(restored.count).toBe(2);
	});

	it('создаёт карту из фабрики, если слот пуст', () => {
		const pistol = new PistolWeapon();
		const restored = restoreModifier(
			{ id: 'mod_damage_plus' },
			pistol.modifierSlots[0]
		);
		expect(restored?.id).toBe('mod_damage_plus');
	});
});
