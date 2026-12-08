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
	 * @param getRelief - Сколько шагов угрозы отменено «тишиной» брокера
	 */
	constructor(
		private readonly getRunTicks: () => number,
		private readonly getRelief: () => number = () => 0
	) {}

	/** Текущий шаг угрозы (0..12) с учётом глубины региона и тишины. */
	getLevel(depth = 0): number {
		return threatLevel(this.getRunTicks(), depth, this.getRelief());
	}

	/** Множители волны для региона указанной глубины. */
	getScale(depth = 0): ThreatScale {
		return threatScale(this.getRunTicks(), depth, this.getRelief());
	}
}
