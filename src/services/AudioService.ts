import { eventBus, type Unsubscribe } from '../events/EventBus';

/** Тип волны для простого синтеза. */
type Waveform = OscillatorType;

/** Радиус слышимости в мировых пикселях. Дальше — тишина. */
export const HEARING_RANGE = 900;

/**
 * Пространственная поправка к звуку: затухание по расстоянию и панорама
 * по горизонтальному направлению относительно слушателя.
 *
 * @param listenerX - Мировой X слушателя
 * @param listenerY - Мировой Y слушателя
 * @param x - Мировой X источника
 * @param y - Мировой Y источника
 * @returns Множитель громкости 0..1 и панорама -1..1
 */
export function spatialAudio(
	listenerX: number,
	listenerY: number,
	x: number,
	y: number
): { gain: number; pan: number } {
	const dx = x - listenerX;
	const dy = y - listenerY;
	const distance = Math.hypot(dx, dy);
	if (distance >= HEARING_RANGE) {
		return { gain: 0, pan: 0 };
	}
	const falloff = 1 - distance / HEARING_RANGE;
	return {
		// Квадратичное затухание звучит естественнее линейного.
		gain: falloff * falloff,
		pan: Math.max(-0.85, Math.min(0.85, dx / (HEARING_RANGE * 0.55))),
	};
}

/**
 * Процедурный звук на WebAudio: короткие синтезированные сигналы вместо
 * внешних ассетов. Контекст создаётся лениво (первый выстрел — уже жест
 * пользователя), поэтому автоплей не блокируется.
 *
 * Сервис не влияет на геймплей: ошибки звука проглатываются, игра продолжается.
 * Позиция слушателя обновляется каждый тик — громкость и панорама звуков
 * зависят от расстояния и направления до источника.
 */
export class AudioService {
	private context: AudioContext | null = null;
	private master: GainNode | null = null;
	private readonly unsubscribes: Unsubscribe[] = [];
	private lastHitAt = 0;
	private lastShotAt = 0;
	private lastRecoilAt = 0;
	private listenerX = 0;
	private listenerY = 0;

	constructor() {
		this.unsubscribes.push(
			eventBus.on('weaponFired', ({ source, specs }) => {
				const first = specs[0];
				if (first) {
					this.playShot(first.projectileId, source.x, source.y);
				}
			}),
			eventBus.on('entityHit', ({ target }) => {
				if (target.team === 'player') {
					this.playHit(target.x, target.y);
				}
			}),
			eventBus.on('entityKilled', ({ victim }) =>
				this.playKill(victim.x, victim.y)
			),
			eventBus.on('chipUsed', ({ entity }) =>
				this.playChip(entity.x, entity.y)
			),
			eventBus.on('weaponRecoil', ({ source, distance }) =>
				this.playRecoil(distance, source.x, source.y)
			)
		);
	}

	/**
	 * Задаёт позицию слушателя (управляемую сущность) в мировых координатах.
	 * @param x - Мировой X
	 * @param y - Мировой Y
	 */
	setListener(x: number, y: number): void {
		this.listenerX = x;
		this.listenerY = y;
	}

	/** Пространственная поправка для источника; без координат — без изменений. */
	private spatial(
		x?: number,
		y?: number
	): { gain: number; pan: number } {
		if (x === undefined || y === undefined) {
			return { gain: 1, pan: 0 };
		}
		return spatialAudio(this.listenerX, this.listenerY, x, y);
	}

	/** Взрыв: низкий шумный удар, вызывается системой эффектов. */
	explosion(radius = 40, x?: number, y?: number): void {
		const volume = Math.min(0.28, 0.08 + radius / 900);
		this.playNoise(0.35, volume, x, y);
		this.playTone(70, 0.3, 'sine', volume, 38, x, y);
	}

