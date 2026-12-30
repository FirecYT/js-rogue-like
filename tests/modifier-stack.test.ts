import { afterEach, describe, expect, it } from 'vitest';
import Player from '../src/Player';
import { EntityWorld } from '../src/core/EntityWorld';
import type { WorldService } from '../src/services/WorldService';
import { EffectSystem } from '../src/systems/EffectSystem';
import { eventBus } from '../src/events/EventBus';
import { ITEM_DEFINITIONS } from '../src/content/items/definitions';
import {
	describeItemStats,
} from '../src/items/ItemStats';
import {
	MAX_CAST_COPIES,
	type ProjectileSpec,
} from '../src/items/CastState';
import {
	formatModifierPrice,
	isModifier,
	type Modifier,
} from '../src/items/modifiers/Modifier';
import { isWeapon } from '../src/items/Weapon';
import {
	BurnModifier,
	DamageMultModifier,
	DamagePlusModifier,
	DetonatorModifier,
	EchoModifier,
	ExplosiveEndModifier,
	HomingModifier,
	MarkModifier,
	MulticastModifier,
	PierceModifier,
	ShockModifier,
	SlowModifier,
	SplitModifier,
	ValveModifier,
} from '../src/items/modifiers/catalog';
import { resolveModifierStack } from '../src/items/modifiers/stack';
import { restoreModifier } from '../src/items/modifiers/restore';
import { PistolWeapon } from '../src/items/weapons/PistolWeapon';
import { BossCannonWeapon } from '../src/items/weapons/BossCannonWeapon';
import { LaserGunWeapon } from '../src/items/weapons/LaserGunWeapon';
import { PlasmaRifleWeapon } from '../src/items/weapons/PlasmaRifleWeapon';
import { NailgunWeapon } from '../src/items/weapons/NailgunWeapon';
import { ArcThrowerWeapon } from '../src/items/weapons/ArcThrowerWeapon';

/** Минимальная заглушка мира для снарядов без стен. */
const emptyWorld = {
	isPassable: () => true,
} as unknown as WorldService;

/**
 * Упорядоченный стек модификаторов, payload-триггер, цены и слоты.
 */
