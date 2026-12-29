import { describe, expect, it } from 'vitest';
import Player from '../src/Player';

/** Броня: плоское вычитание из попадания, но не ниже одного урона. */
describe('Броня', () => {
	it('гасит часть каждого попадания', () => {
		const body = new Player(0, 0);
		body.armor = 5;
		const hp = body.getHP();

		body.takeDamage(3, { kind: 'projectile' });
		expect(hp - body.getHP()).toBe(1);

		body.takeDamage(12, { kind: 'projectile' });
		expect(hp - body.getHP()).toBe(8);
	});
});
