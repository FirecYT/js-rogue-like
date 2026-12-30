import { describe, expect, it } from 'vitest';
import Entity from '../src/entities/Entity';
import Player from '../src/Player';
import { EntityWorld } from '../src/core/EntityWorld';
import { Spawner } from '../src/entities/Spawner';
import { BunkerSpawner } from '../src/entities/BunkerSpawner';
import { Switch } from '../src/entities/Switch';
import { MechanismSystem } from '../src/systems/MechanismSystem';
import {
	BunkerAlarm,
	BUNKER_ALARM_CHANNEL,
	BUNKER_POWER_CHANNEL,
} from '../src/entities/BunkerAlarm';
import { isMechanismSink } from '../src/types/Mechanism';
import type { WorldService } from '../src/services/WorldService';

/** Мир без стен: все точки проходимы. */
function openWorld(): WorldService {
	return { isPassable: () => true } as unknown as WorldService;
}

/** Враг-заглушка для подсчёта живых рядом со спавнером. */
class DummyEnemy extends Entity {
	constructor(x: number, y: number) {
		super(x, y, 10);
		this.team = 'enemy';
		this.hp = 10;
	}

	render(): void {
		// Заглушка: отрисовка в тестах не нужна.
	}
}

describe('Spawner', () => {
	it('активен только при сигнале канала и выполненном условии', () => {
		const entityWorld = new EntityWorld();
		const actor = new Player(0, 0);
		const target = new Player(100, 0);
		let allowed = false;
		let spawned = 0;
		const spawner = new Spawner(0, 0, {
			channel: 'spawn_ch',
			activationRadius: 500,
			world: openWorld(),
			getTarget: () => target,
			spawnEnemy: () => {
				spawned++;
				return true;
			},
			getEntities: () => [],
			canSpawn: () => allowed,
		});
		const lever = new Switch(50, 50, {
			key: 'spawn_lever',
			channel: 'spawn_ch',
			kind: 'lever',
			defaultOn: false,
		});
		entityWorld.spawn(spawner);
		entityWorld.spawn(lever);
		const system = new MechanismSystem(entityWorld);

		expect(isMechanismSink(spawner)).toBe(true);
		expect(spawner.channel).toBe('spawn_ch');
		expect(spawner.requiredChannels).toEqual(['spawn_ch']);
		expect(spawner.active).toBe(false);

		system.update();
		spawner.update();
		expect(spawned).toBe(0);

		// Канал включён, но условие не выполнено — спавна нет.
		lever.interact(actor);
		system.update();
		expect(spawner.active).toBe(true);
		spawner.update();
		expect(spawned).toBe(0);

		// Условие выполнено — появляется враг.
		allowed = true;
		spawner.update();
		expect(spawned).toBe(1);

		// Условие пропало — новых врагов нет.
		allowed = false;
		spawner.update();
		expect(spawned).toBe(1);

		// Канал выключен — спавнер снова неактивен, даже если условие истинно.
		allowed = true;
		lever.interact(actor);
		system.update();
		expect(spawner.active).toBe(false);
		spawner.update();
		expect(spawned).toBe(1);
	});

	it('несколько спавнеров работают от одного канала', () => {
		const entityWorld = new EntityWorld();
		const actor = new Player(0, 0);
		const target = new Player(100, 0);
		let firstSpawned = 0;
		let secondSpawned = 0;
		const make = (x: number, onSpawn: () => void) =>
			new Spawner(x, 0, {
				channel: 'shared_ch',
				activationRadius: 500,
				world: openWorld(),
				getTarget: () => target,
				spawnEnemy: () => {
					onSpawn();
					return true;
				},
				getEntities: () => [],
			});
		const first = make(0, () => firstSpawned++);
		const second = make(200, () => secondSpawned++);
		const lever = new Switch(50, 50, {
			key: 'shared_lever',
			channel: 'shared_ch',
			kind: 'lever',
			defaultOn: false,
		});
		entityWorld.spawn(first);
		entityWorld.spawn(second);
		entityWorld.spawn(lever);
		const system = new MechanismSystem(entityWorld);

		system.update();
		expect(first.active).toBe(false);
		expect(second.active).toBe(false);
		first.update();
		second.update();
		expect(firstSpawned).toBe(0);
		expect(secondSpawned).toBe(0);

		lever.interact(actor);
		system.update();
		expect(first.active).toBe(true);
		expect(second.active).toBe(true);
		first.update();
		second.update();
		expect(firstSpawned).toBe(1);
		expect(secondSpawned).toBe(1);
	});

	it('без канала активен всегда и слушается setActive', () => {
		const target = new Player(100, 0);
		let spawned = 0;
		const spawner = new Spawner(0, 0, {
			activationRadius: 500,
			world: openWorld(),
			getTarget: () => target,
			spawnEnemy: () => {
				spawned++;
				return true;
			},
			getEntities: () => [],
		});

		expect(spawner.channel).toBeNull();
		expect(spawner.requiredChannels).toEqual([]);
		expect(spawner.active).toBe(true);

		spawner.update();
		expect(spawned).toBe(1);

		spawner.setActive(false);
		spawner.update();
		expect(spawner.active).toBe(false);
		expect(spawner.getSignalState()).toBe(false);

		spawner.setActive(true);
		spawner.update();
		expect(spawned).toBe(2);
	});

	it('соблюдает интервал и лимит живых врагов рядом', () => {
		const target = new Player(100, 0);
		const enemies: Entity[] = [];
		let spawned = 0;
		const spawner = new Spawner(0, 0, {
			activationRadius: 500,
			countRadius: 200,
			maxAlive: 2,
			intervalTicks: 5,
			limitRetryTicks: 2,
			spawnAttempts: 1,
			world: openWorld(),
			getTarget: () => target,
			spawnEnemy: (x, y) => {
				spawned++;
				enemies.push(new DummyEnemy(x, y));
				return true;
			},
			getEntities: () => enemies,
		});

		spawner.update();
		expect(spawned).toBe(1);

		// Пауза между появлениями: интервал тиков, затем попытка.
		for (let i = 0; i < 5; i++) spawner.update();
		expect(spawned).toBe(1);
		spawner.update();
		expect(spawned).toBe(2);

		// Лимит 2: третьего нет, повтор через limitRetryTicks.
		for (let i = 0; i < 5; i++) spawner.update();
		spawner.update();
		expect(spawned).toBe(2);
		for (let i = 0; i < 5; i++) spawner.update();
		expect(spawned).toBe(2);

		// Один охранник погиб — спавнер снова выпускает врага.
		enemies[0].setHP(0);
		spawner.update();
		expect(spawned).toBe(3);
	});

	it('враги за радиусом учёта не считаются к лимиту', () => {
		const target = new Player(100, 0);
		const farEnemy = new DummyEnemy(1000, 0);
		let spawned = 0;
		const spawner = new Spawner(0, 0, {
			activationRadius: 500,
			countRadius: 200,
			maxAlive: 1,
			world: openWorld(),
			getTarget: () => target,
			spawnEnemy: () => {
				spawned++;
				return true;
			},
			getEntities: () => [farEnemy],
		});

		spawner.update();
		expect(spawned).toBe(1);
	});

	it('спавнит вокруг себя при игроке в радиусе и только на проходимой точке', () => {
		const target = new Player(150, 0);
		const positions: { x: number; y: number }[] = [];
		let passableCalls = 0;
		const world = {
			isPassable: () => {
				passableCalls++;
				// Первая точка — стена, вторая проходима.
				return passableCalls > 1;
			},
		} as unknown as WorldService;
		const spawner = new Spawner(0, 0, {
			activationRadius: 200,
			spawnRadiusMin: 48,
			spawnRadiusMax: 140,
			spawnAttempts: 4,
			world,
			getTarget: () => target,
			spawnEnemy: (x, y) => {
				positions.push({ x, y });
				return true;
			},
			getEntities: () => [],
		});

		spawner.update();
		expect(positions).toHaveLength(1);
		expect(passableCalls).toBe(2);
		const distance = Math.hypot(positions[0].x, positions[0].y);
		expect(distance).toBeGreaterThanOrEqual(48);
		expect(distance).toBeLessThanOrEqual(140);

		// Игрок вне радиуса активации — спавна нет.
		let farSpawns = 0;
		const farTarget = new Player(500, 0);
		const far = new Spawner(0, 0, {
			activationRadius: 200,
			world: openWorld(),
			getTarget: () => farTarget,
			spawnEnemy: () => {
				farSpawns++;
				return true;
			},
			getEntities: () => [],
		});
		far.update();
		expect(farSpawns).toBe(0);

		// Мёртвый игрок спавнер не будит.
		let deadSpawns = 0;
		const deadTarget = new Player(50, 0);
		deadTarget.setHP(0);
		const dead = new Spawner(0, 0, {
			activationRadius: 200,
			world: openWorld(),
			getTarget: () => deadTarget,
			spawnEnemy: () => {
				deadSpawns++;
				return true;
			},
			getEntities: () => [],
		});
		dead.update();
		expect(deadSpawns).toBe(0);

		// Если все попытки в стены, враг не создаётся.
		let blockedSpawns = 0;
		const blocked = new Spawner(0, 0, {
			activationRadius: 200,
			spawnAttempts: 8,
			world: { isPassable: () => false } as unknown as WorldService,
			getTarget: () => target,
			spawnEnemy: () => {
				blockedSpawns++;
				return true;
			},
			getEntities: () => [],
		});
		blocked.update();
		expect(blockedSpawns).toBe(0);
	});
});

