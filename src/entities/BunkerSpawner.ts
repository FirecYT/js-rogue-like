import type Entity from './Entity';
import type { WorldService } from '../services/WorldService';
import { Spawner } from './Spawner';
import {
	BUNKER_ALARM_CHANNEL,
	BUNKER_POWER_CHANNEL,
} from './BunkerAlarm';

/**
 * Комнатный спавнер бункера: частный случай общего `Spawner`. Потребитель
 * двух каналов сети механизмов — `bunker_power` и `bunker_alarm`: работает
 * только когда есть питание и идёт тревога, то есть охрана поднимается по
 * тревоге и молчит без питания. Спавнер не хранится в чанковом сейве: его
 * место детерминировано комнатой.
 */
export class BunkerSpawner extends Spawner {
	/**
	 * @param x - Мировая координата X
	 * @param y - Мировая координата Y
	 * @param world - Проверка проходимости точек спавна
	 * @param getTarget - Управляемое тело (игрок)
	 * @param spawnGuard - Фабрика охраны: спавнит врага, возвращает успех
	 * @param getEntities - Все сущности для подсчёта своей охраны
	 */
	constructor(
		x: number,
		y: number,
		world: WorldService,
		getTarget: () => Entity,
		spawnGuard: (x: number, y: number) => boolean,
		getEntities: () => readonly Entity[]
	) {
		super(x, y, {
			channels: [BUNKER_POWER_CHANNEL, BUNKER_ALARM_CHANNEL],
			world,
			getTarget,
			spawnEnemy: spawnGuard,
			getEntities,
		});
	}
}
