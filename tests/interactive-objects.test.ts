import { describe, expect, it } from 'vitest';
import Entity from '../src/entities/Entity';
import { Door } from '../src/entities/Door';
import { Switch } from '../src/entities/Switch';
import { Note } from '../src/entities/Note';
import { TeleportPad } from '../src/entities/TeleportPad';
import { MechanismSystem } from '../src/systems/MechanismSystem';
import { InteractSystem } from '../src/systems/InteractSystem';
import {
	isMechanismSink,
	isMechanismSource,
	type MechanismSink,
} from '../src/types/Mechanism';
import { InputMapper } from '../src/input/InputMapper';
import { EntityWorld } from '../src/core/EntityWorld';
import { WorldStateService } from '../src/services/WorldStateService';
import type { WorldService } from '../src/services/WorldService';
import { TILES } from '../src/map/Types';

/** Мир без стен с записью изменённых тайлов и настраиваемой проходимостью. */
class FakeWorld {
	public readonly config = { chunkSize: 16, tileSize: 32 };
	public readonly changed = new Map<string, number>();
	private readonly blocked = new Set<string>();
	public chunksLoaded = true;

	public setTileAtTile(tileX: number, tileY: number, tile: number): boolean {
		this.changed.set(`${tileX}:${tileY}`, tile);
		return true;
	}

	public tileAt(tileX: number, tileY: number): number | undefined {
		return this.changed.get(`${tileX}:${tileY}`);
	}

	public block(tileX: number, tileY: number): void {
		this.blocked.add(`${tileX}:${tileY}`);
	}

	public isPassable(worldX: number, worldY: number): boolean {
		const tileX = Math.floor(worldX / 32);
		const tileY = Math.floor(worldY / 32);
		return !this.blocked.has(`${tileX}:${tileY}`);
	}

	public isChunkLoadedAt(): boolean {
		return this.chunksLoaded;
	}

	public worldToTile(worldX: number, worldY: number): {
		tileX: number;
		tileY: number;
	} {
		return {
			tileX: Math.floor(worldX / 32),
			tileY: Math.floor(worldY / 32),
		};
	}

	public tileToWorld(
		tileX: number,
		tileY: number
	): { x: number; y: number } {
		return { x: tileX * 32 + 16, y: tileY * 32 + 16 };
	}
}

function makeWorld(): FakeWorld {
	return new FakeWorld();
}

function asWorldService(world: FakeWorld): WorldService {
	return world as unknown as WorldService;
}

/** Конкретное тело-заглушка: Entity абстрактна. */
class TestBody extends Entity {
	constructor(x: number, y: number) {
		super(x, y, 10);
		this.width = 16;
		this.height = 16;
		this.solid = true;
	}

	render(): void {
		// Заглушка: отрисовка в тестах не нужна.
	}
}

function solidBody(x: number, y: number): Entity {
	return new TestBody(x, y);
}

/** Потребитель-заглушка для проверки AND и предиката сети. */
class TestSink extends Entity implements MechanismSink {
	public readonly requiredChannels: readonly string[];
	public state = false;
	public predicate = true;
	public readonly applied: boolean[] = [];

	constructor(x: number, y: number, requiredChannels: readonly string[]) {
		super(x, y, 10);
		this.requiredChannels = requiredChannels;
	}

	canAcceptSignal(): boolean {
		return this.predicate;
	}

	getSignalState(): boolean {
		return this.state;
	}

	applySignal(active: boolean): void {
		this.state = active;
		this.applied.push(active);
	}

	render(): void {
		// Заглушка: отрисовка не нужна.
	}
}

