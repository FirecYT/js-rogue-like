import type { DamageRecord } from './Damage';
import type { StatusId } from './Status';
import { entityDisplayName } from './EntityName';

/** Заголовок строки причины смерти на экране итогов. */
export const DEATH_CAUSE_PREFIX = 'Причина смерти: ';

/** Предел длины строки причины смерти, символы. */
export const MAX_DEATH_CAUSE_LENGTH = 48;

/** Русские названия статусов в строке причины смерти. */
const STATUS_CAUSES: Record<StatusId, string> = {
	burn: 'горение',
	freeze: 'заморозка',
	shock: 'шок',
	corrosion: 'коррозия',
	stun: 'оглушение',
	slow: 'замедление',
	mark: 'метка',
	haste: 'разгон',
};

/**
 * Превращает запись урона в готовую строку для экрана итогов.
 * Возвращает null, если записи нет: пустой ярлык «Причина смерти:» запрещён.
 * @param record - Последний урон тела
 */
export function formatDeathCause(
	record: DamageRecord | null | undefined
): string | null {
	if (!record) return null;
	const detail = describeDamage(record).trim();
	if (!detail) return null;
	return truncateLine(`${DEATH_CAUSE_PREFIX}${detail}`);
}

/**
 * Описывает источник и канал урона сухо, без советов и оценок.
 * @param record - Запись урона
 */
function describeDamage(record: DamageRecord): string {
	switch (record.kind) {
		case 'projectile':
			return `${attackerName(record)}, снаряд`;
		case 'explosion':
			return `${attackerName(record)}, взрыв`;
		case 'status':
			return statusCause(record.statusId);
		case 'hazard':
			return record.attacker ? entityDisplayName(record.attacker) : 'среда';
		case 'selfDestruct':
			return 'собственный взрыв';
		case 'debug':
			return 'отладочная команда';
		default:
			// Битый или отсутствующий kind трактуется как снаряд и не роняет экран.
			return `${attackerName(record)}, снаряд`;
	}
}

/** Имя атакующего или нейтральная подпись, если его нет. */
function attackerName(record: DamageRecord): string {
	return record.attacker ? entityDisplayName(record.attacker) : 'неизвестный источник';
}

/** Подпись статуса; битый id не оставляет строку пустой. */
function statusCause(statusId: StatusId | undefined): string {
	if (!statusId) return 'неизвестный статус';
	return STATUS_CAUSES[statusId] ?? 'неизвестный статус';
}

/** Обрезает строку до предела с многоточием. */
function truncateLine(line: string): string {
	if (line.length <= MAX_DEATH_CAUSE_LENGTH) return line;
	return `${line.slice(0, MAX_DEATH_CAUSE_LENGTH - 1)}…`;
}
