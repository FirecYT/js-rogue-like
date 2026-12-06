import { afterEach, describe, expect, it } from 'vitest';
import Entity from '../src/entities/Entity';
import { EntityWorld } from '../src/core/EntityWorld';
import { MemoryCache } from '../src/entities/MemoryCache';
import { ChoiceGateSystem } from '../src/systems/ChoiceGateSystem';
import {
	PRICED_UPGRADES,
	LEVEL_UP_UPGRADES,
} from '../src/content/upgrades';
import { eventBus } from '../src/events/EventBus';
import type { FloatingTextSystem } from '../src/systems/FloatingTextSystem';
import type { ScreenManager } from '../src/ui/ScreenManager';
import type { WorldService } from '../src/services/WorldService';
import type Engine from '../src/components/Engine';

/** Управляемая сущность-заглушка для проверки выбора. */
class TestActor extends Entity {
	constructor(x = 0, y = 0) {
		super(x, y, 100);
		this.team = 'player';
	}
	render(): void {}
}

/** Заглушка мира: всё проходимо. */
function fakeWorld(): WorldService {
	return {
		config: { chunkSize: 16, tileSize: 32 },
		isPassable: () => true,
	} as unknown as WorldService;
}

/** Заглушка движка с размерами канваса. */
function fakeEngine(): Engine {
	return { canvas: { width: 1280, height: 720 } } as unknown as Engine;
}

/** Заглушка менеджера окон (окно в тестах не открывается). */
function fakeScreenManager(): ScreenManager {
	return {
		openWindow: () => {},
		closeWindow: () => {},
	} as unknown as ScreenManager;
}

/** Заглушка всплывающих текстов. */
function fakeFloatingText(): FloatingTextSystem {
	return { add: () => {} } as unknown as FloatingTextSystem;
}

/** Все созданные системы: отписываем от шины после каждого теста. */
const systems: ChoiceGateSystem[] = [];

/** Собирает систему темпа с заглушками. */
function createSystem(world: EntityWorld, actor: TestActor): ChoiceGateSystem {
	const system = new ChoiceGateSystem(
		world,
		fakeWorld(),
		fakeScreenManager(),
		fakeEngine(),
		fakeFloatingText(),
		() => actor
	);
	systems.push(system);
	return system;
}

/**
 * Гейт темпа: страховочные обломки памяти и учёт осмысленных выборов.
 */
describe('Гейт осмысленных выборов', () => {
	afterEach(() => {
		for (const system of systems) system.dispose();
		systems.length = 0;
	});

	it('ставит обломок памяти, если выборов нет 130 секунд', () => {
		const world = new EntityWorld();
		const actor = new TestActor();
		world.spawn(actor);
		const system = createSystem(world, actor);

		for (let i = 0; i < 130 * 60; i++) system.update();

		const caches = world.all.filter(
			(entity): entity is MemoryCache => entity instanceof MemoryCache
		);
		expect(caches).toHaveLength(1);
		expect(system.getSummary().decisions).toBe(0);
		expect(system.getSummary().expected).toBe(1);
	});

	it('не ставит обломок, когда выборов хватает по графику', () => {
		const world = new EntityWorld();
		const actor = new TestActor();
		world.spawn(actor);
		const system = createSystem(world, actor);

		for (let i = 0; i < 6; i++) {
			eventBus.emit('levelUpChoice', {
				entity: actor,
				upgradeId: 'weapon_damage',
				label: 'Калибровка',
				source: 'level',
			});
		}
		for (let i = 0; i < 130 * 60; i++) system.update();

		expect(system.getSummary().decisions).toBe(6);
		expect(
			world.all.filter((entity) => entity instanceof MemoryCache)
		).toHaveLength(0);
	});

	it('применяет выбранную программу, убирает обломок и считает выбор', () => {
		const world = new EntityWorld();
		const actor = new TestActor();
		const cache = new MemoryCache(120, 0);
		world.spawn(actor);
		world.spawn(cache);
		const system = createSystem(world, actor);
		const option = PRICED_UPGRADES.find(
			(item) => item.id === 'glass_cannon'
		);
		expect(option).toBeDefined();

		system.applyCacheChoice(cache, option!, actor);

		expect(actor.maxHP).toBe(40);
		expect(world.all.includes(cache)).toBe(false);
		const summary = system.getSummary();
		expect(summary.decisions).toBe(1);
		expect(summary.byKind.cache).toBe(1);
	});

	it('заменяет обломок, который игрок не вскрыл за две минуты', () => {
		const world = new EntityWorld();
		const actor = new TestActor();
		world.spawn(actor);
		const system = createSystem(world, actor);

		for (let i = 0; i < 130 * 60; i++) system.update();
		const first = world.all.find(
			(entity): entity is MemoryCache => entity instanceof MemoryCache
		);
		expect(first).toBeDefined();

		for (let i = 0; i < 120 * 60 + 2; i++) system.update();

		expect(world.all.includes(first!)).toBe(false);
		expect(
			world.all.filter((entity) => entity instanceof MemoryCache)
		).toHaveLength(1);
		expect(system.getSummary().caches).toBe(2);
	});

	it('не выдаёт больше четырёх обломков за забег', () => {
		const world = new EntityWorld();
		const actor = new TestActor();
		world.spawn(actor);
		const system = createSystem(world, actor);

		for (let i = 0; i < 60 * 60 * 60; i++) system.update();

		const summary = system.getSummary();
		expect(summary.caches).toBe(4);
		expect(
			world.all.filter((entity) => entity instanceof MemoryCache).length
		).toBeLessThanOrEqual(1);
	});

	it('обломок предлагает только программы с ценой', () => {
		expect(PRICED_UPGRADES.length).toBeGreaterThanOrEqual(3);
		for (const option of PRICED_UPGRADES) {
			expect(option.tradeoff).toBe(true);
			expect(LEVEL_UP_UPGRADES).toContain(option);
		}
	});
});