describe('Door', () => {
	it('перекрывает проём тайлами и сохраняет состояние', () => {
		const world = makeWorld();
		const state = new WorldStateService();
		const door = new Door(
			{ tileX: 2, tileY: 3, width: 2, height: 1 },
			{
				key: 'test_door',
				worldService: asWorldService(world),
				worldState: state,
				defaultOpen: false,
			}
		);
		expect(door.isClosed()).toBe(true);
		expect(world.tileAt(2, 3)).toBe(TILES.WALL);
		expect(world.tileAt(3, 3)).toBe(TILES.WALL);
		expect(door.interactLabel).toContain('Открыть');

		door.interact(solidBody(0, 0));
		expect(door.isOpen()).toBe(true);
		expect(world.tileAt(2, 3)).toBe(TILES.FLOOR);
		expect(world.tileAt(3, 3)).toBe(TILES.FLOOR);
		expect(state.getDoorOpen('test_door')).toBe(true);

		const restored = new WorldStateService();
		restored.restore(state.snapshot());
		const secondWorld = makeWorld();
		const second = new Door(
			{ tileX: 2, tileY: 3, width: 2, height: 1 },
			{
				key: 'test_door',
				worldService: asWorldService(secondWorld),
				worldState: restored,
				defaultOpen: false,
			}
		);
		expect(second.isOpen()).toBe(true);
		expect(secondWorld.tileAt(2, 3)).toBe(TILES.FLOOR);
	});

	it('не закрывается, если проём занят телом', () => {
		const world = makeWorld();
		const body = solidBody(3 * 32 + 32, 3 * 32 + 16);
		const door = new Door(
			{ tileX: 2, tileY: 3, width: 2, height: 1 },
			{
				key: 'blocked_door',
				worldService: asWorldService(world),
				defaultOpen: true,
				occupants: () => [body],
			}
		);
		expect(door.setOpen(false)).toBe(false);
		expect(door.isOpen()).toBe(true);
		body.x = 1000;
		expect(door.setOpen(false)).toBe(true);
		expect(door.isClosed()).toBe(true);
	});
});

