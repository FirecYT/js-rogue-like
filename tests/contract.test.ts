import { describe, expect, it } from 'vitest';
import {
	emptyWorldState,
	WorldStateService,
} from '../src/services/WorldStateService';
import { BLACK_BOX_CONTRACT } from '../src/content/contracts';
import { ITEM_DEFINITIONS } from '../src/content/items/definitions';

/** Городской контракт: этапы, сохранение и награды. */
describe('Контракт на чёрный ящик', () => {
	it('этапы проходят только по порядку и без повторов', () => {
		const state = new WorldStateService();
		expect(state.getContractStage()).toBe('available');
		expect(state.completeContract()).toBe(false);
		expect(state.takeBlackBox()).toBe(false);

		expect(state.acceptContract()).toBe(true);
		expect(state.acceptContract()).toBe(false);
		expect(state.getContractStage()).toBe('accepted');

		expect(state.takeBlackBox()).toBe(true);
		expect(state.takeBlackBox()).toBe(false);
		expect(state.getContractStage()).toBe('box_taken');

		expect(state.completeContract()).toBe(true);
		expect(state.completeContract()).toBe(false);
		expect(state.getContractStage()).toBe('completed');
	});

	it('снимок мира сохраняет и восстанавливает этап', () => {
		const state = new WorldStateService();
		state.acceptContract();
		state.takeBlackBox();

		const restored = new WorldStateService();
		restored.restore(state.snapshot());
		expect(restored.getContractStage()).toBe('box_taken');
	});

	it('битый этап в старом сейве откатывается к available', () => {
		const state = new WorldStateService();
		state.restore({
			...emptyWorldState(),
			contract: 'nonsense' as unknown as 'accepted',
		});
		expect(state.getContractStage()).toBe('available');
	});

	it('все награды контракта существуют в реестре предметов', () => {
		for (const rewardId of BLACK_BOX_CONTRACT.rewards) {
			expect(ITEM_DEFINITIONS[rewardId]).toBeDefined();
		}
	});
});
