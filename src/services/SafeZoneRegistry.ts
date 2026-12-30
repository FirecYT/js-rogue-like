/** Точка безопасной зоны (дом, торговец): спавн врагов рядом запрещён. */
export interface SafeZone {
	x: number;
	y: number;
	radius: number;
}

/**
 * Реестр безопасных зон мира: фичи регионов добавляют зоны домов и
 * поселений, а спавнер врагов читает их отсюда, не завися от системы фич.
 */
export class SafeZoneRegistry {
	private readonly zones: SafeZone[] = [];

	/** Добавляет безопасную зону. */
	add(zone: SafeZone): void {
		this.zones.push(zone);
	}

	/** Все зарегистрированные безопасные зоны. */
	getSafeZones(): readonly SafeZone[] {
		return this.zones;
	}

	/**
	 * Лежит ли точка внутри безопасной зоны с учётом запаса.
	 * @param x - Координата X
	 * @param y - Координата Y
	 * @param margin - Дополнительный отступ
	 * @returns true, если точка в зоне
	 */
	contains(x: number, y: number, margin = 0): boolean {
		for (const zone of this.zones) {
			if (Math.hypot(zone.x - x, zone.y - y) < zone.radius + margin) {
				return true;
			}
		}
		return false;
	}

	/** Очищает реестр (новый забег, тесты). */
	clear(): void {
		this.zones.length = 0;
	}
}
