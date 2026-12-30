/**
 * Роль механизма в сети каналов: источник сигнала или потребитель.
 * Связь задаётся строковым именем канала, без проводов и объектов-связок.
 */

/** Режим источника: постоянный уровень или импульс на несколько тиков. */
export type MechanismSignalMode = 'level' | 'pulse';

/**
 * Источник сигнала сети. Один источник может вещать в несколько каналов;
 * сущность может быть одновременно источником и потребителем.
 */
export interface MechanismSource {
	/** Каналы, в которые вещает источник. */
	readonly channels: readonly string[];
	/** Режим сигнала: уровень (`level`) или импульс (`pulse`). */
	readonly signalMode: MechanismSignalMode;
	/** Активен ли источник сейчас: уровень включён / импульс идёт. */
	isSignalActive(): boolean;
}

/**
 * Потребитель сигнала сети. Условие — логическое AND по всем каналам
 * (`requiredChannels`) и необязательный собственный предикат.
 */
export interface MechanismSink {
	/** Каналы-условия; пустой список — потребитель вне сети. */
	readonly requiredChannels: readonly string[];
	/** Дополнительный предикат: можно ли принять сигнал сейчас. */
	canAcceptSignal?(): boolean;
	/** Текущее применённое состояние потребителя. */
	getSignalState(): boolean;
	/** Применить итоговый сигнал (true — включено/открыто). */
	applySignal(active: boolean): void;
}

/**
 * Проверяет, является ли объект источником сигнала (структурный guard).
 * @param obj - Проверяемый объект
 */
export function isMechanismSource(obj: unknown): obj is MechanismSource {
	if (typeof obj !== 'object' || obj === null) return false;
	const source = obj as Partial<MechanismSource>;
	return (
		Array.isArray(source.channels) &&
		source.channels.every((channel) => typeof channel === 'string') &&
		(source.signalMode === 'level' || source.signalMode === 'pulse') &&
		typeof source.isSignalActive === 'function'
	);
}

/**
 * Проверяет, является ли объект потребителем сигнала (структурный guard).
 * @param obj - Проверяемый объект
 */
export function isMechanismSink(obj: unknown): obj is MechanismSink {
	if (typeof obj !== 'object' || obj === null) return false;
	const sink = obj as Partial<MechanismSink>;
	return (
		Array.isArray(sink.requiredChannels) &&
		sink.requiredChannels.every((channel) => typeof channel === 'string') &&
		typeof sink.getSignalState === 'function' &&
		typeof sink.applySignal === 'function'
	);
}