	/**
	 * Короткий тон с опциональным сдвигом частоты.
	 * @param frequency - Начальная частота, Гц
	 * @param duration - Секунды
	 * @param type - Форма волны
	 * @param volume - Громкость 0..1
	 * @param slideTo - Конечная частота (для «выстрела» вниз)
	 * @param x - Мировой X источника (для панорамы и затухания)
	 * @param y - Мировой Y источника
	 */
	playTone(
		frequency: number,
		duration: number,
		type: Waveform,
		volume: number,
		slideTo?: number,
		x?: number,
		y?: number
	): void {
		const ctx = this.ensureContext();
		if (!ctx) return;
		const spatial = this.spatial(x, y);
		const loudness = volume * spatial.gain;
		if (loudness <= 0.0004) return;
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
		gain.gain.setValueAtTime(loudness, now);
		gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
		oscillator.connect(gain);
		this.connectOutput(ctx, gain, spatial.pan);
		oscillator.start(now);
		oscillator.stop(now + duration + 0.02);
	}

	/** Шумовой всплеск для взрывов. */
	private playNoise(
		duration: number,
		volume: number,
		x?: number,
		y?: number
	): void {
		const ctx = this.ensureContext();
		if (!ctx) return;
		const spatial = this.spatial(x, y);
		const loudness = volume * spatial.gain;
		if (loudness <= 0.0004) return;
		const frames = Math.floor(ctx.sampleRate * duration);
		const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
		const data = buffer.getChannelData(0);
		for (let i = 0; i < frames; i++) {
			data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
		}
		const source = ctx.createBufferSource();
		source.buffer = buffer;
		const gain = ctx.createGain();
		gain.gain.value = loudness;
		source.connect(gain);
		this.connectOutput(ctx, gain, spatial.pan);
		source.start();
	}

	/**
	 * Подключает узел к мастеру через панорамер, если он нужен.
	 * Старые браузеры без StereoPanner просто играют по центру.
	 */
	private connectOutput(
		ctx: AudioContext,
		node: AudioNode,
		pan: number
	): void {
		if (!this.master) return;
		if (pan !== 0 && typeof ctx.createStereoPanner === 'function') {
			const panner = ctx.createStereoPanner();
			panner.pan.value = pan;
			node.connect(panner).connect(this.master);
			return;
		}
		node.connect(this.master);
	}

	/**
	 * Звук выстрела зависит от снаряда: у каждого оружия свой тембр.
	 * @param projectileId - Идентификатор снаряда
	 * @param x - Мировой X источника
	 * @param y - Мировой Y источника
	 */
	private playShot(projectileId: string, x?: number, y?: number): void {
		const now = performance.now();
		if (now - this.lastShotAt < 28) return;
		this.lastShotAt = now;
		switch (projectileId) {
			case 'laser':
				this.playTone(880, 0.12, 'sawtooth', 0.05, 220, x, y);
				break;
			case 'rocket':
				this.playTone(120, 0.25, 'square', 0.08, 60, x, y);
				break;
			case 'plasma':
				this.playTone(320, 0.18, 'sine', 0.07, 140, x, y);
				break;
			case 'fire_zone':
				this.playNoise(0.12, 0.04, x, y);
				break;
			default:
				this.playTone(520, 0.08, 'square', 0.06, 180, x, y);
		}
	}

	/** Попадание по игроку — глухой удар. */
	private playHit(x?: number, y?: number): void {
		const now = performance.now();
		if (now - this.lastHitAt < 70) return;
		this.lastHitAt = now;
		this.playTone(150, 0.09, 'triangle', 0.07, 70, x, y);
	}

	/** Смерть врага — короткий нисходящий сигнал. */
	private playKill(x?: number, y?: number): void {
		this.playTone(300, 0.15, 'triangle', 0.05, 90, x, y);
	}

	/** Использование чипа — восходящий сигнал. */
	private playChip(x?: number, y?: number): void {
		this.playTone(420, 0.16, 'sine', 0.06, 840, x, y);
	}

	/** Отдача: низкий короткий удар, тем громче, чем сильнее сдвиг. */
	private playRecoil(distance: number, x?: number, y?: number): void {
		const now = performance.now();
		if (now - this.lastRecoilAt < 40) return;
		this.lastRecoilAt = now;
		this.playTone(
			95,
			0.09,
			'triangle',
			Math.min(0.1, 0.02 + distance / 200),
			50,
			x,
			y
		);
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
