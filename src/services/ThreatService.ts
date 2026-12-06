import {
	threatLevel,
	threatScale,
	type ThreatScale,
} from '../content/threat';

/**
 * Угроза долгого забега: сервис не хранит собственный таймер, а читает
 * длительность забега из статистики. Так давление переживает сохранение
 * и загрузку без отдельного поля в сейве.
 */
export class ThreatService {
	/**
	 * @param getRunTicks - Длительность текущего забега в тиках
	 */
	constructor(private readonly getRunTicks: () => number) {}

	/** Текущий шаг угрозы (0..12) с учётом глубины региона. */
	getLevel(depth = 0): number {
		return threatLevel(this.getRunTicks(), depth);
	}

	/** Множители волны для региона указанной глубины. */
	getScale(depth = 0): ThreatScale {
		return threatScale(this.getRunTicks(), depth);
	}
}
