/**
 * Питание бункера: терминал обесточивает охрану, но поднимает тревогу.
 * Пока тревога активна, спавн врагов удвоен; после — бункер пустеет,
 * потому что автоматика мертва, а патрули уходят на резервные контуры.
 */
export class BunkerPowerService {
	/** Питание включено (до вмешательства игрока). */
	public powered = true;
	/** Остаток тревоги в тиках. */
	private alarmTicks = 0;

	/** Длительность тревоги после отключения питания. */
	public static readonly ALARM_DURATION = 900;

	/**
	 * Отключает питание и запускает тревогу. Повторный вызов игнорируется.
	 * @returns true, если питание действительно было отключено
	 */
	cutPower(): boolean {
		if (!this.powered) return false;
		this.powered = false;
		this.alarmTicks = BunkerPowerService.ALARM_DURATION;
		return true;
	}

	/** Тик тревоги (вызывается спавнером каждый кадр). */
	tick(): void {
		if (this.alarmTicks > 0) this.alarmTicks--;
	}

	/** Идёт ли тревога прямо сейчас. */
	isAlarmActive(): boolean {
		return this.alarmTicks > 0;
	}

	/** Остаток тревоги в тиках (для отладки/UI). */
	get alarmRemaining(): number {
		return this.alarmTicks;
	}
}