describe('BunkerSpawner', () => {
	it('работает только при питании и тревоге, лимит 4 и пауза 90', () => {
		const entityWorld = new EntityWorld();
		const actor = new Player(0, 0);
		const target = new Player(100, 0);
		const enemies: Entity[] = [];
		let spawned = 0;
		const spawner = new BunkerSpawner(
			0,
			0,
			openWorld(),
			() => target,
			(x, y) => {
				spawned++;
				enemies.push(new DummyEnemy(x, y));
				return true;
			},
			() => enemies
		);
		const lever = new Switch(80, 80, {
			key: 'bunker_power_lever',
			channel: BUNKER_POWER_CHANNEL,
			kind: 'lever',
			defaultOn: true,
		});
		const alarm = new BunkerAlarm(30, 30);
		entityWorld.spawn(lever);
		entityWorld.spawn(alarm);
		entityWorld.spawn(spawner);
		const system = new MechanismSystem(entityWorld);

		// Питание есть, тревоги нет — охрана не появляется.
		system.update();
		expect(spawner.channel).toBe(BUNKER_POWER_CHANNEL);
		expect(spawner.requiredChannels).toEqual([
			BUNKER_POWER_CHANNEL,
			BUNKER_ALARM_CHANNEL,
		]);
		expect(spawner.active).toBe(false);
		spawner.update();
		expect(spawned).toBe(0);

		// Тревога без питания — тоже молчит.
		lever.interact(actor);
		alarm.raise(600);
		system.update();
		expect(spawner.active).toBe(false);
		spawner.update();
		expect(spawned).toBe(0);

		// Оба канала активны — спавнер держит до 4 охранников с паузой 90 тиков.
		lever.interact(actor);
		system.update();
		expect(spawner.active).toBe(true);
		spawner.update();
		expect(spawned).toBe(1);
		for (let i = 0; i < 3; i++) {
			for (let tick = 0; tick < 91; tick++) spawner.update();
		}
		expect(spawned).toBe(4);
		for (let tick = 0; tick < 91; tick++) spawner.update();
		expect(spawned).toBe(4);

		// Рубильник режет питание: канал гаснет, спавн невозможен.
		lever.interact(actor);
		system.update();
		expect(lever.isOn()).toBe(false);
		expect(spawner.active).toBe(false);
		spawner.update();
		expect(spawned).toBe(4);
	});
});
