/**
 * Управление временем симуляции для песочницы: пауза, покадровый шаг и
 * ускорение. Обычный забег создаёт сервис в состоянии 1× и не трогает его.
 */
export class TimeControlService {
	/** Допустимый множитель скорости: медленнее и быстрее игрового времени. */
	static readonly MIN_SCALE = 0.25;
	static readonly MAX_SCALE = 8;
	/** Шаги кнопки ускорения. */
	static readonly SCALES = [0.25, 0.5, 1, 2, 4, 8] as const;

	private scaleValue = 1;
	private frozenValue = false;
	private stepRequested = false;

	/** Текущий множитель скорости симуляции. */
	get scale(): number {
		return this.scaleValue;
	}

	/** Заморожена ли симуляция (UI и окна продолжают работать). */
	get frozen(): boolean {
		return this.frozenValue;
	}

	/**
	 * Устанавливает множитель скорости.
	 * @param value - Множитель (клампится в допустимый диапазон)
	 */
	setScale(value: number): void {
		if (!Number.isFinite(value)) return;
		this.scaleValue = Math.max(
			TimeControlService.MIN_SCALE,
			Math.min(TimeControlService.MAX_SCALE, value)
		);
	}

	/** Следующий шаг ускорения по кругу. */
	cycleScale(): void {
		const scales = TimeControlService.SCALES;
		const index = scales.indexOf(
			this.scaleValue as (typeof scales)[number]
		);
		const next = scales[(index + 1) % scales.length];
		this.scaleValue = next;
	}

	/** Переключает заморозку симуляции. */
	toggleFrozen(): void {
		this.frozenValue = !this.frozenValue;
		if (!this.frozenValue) this.stepRequested = false;
	}

	/** Снимает заморозку и возвращает обычную скорость. */
	reset(): void {
		this.scaleValue = 1;
		this.frozenValue = false;
		this.stepRequested = false;
	}

	/** Запрашивает один тик симуляции, пока время заморожено. */
	requestStep(): void {
		this.frozenValue = true;
		this.stepRequested = true;
	}

	/**
	 * Забирает запрос на один шаг. Возвращает true один раз на нажатие.
	 */
	consumeStep(): boolean {
		if (!this.stepRequested) return false;
		this.stepRequested = false;
		return true;
	}

	/** Человекочитаемая подпись состояния для админ-панели. */
	get label(): string {
		if (this.frozenValue) return 'пауза';
		return `×${this.scaleValue}`;
	}
}