describe('Switch и MechanismSystem', () => {
	it('рычаг открывает дверь по каналу, обратной связи двери нет', () => {
		const world = makeWorld();
		const state = new WorldStateService();
		const entityWorld = new EntityWorld();
		const door = new Door(
			{ tileX: 4, tileY: 4, width: 1, height: 2 },
			{
				key: 'gate',
				channel: 'gate_channel',
				worldService: asWorldService(world),
				worldState: state,
				defaultOpen: false,
			}
		);
		const lever = new Switch(4 * 32 + 90, 4 * 32 + 16, {
			key: 'gate_lever',
			channel: 'gate_channel',
			kind: 'lever',
			defaultOn: false,
			worldState: state,
		});
		entityWorld.spawn(door);
		entityWorld.spawn(lever);
		const system = new MechanismSystem(entityWorld);

		system.update();
		expect(door.isClosed()).toBe(true);
		expect(system.getChannelSignal('gate_channel')).toBe(false);

		lever.interact(solidBody(0, 0));
		expect(lever.isOn()).toBe(true);
		expect(state.getSwitchState('gate_lever')).toBe(true);
		system.update();
		expect(door.isOpen()).toBe(true);
		expect(world.tileAt(4, 4)).toBe(TILES.FLOOR);
		expect(system.getChannelSignal('gate_channel')).toBe(true);

		// Прямое закрытие двери больше не меняет рычаг, сеть возвращает уровень.
		door.interact(solidBody(0, 0));
		expect(door.isClosed()).toBe(true);
		expect(lever.isOn()).toBe(true);
		system.update();
		expect(door.isOpen()).toBe(true);
	});

	it('при первом тике применяет состояние рычага к двери', () => {
		const world = makeWorld();
		const entityWorld = new EntityWorld();
		const door = new Door(
			{ tileX: 2, tileY: 2, width: 1, height: 1 },
			{
				key: 'd2',
				channel: 'ch',
				worldService: asWorldService(world),
				defaultOpen: false,
			}
		);
		const lever = new Switch(80, 80, {
			key: 'l2',
			channel: 'ch',
			kind: 'lever',
			defaultOn: true,
		});
		entityWorld.spawn(door);
		entityWorld.spawn(lever);
		new MechanismSystem(entityWorld).update();
		expect(door.isOpen()).toBe(true);
		expect(world.tileAt(2, 2)).toBe(TILES.FLOOR);
	});

	it('один канал управляет несколькими потребителями, источники складываются по OR', () => {
		const world = makeWorld();
		const entityWorld = new EntityWorld();
		const doorA = new Door(
			{ tileX: 1, tileY: 1, width: 1, height: 1 },
			{
				key: 'door_a',
				channel: 'shared',
				worldService: asWorldService(world),
			}
		);
		const doorB = new Door(
			{ tileX: 3, tileY: 1, width: 1, height: 1 },
			{
				key: 'door_b',
				channel: 'shared',
				worldService: asWorldService(world),
			}
		);
		const pad = new TeleportPad(5 * 32 + 16, 1 * 32 + 16, {
			channel: 'shared',
			targetX: 7 * 32 + 16,
			targetY: 1 * 32 + 16,
			worldService: asWorldService(world),
		});
		const leverA = new Switch(32, 96, {
			key: 'lever_a',
			channel: 'shared',
			kind: 'lever',
		});
		const leverB = new Switch(64, 96, {
			key: 'lever_b',
			channel: 'shared',
			kind: 'lever',
		});
		for (const entity of [doorA, doorB, pad, leverA, leverB]) {
			entityWorld.spawn(entity);
		}
		const system = new MechanismSystem(entityWorld);
		const actor = solidBody(0, 0);

		system.update();
		expect(doorA.isClosed()).toBe(true);
		expect(doorB.isClosed()).toBe(true);
		expect(pad.canInteract()).toBe(false);

		leverA.interact(actor);
		system.update();
		expect(doorA.isOpen()).toBe(true);
		expect(doorB.isOpen()).toBe(true);
		expect(pad.canInteract()).toBe(true);

		// Второй источник держит канал, даже когда первый выключен.
		leverB.interact(actor);
		system.update();
		leverA.interact(actor);
		system.update();
		expect(system.getChannelSignal('shared')).toBe(true);
		expect(doorA.isOpen()).toBe(true);
		expect(pad.canInteract()).toBe(true);

		leverB.interact(actor);
		system.update();
		expect(system.getChannelSignal('shared')).toBe(false);
		expect(doorA.isClosed()).toBe(true);
		expect(doorB.isClosed()).toBe(true);
		expect(pad.canInteract()).toBe(false);
	});

	it('кнопка даёт импульс 120 тиков и перезапускает его без сложения', () => {
		const world = makeWorld();
		const state = new WorldStateService();
		const entityWorld = new EntityWorld();
		const door = new Door(
			{ tileX: 2, tileY: 2, width: 1, height: 1 },
			{
				key: 'pulse_door',
				channel: 'pulse_ch',
				worldService: asWorldService(world),
			}
		);
		const button = new Switch(80, 80, {
			key: 'pulse_button',
			channel: 'pulse_ch',
			kind: 'button',
			worldState: state,
		});
		entityWorld.spawn(door);
		entityWorld.spawn(button);
		const system = new MechanismSystem(entityWorld);
		const actor = solidBody(0, 0);
		expect(button.signalMode).toBe('pulse');
		expect(button.impulseTicks).toBe(120);

		button.interact(actor);
		expect(button.isSignalActive()).toBe(true);
		expect(state.getSwitchState('pulse_button')).toBeUndefined();
		system.update();
		expect(door.isOpen()).toBe(true);

		for (let i = 0; i < 60; i++) button.update();
		system.update();
		expect(door.isOpen()).toBe(true);

		// Повторное нажатие сбрасывает таймер на полные 120 тиков.
		button.interact(actor);
		for (let i = 0; i < 119; i++) button.update();
		expect(button.isSignalActive()).toBe(true);
		system.update();
		expect(door.isOpen()).toBe(true);

		button.update();
		expect(button.isSignalActive()).toBe(false);
		system.update();
		expect(door.isClosed()).toBe(true);
	});

	it('длительность импульса кнопки настраивается', () => {
		const world = makeWorld();
		const entityWorld = new EntityWorld();
		const door = new Door(
			{ tileX: 2, tileY: 2, width: 1, height: 1 },
			{
				key: 'short_door',
				channel: 'short_ch',
				worldService: asWorldService(world),
			}
		);
		const button = new Switch(80, 80, {
			key: 'short_button',
			channel: 'short_ch',
			kind: 'button',
			impulseTicks: 3,
		});
		entityWorld.spawn(door);
		entityWorld.spawn(button);
		const system = new MechanismSystem(entityWorld);

		button.interact(solidBody(0, 0));
		system.update();
		expect(door.isOpen()).toBe(true);
		button.update();
		button.update();
		expect(button.isSignalActive()).toBe(true);
		button.update();
		expect(button.isSignalActive()).toBe(false);
		system.update();
		expect(door.isClosed()).toBe(true);
	});

	it('рычаг вещает уровень сразу в несколько каналов', () => {
		const world = makeWorld();
		const entityWorld = new EntityWorld();
		const doorA = new Door(
			{ tileX: 2, tileY: 2, width: 1, height: 1 },
			{
				key: 'multi_a',
				channel: 'chan_a',
				worldService: asWorldService(world),
			}
		);
		const doorB = new Door(
			{ tileX: 3, tileY: 2, width: 1, height: 1 },
			{
				key: 'multi_b',
				channel: 'chan_b',
				worldService: asWorldService(world),
			}
		);
		const lever = new Switch(80, 80, {
			key: 'multi_lever',
			channel: 'chan_a',
			channels: ['chan_b', 'chan_a'],
			kind: 'lever',
			defaultOn: false,
		});
		entityWorld.spawn(doorA);
		entityWorld.spawn(doorB);
		entityWorld.spawn(lever);
		const system = new MechanismSystem(entityWorld);
		const actor = solidBody(0, 0);

		expect(lever.channel).toBe('chan_a');
		expect(lever.channels).toEqual(['chan_b', 'chan_a']);
		system.update();
		expect(doorA.isClosed()).toBe(true);
		expect(doorB.isClosed()).toBe(true);

		lever.interact(actor);
		system.update();
		expect(doorA.isOpen()).toBe(true);
		expect(doorB.isOpen()).toBe(true);

		lever.interact(actor);
		system.update();
		expect(doorA.isClosed()).toBe(true);
		expect(doorB.isClosed()).toBe(true);
	});

	it('потребителю нужны все каналы (AND) и его предикат', () => {
		const entityWorld = new EntityWorld();
		const leverA = new Switch(32, 32, {
			key: 'a',
			channel: 'chan_a',
			kind: 'lever',
		});
		const leverB = new Switch(64, 32, {
			key: 'b',
			channel: 'chan_b',
			kind: 'lever',
		});
		const sink = new TestSink(96, 32, ['chan_a', 'chan_b']);
		for (const entity of [leverA, leverB, sink]) {
			entityWorld.spawn(entity);
		}
		const system = new MechanismSystem(entityWorld);
		const actor = solidBody(0, 0);

		system.update();
		expect(sink.state).toBe(false);
		leverA.interact(actor);
		system.update();
		expect(sink.state).toBe(false);

		leverB.interact(actor);
		system.update();
		expect(sink.state).toBe(true);

		sink.predicate = false;
		system.update();
		expect(sink.state).toBe(false);

		sink.predicate = true;
		system.update();
		expect(sink.state).toBe(true);
	});

	it('подхватывает сущности, появившиеся позже, и убирает удалённые', () => {
		const world = makeWorld();
		const entityWorld = new EntityWorld();
		const lever = new Switch(32, 32, {
			key: 'late_lever',
			channel: 'late',
			kind: 'lever',
			defaultOn: true,
		});
		entityWorld.spawn(lever);
		const system = new MechanismSystem(entityWorld);
		system.update();
		expect(system.getChannelSignal('late')).toBe(true);

		const door = new Door(
			{ tileX: 3, tileY: 3, width: 1, height: 1 },
			{
				key: 'late_door',
				channel: 'late',
				worldService: asWorldService(world),
				defaultOpen: false,
			}
		);
		entityWorld.spawn(door);
		system.update();
		expect(door.isOpen()).toBe(true);

		entityWorld.remove(lever);
		system.update();
		expect(system.getChannelSignal('late')).toBe(false);
		expect(door.isClosed()).toBe(true);
	});

	it('закрытая телом дверь закрывается, как только проём освободился', () => {
		const world = makeWorld();
		const entityWorld = new EntityWorld();
		const body = solidBody(3 * 32 + 16, 3 * 32 + 16);
		const door = new Door(
			{ tileX: 3, tileY: 3, width: 2, height: 1 },
			{
				key: 'blocked',
				channel: 'blocked_ch',
				worldService: asWorldService(world),
				defaultOpen: true,
				occupants: () => entityWorld.all,
			}
		);
		const lever = new Switch(32, 32, {
			key: 'blocked_lever',
			channel: 'blocked_ch',
			kind: 'lever',
			defaultOn: true,
		});
		entityWorld.spawn(body);
		entityWorld.spawn(door);
		entityWorld.spawn(lever);
		const system = new MechanismSystem(entityWorld);

		lever.interact(solidBody(0, 0));
		system.update();
		expect(door.isOpen()).toBe(true);

		body.x = 1000;
		system.update();
		expect(door.isClosed()).toBe(true);
	});

	it('старые ключи кнопок читаются рычагами из сейва', () => {
		const world = makeWorld();
		const state = new WorldStateService();
		state.setSwitchState('lab_base_switch', false);
		state.setDoorOpen('lab_base', true);
		const entityWorld = new EntityWorld();
		const lever = new Switch(80, 80, {
			key: 'lab_base_switch',
			channel: 'lab_base',
			kind: 'lever',
			defaultOn: true,
			worldState: state,
		});
		const door = new Door(
			{ tileX: 2, tileY: 2, width: 1, height: 1 },
			{
				key: 'lab_base',
				channel: 'lab_base',
				worldService: asWorldService(world),
				worldState: state,
				defaultOpen: true,
			}
		);
		entityWorld.spawn(lever);
		entityWorld.spawn(door);
		expect(lever.isOn()).toBe(false);
		expect(door.isOpen()).toBe(true);

		new MechanismSystem(entityWorld).update();
		expect(door.isClosed()).toBe(true);
		expect(state.getDoorOpen('lab_base')).toBe(false);
	});

	it('структурные guard-ы отличают источники и потребителей', () => {
		const lever = new Switch(0, 0, { key: 'guard_lever', channel: 'g' });
		const door = new Door(
			{ tileX: 0, tileY: 0, width: 1, height: 1 },
			{
				key: 'guard_door',
				channel: 'g',
				worldService: asWorldService(makeWorld()),
			}
		);
		const pad = new TeleportPad(0, 0, {
			channel: 'g',
			targetX: 0,
			targetY: 0,
		});
		expect(isMechanismSource(lever)).toBe(true);
		expect(isMechanismSource(door)).toBe(false);
		expect(isMechanismSink(door)).toBe(true);
		expect(isMechanismSink(pad)).toBe(true);
		expect(isMechanismSink(lever)).toBe(false);
		expect(isMechanismSource({})).toBe(false);
		expect(isMechanismSink(null)).toBe(false);
	});
});

