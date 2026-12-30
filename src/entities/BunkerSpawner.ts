import type Entity from './Entity';
import type { WorldService } from '../services/WorldService';
import type { BunkerPowerService } from '../services/BunkerPowerService';
import { Spawner } from './Spawner';

/**
 * Комнатный спавнер бункера: частный случай общего `Spawner`. Работает,
 * пока есть питание, активна тревога и игрок рядом; канал питания —
 * `bunker_power` (рубильник в центре бункера). Спавнер не хранится в
 * чанковом сейве: его место детерминировано комнатой.
 */
export class BunkerSpawner extends Spawner {
	/**
	 * @param x - Мировая координата X
	 * @param y - Мировая координата Y
	 * @param power - Питание и тревога бункера
	 * @param world - Проверка проходимости точек спавна
	 * @param getTarget - Управляемое тело (игрок)
	 * @param spawnGuard - Фабрика охраны: спавнит врага, возвращает успех
	 * @param getEntities - Все сущности для подсчёта своей охраны
	 */
	constructor(
		x: number,
		y: number,
		power: BunkerPowerService,
		world: WorldService,
		getTarget: () => Entity,
		spawnGuard: (x: number, y: number) => boolean,
		getEntities: () => readonly Entity[]
	) {
		super(x, y, {
			channel: 'bunker_power',
			canSpawn: () => power.powered && power.isAlarmActive(),
			world,
			getTarget,
			spawnEnemy: spawnGuard,
			getEntities,
		});
	}
}
