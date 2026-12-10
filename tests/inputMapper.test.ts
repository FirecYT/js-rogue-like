import { beforeAll, describe, it, expect, vi } from 'vitest';
import { InputMapper } from '../src/input/InputMapper';
import { InputAction } from '../src/input/InputAction';

// В node-окружении нет document, а Keyboard подписывается на него при первом
// обращении. Для проверки «виртуальных» действий хватает пустой заглушки.
beforeAll(() => {
	vi.stubGlobal('document', { addEventListener: () => undefined });
});

/**
 * InputMapper: дефолтные привязки и ремап (используется настройками).
 */
describe('InputMapper', () => {
	it('дефолты: WASD/стрелки, E — взаимодействие, Tab — инвентарь', () => {
		const mapper = new InputMapper();
		const bindings = mapper.getBindings();
		expect(bindings.get(InputAction.MoveUp)).toEqual(['KeyW', 'ArrowUp']);
		expect(bindings.get(InputAction.Interact)).toContain('KeyE');
		expect(bindings.get(InputAction.Inventory)).toContain('Tab');
	});

	it('rebind заменяет привязку действия', () => {
		const mapper = new InputMapper();
		mapper.rebind(InputAction.Dash, ['Space']);
		expect(mapper.getBindings().get(InputAction.Dash)).toEqual(['Space']);
		// Остальные действия не затронуты
		expect(mapper.getBindings().get(InputAction.MoveUp)).toEqual([
			'KeyW',
			'ArrowUp',
		]);
	});

	it('ремап одного экземпляра не влияет на другой', () => {
		const a = new InputMapper();
		const b = new InputMapper();
		a.rebind(InputAction.MoveUp, ['KeyI']);
		expect(b.getBindings().get(InputAction.MoveUp)).toEqual([
			'KeyW',
			'ArrowUp',
		]);
	});

	it('виртуальное удержание сенсорного стика работает как нажатие', () => {
		const mapper = new InputMapper();
		mapper.setVirtualDown(InputAction.MoveLeft, true);
		expect(mapper.isDown(InputAction.MoveLeft)).toBe(true);
		// Другие направления не задеваются.
		expect(mapper.isDown(InputAction.MoveRight)).toBe(false);
	});

	it('виртуальное одноразовое нажатие видно до update и сбрасывается', () => {
		const mapper = new InputMapper();
		mapper.pressVirtual(InputAction.Interact);
		expect(mapper.isPressed(InputAction.Interact)).toBe(true);
		mapper.update();
		expect(mapper.isPressed(InputAction.Interact)).toBe(false);
		mapper.clearVirtual();
	});

	it('clearVirtual снимает удержания перед открытием окна', () => {
		const mapper = new InputMapper();
		mapper.setVirtualDown(InputAction.MoveUp, true);
		mapper.pressVirtual(InputAction.Dash);
		mapper.clearVirtual();
		expect(mapper.isDown(InputAction.MoveUp)).toBe(false);
		expect(mapper.isPressed(InputAction.Dash)).toBe(false);
	});
});
