/**
 * Счётчик тиков симуляции. Двигается только когда мир реально шагает
 * (не в паузе, не в заморозке и не в главном меню). Нужен для записи
 * момента урона в `Entity.lastDamage`; в юнит-тестах по умолчанию 0.
 */
let simTick = 0;

/** Текущий тик симуляции. */
export function getSimTick(): number {
	return simTick;
}

/** Переводит часы симуляции на следующий тик. */
export function advanceSimTick(): void {
	simTick++;
}

/** Сбрасывает часы (для тестов и нового забега). */
export function resetSimTick(): void {
	simTick = 0;
}
