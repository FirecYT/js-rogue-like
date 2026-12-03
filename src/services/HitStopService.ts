import { eventBus, type Unsubscribe } from '../events/EventBus';

/**
 * Hit-stop: короткая заморозка симуляции на тяжёлых попаданиях и убийствах.
 * Мир на мгновение останавливается, но камера, ввод и интерфейс продолжают
 * жить — удар становится «ощутимым», а не только громким.
 *
 * Сервис копит заявки и не даёт сумме заморозок превысить предел, чтобы
 * массовое убийство не превратило бой в слайд-шоу.
 */
export class HitStopService {
	/** Максимальная суммарная заморозка за один кадр, тики. */
	private static readonly MAX_FREEZE = 6;
	/** Порог урона, после которого срабатывает заморозка. */
	private static readonly HEAVY_HIT = 25;
	/** Заморозка за убийство. */
	private static readonly KILL_FREEZE = 3;
	/** Заморозка за тяжёлое попадание. */
	private static readonly HIT_FREEZE = 2;

	private freezeTicks = 0;
	private readonly unsubscribes: Unsubscribe[] = [];

	constructor() {
		this.unsubscribes.push(
			eventBus.on('entityKilled', ({ victim }) => {
				if (victim.team === 'enemy') this.request(HitStopService.KILL_FREEZE);
			}),
			eventBus.on('entityHit', ({ damage }) => {
				if (damage >= HitStopService.HEAVY_HIT) {
					this.request(HitStopService.HIT_FREEZE);
				}
			})
		);
	}

	/**
	 * Добавляет заморозку, ограничивая сумму.
	 * @param ticks - Сколько тиков заморозить
	 */
	request(ticks: number): void {
		this.freezeTicks = Math.min(
			HitStopService.MAX_FREEZE,
			this.freezeTicks + ticks
		);
	}

	/** Заморожена ли симуляция прямо сейчас. */
	isFrozen(): boolean {
		return this.freezeTicks > 0;
	}

	/** Уменьшает остаток заморозки на один тик. */
	tick(): void {
		if (this.freezeTicks > 0) this.freezeTicks--;
	}

	dispose(): void {
		for (const unsubscribe of this.unsubscribes) unsubscribe();
		this.unsubscribes.length = 0;
	}
}
