/** Число без лишних нулей (для строк ItemStats). */
export function num(value: number): string {
	if (Number.isInteger(value)) return `${value}`;
	return `${Math.round(value * 10) / 10}`;
}

/** Доля/множитель в проценты. */
export function percent(value: number): string {
	return `${Math.round(value * 100)}%`;
}
