import type Entity from '../entities/Entity';
import { DeclarativeEntity } from '../entities/DeclarativeEntity';
import { RegionHazard, type RegionHazardKind } from '../entities/RegionHazard';
import Player from '../Player';
import { Trader } from '../entities/Trader';
import { Medic } from '../entities/Medic';
import { Mechanic } from '../entities/Mechanic';
import { Salvager } from '../entities/Salvager';
import { TrainingDummy } from '../entities/TrainingDummy';

/** Человеческие имена региональных угроз для строки причины смерти. */
const HAZARD_NAMES: Record<RegionHazardKind, string> = {
	crystal: 'осколки кристалла',
	glass: 'осколки стекла',
	ice: 'осколки льда',
	ash: 'пепел',
	debris: 'обломки',
};

/**
 * Имя сущности для игрового текста (без отладочных id и имён классов).
 * Единый резолвер, чтобы экран итогов не показывал `Player` или `RegionHazard`.
 * @param entity - Сущность, имя которой нужно
 */
export function entityDisplayName(entity: Entity): string {
	if (entity instanceof DeclarativeEntity) {
		return entity.definition.name.trim() || 'неизвестный источник';
	}
	if (entity instanceof RegionHazard) return HAZARD_NAMES[entity.hazardKind];
	if (entity instanceof Player) return 'Игрок';
	if (entity instanceof Trader) return 'Торговец';
	if (entity instanceof Medic) return 'Медик';
	if (entity instanceof Mechanic) return 'Механик';
	if (entity instanceof Salvager) return 'Скупщик';
	if (entity instanceof TrainingDummy) return 'Манекен';
	return 'неизвестный источник';
}