describe('Note', () => {
	it('пустой текст не открывает окно и не отмечает прочтение', () => {
		const state = new WorldStateService();
		let opened = 0;
		const note = new Note(10, 10, {
			id: 'empty',
			title: 'Пусто',
			text: '   \n  ',
			worldState: state,
		});
		note.onRead = () => opened++;
		expect(note.hasText()).toBe(false);
		expect(note.interactLabel).toBe('Пустая записка');
		note.interact(solidBody(0, 0));
		expect(opened).toBe(0);
		expect(state.isNoteRead('empty')).toBe(false);
	});

	it('открывает окно, отмечает прочтение и помнит его после загрузки', () => {
		const state = new WorldStateService();
		let opened = 0;
		const note = new Note(10, 10, {
			id: 'memo',
			title: 'Памятка',
			text: 'Первая строка.\n\nВторая строка.',
			worldState: state,
		});
		note.onRead = () => opened++;
		note.interact(solidBody(0, 0));
		expect(opened).toBe(1);
		expect(state.isNoteRead('memo')).toBe(true);

		const restored = new WorldStateService();
		restored.restore(state.snapshot());
		const again = new Note(0, 0, {
			id: 'memo',
			title: 'Памятка',
			text: 'Текст',
			worldState: restored,
		});
		expect(again.isRead()).toBe(true);
	});
});

