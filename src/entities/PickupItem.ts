import Entity from './Entity';
import { Item } from '../items/Item';
import type { DamageInfo } from '../combat/Damage';

/**
 * Подбираемый предмет на карте: хранит Item и обрабатывает подбор сущностью.
 */
export abstract class PickupItem extends Entity {
	public item: Item;
	/**
	 * Ключ тайника в состоянии мира (`chunkX:chunkY:loot`).
	 * Позволяет запомнить подбор и не возрождать лут после загрузки.
	 */
	public worldKey: string | null = null;

	/**
	 * @param x - Мировая координата X
	 * @param y - Мировая координата Y
	 * @param item - Предмет, который выдаётся при подборе
	 */
	constructor(x: number, y: number, item: Item) {
		super(x, y, 1);
		this.item = item;
		// Предметы на земле: пули пролетают сквозь, расталкивание не действует
		this.targetable = false;
		this.solid = false;
	}

	/**
	 * Отрисовка по умолчанию: жёлтый круг и «?».
	 * @param ctx - Контекст канваса
	 */
	render(ctx: CanvasRenderingContext2D): void {
		ctx.fillStyle = '#ff0';
		ctx.beginPath();
		ctx.arc(this.x, this.y, 8, 0, Math.PI * 2);
		ctx.fill();
		ctx.fillStyle = '#000';
		ctx.font = '10px Arial';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillText('?', this.x, this.y);
	}

	/**
	 * Подбираемые предметы не получают урон.
	 */
	takeDamage(_damage: number, _info: DamageInfo): void {
		// игнорируем
	}
}
