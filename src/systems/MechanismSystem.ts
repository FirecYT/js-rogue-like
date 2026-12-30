import type { ISystem } from '../core/interfaces';
import { UpdatePhase } from '../core/interfaces';
import type { EntityWorld } from '../core/EntityWorld';
import {
	isMechanismSink,
	isMechanismSource,
	type MechanismSink,
} from '../types/Mechanism';

/**
 * Сеть механизмов: каждый тик собирает источники и потребителей по каналам,
 * считает сигнал канала как OR активных источников и применяет его
 * потребителям (AND по каналам и собственный предикат).
 *
 * Работает в pull-режиме: сущности из подгруженных чанков и песочницы
 * подхватываются без подписок. Если потребитель не смог применить сигнал
 * (дверь блокирует тело в проёме), попытка повторится на следующем тике.
 */
export class MechanismSystem implements ISystem {
	public readonly phase = UpdatePhase.Spawner;
	public enabled = true;

	private signals = new Map<string, boolean>();

	/**
	 * @param entityWorld - Контейнер сущностей мира
	 */
	constructor(private readonly entityWorld: EntityWorld) {}

	update(): void {
		const signals = new Map<string, boolean>();
		for (const entity of this.entityWorld.all) {
			if (entity.isDead() || !isMechanismSource(entity)) continue;
			const active = entity.isSignalActive();
			for (const channel of entity.channels) {
				const current = signals.get(channel) ?? false;
				signals.set(channel, current || active);
			}
		}
		this.signals = signals;

		for (const entity of this.entityWorld.all) {
			if (entity.isDead() || !isMechanismSink(entity)) continue;
			const sink: MechanismSink = entity;
			if (sink.requiredChannels.length === 0) continue;
			const channelsActive = sink.requiredChannels.every(
				(channel) => signals.get(channel) === true
			);
			const accepted = sink.canAcceptSignal ? sink.canAcceptSignal() : true;
			const desired = channelsActive && accepted;
			if (sink.getSignalState() !== desired) {
				sink.applySignal(desired);
			}
		}
	}

	/**
	 * Текущий сигнал канала по последнему расчёту сети.
	 * @param channel - Имя канала
	 */
	getChannelSignal(channel: string): boolean {
		return this.signals.get(channel) === true;
	}

	/** Освобождение ресурсов. */
	dispose(): void {
		this.signals.clear();
	}
}
