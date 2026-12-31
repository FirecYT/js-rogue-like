import type Entity from '../entities/Entity';
import type { InputMapper } from '../input/InputMapper';
import { InputAction } from '../input/InputAction';
import type { Chip, ChipUseContext } from '../items/Chip';
import { settingsState } from '../services/SettingsService';

/** Курсор последовательной активации Dash-чипов для каждой сущности. */
const dashCursor = new WeakMap<Entity, number>();

/**
 * Активирует готовые Dash-чипы по Shift.
 *
 * - sequential (по умолчанию): ровно один рывок за раз. Следующий чип
 *   запускается только после завершения активной фазы предыдущего, поэтому
 *   множители скорости не перемножаются, а складывается цепочка рывков.
 * - parallel: все готовые Dash-чипы срабатывают в одном кадре; их
 *   множители перемножаются (3 × 3 = 9 и т.д.).
 *
 * @param entity - Управляемая сущность
 * @param context - Прицел и мир для направленных чипов
 * @returns Индексы использованных чипов (для тестов)
 */
export function activateDashChips(
	entity: Entity,
	context?: ChipUseContext
): number[] {
	const dashes: { chip: Chip; index: number }[] = [];
	entity.inventory.chips.forEach((chip, index) => {
		if (chip?.id === 'dash') dashes.push({ chip, index });
	});

	if (dashes.length === 0) return [];

	const ready = dashes.filter(
		({ index }) =>
			entity.inventory.isChipReady(index) &&
			entity.inventory.chips[index]?.isActive
	);

	if (settingsState.current.chipActivation === 'parallel') {
		for (const { index } of ready) {
			entity.inventory.useChip(index, context);
		}
		return ready.map(({ index }) => index);
	}

	// Последовательно: ждём, пока закончится активная фаза любого рывка.
	if (dashes.some(({ chip }) => chip.isInUse?.(entity))) {
		return [];
	}
	if (ready.length === 0) return [];

	const cursor = dashCursor.get(entity) ?? 0;
	const next = ready.find(({ index }) => index >= cursor) ?? ready[0];
	dashCursor.set(entity, next.index + 1);
	entity.inventory.useChip(next.index, context);
	return [next.index];
}

/**
 * Общая обработка чипов для всех контроллеров игрока: рывок (Shift)
 * и активные чипы по клавишам 1-5/Q. Вынесено из контроллеров, чтобы
 * схемы управления (top-down, танковая) не дублировали логику чипов.
 * @param entity - Управляемая сущность
 * @param input - Маппер действий
 * @param context - Прицел и мир для направленных чипов (прыжок к курсору)
 */
export function handleChipInputs(
	entity: Entity,
	input: InputMapper,
	context?: ChipUseContext
): void {
	if (input.isDown(InputAction.Dash)) {
		activateDashChips(entity, context);
	}

	const chipActions = [
		InputAction.Chip1,
		InputAction.Chip2,
		InputAction.Chip3,
		InputAction.Chip4,
		InputAction.Chip5,
	];
	for (let i = 0; i < chipActions.length; i++) {
		if (input.isPressed(chipActions[i]) && entity.inventory.chips[i]) {
			entity.inventory.useChip(i, context);
		}
	}
}
