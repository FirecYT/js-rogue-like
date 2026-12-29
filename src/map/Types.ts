import type { AutotileLayout } from './autotile';
import { isAutotileLayout } from './autotile';

/**
 * Реестр тайлов мира.
 *
 * Это единственное место, где блок получает id, правила проходимости и
 * визуал. Генераторы, админ-кисть и будущие моды работают с одним API:
 * `registerTile({ name, passable, opaque, visual })`.
 *
 * Правило простое: один id — одно определение и один визуал. Если блок
 * называется `floor`, он рисуется одной текстурой везде, независимо от
 * региона, чанка или координаты. Вариативность внутри одного блока
 * допускается только через атлас (`autotile`), где выбирается участок
 * одной и той же текстуры по форме блока.
 */

export const TILES = {
	EMPTY: 0,
	FLOOR: 1,
	WALL: 2,
	ROCK: 3,
	BUILDING: 4,
	WATER: 5,
} as const;

export type TileId = number;

/**
 * Визуал блока.
 *
 * - `sprite` — один PNG на все клетки.
 * - `random` — набор PNG, вариант выбирается стабильно от seed чанка и
 *   координаты клетки: рисунок не мигает и переживает сейв.
 * - `autotile` — атлас с раскладкой `layout` (по умолчанию `edge16`: 4×4,
 *   соседи N/E/S/W; `blob47`: 8×6, восемь соседей с внутренними углами).
 *   Ячейки `tileSize` с зазором `gap`. Атлас — это всё ещё одна текстура
 *   блока, просто с вариантами кромок и швов.
 */
export type TileVisualDef =
	| { kind: 'sprite'; texture: string }
	| { kind: 'random'; textures: string[] }
	| {
			kind: 'autotile';
			texture: string;
			layout?: AutotileLayout;
			tileSize?: number;
			gap?: number;
	  };

/** Полное определение зарегистрированного блока. */
export interface TileDef {
	/** Уникальный id в тайловой карте (0 — пустота). */
	id: TileId;
	/** Имя для отладки, админки и модов. */
	name: string;
	/** Можно ли пройти сквозь блок. */
	passable: boolean;
	/** Перекрывает ли блок обзор. */
	opaque: boolean;
	/** Как блок рисуется. У пустоты визуала нет. */
	visual?: TileVisualDef;
}

/**
 * Запись для регистрации. `id` можно не указывать — реестр выдаст
 * следующий свободный. Возвращается фактический id, его и нужно
 * использовать в генераторах и кистях.
 */
export interface TileRegistration {
	id?: TileId;
	name: string;
	passable: boolean;
	opaque: boolean;
	visual?: TileVisualDef;
}

/** Реестр блоков. Экземпляр можно создать отдельно для тестов или модов. */
export class TileRegistry {
	private readonly defs = new Map<TileId, TileDef>();

	/**
	 * Регистрирует блок.
	 * @param input - Определение блока; id опционален
	 * @returns id, под которым блок записан в карту
	 */
	register(input: TileRegistration): TileId {
		const id = input.id ?? this.nextFreeId();
		if (!Number.isInteger(id) || id < 0) {
			throw new Error(`Некорректный id тайла: ${id}`);
		}
		if (this.defs.has(id)) {
			throw new Error(`Тайл с id ${id} уже зарегистрирован`);
		}
		if (!input.name.trim()) {
			throw new Error(`У тайла ${id} пустое имя`);
		}
		for (const def of this.defs.values()) {
			if (def.name === input.name) {
				throw new Error(`Тайл «${input.name}» уже зарегистрирован`);
			}
		}
		if (input.visual) {
			if (
				input.visual.kind === 'autotile' &&
				input.visual.layout !== undefined &&
				!isAutotileLayout(input.visual.layout)
			) {
				throw new Error(
					`У тайла «${input.name}» неизвестная раскладка автоблока: ${String(
						input.visual.layout
					)}`
				);
			}
			const textures =
				input.visual.kind === 'random'
					? input.visual.textures
					: [input.visual.texture];
			if (textures.length === 0) {
				throw new Error(`У тайла «${input.name}» пустой набор текстур`);
			}
			for (const texture of textures) {
				if (!texture.trim()) {
					throw new Error(`У тайла «${input.name}» пустой путь к текстуре`);
				}
			}
		}
		this.defs.set(id, { ...input, id });
		return id;
	}

	/** Возвращает определение блока или undefined. */
	getTile(id: TileId): TileDef | undefined {
		return this.defs.get(id);
	}

	/** Все определения, отсортированные по id. */
	getTiles(): TileDef[] {
		return [...this.defs.values()].sort((a, b) => a.id - b.id);
	}

	/** Уникальные пути текстур, которые нужно загрузить движку. */
	getTextures(): string[] {
		const textures = new Set<string>();
		for (const def of this.defs.values()) {
			const visual = def.visual;
			if (!visual) continue;
			if (visual.kind === 'random') {
				for (const texture of visual.textures) textures.add(texture);
			} else {
				textures.add(visual.texture);
			}
		}
		return [...textures];
	}

	/** Следующий свободный id начиная с 1. */
	private nextFreeId(): TileId {
		let id = 1;
		while (this.defs.has(id)) id++;
		return id;
	}
}

/** Общий реестр игры. Моды регистрируют блоки здесь до `GameFactory.create`. */
export const tileRegistry = new TileRegistry();

tileRegistry.register({
	id: TILES.EMPTY,
	name: 'empty',
	passable: true,
	opaque: true,
});
tileRegistry.register({
	id: TILES.FLOOR,
	name: 'floor',
	passable: true,
	opaque: true,
	visual: {
		kind: 'random',
		textures: [
			'images/floor_3.png',
			'images/floor_4.png',
			'images/floor_5.png',
			'images/floor_6.png',
		],
	},
});
tileRegistry.register({
	id: TILES.WALL,
	name: 'wall',
	passable: false,
	opaque: false,
	visual: { kind: 'autotile', texture: 'images/walls.png', layout: 'blob47' },
});
tileRegistry.register({
	id: TILES.ROCK,
	name: 'rock',
	passable: true,
	opaque: false,
	visual: { kind: 'sprite', texture: 'images/tiles/rock.png' },
});
tileRegistry.register({
	id: TILES.BUILDING,
	name: 'building',
	passable: true,
	opaque: true,
	visual: { kind: 'sprite', texture: 'images/tiles/building.png' },
});
tileRegistry.register({
	id: TILES.WATER,
	name: 'water',
	passable: false,
	opaque: true,
	visual: { kind: 'sprite', texture: 'images/tiles/water.png' },
});

/**
 * Регистрирует блок в общем реестре.
 * @returns id блока
 */
export function registerTile(def: TileRegistration): TileId {
	return tileRegistry.register(def);
}

/** Определение блока по id. */
export function getTileDef(id: TileId): TileDef | undefined {
	return tileRegistry.getTile(id);
}

/** Все блоки мира, отсортированные по id. */
export function getTileDefs(): TileDef[] {
	return tileRegistry.getTiles();
}

/** Все текстуры, на которые ссылаются зарегистрированные блоки. */
export function getTileTextures(): string[] {
	return tileRegistry.getTextures();
}
