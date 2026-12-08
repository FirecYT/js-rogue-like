import { ITEM_DEFINITIONS } from '../../content/items/definitions';
import type { SavedModifier } from '../../services/SaveService';
import type { Modifier } from './Modifier';

/**
 * Создаёт карту модификатора из сейва и восстанавливает её состояние:
 * число копий мультикаста, разброс, бонус урона и прочие изменяемые поля.
 *
 * Если состояния нет, а в слоте уже стоит та же карта из конструктора
 * оружия, возвращается она: старый сейв не должен заменять боссовский
 * мультикаст ×3 заводской ×2.
 * @param saved - id карты и сохранённое состояние
 * @param existing - Текущая карта в том же слоте
 * @returns Карта или null, если id неизвестен или это не модификатор
 */
export function restoreModifier(
	saved: SavedModifier | null,
	existing: Modifier | null = null
): Modifier | null {
	if (!saved) return null;
	if (!saved.state && existing?.id === saved.id) return existing;
	const definition = ITEM_DEFINITIONS[saved.id];
	if (definition?.kind !== 'modifier') return null;
	const modifier = definition.factory() as Modifier;
	modifier.restoreState?.(saved.state);
	return modifier;
}
