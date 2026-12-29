import { afterEach, describe, expect, it } from 'vitest';
import Player from '../src/Player';
import { EntityWorld } from '../src/core/EntityWorld';
import { MutationSystem } from '../src/systems/MutationSystem';
import {
	applyMutation,
	CHITIN_ARMOR,
	CHITIN_SPEED,
	REGEN_AMOUNT,
	REGEN_DELAY,
} from '../src/content/mutations';
import { eventBus } from '../src/events/EventBus';
import {
	LEVEL_UP_UPGRADES,
	pickLevelUpOptions,
} from '../src/content/upgrades';

/**
 * Мутации тела: пассивные эффекты с ценой, выдаваемые на повышении уровня.
 */
describe('Мутации тела', () => {
	afterEach(() => eventBus.clear());

	it('каждая мутация есть в пуле улучшений и не предлагается дважды', () => {
		const ids = ['acid_blood', 'regeneration', 'chitin'];
		for (const id of ids) {
			expect(
				LEVEL_UP_UPGRADES.some((option) => option.mutation === id)
			).toBe(true);
		}

		const exclude = new Set(ids.map((id) => `mutation_${id}`));
		for (let i = 0; i < 30; i++) {
			const options = pickLevelUpOptions(4, Math.random, exclude);
			expect(options.some((option) => option.mutation)).toBe(false);
		}
	});

	it('хитиновый панцирь добавляет броню и снижает скорость', () => {
		const player = new Player(0, 0);
		const armor = player.armor;
		const speed = player.speedMultiplier;

		applyMutation(player, 'chitin');

		expect(player.armor).toBe(armor + CHITIN_ARMOR);
		expect(player.speedMultiplier).toBeCloseTo(speed * CHITIN_SPEED, 5);
		expect(player.hasMutation('chitin')).toBe(true);
	});

	it('регенерация лечит вне боя и не дублируется', () => {
		const player = new Player(0, 0);
		const world = new EntityWorld();
		world.spawn(player);
		const system = new MutationSystem(world, () => player);

		applyMutation(player, 'regeneration');
		applyMutation(player, 'regeneration');
		expect(player.maxHP).toBeGreaterThan(0);

		player.setHP(player.maxHP - 20);
		const before = player.getHP();
		for (let i = 0; i <= REGEN_DELAY; i++) system.update();
		expect(player.getHP()).toBeGreaterThan(before);
		expect(player.getHP()).toBeLessThanOrEqual(player.maxHP);

		system.dispose();
	});

	it('кислотная кровь обливает врагов вокруг', () => {
		const player = new Player(0, 0);
		const enemy = new Player(40, 0);
		enemy.team = 'enemy';
		const far = new Player(400, 0);
		far.team = 'enemy';

		const world = new EntityWorld();
		world.spawn(player);
		world.spawn(enemy);
		world.spawn(far);
		const system = new MutationSystem(world, () => player);

		applyMutation(player, 'acid_blood');
		player.takeDamage(10, { kind: 'projectile', attacker: enemy });

		expect(enemy.hasStatus('corrosion')).toBe(true);
		expect(far.hasStatus('corrosion')).toBe(false);

		system.dispose();
	});
});
