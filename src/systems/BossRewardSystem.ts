import type { ISystem } from '../core/interfaces';
import { UpdatePhase } from '../core/interfaces';
import type { EntityWorld } from '../core/EntityWorld';
import type Entity from '../entities/Entity';
import { DeclarativeEntity } from '../entities/DeclarativeEntity';
import { ITEM_DEFINITIONS } from '../content/items/definitions';
import { createPickupFromItem } from '../utils';
import { eventBus } from '../events/EventBus';
import type { Unsubscribe } from '../events/EventBus';
import FloatingText from '../components/FloatingText';
import type { FloatingTextSystem } from './FloatingTextSystem';

/**
 * Награда за босса: гарантированный тематический предмет, а не случайный
 * лут из пула региона.
 *
 * Босс умирает один раз, поэтому дублей нет: голова сохраняется в
 * `ChunkEntityService` мёртвой и не возрождается после загрузки. Предмет
 * кладётся на землю обычным `PickupItem` без `worldKey` — такие подбираемые
 * вещи попадают в `drops` сейва и возвращаются вместе с остальными.
 */
export class BossRewardSystem implements ISystem {
	public readonly phase = UpdatePhase.Cleanup;
	public enabled = true;

	private readonly unsubscribe: Unsubscribe;

	/**
	 * @param entityWorld - Контейнер сущностей: сюда кладётся награда
	 * @param floatingTextSystem - Всплывающая подпись с названием предмета
	 */
	constructor(
		private readonly entityWorld: EntityWorld,
		private readonly floatingTextSystem: FloatingTextSystem
	) {
		this.unsubscribe = eventBus.on('entityDied', ({ entity }) => {
			this.award(entity);
		});
	}

	/** Событийная система: обновлять каждый кадр нечего. */
	update(): void {
		// Награда выдаётся по событию смерти.
	}

	/**
	 * Выдаёт награду, если погибла голова босса с `rewardItemId`.
	 * @param entity - Погибшая сущность
	 */
	private award(entity: Entity): void {
		if (!(entity instanceof DeclarativeEntity)) return;
		const itemId = entity.definition.boss?.rewardItemId;
		if (!itemId) return;

		const definition = ITEM_DEFINITIONS[itemId];
		if (!definition) return;

		const item = definition.factory();
		this.entityWorld.spawn(createPickupFromItem(item, entity.x, entity.y));
		this.floatingTextSystem.add(
			new FloatingText(
				entity.x,
				entity.y - 46,
				`Награда: ${item.name}`,
				180
			)
		);
	}

	/** Снимает подписку на шину событий. */
	dispose(): void {
		this.unsubscribe();
	}
}
