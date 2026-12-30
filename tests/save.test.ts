import { beforeEach, describe, expect, it } from 'vitest';
import { loadSave, saveSave, type SaveData } from '../src/services/SaveService';
import { emptyWorldState, WorldStateService } from '../src/services/WorldStateService';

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
			mutations: ['regeneration', 'chitin'],
			armor: 5,
			speedMultiplier: 0.88,
			inventory: {
				weapon: 'shotgun',
				modifiers: [{ id: 'damage_plus' }, null],
				chips: ['dash', null],
				weaponRuntime: {
					fireRate: 12,
					damageMultiplier: 1.8,
					heat: 14,
					overheated: false,
					spin: 0.4,
					idleTicks: 3,
					lastShotTicks: 20,
					fuel: 0,
					fuelLocked: false,
					cooldown: { duration: 12, remaining: 5 },
				},
				chipCooldowns: [{ duration: 120, remaining: 40 }, null],
			},
		},
		level: 4,
		experience: 90,
		scrap: 42,
		upgrades: 1,
		reputation: 7,
		world: {
			altars: ['ruins'],
			looted: ['1:2:loot'],
			traders: { 'trader:10:20': ['pistol', null, 'dash'] },
			marketOrders: { 'trader:10:20': ['contract', 'bosses'] },
			tiles: { '10:15': 0, '-3:7': 1 },
			bunkerPowered: true,
			bunkerAlarmTicks: 0,
			contract: 'accepted',
			fragments: ['fragment_ice'],
		},
		drops: [{ x: 300, y: 400, itemId: 'pistol' }],
		stats: {
			ticks: 10,
			kills: { rust_grunt: 1 },
			killsTotal: 1,
			bosses: 0,
			pickups: 2,
			trades: 1,
		},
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

	it('сохраняет отключённое питание и остаток тревоги бункера', () => {
		const save = sampleSave();
		save.world.bunkerPowered = false;
		save.world.bunkerAlarmTicks = 600;
		saveSave(4, save);
		const loaded = loadSave(4);
		expect(loaded?.world.bunkerPowered).toBe(false);
		expect(loaded?.world.bunkerAlarmTicks).toBe(600);
	});

	it('старый сейв без тревоги бункера и с битым остатком получает 0', () => {
		const save = sampleSave();
		delete save.world.bunkerAlarmTicks;
		saveSave(4, save);
		expect(loadSave(4)?.world.bunkerAlarmTicks).toBe(0);

		const broken = sampleSave();
		broken.world.bunkerAlarmTicks = Number.NaN;
		saveSave(4, broken);
		expect(loadSave(4)?.world.bunkerAlarmTicks).toBe(0);

		const world = new WorldStateService();
		world.restore({ ...sampleSave().world, bunkerAlarmTicks: -5 });
		expect(world.getBunkerAlarmTicks()).toBe(0);
	});

	it('сохраняет двери, переключатели и прочитанные записки', () => {
		const save = sampleSave();
		save.world.doors = { lab_armory: true, ruins_door_0_0: false };
		save.world.switches = { lab_armory_lever: true };
		save.world.readNotes = ['lab_terminal'];
		saveSave(1, save);
		const loaded = loadSave(1);
		expect(loaded?.world.doors).toEqual({
			lab_armory: true,
			ruins_door_0_0: false,
		});
		expect(loaded?.world.switches).toEqual({ lab_armory_lever: true });
		expect(loaded?.world.readNotes).toEqual(['lab_terminal']);
	});

	it('старый сейв без дверей/переключателей/записок грузится', () => {
		const save = sampleSave();
		delete save.world.doors;
		delete save.world.switches;
		delete save.world.readNotes;
		saveSave(1, save);
		const loaded = loadSave(1);
		expect(loaded?.world.doors).toBeUndefined();
		expect(loaded?.world.switches).toBeUndefined();
		expect(loaded?.world.readNotes).toBeUndefined();
	});

	it('старый сейв без лома получает нулевой баланс, битый — клампится', () => {
		const save = sampleSave();
		delete save.scrap;
		delete save.upgrades;
		delete save.reputation;
		saveSave(4, save);
		expect(loadSave(4)?.scrap).toBe(0);
		expect(loadSave(4)?.upgrades).toBe(0);
		expect(loadSave(4)?.reputation).toBe(0);

		const broken = sampleSave();
		broken.scrap = -50;
		broken.upgrades = Number.NaN;
		broken.reputation = -3;
		saveSave(4, broken);
		expect(loadSave(4)?.scrap).toBe(0);
		expect(loadSave(4)?.upgrades).toBe(0);
		expect(loadSave(4)?.reputation).toBe(0);
	});

	it('старый сейв с данными, тишиной и заказом threat грузится без них', () => {
		const save = sampleSave() as SaveData & {
			data?: number;
			calm?: number;
		};
		save.data = 16;
		save.calm = 2;
		save.world.marketOrders = {
			'trader:10:20': ['contract', 'threat' as never],
		};
		saveSave(4, save);
		const loaded = loadSave(4) as (SaveData & {
			data?: number;
			calm?: number;
		}) | null;
		expect(loaded).not.toBeNull();
		expect(loaded?.data).toBeUndefined();
		expect(loaded?.calm).toBeUndefined();
		expect(loaded?.world.marketOrders?.['trader:10:20']).toEqual([
			'contract',
		]);
		const world = new WorldStateService();
		world.restore(loaded!.world);
		expect(world.countMarketOrders('trader:10:20')).toBe(1);
	});

	it('старый сейв без статистики получает нулевой таймер вместо NaN', () => {
		const save = sampleSave();
		delete (save as Partial<SaveData>).stats;
		saveSave(4, save);
		const loaded = loadSave(4);
		expect(loaded?.stats).toEqual({
			ticks: 0,
			kills: {},
			killsTotal: 0,
			bosses: 0,
			pickups: 0,
			trades: 0,
		});
	});

	it('битая статистика нормализуется при загрузке', () => {
		const save = sampleSave();
		save.stats = {
			ticks: Number.NaN,
			kills: { rust_grunt: Number.NaN },
			killsTotal: -4,
			bosses: 0,
			pickups: 0,
			trades: 0,
		} as unknown as SaveData['stats'];
		saveSave(4, save);
		const loaded = loadSave(4);
		expect(loaded?.stats.ticks).toBe(0);
		expect(loaded?.stats.kills).toEqual({ rust_grunt: 0 });
		expect(loaded?.stats.killsTotal).toBe(0);
	});

	it('хранит сломанные стены и отбрасывает битые ключи тайлов', () => {
		const world = new WorldStateService();
		world.setTile(4, 7, 0);
		expect(world.snapshot().tiles).toEqual({ '4:7': 0 });

		const restored = new WorldStateService();
		restored.restore(world.snapshot());
		const applied: [number, number, number][] = [];
		restored.applyTiles((x, y, tile) => applied.push([x, y, tile]));
		expect(applied).toEqual([[4, 7, 0]]);

		const save = sampleSave();
		save.world.tiles = { '1:2': 0, broken: 1, '3:4': Number.NaN } as Record<
			string,
			number
		>;
		saveSave(4, save);
		expect(loadSave(4)?.world.tiles).toEqual({ '1:2': 0 });
	});

	it('хранит модификаторы и состояние выброшенного оружия', () => {
		const save = sampleSave();
		save.drops = [
			{
				x: 300,
				y: 400,
				itemId: 'shotgun',
				modifiers: [{ id: 'damage_plus' }, null],
				weaponRuntime: {
					fireRate: 10,
					damageMultiplier: 1.4,
					heat: 3,
					overheated: false,
					spin: 0,
					idleTicks: 1,
					lastShotTicks: 2,
					fuel: 0,
					fuelLocked: false,
					cooldown: { duration: 10, remaining: 4 },
				},
			},
		];
		saveSave(5, save);
		expect(loadSave(5)?.drops).toEqual(save.drops);
	});

	it('хранит состояние карт-модификаторов и читает старые строки', () => {
		const save = sampleSave();
		save.controlled.inventory.modifiers = [
			{ id: 'mod_multicast', state: { count: 3, spread: 0.5 } },
			null,
		];
		saveSave(6, save);
		expect(loadSave(6)?.controlled.inventory.modifiers).toEqual([
			{ id: 'mod_multicast', state: { count: 3, spread: 0.5 } },
			null,
		]);

		// Сейв до появления состояния хранил только строку id.
		saveSave(7, save);
		const stored = JSON.parse(localStorage.getItem('jsrl.save.7') ?? '{}');
		stored.controlled.inventory.modifiers = ['mod_multicast', null];
		localStorage.setItem('jsrl.save.7', JSON.stringify(stored));
		expect(loadSave(7)?.controlled.inventory.modifiers).toEqual([
			{ id: 'mod_multicast' },
			null,
		]);
	});

	it('не теряет максимум HP стартового тела и чинит битый', () => {
		const missing = sampleSave();
		missing.controlled.definitionId = null;
		missing.controlled.hp = 900;
		delete (missing.controlled as Partial<SaveData['controlled']>).maxHp;
		saveSave(4, missing);
		expect(loadSave(4)?.controlled.maxHp).toBe(1000);

		const broken = sampleSave();
		broken.controlled.hp = 130;
		broken.controlled.maxHp = 40;
		saveSave(4, broken);
		expect(loadSave(4)?.controlled.maxHp).toBe(130);
	});

	it('хранит выброшенные предметы и отбрасывает битые записи', () => {
		const save = sampleSave();
		save.drops = [
			{ x: 10, y: 20, itemId: 'pistol' },
			{ x: Number.NaN, y: 30, itemId: 'dash' },
			{ x: 40, y: 50, itemId: 7 },
		] as unknown as typeof save.drops;
		saveSave(4, save);
		expect(loadSave(4)?.drops).toEqual([
			{ x: 10, y: 20, itemId: 'pistol' },
		]);
	});

	it('хранит чанковых врагов, заселённые чанки и погибших NPC', () => {
		const save = sampleSave();
		save.chunks = {
			populated: ['0:0', 'bad-key'],
			deadStableKeys: ['settler:1:2:0'],
			chunks: {
				'0:0': [
					{
						defId: 'rust_grunt',
						x: 100,
						y: 120,
						hp: 7,
						maxHp: 12,
						eliteAffix: 'swift',
						speedMultiplier: 1.35,
						armor: 3,
						stableKey: 'boss:rust_worm:100:100',
						boss: true,
						aiState: 'chase',
						homeX: 90,
						homeY: 110,
						weaponRuntime: {
							fireRate: 12,
							damageMultiplier: 1.8,
							heat: 14,
							overheated: false,
							spin: 0.4,
							idleTicks: 3,
							lastShotTicks: 20,
							fuel: 0,
							fuelLocked: false,
							cooldown: { duration: 12, remaining: 5 },
						},
					},
				],
				broken: [{ defId: 'rust_grunt', x: 1, y: 1, hp: 1, maxHp: 1 }],
				'1:1': [
					{ defId: '', x: 1, y: 1, hp: 1, maxHp: 1 },
					{ defId: 'rust_grunt', x: Number.NaN, y: 1, hp: 1, maxHp: 1 },
				],
			},
		};
		saveSave(4, save);
		const loaded = loadSave(4);
		expect(loaded?.chunks?.populated).toEqual(['0:0']);
		expect(loaded?.chunks?.deadStableKeys).toEqual(['settler:1:2:0']);
		expect(Object.keys(loaded?.chunks?.chunks ?? {})).toEqual(['0:0']);
		expect(loaded?.chunks?.chunks['0:0']).toHaveLength(1);
		expect(loaded?.chunks?.chunks['0:0'][0].hp).toBe(7);
		expect(loaded?.chunks?.chunks['0:0'][0].boss).toBe(true);
	});

	it('отбрасывает повреждённый сейв вместо падения', () => {
		localStorage.setItem('jsrl.save.3', '{not json');
		expect(loadSave(3)).toBeNull();
	});
});
