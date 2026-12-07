import { describe, expect, it } from 'vitest';
import {
	MEMORY_FRAGMENTS,
	TOTAL_FRAGMENTS,
	fragmentForBoss,
	getMemoryFragment,
} from '../src/content/fragments';
import { WorldStateService } from '../src/services/WorldStateService';

/**
 * Фрагменты памяти и Источник: три босса, три фрагмента, победа после сбора.
 */
describe('Фрагменты памяти', () => {
	it('каждый фрагмент привязан к своему боссу', () => {
		expect(TOTAL_FRAGMENTS).toBe(3);
		for (const fragment of MEMORY_FRAGMENTS) {
			expect(fragmentForBoss(fragment.bossId)?.id).toBe(fragment.id);
			expect(getMemoryFragment(fragment.id)?.bossId).toBe(fragment.bossId);
		}
		expect(fragmentForBoss('bunker_warden')).toBeNull();
		expect(getMemoryFragment('fragment_nope')).toBeNull();
	});

	it('фрагмент нельзя получить дважды', () => {
		const world = new WorldStateService();
		expect(world.fragmentCount()).toBe(0);
		expect(world.isSourceReady()).toBe(false);

		expect(world.collectFragment('fragment_crystal')).toBe(true);
		expect(world.collectFragment('fragment_crystal')).toBe(false);
		expect(world.fragmentCount()).toBe(1);
		expect(world.hasFragment('fragment_crystal')).toBe(true);

		// Неизвестный id не попадает в состояние.
		expect(world.collectFragment('fragment_nope')).toBe(false);
		expect(world.fragmentCount()).toBe(1);
	});

	it('Источник готов только со всеми фрагментами', () => {
		const world = new WorldStateService();
		world.collectFragment('fragment_crystal');
		world.collectFragment('fragment_ice');
		expect(world.isSourceReady()).toBe(false);
		world.collectFragment('fragment_glass');
		expect(world.fragmentCount()).toBe(3);
		expect(world.isSourceReady()).toBe(true);
	});

	it('собранные фрагменты переживают сохранение и загрузку', () => {
		const world = new WorldStateService();
		world.collectFragment('fragment_ice');
		const snapshot = world.snapshot();
		expect(snapshot.fragments).toEqual(['fragment_ice']);

		const restored = new WorldStateService();
		restored.restore(snapshot);
		expect(restored.getFragments()).toEqual(['fragment_ice']);

		// Битые записи отбрасываются, а не ломают забег.
		const broken = new WorldStateService();
		broken.restore({ ...snapshot, fragments: ['fragment_ice', 'junk'] });
		expect(broken.getFragments()).toEqual(['fragment_ice']);
	});
});
