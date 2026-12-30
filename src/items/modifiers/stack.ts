import type { Modifier } from './Modifier';
import { freshCastState, type CastState } from '../CastState';
import type { StatusApplication } from '../../combat/Status';

/** Идентификатор карты-разделителя payload. */
export const DETONATOR_ID = 'mod_detonator';
/** Идентификатор карты-копировщика следующей карты. */
export const ECHO_ID = 'mod_echo';

/** Результат свёртки слотов: основной каст, payload и тепло выстрела. */
export interface ResolvedStack {
	/** Состояние основного снаряда (слоты левее «Детонатора»). */
	main: CastState;
	/** Состояние payload (слоты правее «Детонатора»), null — триггера нет. */
	payload: CastState | null;
	/** Итоговое тепло от карт: payload платит +50%. */
	heat: number;
}

/** Добавляет тепло карты к состоянию (только конечное положительное). */
function addCardHeat(state: CastState, card: Modifier): void {
	const heat = card.price.heat ?? 0;
	if (Number.isFinite(heat) && heat > 0) {
		state.heat += heat;
	}
}

/** Применяет карту и добавляет её тепло к состоянию. */
function applyCard(state: CastState, card: Modifier): void {
	card.applyToCast(state);
	addCardHeat(state, card);
}

/**
 * Прогоняет карты сегмента слева направо. Подряд идущие «Эхо» повторяют
 * следующую карту: N «Эхо» дают N+1 применений эффекта, но цена карты
 * в тепле платится один раз; «Детонатор» не копируется, а на глубине
 * payload игнорируется.
 * @param state - Состояние сегмента
 * @param cards - Карты сегмента по порядку слотов
 * @param ignoreDetonator - Игнорировать ли «Детонатор» (внутри payload)
 */
function applySegment(
	state: CastState,
	cards: readonly Modifier[],
	ignoreDetonator: boolean
): void {
	for (let i = 0; i < cards.length; i++) {
		const card = cards[i];
		if (ignoreDetonator && card.id === DETONATOR_ID) continue;
		if (card.id !== ECHO_ID) {
			applyCard(state, card);
			continue;
		}

		// Серия «Эхо» подряд: каждое платит своё тепло и добавляет ещё один
		// повтор следующей карты. Итог — N+1 применений эффекта; тепло самой
		// карты платится один раз, как за одну карту в слоте.
		let echoes = 0;
		let nextIndex = i;
		while (
			nextIndex < cards.length &&
			cards[nextIndex].id === ECHO_ID
		) {
			applyCard(state, cards[nextIndex]);
			echoes++;
			nextIndex++;
		}
		const next = cards[nextIndex];
		if (next && next.id !== DETONATOR_ID) {
			for (let copy = 0; copy < echoes + 1; copy++) {
				next.applyToCast(state);
			}
			addCardHeat(state, next);
			i = nextIndex;
		} else {
			// Серия уже применена; «Детонатор» в payload пропустит
			// обычная проверка на следующей итерации.
			i = nextIndex - 1;
		}
	}
}

/**
 * Свёртка упорядоченного стека слотов в основной и payload-касты.
 * Слоты левее первого «Детонатора» собирают основной снаряд, правее —
 * payload с 50% базового урона и ценой тепла +50%. Глубина payload — 1.
 * @param slots - Слоты модификаторов оружия
 * @param baseDamage - Базовый урон ствола
 * @param innateStatuses - Врождённые статусы снаряда ствола
 */
export function resolveModifierStack(
	slots: readonly (Modifier | null)[],
	baseDamage: number,
	innateStatuses: readonly StatusApplication[] = []
): ResolvedStack {
	const cards = slots.filter(
		(modifier): modifier is Modifier => modifier !== null
	);
	const detonatorIndex = cards.findIndex((card) => card.id === DETONATOR_ID);
	const mainCards =
		detonatorIndex === -1 ? cards : cards.slice(0, detonatorIndex);
	const payloadCards =
		detonatorIndex === -1 ? null : cards.slice(detonatorIndex + 1);

	const main = freshCastState(baseDamage);
	main.statuses.push(...innateStatuses);
	applySegment(main, mainCards, false);

	let payload: CastState | null = null;
	if (detonatorIndex !== -1) {
		// «Детонатор» — часть основного сегмента: его цена платится всегда.
		applyCard(main, cards[detonatorIndex]);
		payload = freshCastState(baseDamage * 0.5);
		payload.statuses.push(...innateStatuses);
		applySegment(payload, payloadCards ?? [], true);
	}

	const heat = main.heat + (payload ? payload.heat * 1.5 : 0);
	return { main, payload, heat };
}
