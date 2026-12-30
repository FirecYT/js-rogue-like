import { describe, expect, it } from 'vitest';
import Entity from '../src/entities/Entity';
import { Door } from '../src/entities/Door';
import { Switch } from '../src/entities/Switch';
import { Note } from '../src/entities/Note';
import { TeleportPad } from '../src/entities/TeleportPad';
import { DoorLinkSystem } from '../src/systems/DoorLinkSystem';
import { InteractSystem } from '../src/systems/InteractSystem';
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

describe('Switch и DoorLinkSystem', () => {
	it('связывает переключатель и дверь по каналу в обе стороны', () => {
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
		const system = new DoorLinkSystem(entityWorld);

		system.update();
		expect(door.isClosed()).toBe(true);

		lever.interact(solidBody(0, 0));
		expect(lever.isOn()).toBe(true);
		expect(door.isOpen()).toBe(true);
		expect(world.tileAt(4, 4)).toBe(TILES.FLOOR);

		// Прямое открытие/закрытие двери возвращает состояние рычагу.
		door.interact(solidBody(0, 0));
		expect(door.isClosed()).toBe(true);
		expect(lever.isOn()).toBe(false);
		expect(state.getSwitchState('gate_lever')).toBe(false);
	});

	it('при связывании применяет состояние переключателя к двери', () => {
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
		const button = new Switch(80, 80, {
			key: 'b2',
			channel: 'ch',
			kind: 'button',
			defaultOn: true,
		});
		entityWorld.spawn(door);
		entityWorld.spawn(button);
		new DoorLinkSystem(entityWorld).update();
		expect(door.isOpen()).toBe(true);
		expect(world.tileAt(2, 2)).toBe(TILES.FLOOR);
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
