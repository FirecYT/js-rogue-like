import type { RegionSpawnEntry } from './regions/definitions';

/**
 * Взвешенный выбор определения моба из спавн-таблицы региона.
 * @param spawns - Таблица спавна биома
 * @param rng - Источник случайности (0..1), по умолчанию Math.random
 * @returns id определения или null, если таблица пуста
 */
export function pickWeightedSpawn(
	spawns: readonly RegionSpawnEntry[],
	rng: () => number = Math.random
): string | null {
	const total = spawns.reduce((sum, entry) => sum + entry.weight, 0);
	if (total <= 0) return null;
	let roll = rng() * total;
	for (const entry of spawns) {
		roll -= entry.weight;
		if (roll <= 0) return entry.defId;
	}
	return spawns[spawns.length - 1]?.defId ?? null;
}
