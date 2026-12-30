import { describe, expect, it } from 'vitest';
import { EntityWorld } from '../src/core/EntityWorld';
import { SecurityCamera } from '../src/entities/SecurityCamera';
import {
	BunkerAlarm,
	BUNKER_ALARM_CHANNEL,
	BUNKER_ALARM_ON_CUT_TICKS,
	BUNKER_POWER_CHANNEL,
} from '../src/entities/BunkerAlarm';
import { Switch } from '../src/entities/Switch';
import { MechanismSystem } from '../src/systems/MechanismSystem';
import { WorldStateService } from '../src/services/WorldStateService';
import Player from '../src/Player';
import type { WorldService } from '../src/services/WorldService';

/** Мир без стен: всё проходимо. */
function openWorld(): WorldService {
	return { isPassable: () => true } as unknown as WorldService;
}

/** Питание и тревога бункера на каналах сети механизмов. */
describe('Питание и тревога бункера', () => {
	it('реле тревоги даёт импульс и истекает по тикам', () => {
		const state = new WorldStateService();
		const alarm = new BunkerAlarm(0, 0, 0, state);
		expect(alarm.channels).toContain(BUNKER_ALARM_CHANNEL);
		expect(alarm.signalMode).toBe('pulse');
		expect(alarm.isSignalActive()).toBe(false);

		alarm.raise(BUNKER_ALARM_ON_CUT_TICKS);
		expect(alarm.isSignalActive()).toBe(true);
		expect(alarm.remainingTicks).toBe(900);
		expect(state.getBunkerAlarmTicks()).toBe(900);

		for (let i = 0; i < 899; i++) alarm.update();
		expect(alarm.isSignalActive()).toBe(true);
		alarm.update();
		expect(alarm.isSignalActive()).toBe(false);
		expect(state.getBunkerAlarmTicks()).toBe(0);
	});

	it('реле не складывает время, а берёт больший остаток', () => {
		const alarm = new BunkerAlarm(0, 0);
		alarm.raise(600);
		alarm.raise(120);
		expect(alarm.remainingTicks).toBe(600);
		alarm.raise(900);
		expect(alarm.remainingTicks).toBe(900);
	});

	it('остаток тревоги переживает сохранение мира', () => {
		const state = new WorldStateService();
		const alarm = new BunkerAlarm(0, 0, 0, state);
		alarm.raise(600);
		alarm.update();

		const snapshot = state.snapshot();
		expect(snapshot.bunkerAlarmTicks).toBe(599);
		const restored = new WorldStateService();
		restored.restore(snapshot);
		const reloaded = new BunkerAlarm(
			0,
			0,
			restored.getBunkerAlarmTicks(),
			restored
		);
		expect(reloaded.remainingTicks).toBe(599);
		expect(reloaded.isSignalActive()).toBe(true);
	});

	it('камера замечает цель в конусе и поднимает импульс тревоги', () => {
		const entityWorld = new EntityWorld();
		const target = new Player(100, 0);
		const camera = new SecurityCamera(
			0,
			0,
			0,
			openWorld(),
			() => target
		);
		const lever = new Switch(200, 200, {
			key: 'test_power',
			channel: BUNKER_POWER_CHANNEL,
			kind: 'lever',
			defaultOn: true,
		});
		entityWorld.spawn(lever);
		entityWorld.spawn(camera);
		const system = new MechanismSystem(entityWorld);

		system.update();
		expect(camera.getSignalState()).toBe(true);
		camera.update();
		expect(camera.isSignalActive()).toBe(true);
		system.update();
		expect(system.getChannelSignal(BUNKER_ALARM_CHANNEL)).toBe(true);
	});

	it('камера слепнет без питания', () => {
		const entityWorld = new EntityWorld();
		const target = new Player(100, 0);
		const camera = new SecurityCamera(
			0,
			0,
			0,
			openWorld(),
			() => target
		);
		entityWorld.spawn(camera);
		const system = new MechanismSystem(entityWorld);

		// Источника питания нет — сеть гасит камеру.
		system.update();
		expect(camera.getSignalState()).toBe(false);
		camera.update();
		expect(camera.isSignalActive()).toBe(false);
		system.update();
		expect(system.getChannelSignal(BUNKER_ALARM_CHANNEL)).toBe(false);
	});

	it('камера не видит сквозь стену', () => {
		const target = new Player(100, 0);
		const walled = {
			isPassable: (x: number) => x < 50,
		} as unknown as WorldService;
		const camera = new SecurityCamera(0, 0, 0, walled, () => target);
		camera.applySignal(true);
		camera.update();
		expect(camera.isSignalActive()).toBe(false);
	});
});