describe('TeleportPad', () => {
	it('переносит тело на безопасный тайл после загрузки цели', () => {
		const world = makeWorld();
		world.block(5, 5);
		world.block(4, 5);
		world.block(6, 5);
		world.block(5, 4);
		world.block(5, 6);
		const pad = new TeleportPad(0, 0, {
			targetX: 5 * 32 + 16,
			targetY: 5 * 32 + 16,
			worldService: asWorldService(world),
		});
		const body = solidBody(0, 0);
		pad.interact(body);
		expect(body.x).toBe(5 * 32 + 16);
		expect(body.y).toBe(5 * 32 + 16);
		pad.update();
		expect(world.isPassable(body.x, body.y)).toBe(true);
	});

	it('сообщает о переносе колбэком (камера и эффекты)', () => {
		const world = makeWorld();
		const pad = new TeleportPad(1 * 32 + 16, 1 * 32 + 16, {
			targetX: 3 * 32 + 16,
			targetY: 3 * 32 + 16,
			worldService: asWorldService(world),
		});
		const body = solidBody(1 * 32 + 16, 1 * 32 + 16);
		const calls: string[] = [];
		pad.onTeleport = (actor, source) => {
			calls.push(`${Math.round(actor.x)}:${Math.round(actor.y)}:${source === pad}`);
		};
		pad.interact(body);
		expect(calls).toEqual([`${3 * 32 + 16}:${3 * 32 + 16}:true`]);
	});

	it('ждёт загрузки чанка и не двигает плиту до неё', () => {
		const world = makeWorld();
		world.chunksLoaded = false;
		world.block(2, 2);
		const pad = new TeleportPad(2 * 32 + 16, 2 * 32 + 16, {
			targetX: 0,
			targetY: 0,
			worldService: asWorldService(world),
		});
		pad.update();
		expect(pad.x).toBe(2 * 32 + 16);
		world.chunksLoaded = true;
		pad.update();
		expect(world.isPassable(pad.x, pad.y)).toBe(true);
		expect(Math.abs(pad.x - (2 * 32 + 16)) + Math.abs(pad.y - (2 * 32 + 16))).toBeGreaterThan(0);
	});

	it('плита с каналом активна только при сигнале сети', () => {
		const world = makeWorld();
		const entityWorld = new EntityWorld();
		const targetX = 3 * 32 + 16;
		const targetY = 3 * 32 + 16;
		const pad = new TeleportPad(1 * 32 + 16, 1 * 32 + 16, {
			channel: 'pad_channel',
			targetX,
			targetY,
			worldService: asWorldService(world),
		});
		const lever = new Switch(80, 80, {
			key: 'pad_lever',
			channel: 'pad_channel',
			kind: 'lever',
		});
		entityWorld.spawn(pad);
		entityWorld.spawn(lever);
		const system = new MechanismSystem(entityWorld);
		const body = solidBody(1 * 32 + 16, 1 * 32 + 16);

		system.update();
		expect(pad.canInteract()).toBe(false);
		pad.interact(body);
		expect(body.x).toBe(1 * 32 + 16);
		expect(body.y).toBe(1 * 32 + 16);

		lever.interact(body);
		system.update();
		expect(pad.canInteract()).toBe(true);
		pad.interact(body);
		expect(body.x).toBe(targetX);
		expect(body.y).toBe(targetY);

		lever.interact(body);
		system.update();
		expect(pad.canInteract()).toBe(false);
	});
});

