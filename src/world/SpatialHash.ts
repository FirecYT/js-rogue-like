import type Entity from '../entities/Entity';

/**
 * Равномерная пространственная сетка для быстрых запросов «кто рядом».
 * Снижает проверки коллизий и попаданий с O(n²) до O(n) по соседним ячейкам.
 *
 * Хеш перестраивается каждый тик (дёшево для сотен сущностей) и не хранит
 * ссылки на удалённые сущности дольше одного rebuild.
 */
export class SpatialHash {
	private readonly cells = new Map<number, Entity[]>();
	private readonly cellSize: number;

	/**
	 * @param cellSize - Размер ячейки в пикселях (не меньше типичного радиуса запроса)
	 */
	constructor(cellSize = 128) {
		this.cellSize = Math.max(16, cellSize);
	}

	/** Очищает сетку перед перестройкой. */
	clear(): void {
		this.cells.clear();
	}

	/**
	 * Перестраивает сетку по списку сущностей.
	 * @param entities - Сущности для индексации
	 */
	rebuild(entities: readonly Entity[]): void {
		this.cells.clear();
		for (const entity of entities) {
			this.insert(entity);
		}
	}

	/**
	 * Добавляет сущность в ячейку без очистки (для инкрементального наполнения).
	 * @param entity - Сущность
	 */
	insert(entity: Entity): void {
		const key = this.cellKey(
			Math.floor(entity.x / this.cellSize),
			Math.floor(entity.y / this.cellSize)
		);
		const bucket = this.cells.get(key);
		if (bucket) {
			bucket.push(entity);
		} else {
			this.cells.set(key, [entity]);
		}
	}

	/**
	 * Возвращает сущности в ячейках, пересекающих круг.
	 * Результат может содержать сущности чуть дальше радиуса — точную
	 * проверку дистанции выполняет вызывающий код.
	 * @param x - Центр круга X
	 * @param y - Центр круга Y
	 * @param radius - Радиус в пикселях
	 */
	queryCircle(x: number, y: number, radius: number): Entity[] {
		const minCellX = Math.floor((x - radius) / this.cellSize);
		const maxCellX = Math.floor((x + radius) / this.cellSize);
		const minCellY = Math.floor((y - radius) / this.cellSize);
		const maxCellY = Math.floor((y + radius) / this.cellSize);
		const result: Entity[] = [];
		for (let cx = minCellX; cx <= maxCellX; cx++) {
			for (let cy = minCellY; cy <= maxCellY; cy++) {
				const bucket = this.cells.get(this.cellKey(cx, cy));
				if (bucket) {
					for (const entity of bucket) result.push(entity);
				}
			}
		}
		return result;
	}

	/**
	 * Упаковывает координаты ячейки в числовой ключ.
	 * @param cx - Координата ячейки X
	 * @param cy - Координата ячейки Y
	 */
	private cellKey(cx: number, cy: number): number {
		// Смещение в положительную область + пара простых множителей:
		// коллизии ключей редки, а Map хранит числа без строковых аллокаций.
		return (cx + 0x8000) * 0x10000 + (cy + 0x8000);
	}
}