describe('Глубина модификаторов', () => {
	afterEach(() => eventBus.clear());

	/** Свёртка набора карт при базовом уроне 10. */
	function stack(...cards: Modifier[]) {
		return resolveModifierStack(cards, 10);
	}

	it('порядок сложения и умножения меняет урон', () => {
		expect(stack(new DamagePlusModifier(), new DamageMultModifier()).main.damage).toBe(26);
		expect(stack(new DamageMultModifier(), new DamagePlusModifier()).main.damage).toBe(23);
	});

	it('процентный штраф применяется в позиции карты', () => {
		const plus = new DamagePlusModifier();
		const split = new SplitModifier();
		expect(stack(plus, split).main.damage).toBeCloseTo(10.4, 5);
		expect(stack(split, plus).main.damage).toBeCloseTo(11, 5);

		const pierce = new PierceModifier();
		expect(stack(plus, pierce).main.damage).toBeCloseTo(11.7, 5);
		expect(stack(pierce, plus).main.damage).toBeCloseTo(12, 5);
	});

	it('Детонатор делит слоты на основной снаряд и payload 50% базы', () => {
		const det = new DetonatorModifier();
		const plus = new DamagePlusModifier();
		const mult = new DamageMultModifier();

		const first = stack(plus, det, mult);
		expect(first.main.damage).toBe(13);
		expect(first.payload?.damage).toBe(10);

		const second = stack(mult, det, plus);
		expect(second.main.damage).toBe(20);
		expect(second.payload?.damage).toBe(8);
	});

	it('payload платит +50% тепла и не содержит вложенного детонатора', () => {
		const det = new DetonatorModifier();
		const mult = new DamageMultModifier();

		const one = stack(det, mult);
		expect(one.main.heat).toBe(2);
		expect(one.payload?.heat).toBe(6);
		expect(one.heat).toBeCloseTo(2 + 6 * 1.5, 5);

		// Второй детонатор внутри payload игнорируется — глубина 1.
		const nested = stack(det, det, mult);
		expect(nested.payload?.damage).toBe(10);
		expect(nested.heat).toBeCloseTo(2 + 6 * 1.5, 5);
	});

	it('копии и статусы принадлежат тому выстрелу, где стоят', () => {
		const det = new DetonatorModifier();
		const split = new SplitModifier();
		const mark = new MarkModifier();

		const mainSplit = stack(split, det, new DamageMultModifier());
		expect(mainSplit.main.copies).toBe(3);
		expect(mainSplit.payload?.copies).toBe(1);

		const payloadSplit = stack(det, split, new DamageMultModifier());
		expect(payloadSplit.main.copies).toBe(1);
		expect(payloadSplit.payload?.copies).toBe(3);

		const mainMark = stack(mark, det, new DamageMultModifier());
		expect(mainMark.main.statuses.map((s) => s.id)).toEqual(['mark']);
		expect(mainMark.payload?.statuses).toEqual([]);

		const payloadMark = stack(det, mark, new DamageMultModifier());
		expect(payloadMark.main.statuses).toEqual([]);
		expect(payloadMark.payload?.statuses.map((s) => s.id)).toEqual(['mark']);
	});

	it('Пронзание и Детонатор разделяют пронзание основного и payload', () => {
		const det = new DetonatorModifier();
		const pierce = new PierceModifier();
		const mult = new DamageMultModifier();

		const mainPierce = stack(pierce, det, mult);
		expect(mainPierce.main.pierce).toBe(true);
		expect(mainPierce.payload?.pierce).toBe(false);

		const payloadPierce = stack(det, pierce, mult);
		expect(payloadPierce.main.pierce).toBe(false);
		expect(payloadPierce.payload?.pierce).toBe(true);
	});

	it('Вентиль обнуляет тепло карт левее, но оставляет своё', () => {
		const mult = new DamageMultModifier();
		const valve = new ValveModifier();
		expect(stack(mult, valve).heat).toBe(2);
		expect(stack(valve, mult).heat).toBe(2 + 6);
	});

	it('Эхо повторяет следующую карту, а цепочка Эхо складывается', () => {
		const mult = new DamageMultModifier();
		const echo = new EchoModifier();

		const echoed = stack(echo, mult);
		expect(echoed.main.damage).toBe(40);
		expect(echoed.main.heat).toBe(2 + 6);

		const empty = stack(mult, echo);
		expect(empty.main.damage).toBe(20);
		expect(empty.main.heat).toBe(6 + 2);

		// N «Эхо» подряд = N+1 применений эффекта; цена карты в тепле — один раз.
		const twoEchoes = stack(echo, echo, mult);
		expect(twoEchoes.main.damage).toBe(80);
		expect(twoEchoes.main.heat).toBe(2 + 2 + 6);

		const threeEchoes = stack(echo, echo, echo, mult);
		expect(threeEchoes.main.damage).toBe(160);
		expect(threeEchoes.main.heat).toBe(2 + 2 + 2 + 6);

		// Эхо не копирует Детонатор.
		const det = new DetonatorModifier();
		const echoBeforeDet = stack(echo, det, mult);
		expect(echoBeforeDet.main.damage).toBe(10);
		expect(echoBeforeDet.payload?.damage).toBe(10);
	});

	it('лимит копий — 128, битые числа не ломают стек', () => {
		expect(MAX_CAST_COPIES).toBe(128);
		const huge = new MulticastModifier(10, 0.1);
		expect(stack(huge, huge, huge).main.copies).toBe(128);

		const broken = new MulticastModifier(Number.NaN, Number.NaN);
		const brokenPlus = new DamagePlusModifier();
		brokenPlus.bonus = Number.POSITIVE_INFINITY;
		const result = stack(broken, brokenPlus);
		expect(Number.isFinite(result.main.copies)).toBe(true);
		expect(Number.isFinite(result.main.spread)).toBe(true);
		expect(Number.isFinite(result.main.damage)).toBe(true);
	});

	it('у каждого модификатора есть цена, теги и строки в ItemStats', () => {
		const modifiers = Object.values(ITEM_DEFINITIONS)
			.filter((definition) => definition.kind === 'modifier')
			.map((definition) => definition.factory())
			.filter(isModifier);

		expect(modifiers).toHaveLength(27);
		for (const modifier of modifiers) {
			expect(formatModifierPrice(modifier.price), modifier.id).not.toBe('');
			expect(modifier.description, modifier.id).toContain('Цена:');
			expect(modifier.tags.length, modifier.id).toBeGreaterThan(0);
			const lines = describeItemStats(modifier).lines.join('\n');
			expect(lines, modifier.id).toContain('Цена:');
			expect(lines, modifier.id).toContain('Теги:');
		}
	});

	it('дубли удалены, Тяжёлый контакт стал Замедлением', () => {
		expect(ITEM_DEFINITIONS.mod_hit_burn).toBeUndefined();
		expect(ITEM_DEFINITIONS.mod_hit_shock).toBeUndefined();
		expect(ITEM_DEFINITIONS.mod_hit_corrosion).toBeUndefined();

		const slow = ITEM_DEFINITIONS.mod_hit_slow.factory();
		expect(slow).toBeInstanceOf(SlowModifier);
		expect(slow.name).toBe('Замедление');
		expect(isModifier(slow)).toBe(true);
		if (!isModifier(slow)) return;
		const state = stack(slow).main;
		expect(state.statuses).toEqual([{ id: 'slow', duration: 90, power: 1 }]);
		expect(ITEM_DEFINITIONS.mod_burn.factory()).toBeInstanceOf(BurnModifier);
		expect(ITEM_DEFINITIONS.mod_shock.factory()).toBeInstanceOf(ShockModifier);
	});

	it('базовые карты и новые карты на месте', () => {
		expect(ITEM_DEFINITIONS.mod_detonator.factory()).toBeInstanceOf(DetonatorModifier);
		expect(ITEM_DEFINITIONS.mod_valve.factory()).toBeInstanceOf(ValveModifier);
		expect(ITEM_DEFINITIONS.mod_echo.factory()).toBeInstanceOf(EchoModifier);
		expect(ITEM_DEFINITIONS.mod_damage_plus.factory()).toBeInstanceOf(DamagePlusModifier);
		expect(ITEM_DEFINITIONS.mod_damage_mult.factory()).toBeInstanceOf(DamageMultModifier);
		expect(ITEM_DEFINITIONS.mod_pierce.factory()).toBeInstanceOf(PierceModifier);
		expect(ITEM_DEFINITIONS.mod_split.factory()).toBeInstanceOf(SplitModifier);
		expect(ITEM_DEFINITIONS.mod_explosive_end.factory()).toBeInstanceOf(ExplosiveEndModifier);
		expect(ITEM_DEFINITIONS.mod_homing.factory()).toBeInstanceOf(HomingModifier);
	});

	it('слоты по стволам соответствуют таблице', () => {
		const expected: Record<string, number> = {
			pistol: 3,
			nailgun: 3,
			minigun: 3,
			arc_thrower: 4,
			laser_gun: 4,
			plasma_rifle: 4,
			railgun: 5,
			flamethrower: 5,
			burst_rifle: 6,
			shotgun: 7,
			rocket_launcher: 8,
			boss_cannon: 12,
		};
		for (const [id, slots] of Object.entries(expected)) {
			const weapon = ITEM_DEFINITIONS[id].factory();
			expect(isWeapon(weapon), id).toBe(true);
			if (!isWeapon(weapon)) continue;
			expect(weapon.modifierSlotsCount, id).toBe(slots);
			expect(weapon.modifierSlots.length, id).toBe(slots);
		}

		const cannon = new BossCannonWeapon();
		expect(cannon.modifierSlots[0]).toBeInstanceOf(DamageMultModifier);
		expect(cannon.modifierSlots[1]).toBeInstanceOf(MulticastModifier);
		expect(cannon.modifierSlots.slice(2).every((slot) => slot === null)).toBe(true);
	});

	it('Weapon.fire строит спецификации по стеку, а тепло карт греет ствол', () => {
		const player = new Player(0, 0);
		const pistol = new PistolWeapon();
		let fired: ProjectileSpec[] = [];
		eventBus.on('weaponFired', ({ specs }) => {
			fired = specs;
		});

		pistol.modifierSlots[0] = new DamagePlusModifier();
		pistol.modifierSlots[1] = new DamageMultModifier();
		pistol.modifierSlots[2] = new DetonatorModifier();
		player.inventory.setWeapon(pistol);

		const heat = pistol.fire(player, 0);
		expect(fired).toHaveLength(1);
		expect(fired[0].damage).toBe(16);
		expect(fired[0].payloadTrigger).toBe('onHit');
		expect(fired[0].payload).toHaveLength(1);
		expect(fired[0].payload?.[0].damage).toBe(2.5);
		expect(fired[0].payload?.[0].payload).toBeUndefined();
		expect(heat).toBe(2 + 6 + 2);

		// Тепло от карт начисляется через Inventory.fire и греет Пистолет.
		player.inventory.fire(0);
		expect(pistol.heat).toBe(2 + 6 + 2);
	});

	it('все стволы остывают 0.5/тик, если нет своего охлаждения', () => {
		const pistol = new PistolWeapon();
		expect(pistol.coolRate).toBe(0.5);
		pistol.registerShot(6);
		pistol.tick();
		expect(pistol.heat).toBeCloseTo(5.5, 5);

		// Одна горячая карта успевает остыть между выстрелами Пистолета.
		const cooled = new PistolWeapon();
		for (let i = 0; i < 10; i++) {
			cooled.registerShot(6);
			for (let t = 0; t < 15; t++) cooled.tick();
		}
		expect(cooled.overheated).toBe(false);
		expect(cooled.heat).toBe(0);

		// Частые горячие выстрелы всё равно доводят до перегрева.
		let shots = 0;
		while (!pistol.overheated && shots < 20) {
			pistol.registerShot(12);
			shots++;
		}
		expect(pistol.overheated).toBe(true);
		expect(pistol.heat).toBe(pistol.maxHeat);
		expect(pistol.mechanicReady()).toBe(false);

		// Стволы со своим охлаждением сохраняют свои ставки.
		expect(new LaserGunWeapon().coolRate).toBe(1.4);
		expect(new PlasmaRifleWeapon().coolRate).toBe(2);
		expect(new NailgunWeapon().coolRate).toBe(0.7);
		expect(new ArcThrowerWeapon().coolRate).toBe(0.6);
	});

	it('сейв и загрузка карты сохраняют итоговые числа стека', () => {
		const original = new MulticastModifier(3, 0.5);
		const restored = restoreModifier({
			id: original.id,
			state: original.snapshotState?.(),
		});
		if (!(restored instanceof MulticastModifier)) {
			throw new Error('Мультикаст не восстановился');
		}
		const before = stack(original);
		const after = stack(restored);
		expect(after.main.copies).toBe(before.main.copies);
		expect(after.main.spread).toBe(before.main.spread);
		expect(after.main.heat).toBe(before.main.heat);
	});

	it('EffectSystem материализует payload при попадании', () => {
		const world = new EntityWorld();
		const source = new Player(0, 0);
		const target = new Player(60, 0);
		target.team = 'enemy';
		target.setHP(500);
		world.spawn(source);
		world.spawn(target);

		const system = new EffectSystem(world, emptyWorld);
		const before = target.getHP();
		const spec: ProjectileSpec = {
			projectileId: 'bullet',
			angle: 0,
			damage: 10,
			pierce: false,
			wave: null,
			explodeOnHit: false,
			destruct: false,
			homing: false,
			payloadTrigger: 'onHit',
			payload: [
				{
					projectileId: 'bullet',
					angle: 0,
					damage: 5,
					pierce: false,
					wave: null,
					explodeOnHit: false,
					destruct: false,
					homing: false,
				},
			],
		};
		eventBus.emit('weaponFired', { source, specs: [spec] });
		for (let i = 0; i < 40; i++) system.update();

		expect(before - target.getHP()).toBe(15);
		system.dispose();
	});
});
