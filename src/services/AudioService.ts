import { eventBus, type Unsubscribe } from '../events/EventBus';

/** Тип волны для простого синтеза. */
type Waveform = OscillatorType;

/**
 * Процедурный звук на WebAudio: короткие синтезированные сигналы вместо
 * внешних ассетов. Контекст создаётся лениво (первый выстрел — уже жест
 * пользователя), поэтому автоплей не блокируется.
 *
 * Сервис не влияет на геймплей: ошибки звука проглатываются, игра продолжается.
 */
export class AudioService {
	private context: AudioContext | null = null;
	private master: GainNode | null = null;
	private readonly unsubscribes: Unsubscribe[] = [];
	private lastHitAt = 0;
	private lastShotAt = 0;

	constructor() {
		this.unsubscribes.push(
			eventBus.on('weaponFired', ({ specs }) => {
				const first = specs[0];
				if (first) this.playShot(first.projectileId);
			}),
			eventBus.on('entityHit', ({ target }) => {
				if (target.team === 'player') this.playHit();
			}),
			eventBus.on('entityKilled', () => this.playKill()),
			eventBus.on('chipUsed', () => this.playChip())
		);
	}

	/** Взрыв: низкий шумный удар, вызывается системой эффектов. */
	explosion(radius = 40): void {
		const volume = Math.min(0.28, 0.08 + radius / 900);
		this.playNoise(0.35, volume);
		this.playTone(70, 0.3, 'sine', volume, 38);
	}

	/**
	 * Короткий тон с опциональным сдвигом частоты.
	 * @param frequency - Начальная частота, Гц
	 * @param duration - Секунды
	 * @param type - Форма волны
	 * @param volume - Громкость 0..1
	 * @param slideTo - Конечная частота (для «выстрела» вниз)
	 */
	playTone(
		frequency: number,
		duration: number,
		type: Waveform,
		volume: number,
		slideTo?: number
	): void {
		const ctx = this.ensureContext();
		if (!ctx || !this.master) return;
		const now = ctx.currentTime;
		const oscillator = ctx.createOscillator();
		const gain = ctx.createGain();
		oscillator.type = type;
		oscillator.frequency.setValueAtTime(frequency, now);
		if (slideTo !== undefined) {
			oscillator.frequency.exponentialRampToValueAtTime(
				Math.max(20, slideTo),
				now + duration
			);
		}
		gain.gain.setValueAtTime(volume, now);
		gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
		oscillator.connect(gain).connect(this.master);
		oscillator.start(now);
		oscillator.stop(now + duration + 0.02);
	}

	/** Шумовой всплеск для взрывов. */
	private playNoise(duration: number, volume: number): void {
		const ctx = this.ensureContext();
		if (!ctx || !this.master) return;
		const frames = Math.floor(ctx.sampleRate * duration);
		const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
		const data = buffer.getChannelData(0);
		for (let i = 0; i < frames; i++) {
			data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
		}
		const source = ctx.createBufferSource();
		source.buffer = buffer;
		const gain = ctx.createGain();
		gain.gain.value = volume;
		source.connect(gain).connect(this.master);
		source.start();
	}

	/**
	 * Звук выстрела зависит от снаряда: у каждого оружия свой тембр.
	 * @param projectileId - Идентификатор снаряда
	 */
	private playShot(projectileId: string): void {
		const now = performance.now();
		if (now - this.lastShotAt < 28) return;
		this.lastShotAt = now;
		switch (projectileId) {
			case 'laser':
				this.playTone(880, 0.12, 'sawtooth', 0.05, 220);
				break;
			case 'rocket':
				this.playTone(120, 0.25, 'square', 0.08, 60);
				break;
			case 'plasma':
				this.playTone(320, 0.18, 'sine', 0.07, 140);
				break;
			case 'fire_zone':
				this.playNoise(0.12, 0.04);
				break;
			default:
				this.playTone(520, 0.08, 'square', 0.06, 180);
		}
	}

	/** Попадание по игроку — глухой удар. */
	private playHit(): void {
		const now = performance.now();
		if (now - this.lastHitAt < 70) return;
		this.lastHitAt = now;
		this.playTone(150, 0.09, 'triangle', 0.07, 70);
	}

	/** Смерть врага — короткий нисходящий сигнал. */
	private playKill(): void {
		this.playTone(300, 0.15, 'triangle', 0.05, 90);
	}

	/** Использование чипа — восходящий сигнал. */
	private playChip(): void {
		this.playTone(420, 0.16, 'sine', 0.06, 840);
	}

	/** Ленивая инициализация аудиоконтекста. */
	private ensureContext(): AudioContext | null {
		if (this.context) {
			if (this.context.state === 'suspended') {
				void this.context.resume();
			}
			return this.context;
		}
		try {
			this.context = new AudioContext();
			this.master = this.context.createGain();
			this.master.gain.value = 0.5;
			this.master.connect(this.context.destination);
		} catch {
			this.context = null;
			this.master = null;
		}
		return this.context;
	}

	/** Отписки и закрытие контекста. */
	dispose(): void {
		for (const unsubscribe of this.unsubscribes) unsubscribe();
		this.unsubscribes.length = 0;
		void this.context?.close();
		this.context = null;
		this.master = null;
	}
}
