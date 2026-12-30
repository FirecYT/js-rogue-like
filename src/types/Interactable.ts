import type Entity from '../entities/Entity';

/**
 * Признак сущности, с которой можно взаимодействовать клавишей действия
 * (алтари, торговцы, терминалы…). Не является предметом подбора.
 */
export interface Interactable {
	/** Подсказка для HUD (например, «[E] Призвать хранителя»). */
	readonly interactLabel: string;
	/** Необязательный радиус взаимодействия в пикселях (по умолчанию 32). */
	readonly interactRadius?: number;
	/**
	 * Можно ли сейчас взаимодействовать клавишей действия. Необязательный:
	 * без него объект доступен всегда. Например, дверь на канале управляется
	 * переключателем, а не клавишей E.
	 */
	canInteract?(): boolean;
	/**
	 * Выполняет взаимодействие.
	 * @param actor - Сущность, взаимодействующая с объектом
	 */
	interact(actor: Entity): void;
}

/**
 * Проверяет, поддерживает ли объект взаимодействие.
 * @param obj - Проверяемый объект
 * @returns true, если объект реализует Interactable (type guard)
 */
export function isInteractable(obj: unknown): obj is Interactable {
	return (
		typeof obj === 'object' &&
		obj !== null &&
		typeof (obj as Interactable).interact === 'function' &&
		typeof (obj as Interactable).interactLabel === 'string'
	);
}
