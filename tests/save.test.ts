import { beforeEach, describe, expect, it } from 'vitest';
import { loadSave, saveSave, type SaveData } from '../src/services/SaveService';
import { emptyWorldState } from '../src/services/WorldStateService';

/** Снимок забега версии 2 для проверки сериализации. */
function sampleSave(): SaveData {
	return {
		version: 2,
		seed: 12345,
		date: '2026-01-01T00:00:00.000Z',
		controlled: {
			definitionId: 'mutant',
			x: 120,
			y: 240,
			hp: 55,
			maxHp: 80,
			team: 'player',
			inventory: {
				weapon: 'shotgun',
				modifiers: ['damage_plus', null],
				chips: ['dash', null],
			},
		},
		level: 4,
		experience: 90,
		scrap: 42,
		upgrades: 1,
		reputation: 7,
		data: 16,
		calm: 2,
		world: {
			altars: ['ruins'],
			looted: ['1:2:loot'],
			traders: { 'trader:10:20': ['pistol', null, 'dash'] },
			marketOrders: { 'trader:10:20': ['contract', 'threat'] },
			bunkerPowered: true,
			contract: 'accepted',
			fragments: ['fragment_ice'],
		},
		stats: { ticks: 10 } as SaveData['stats'],
	};
}

/**
 * Сохранения: текущий формат (тело + дельты мира) переживает запись/чтение,
 * старые сейвы версии 1 мигрируют в него.
 */
describe('SaveService', () => {
	beforeEach(() => localStorage.clear());

	it('читает записанный снимок версии 2 без потерь', () => {
		const save = sampleSave();
		saveSave(1, save);
		expect(loadSave(1)).toEqual(save);
	});

	it('мигрирует сейв версии 1 в формат с телом и миром', () => {
		localStorage.setItem(
			'jsrl.save.2',
			JSON.stringify({
				version: 1,
				seed: 7,
				date: '2025-01-01T00:00:00.000Z',
				player: { x: 5, y: 6, hp: 900, level: 2, experience: 12 },
				inventory: {
					weapon: 'pistol',
					modifiers: [null, null],
					chips: [null, null, null, null, null],
				},
				stats: { ticks: 3 },
			})
		);

		const save = loadSave(2);
		expect(save?.version).toBe(2);
		expect(save?.controlled.definitionId).toBeNull();
		expect(save?.controlled.x).toBe(5);
		expect(save?.controlled.hp).toBe(900);
		expect(save?.level).toBe(2);
		expect(save?.world).toEqual(emptyWorldState());
	});

	it('сохраняет отключённое питание бункера', () => {
		const save = sampleSave();
		save.world.bunkerPowered = false;
		saveSave(4, save);
		const loaded = loadSave(4);
		expect(loaded?.world.bunkerPowered).toBe(false);
	});

	it('старый сейв без лома получает нулевой баланс, битый — клампится', () => {
		const save = sampleSave();
		delete save.scrap;
		delete save.upgrades;
		delete save.reputation;
		delete save.data;
		delete save.calm;
		saveSave(4, save);
		expect(loadSave(4)?.scrap).toBe(0);
		expect(loadSave(4)?.upgrades).toBe(0);
		expect(loadSave(4)?.reputation).toBe(0);
		expect(loadSave(4)?.data).toBe(0);
		expect(loadSave(4)?.calm).toBe(0);

		const broken = sampleSave();
		broken.scrap = -50;
		broken.upgrades = Number.NaN;
		broken.reputation = -3;
		broken.data = -9;
		broken.calm = Number.NaN;
		saveSave(4, broken);
		expect(loadSave(4)?.scrap).toBe(0);
		expect(loadSave(4)?.upgrades).toBe(0);
		expect(loadSave(4)?.reputation).toBe(0);
		expect(loadSave(4)?.data).toBe(0);
		expect(loadSave(4)?.calm).toBe(0);
	});

	it('отбрасывает повреждённый сейв вместо падения', () => {
		localStorage.setItem('jsrl.save.3', '{not json');
		expect(loadSave(3)).toBeNull();
	});
});
