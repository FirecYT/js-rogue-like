import type { DeclarativeEntity } from '../entities/DeclarativeEntity';
import type { EntityFactory } from './EntityFactory';
import type { RegionDefinition } from '../content/regions/definitions';
import { pickWeightedSpawn } from '../content/spawns';
import { applyRandomEliteAffix } from '../content/elites';

/**
 * Общий спавн врагов региона: взвешенный выбор из таблицы `region.spawns`,
 * создание сущности через `EntityFactory` и бросок элитного аффикса по
 * `region.eliteChance`.
 *
 * Ограничения (лимит активных, дистанция от игрока, проходимость точки и
 * безопасные зоны) остаются обязанностями вызывающего: сервис создаёт врага
 * ровно в переданной точке.
 */
export class RegionEnemySpawner {
	/**
	 * @param entityFactory - Конвейер сущностей
	 */
	constructor(private readonly entityFactory: EntityFactory) {}

	/**
	 * Создаёт врага региона в точке.
	 * @param region - Регион: его таблица спавна и шанс элиты
	 * @param x - Мировая координата X
	 * @param y - Мировая координата Y
	 * @param rng - Источник случайности (для детерминированного чанкового спавна)
	 * @returns Созданная сущность или null, если таблица спавна пуста
	 */
	spawn(
		region: RegionDefinition,
		x: number,
		y: number,
		rng: () => number = Math.random
	): DeclarativeEntity | null {
		const defId = pickWeightedSpawn(region.spawns, rng);
		if (!defId) return null;
		const spawned = this.entityFactory.spawn(defId, x, y);
		if (rng() < region.eliteChance) {
			applyRandomEliteAffix(spawned, rng);
		}
		return spawned;
	}
}
