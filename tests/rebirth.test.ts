import { afterEach, describe, expect, it } from 'vitest';
import Player from '../src/Player';
import { EntityWorld } from '../src/core/EntityWorld';
import { ControlSwitchService } from '../src/services/ControlSwitchService';
import { PassiveEffectSystem } from '../src/passives/PassiveEffectSystem';
import { RebirthChip } from '../src/items/chips/RebirthChip';
import type { PlayerController } from '../src/controllers/PlayerController';
import type { IController } from '../src/controllers/Controller';
import { eventBus } from '../src/events/EventBus';

/** Заглушка контроллера: перерождению важна лишь непустая ссылка. */
const dummyController: IController = { update: () => undefined };

/**
 * Перерождение: управление переходит на новое тело, новое тело считается
 * игроком, а смерть чужого тела с чипом не угоняет управление.
 */
describe('Перерождение', () => {
	let system: PassiveEffectSystem | null = null;

	afterEach(() => {
		system?.dispose();
		system = null;
		eventBus.clear();
	});

	function setup(): {
		world: EntityWorld;
		player: Player;
		switchService: ControlSwitchService;
	} {
		const world = new EntityWorld();
		const player = new Player(0, 0);
		player.controller = dummyController;
		player.inventory.installChip(new RebirthChip(), 0);
		world.spawn(player);

		const switchService = new ControlSwitchService(
			player,
			{} as PlayerController
		);
		system = new PassiveEffectSystem({ world, controlSwitch: switchService });
		return { world, player, switchService };
	}

	it('передаёт управление ближайшему врагу и делает его игроком', () => {
		const { world, player, switchService } = setup();
		const body = new Player(40, 0);
		body.team = 'enemy';
		body.controller = dummyController;
		// Неуязвимость прежнего хозяина (например, босс в закрытой фазе)
		// не должна переезжать к игроку.
		// До вселения тело уже получало урон: новая жизнь не наследует причину.
		body.takeDamage(5, { kind: 'explosion' });
		expect(body.lastDamage).not.toBeNull();
		body.invulnerable = true;
		world.spawn(body);

		player.takeDamage(999999, { kind: 'projectile' });

		expect(switchService.getCurrentControlled()).toBe(body);
		expect(body.team).toBe('player');
		expect(body.controller).not.toBeNull();
		expect(body.invulnerable).toBe(false);
		// Чип израсходован телом, из которого ушли
		expect(player.inventory.chips[0]).toBeNull();
		// Запись урона принадлежит прежнему телу, новое начинает чисто.
		expect(player.lastDamage?.kind).toBe('projectile');
		expect(body.lastDamage).toBeNull();
	});

	it('смерть чужого тела с чипом не переключает управление', () => {
		const { world, player, switchService } = setup();
		const boss = new Player(40, 0);
		boss.team = 'enemy';
		boss.controller = dummyController;
		boss.inventory.installChip(new RebirthChip(), 0);
		world.spawn(boss);

		boss.takeDamage(999999, { kind: 'projectile' });

		expect(switchService.getCurrentControlled()).toBe(player);
	});

	it('без врагов рядом смерть остаётся смертью', () => {
		const { player, switchService } = setup();

		player.takeDamage(999999, { kind: 'projectile' });

		expect(switchService.getCurrentControlled()).toBe(player);
	});
});
