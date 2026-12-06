import {
	threatLevelForTicks,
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

	/** Текущий шаг угрозы (0..12). */
	getLevel(): number {
		return threatLevelForTicks(this.getRunTicks());
	}

	/** Множители текущей волны. */
	getScale(): ThreatScale {
		return threatScale(this.getRunTicks());
	}
}
