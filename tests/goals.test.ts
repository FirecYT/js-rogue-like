import { describe, expect, it } from 'vitest';
import { MEMORY_GOAL } from '../src/content/goals';
import { TOTAL_FRAGMENTS } from '../src/content/fragments';
import { WorldStateService } from '../src/services/WorldStateService';
import { Source } from '../src/entities/Source';

/**
 * Цель забега как сменяемый модуль: прогресс, подписи и реакция на боссов
 * не зашиты в HUD, Источник или экран итогов.
 */
describe('RunGoal: фрагменты памяти', () => {
	it('отдаёт прогресс и готовность через состояние мира', () => {
		const world = new WorldStateService();
		expect(MEMORY_GOAL.id).toBe('memory');
		expect(MEMORY_GOAL.progress(world)).toEqual({
			current: 0,
			target: TOTAL_FRAGMENTS,
		});
		expect(MEMORY_GOAL.isReady(world)).toBe(false);
		expect(MEMORY_GOAL.waitingLabel(world)).toContain('не хватает фрагментов (3)');

		world.collectFragment('fragment_crystal');
		expect(MEMORY_GOAL.progress(world)).toEqual({
			current: 1,
			target: TOTAL_FRAGMENTS,
		});
		expect(MEMORY_GOAL.waitingLabel(world)).toContain('(2)');

		world.collectFragment('fragment_ice');
		world.collectFragment('fragment_glass');
		expect(MEMORY_GOAL.isReady(world)).toBe(true);
	});

	it('начисляет фрагмент за нужного босса и молчит за остальных', () => {
		const world = new WorldStateService();
		expect(MEMORY_GOAL.onBossKilled('crystal_serpent', world)).toBe(
			'Осколок первого имени: 1 / 3'
		);
		// Повторно тот же босс прогресс не двигает.
		expect(MEMORY_GOAL.onBossKilled('crystal_serpent', world)).toBeNull();
		expect(MEMORY_GOAL.onBossKilled('bunker_warden', world)).toBeNull();
		expect(MEMORY_GOAL.onBossKilled('frost_matriarch', world)).toBe(
			'Мёрзлая запись: 2 / 3'
		);
		expect(world.fragmentCount()).toBe(2);
	});

	it('Источник берёт подписи из цели, а не из своих констант', () => {
		let ready = false;
		const source = new Source(
			0,
			0,
			() => ready,
			'MEMORY READY',
			'MEMORY WAITING'
		);
		expect(source.interactLabel).toBe('MEMORY WAITING');
		ready = true;
		expect(source.interactLabel).toBe('MEMORY READY');
	});
});
