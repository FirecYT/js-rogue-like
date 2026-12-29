import { afterEach, describe, expect, it } from 'vitest';
import { EntityWorld } from '../src/core/EntityWorld';
import { EntityFactory } from '../src/services/EntityFactory';
import type { Pathfinder } from '../src/services/Pathfinder';
import { eventBus } from '../src/events/EventBus';
import { BossRewardSystem } from '../src/systems/BossRewardSystem';
import { FloatingTextSystem } from '../src/systems/FloatingTextSystem';
import { PickupItem } from '../src/entities/PickupItem';
import { ITEM_DEFINITIONS } from '../src/content/items/definitions';
import { ENTITY_DEFINITIONS } from '../src/content/entities/definitions';
import Player from '../src/Player';

/** Награда за голову босса: тематический предмет вместо случайного лута. */
describe('Награда за босса', () => {
	afterEach(() => eventBus.clear());

	function setup(): {
		world: EntityWorld;
		factory: EntityFactory;
		rewards: BossRewardSystem;
	} {
		const world = new EntityWorld();
		const target = new Player(0, 0);
		const factory = new EntityFactory(world, {} as Pathfinder, () => target);
		const floating = new FloatingTextSystem();
		const rewards = new BossRewardSystem(world, floating);
		return { world, factory, rewards };
	}

	function pickups(world: EntityWorld): PickupItem[] {
		return world.all.filter(
			(entity): entity is PickupItem => entity instanceof PickupItem
		);
	}

	it('каждый босс журнала объявляет награду из реестра предметов', () => {
		const bosses = Object.values(ENTITY_DEFINITIONS).filter(
			(definition) => definition.journal === 'boss'
		);
		expect(bosses.length).toBeGreaterThan(0);
		for (const boss of bosses) {
			const reward = boss.boss?.rewardItemId;
			expect(reward, `${boss.id} без rewardItemId`).toBeTruthy();
			expect(
				ITEM_DEFINITIONS[reward!],
				`${boss.id}: ${reward} отсутствует в ITEM_DEFINITIONS`
			).toBeDefined();
		}
	});

	it('смерть головы кладёт награду на землю', () => {
		const { world, factory } = setup();
		const boss = factory.spawnBoss('frost_matriarch', 120, 80);
		const rewardId = boss.definition.boss?.rewardItemId;
		expect(rewardId).toBeTruthy();

		boss.invulnerable = false;
		boss.takeDamage(100000, { kind: 'projectile' });

		const dropped = pickups(world);
		expect(dropped).toHaveLength(1);
		expect(dropped[0].item.id).toBe(rewardId);
		expect(dropped[0].x).toBe(120);
		expect(dropped[0].y).toBe(90);
	});

	it('обычный враг награду не выдаёт', () => {
		const { world, factory } = setup();
		const enemy = factory.spawn('scavenger', 0, 0);
		expect(enemy.definition.boss).toBeUndefined();

		enemy.takeDamage(100000, { kind: 'projectile' });

		expect(pickups(world)).toHaveLength(0);
	});

	it('мёртвая голова не выдаёт награду дважды', () => {
		const { world, factory } = setup();
		const boss = factory.spawnBoss('frost_matriarch', 0, 0);

		boss.invulnerable = false;
		boss.takeDamage(100000, { kind: 'projectile' });
		boss.takeDamage(100000, { kind: 'projectile' });

		expect(pickups(world)).toHaveLength(1);
	});

	it('dispose снимает подписку', () => {
		const { world, factory, rewards } = setup();
		rewards.dispose();
		const boss = factory.spawnBoss('frost_matriarch', 0, 0);

		boss.invulnerable = false;
		boss.takeDamage(100000, { kind: 'projectile' });

		expect(pickups(world)).toHaveLength(0);
	});
});
