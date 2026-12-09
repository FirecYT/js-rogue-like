import { eventBus, type Unsubscribe } from '../events/EventBus';

/** Радиус слышимости в мировых пикселях. Дальше — тишина. */
export const HEARING_RANGE = 900;

/** Громкость мастер-шины: общая для WebAudio и запасного проигрывания. */
const MASTER_GAIN = 0.5;

/** Сколько запасных голосов можно держать одновременно. */
const FALLBACK_VOICES = 12;

/** Имена готовых звуковых файлов из `audio/`. */
type SampleName =
	| 'shot_default'
	| 'shot_laser'
	| 'shot_rocket'
	| 'shot_plasma'
	| 'shot_fire'
	| 'hit'
	| 'kill'
	| 'chip'
	| 'recoil'
	| 'explosion';

/** Карта «событие → файл». Все звуки лежат в `audio/` рядом с игрой. */
export const AUDIO_SAMPLE_FILES: Record<SampleName, string> = {
	shot_default: 'audio/shot_default.wav',
	shot_laser: 'audio/shot_laser.wav',
	shot_rocket: 'audio/shot_rocket.wav',
	shot_plasma: 'audio/shot_plasma.wav',
	shot_fire: 'audio/shot_fire.wav',
	hit: 'audio/hit.wav',
	kill: 'audio/kill.wav',
	chip: 'audio/chip.wav',
	recoil: 'audio/recoil.wav',
	explosion: 'audio/explosion.wav',
};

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
 * Звук на готовых файлах: WebAudio только декодирует и микширует сэмплы,
 * синтеза в рантайме нет. Контекст создаётся лениво (первый выстрел — уже
 * жест пользователя), поэтому автоплей не блокируется.
 *
 * Сервис не влияет на геймплей: ошибки загрузки и звука проглатываются.
 * Позиция слушателя обновляется каждый тик — громкость и панорама звуков
 * зависят от расстояния и направления до источника.
 */
export class AudioService {
	private context: AudioContext | null = null;
	private master: GainNode | null = null;
	private readonly buffers = new Map<SampleName, AudioBuffer>();
	private loading: Promise<void> | null = null;
	private readonly unsubscribes: Unsubscribe[] = [];
	private lastHitAt = 0;
	private lastShotAt = 0;
	private lastRecoilAt = 0;
	private listenerX = 0;
	private listenerY = 0;
	private fallbackVoices = 0;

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

	/** Взрыв: готовый низкий удар, вызывается системой эффектов. */
	explosion(radius = 40, x?: number, y?: number): void {
		const volume = Math.min(0.55, 0.2 + radius / 600);
		this.playSample('explosion', volume, x, y);
	}

	/**
	 * Проигрывает готовый сэмпл с пространственной поправкой.
	 * @param name - Имя сэмпла
	 * @param volume - Громкость 0..1
	 * @param x - Мировой X источника (для панорамы и затухания)
	 * @param y - Мировой Y источника
	 */
	private playSample(
		name: SampleName,
		volume: number,
		x?: number,
		y?: number
	): void {
		const spatial = this.spatial(x, y);
		const loudness = volume * spatial.gain;
		if (loudness <= 0.0004) return;

		const ctx = this.ensureContext();
		const buffer = this.buffers.get(name);
		// Первые секунды после старта сэмплы ещё декодируются, а при
		// открытии с file:// fetch вообще запрещён. Тогда играем файл
		// напрямую через <audio>: без панорамы, но со звуком.
		if (!ctx || !buffer) {
			this.playFallback(name, loudness);
			return;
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
	 * Запасное проигрывание готового файла через `<audio>`. Нужно, когда
	 * WebAudio-буфер ещё не готов или `fetch()` недоступен (file://).
	 * Панорама теряется, громкость и затухание по расстоянию сохраняются.
	 * @param name - Имя сэмпла
	 * @param volume - Итоговая громкость 0..1
	 */
	private playFallback(name: SampleName, volume: number): void {
		if (typeof Audio === 'undefined') return;
		if (this.fallbackVoices >= FALLBACK_VOICES) return;
		try {
			const element = new Audio(AUDIO_SAMPLE_FILES[name]);
			element.volume = Math.max(
				0,
				Math.min(1, volume * MASTER_GAIN)
			);
			this.fallbackVoices++;
			const release = (): void => {
				this.fallbackVoices = Math.max(0, this.fallbackVoices - 1);
				element.removeEventListener('ended', release);
				element.removeEventListener('error', release);
			};
			element.addEventListener('ended', release);
			element.addEventListener('error', release);
			void element.play().catch(release);
		} catch {
			// Звук не критичен.
		}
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
	 * Звук выстрела зависит от снаряда: у каждого оружия свой файл.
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
				this.playSample('shot_laser', 0.22, x, y);
				break;
			case 'rocket':
				this.playSample('shot_rocket', 0.3, x, y);
				break;
			case 'plasma':
				this.playSample('shot_plasma', 0.26, x, y);
				break;
			case 'fire_zone':
				this.playSample('shot_fire', 0.2, x, y);
				break;
			default:
				this.playSample('shot_default', 0.24, x, y);
		}
	}

	/** Попадание по игроку — глухой удар. */
	private playHit(x?: number, y?: number): void {
		const now = performance.now();
		if (now - this.lastHitAt < 70) return;
		this.lastHitAt = now;
		this.playSample('hit', 0.3, x, y);
	}

	/** Смерть врага — короткий нисходящий сигнал. */
	private playKill(x?: number, y?: number): void {
		this.playSample('kill', 0.24, x, y);
	}

	/** Использование чипа — восходящий сигнал. */
	private playChip(x?: number, y?: number): void {
		this.playSample('chip', 0.26, x, y);
	}

	/** Отдача: низкий короткий удар, тем громче, чем сильнее сдвиг. */
	private playRecoil(distance: number, x?: number, y?: number): void {
		const now = performance.now();
		if (now - this.lastRecoilAt < 40) return;
		this.lastRecoilAt = now;
		this.playSample(
			'recoil',
			Math.min(0.4, 0.08 + distance / 250),
			x,
			y
		);
	}

	/** Ленивая инициализация аудиоконтекста и загрузка файлов. */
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
			this.master.gain.value = MASTER_GAIN;
			this.master.connect(this.context.destination);
			void this.loadSamples();
		} catch {
			this.context = null;
			this.master = null;
		}
		return this.context;
	}

	/** Загружает и декодирует все сэмплы один раз. */
	private async loadSamples(): Promise<void> {
		const ctx = this.context;
		if (!ctx || this.loading) return this.loading ?? Promise.resolve();
		this.loading = Promise.all(
			(Object.entries(AUDIO_SAMPLE_FILES) as [SampleName, string][]).map(
				async ([name, url]) => {
					try {
						const response = await fetch(url);
						if (!response.ok) return;
						const data = await response.arrayBuffer();
						const buffer = await ctx.decodeAudioData(data);
						this.buffers.set(name, buffer);
					} catch {
						// Звук не критичен: без файла игра продолжается.
					}
				}
			)
		).then(() => undefined);
		await this.loading;
	}

	/** Отписки и закрытие контекста. */
	dispose(): void {
		for (const unsubscribe of this.unsubscribes) unsubscribe();
		this.unsubscribes.length = 0;
		void this.context?.close();
		this.context = null;
		this.master = null;
		this.buffers.clear();
	}
}