import { describe, expect, it } from 'vitest';
import { ScrollView } from '../src/ui/containers/ScrollView';
import { VerticalLayout } from '../src/ui/containers/VerticalLayout';
import { Component } from '../src/ui/Component';
import type MouseInput from '../src/components/MouseInput';

/** Пробный компонент: запоминает, что ему передали. */
class Probe extends Component {
	public lastMouseX = 0;
	public lastMouseY = 0;
	public lastGlobalY = 0;

	constructor(width: number, height: number) {
		super();
		this.width = width;
		this.height = height;
	}

	update(mouse: MouseInput, _globalX: number, globalY: number): void {
		this.lastMouseX = mouse.x;
		this.lastMouseY = mouse.y;
		this.lastGlobalY = globalY;
	}

	render(): void {}
}

/** Мышь с заданными координатами и колесом. */
function mouse(overrides: Partial<MouseInput> = {}): MouseInput {
	return {
		x: 10,
		y: 10,
		cx: 0,
		cy: 0,
		pressed: false,
		wheelDelta: 0,
		...overrides,
	} as MouseInput;
}

/** Вьюпорт 100×100 с вертикальным списком заданной высоты. */
function makeView(contentHeight: number): {
	view: ScrollView;
	layout: VerticalLayout;
	probes: Probe[];
} {
	const layout = new VerticalLayout();
	layout.spacing = 0;
	const probes: Probe[] = [];
	let left = contentHeight;
	let index = 0;
	while (left > 0) {
		const height = Math.min(100, left);
		const probe = new Probe(100, height);
		probe.y = index * 100;
		probes.push(probe);
		layout.addChild(probe);
		left -= height;
		index++;
	}

	const view = new ScrollView(100, 100);
	view.setContent(layout);
	return { view, layout, probes };
}

describe('ScrollView', () => {
	it('колесо прокручивает контент и не выпускает дельту наружу', () => {
		const { view } = makeView(200);
		const input = mouse({ wheelDelta: 1 });

		view.update(input, 0, 0);

		expect(view.scrollY).toBe(view.scrollStep);
		expect(input.wheelDelta).toBe(0);
	});

	it('не прокручивает дальше конца и начала', () => {
		const { view } = makeView(200);

		for (let i = 0; i < 10; i++) {
			view.update(mouse({ wheelDelta: 1 }), 0, 0);
		}
		expect(view.scrollY).toBe(100);
		expect(view.maxScroll).toBe(100);

		for (let i = 0; i < 10; i++) {
			view.update(mouse({ wheelDelta: -1 }), 0, 0);
		}
		expect(view.scrollY).toBe(0);
	});

	it('съедает колесо, даже если контент помещается целиком', () => {
		const { view } = makeView(50);
		const input = mouse({ wheelDelta: 1 });

		view.update(input, 0, 0);

		expect(view.scrollY).toBe(0);
		expect(input.wheelDelta).toBe(0);
	});

	it('не реагирует на колесо вне вьюпорта', () => {
		const { view } = makeView(200);
		const input = mouse({ x: 300, wheelDelta: 1 });

		view.update(input, 0, 0);

		expect(view.scrollY).toBe(0);
		expect(input.wheelDelta).toBe(1);
	});

	it('сдвигает контент вверх на величину прокрутки', () => {
		const { view, probes } = makeView(200);

		view.update(mouse({ wheelDelta: 1 }), 0, 0);

		// Второй элемент начинался с y=100, после прокрутки — с y=64.
		expect(probes[1].lastGlobalY).toBe(100 - view.scrollY);
		expect(view.content?.y).toBe(-view.scrollY);
	});

	it('передаёт «мёртвую» мышь контенту, когда курсор вне вьюпорта', () => {
		const { view, probes } = makeView(200);

		view.update(mouse({ x: 10, y: 10 }), 0, 0);
		expect(probes[0].lastMouseX).toBe(10);

		view.update(mouse({ x: 300, y: 10 }), 0, 0);
		expect(probes[0].lastMouseX).toBeLessThan(0);
	});

	it('тянет ползунок и прокручивает контент', () => {
		const { view } = makeView(400);

		// Ползунок: трек справа, высота ~25 px, начинается у верхнего края.
		view.update(mouse({ x: 95, y: 10, pressed: true }), 0, 0);
		expect(view.scrollY).toBe(0);

		view.update(mouse({ x: 95, y: 60, pressed: true }), 0, 0);
		const dragged = view.scrollY;
		expect(dragged).toBeGreaterThan(0);

		view.update(mouse({ x: 95, y: 60, pressed: false }), 0, 0);
		expect(view.scrollY).toBe(dragged);
	});

	it('свайп по контенту прокручивает список (тач)', () => {
		const { view } = makeView(400);

		// Палец опустился и поехал вверх на 40 px.
		view.update(mouse({ x: 50, y: 80, pressed: true }), 0, 0);
		expect(view.scrollY).toBe(0);
		view.update(mouse({ x: 50, y: 40, pressed: true }), 0, 0);
		expect(view.scrollY).toBe(40);

		// Отпускание не сбрасывает прокрутку.
		view.update(mouse({ x: 50, y: 40, pressed: false }), 0, 0);
		expect(view.scrollY).toBe(40);
	});

	it('после свайпа кнопка под пальцем не получает клик', () => {
		const { view, probes } = makeView(400);

		view.update(mouse({ x: 50, y: 90, pressed: true }), 0, 0);
		view.update(mouse({ x: 50, y: 40, pressed: true }), 0, 0);
		// Нажатие «съедено»: контент видит зажатую кнопку за пределами экрана.
		view.update(mouse({ x: 50, y: 40, pressed: false }), 0, 0);

		expect(probes[0].lastMouseX).toBeLessThan(0);
	});
});
