import layoutData from './autotileLayouts.json';

/**
 * Автотайлы: раскладка атласа и выбор ячейки по соседям.
 *
 * Таблицы раскладок живут в `autotileLayouts.json` — это данные, а не код.
 * Новая раскладка с тем же правилом соседей (стороны и, при желании, углы)
 * добавляется записью в JSON и не требует правок рендера или реестра.
 *
 * Битовая маска соседей: биты идут по кругу от севера:
 * N, NE, E, SE, S, SW, W, NW. Для раскладок без углов учитываются только
 * стороны (N/E/S/W).
 */

interface RawAutotileLayout {
	columns: number;
	rows: number;
	usesCorners: boolean;
	cells: (number | null)[];
}

interface RawAutotileLayouts {
	bits: string[];
	layouts: Record<string, RawAutotileLayout>;
}

const raw = layoutData as RawAutotileLayouts;

/** Идентификаторы раскладок из таблицы (сейчас `edge16` и `blob47`). */
export type AutotileLayout = keyof typeof layoutData.layouts;

/** Раскладка атласа автотайла, подготовленная для выбора ячейки. */
export interface AutotileLayoutSpec {
	readonly id: AutotileLayout;
	readonly columns: number;
	readonly rows: number;
	readonly usesCorners: boolean;
	readonly cells: readonly (number | null)[];
	readonly cellByMask: ReadonlyMap<number, number>;
}

/** Координаты ячейки в атласе (в ячейках, не в пикселях). */
export interface AutotileCell {
	readonly column: number;
	readonly row: number;
}

/** Размер атласа в пикселях для `tileSize` и `gap`. */
export interface AutotileAtlasSize {
	readonly width: number;
	readonly height: number;
}

const NEIGHBOR_OFFSETS: readonly (readonly [number, number])[] = [
	[0, -1], // N
	[1, -1], // NE
	[1, 0], // E
	[1, 1], // SE
	[0, 1], // S
	[-1, 1], // SW
	[-1, 0], // W
	[-1, -1], // NW
];

const BIT_N = 1 << 0;
const BIT_NE = 1 << 1;
const BIT_E = 1 << 2;
const BIT_SE = 1 << 3;
const BIT_S = 1 << 4;
const BIT_SW = 1 << 5;
const BIT_W = 1 << 6;
const BIT_NW = 1 << 7;

const CARDINAL_MASK = BIT_N | BIT_E | BIT_S | BIT_W;

/** Угол важен только когда обе прилегающие стороны — тот же тайл. */
const CORNERS: readonly { bit: number; requires: number }[] = [
	{ bit: BIT_NE, requires: BIT_N | BIT_E },
	{ bit: BIT_SE, requires: BIT_E | BIT_S },
	{ bit: BIT_SW, requires: BIT_S | BIT_W },
	{ bit: BIT_NW, requires: BIT_W | BIT_N },
];

function buildLayout(id: string, rawLayout: RawAutotileLayout): AutotileLayoutSpec {
	const { columns, rows, usesCorners, cells } = rawLayout;
	if (
		!Number.isInteger(columns) ||
		!Number.isInteger(rows) ||
		columns <= 0 ||
		rows <= 0
	) {
		throw new Error(`Autotile «${id}»: некорректная сетка ${columns}×${rows}`);
	}
	if (cells.length !== columns * rows) {
		throw new Error(
			`Autotile «${id}»: ${cells.length} ячеек вместо ${columns * rows}`
		);
	}
	const cellByMask = new Map<number, number>();
	for (let cell = 0; cell < cells.length; cell++) {
		const mask = cells[cell];
		if (mask === null) continue;
		if (!Number.isInteger(mask) || mask < 0 || mask > 255) {
			throw new Error(`Autotile «${id}»: некорректная маска ${mask}`);
		}
		if (cellByMask.has(mask)) {
			throw new Error(`Autotile «${id}»: маска ${mask} повторяется`);
		}
		cellByMask.set(mask, cell);
	}
	return Object.freeze({
		id: id as AutotileLayout,
		columns,
		rows,
		usesCorners,
		cells: Object.freeze([...cells]),
		cellByMask,
	});
}

const layouts = Object.freeze(
	Object.fromEntries(
		Object.entries(raw.layouts).map(([id, layout]) => [
			id,
			buildLayout(id, layout),
		])
	)
) as Readonly<Record<AutotileLayout, AutotileLayoutSpec>>;

/** Порядок направлений в битовой маске (для шаблонов и отладки). */
export const AUTOTILE_BITS: readonly string[] = Object.freeze([...raw.bits]);

/** Проверяет, что строка — известная раскладка автотайла. */
export function isAutotileLayout(value: unknown): value is AutotileLayout {
	return (
		typeof value === 'string' &&
		Object.prototype.hasOwnProperty.call(layouts, value)
	);
}

/** Возвращает подготовленную раскладку по идентификатору. */
export function getAutotileLayout(id: AutotileLayout): AutotileLayoutSpec {
	return layouts[id];
}

/** Все раскладки в порядке таблицы. */
export function getAutotileLayouts(): AutotileLayoutSpec[] {
	return Object.values(layouts);
}

/**
 * Приводит маску соседей к канонической:
 * - без углов угловые биты отбрасываются;
 * - с углами угол остаётся только при обеих прилегающих сторонах.
 */
export function canonicalAutotileMask(
	layout: AutotileLayoutSpec,
	mask: number
): number {
	let result = layout.usesCorners ? mask : mask & CARDINAL_MASK;
	if (!layout.usesCorners) return result;
	for (const corner of CORNERS) {
		if (
			(result & corner.bit) !== 0 &&
			(result & corner.requires) !== corner.requires
		) {
			result &= ~corner.bit;
		}
	}
	return result;
}

/**
 * Собирает маску соседей через `isSame(dx, dy)` и канонизирует её.
 * Для раскладок без углов лишние соседи не запрашиваются.
 */
export function sampleAutotileMask(
	layout: AutotileLayoutSpec,
	isSame: (dx: number, dy: number) => boolean
): number {
	let mask = 0;
	for (let bit = 0; bit < NEIGHBOR_OFFSETS.length; bit++) {
		const value = 1 << bit;
		if (!layout.usesCorners && (value & CARDINAL_MASK) === 0) continue;
		const [dx, dy] = NEIGHBOR_OFFSETS[bit];
		if (isSame(dx, dy)) mask |= value;
	}
	return canonicalAutotileMask(layout, mask);
}

/** Ячейка атласа для уже собранной (или сырой) маски соседей. */
export function autotileCell(
	layout: AutotileLayoutSpec,
	mask: number
): AutotileCell {
	const canonical = canonicalAutotileMask(layout, mask);
	// Таблица проверяется тестами на все 256 масок; запасная ячейка 0
	// нужна только чтобы битые данные не падали в рендере.
	const cell = layout.cellByMask.get(canonical) ?? 0;
	return {
		column: cell % layout.columns,
		row: Math.floor(cell / layout.columns),
	};
}

/** Размер атласа: `columns`/`rows` ячеек `tileSize` с зазором `gap`. */
export function autotileAtlasSize(
	layout: AutotileLayoutSpec,
	tileSize: number,
	gap: number
): AutotileAtlasSize {
	return {
		width:
			layout.columns * tileSize + Math.max(0, layout.columns - 1) * gap,
		height: layout.rows * tileSize + Math.max(0, layout.rows - 1) * gap,
	};
}