describe('InteractSystem', () => {
	it('выбирает ближайший объект: записка у двери важнее двери', () => {
		const world = makeWorld();
		const entityWorld = new EntityWorld();
		const state = new WorldStateService();
		// Дверь 4×1 в мире раньше записки: её большой радиус накрывает записку.
		const door = new Door(
			{ tileX: 10, tileY: 10, width: 4, height: 1 },
			{
				key: 'city_door_test',
				label: 'Дверь здания',
				defaultOpen: true,
				worldService: asWorldService(world),
				worldState: state,
			}
		);
		const note = new Note(door.x + 50, door.y, {
			id: 'city_note_test',
			title: 'Объявление',
			text: 'Текст объявления',
			worldState: state,
		});
		let read = 0;
		note.onRead = () => read++;
		entityWorld.spawn(door);
		entityWorld.spawn(note);

		const actor = solidBody(note.x, note.y);
		let pressing = false;
		const input = {
			isPressed: () => pressing,
		} as unknown as InputMapper;
		const system = new InteractSystem(entityWorld, () => actor, input);

		system.update();
		expect(system.getInteractInRange()).toBe(note);

		pressing = true;
		system.update();
		expect(read).toBe(1);
		expect(door.isOpen()).toBe(true);
	});

	it('дверь на канале не предлагает E: ей управляет кнопка', () => {
		const world = makeWorld();
		const entityWorld = new EntityWorld();
		const channelDoor = new Door(
			{ tileX: 2, tileY: 2, width: 2, height: 1 },
			{
				key: 'city_door_channel',
				channel: 'city_door_0_0',
				defaultOpen: true,
				worldService: asWorldService(world),
			}
		);
		entityWorld.spawn(channelDoor);
		const actor = solidBody(channelDoor.x, channelDoor.y);
		const idleInput = {
			isPressed: () => false,
		} as unknown as InputMapper;
		const system = new InteractSystem(
			entityWorld,
			() => actor,
			idleInput
		);
		system.update();
		expect(system.getInteractInRange()).toBeNull();

		// Дверь без канала (ворота бункера, дома руин) по-прежнему открывается по E.
		const gate = new Door(
			{ tileX: 6, tileY: 6, width: 2, height: 1 },
			{
				key: 'bunker_gate_test',
				defaultOpen: false,
				worldService: asWorldService(world),
			}
		);
		entityWorld.spawn(gate);
		actor.x = gate.x;
		actor.y = gate.y;
		system.update();
		expect(system.getInteractInRange()).toBe(gate);
		expect(gate.canInteract()).toBe(true);
		expect(channelDoor.canInteract()).toBe(false);
	});
});
