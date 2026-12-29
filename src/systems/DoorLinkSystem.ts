import type { ISystem } from '../core/interfaces';
import { UpdatePhase } from '../core/interfaces';
import type { EntityWorld } from '../core/EntityWorld';
import { Door } from '../entities/Door';
import { Switch } from '../entities/Switch';

/**
 * Связывает переключатели (`Switch`) с дверями (`Door`) по общему каналу:
 * оборачивает `onChange` переключателя (сохраняя прежний обработчик),
 * применяет начальное состояние к дверям и обновляет их при переключении.
 * Работает с сущностями, появившимися позже (подгрузка чанков, песочница).
 */
export class DoorLinkSystem implements ISystem {
	public readonly phase = UpdatePhase.Spawner;
	public enabled = true;

	private readonly wrapped = new WeakSet<Switch>();
	private readonly wrappedDoors = new WeakSet<Door>();
	private readonly synced = new WeakSet<Door>();
	private readonly channelDoors = new Map<string, Set<Door>>();
	private readonly channelSwitches = new Map<string, Set<Switch>>();

	/**
	 * @param entityWorld - Контейнер сущностей мира
	 */
	constructor(private readonly entityWorld: EntityWorld) {}

	update(): void {
		const switches = new Map<string, Switch[]>();
		const doors = new Map<string, Door[]>();
		this.channelDoors.clear();
		this.channelSwitches.clear();

		for (const entity of this.entityWorld.all) {
			if (entity instanceof Switch && entity.channel) {
				const list = switches.get(entity.channel) ?? [];
				list.push(entity);
				switches.set(entity.channel, list);
				const set =
					this.channelSwitches.get(entity.channel) ?? new Set<Switch>();
				set.add(entity);
				this.channelSwitches.set(entity.channel, set);
			} else if (entity instanceof Door && entity.channel) {
				const list = doors.get(entity.channel) ?? [];
				list.push(entity);
				const set = this.channelDoors.get(entity.channel) ?? new Set<Door>();
				set.add(entity);
				this.channelDoors.set(entity.channel, set);
				doors.set(entity.channel, list);
			}
		}

		for (const [channel, list] of switches) {
			for (const sw of list) {
				if (!this.wrapped.has(sw)) {
					this.wrapped.add(sw);
					const previous = sw.onChange;
					sw.onChange = (on, actor, source) => {
						previous?.(on, actor, source);
						const linked = this.channelDoors.get(channel);
						if (!linked) return;
						for (const door of linked) door.setOpen(on, actor);
					};
				}
			}
		}

		for (const [channel, list] of doors) {
			for (const door of list) {
				if (!this.wrappedDoors.has(door)) {
					this.wrappedDoors.add(door);
					const previous = door.onStateChange;
					door.onStateChange = (open, source) => {
						previous?.(open, source);
						const linked = this.channelSwitches.get(channel);
						if (!linked) return;
						for (const sw of linked) sw.setOn(open, null);
					};
				}
			}
		}

		// Связка применяет состояние переключателя к двери при их появлении.
		for (const [channel, doorList] of doors) {
			const switchList = switches.get(channel);
			if (!switchList?.length) continue;
			const state = switchList[0].isOn();
			for (const door of doorList) {
				if (this.synced.has(door)) continue;
				this.synced.add(door);
				door.setOpen(state, null);
			}
		}
	}

	/** Освобождение ресурсов. */
	dispose(): void {
		this.channelDoors.clear();
		this.channelSwitches.clear();
	}
}
