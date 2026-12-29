#!/usr/bin/env node
/**
 * Генерирует шаблоны автотайлов из `src/map/autotileLayouts.json`:
 *
 * - `docs/templates/autotile-<layout>-labeled.png` — увеличенная схема
 *   с номером ячейки, координатами и соседями;
 * - `docs/templates/autotile-<layout>-clean.png` — чистый атлас нужного
 *   размера: прозрачные ячейки и цветная сетка-зазор для рисования.
 *
 * Новые раскладки из JSON подхватываются автоматически. Запуск:
 * `npm run templates:autotile`.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const root = path.resolve(__dirname, '..');
const layoutsPath = path.join(root, 'src/map/autotileLayouts.json');
const outputDir = path.join(root, 'docs/templates');
const TILE_SIZE = 32;
const GAP = 1;
const LABEL_SCALE = 3;

const raw = JSON.parse(fs.readFileSync(layoutsPath, 'utf8'));

/** Направления в порядке битов из JSON: смещения в мини-сетке 3×3. */
const DIR_POSITIONS = {
	N: [1, 0],
	NE: [2, 0],
	E: [2, 1],
	SE: [2, 2],
	S: [1, 2],
	SW: [0, 2],
	W: [0, 1],
	NW: [0, 0],
};

/** Минимальный шрифт 3×5 для подписей шаблонов. */
const FONT = {
	' ': ['000', '000', '000', '000', '000'],
	'?': ['110', '001', '010', '000', '010'],
	'0': ['111', '101', '101', '101', '111'],
	'1': ['010', '110', '010', '010', '111'],
	'2': ['110', '001', '010', '100', '111'],
	'3': ['111', '001', '011', '001', '111'],
	'4': ['101', '101', '111', '001', '001'],
	'5': ['111', '100', '110', '001', '110'],
	'6': ['011', '100', '111', '101', '111'],
	'7': ['111', '001', '010', '010', '010'],
	'8': ['111', '101', '111', '101', '111'],
	'9': ['111', '101', '111', '001', '110'],
	A: ['010', '101', '111', '101', '101'],
	B: ['110', '101', '110', '101', '110'],
	C: ['011', '100', '100', '100', '011'],
	D: ['110', '101', '101', '101', '110'],
	E: ['111', '100', '110', '100', '111'],
	F: ['111', '100', '110', '100', '100'],
	G: ['011', '100', '101', '101', '011'],
	H: ['101', '101', '111', '101', '101'],
	I: ['111', '010', '010', '010', '111'],
	J: ['001', '001', '001', '101', '010'],
	K: ['101', '101', '110', '101', '101'],
	L: ['100', '100', '100', '100', '111'],
	M: ['101', '111', '111', '101', '101'],
	N: ['101', '111', '111', '111', '101'],
	O: ['010', '101', '101', '101', '010'],
	P: ['110', '101', '110', '100', '100'],
	Q: ['010', '101', '101', '111', '011'],
	R: ['110', '101', '110', '101', '101'],
	S: ['011', '100', '010', '001', '110'],
	T: ['111', '010', '010', '010', '010'],
	U: ['101', '101', '101', '101', '111'],
	V: ['101', '101', '101', '101', '010'],
	W: ['101', '101', '111', '111', '101'],
	X: ['101', '101', '010', '101', '101'],
	Y: ['101', '101', '010', '010', '010'],
	Z: ['111', '001', '010', '100', '111'],
	'#': ['101', '111', '101', '111', '101'],
	'(': ['010', '100', '100', '100', '010'],
	')': ['010', '001', '001', '001', '010'],
	'+': ['000', '010', '111', '010', '000'],
	'-': ['000', '000', '111', '000', '000'],
	',': ['000', '000', '000', '010', '100'],
	'.': ['000', '000', '000', '000', '010'],
	':': ['000', '010', '000', '010', '000'],
	'/': ['001', '001', '010', '100', '100'],
};

function createImage(width, height, fill = [0, 0, 0, 0]) {
	const image = { width, height, data: Buffer.alloc(width * height * 4) };
	if (fill[3] !== 0) fillRect(image, 0, 0, width, height, fill);
	return image;
}

function setPixel(image, x, y, color) {
	if (x < 0 || y < 0 || x >= image.width || y >= image.height) return;
	const i = (y * image.width + x) * 4;
	image.data[i] = color[0];
	image.data[i + 1] = color[1];
	image.data[i + 2] = color[2];
	image.data[i + 3] = color[3] ?? 255;
}

function fillRect(image, x, y, width, height, color) {
	for (let py = y; py < y + height; py++) {
		for (let px = x; px < x + width; px++) setPixel(image, px, py, color);
	}
}

function strokeRect(image, x, y, width, height, color) {
	for (let px = x; px < x + width; px++) {
		setPixel(image, px, y, color);
		setPixel(image, px, y + height - 1, color);
	}
	for (let py = y; py < y + height; py++) {
		setPixel(image, x, py, color);
		setPixel(image, x + width - 1, py, color);
	}
}

function drawText(image, text, x, y, scale, color) {
	const value = String(text).toUpperCase();
	let cursor = x;
	for (const char of value) {
		const glyph = FONT[char] ?? FONT['?'] ?? FONT[' '];
		for (let row = 0; row < glyph.length; row++) {
			for (let col = 0; col < glyph[row].length; col++) {
				if (glyph[row][col] !== '1') continue;
				fillRect(
					image,
					cursor + col * scale,
					y + row * scale,
					scale,
					scale,
					color
				);
			}
		}
		cursor += 4 * scale;
	}
}

let crcTable = null;
function crc32(buffer) {
	if (!crcTable) {
		crcTable = new Uint32Array(256);
		for (let n = 0; n < 256; n++) {
			let c = n;
			for (let k = 0; k < 8; k++) {
				c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
			}
			crcTable[n] = c >>> 0;
		}
	}
	let crc = 0xffffffff;
	for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
	return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
	const typeBuffer = Buffer.from(type, 'ascii');
	const length = Buffer.alloc(4);
	length.writeUInt32BE(data.length, 0);
	const crc = Buffer.alloc(4);
	crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
	return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(image) {
	const stride = image.width * 4;
	const rawData = Buffer.alloc((stride + 1) * image.height);
	for (let y = 0; y < image.height; y++) {
		const rowStart = y * (stride + 1);
		rawData[rowStart] = 0;
		image.data.copy(rawData, rowStart + 1, y * stride, (y + 1) * stride);
	}
	const ihdr = Buffer.alloc(13);
	ihdr.writeUInt32BE(image.width, 0);
	ihdr.writeUInt32BE(image.height, 4);
	ihdr[8] = 8;
	ihdr[9] = 6;
	return Buffer.concat([
		Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
		pngChunk('IHDR', ihdr),
		pngChunk('IDAT', zlib.deflateSync(rawData, { level: 9 })),
		pngChunk('IEND', Buffer.alloc(0)),
	]);
}

function atlasSize(layout) {
	return {
		width: layout.columns * TILE_SIZE + (layout.columns - 1) * GAP,
		height: layout.rows * TILE_SIZE + (layout.rows - 1) * GAP,
	};
}

function activeDirections(mask) {
	if (mask === null) return [];
	return raw.bits.filter((_, bit) => (mask & (1 << bit)) !== 0);
}

function wrapWords(words, maxChars) {
	if (words.length === 0) return ['NONE'];
	const lines = [];
	let line = '';
	for (const word of words) {
		const next = line ? `${line} ${word}` : word;
		if (line && next.length > maxChars) {
			lines.push(line);
			line = word;
		} else {
			line = next;
		}
	}
	if (line) lines.push(line);
	return lines;
}

function writeCleanTemplate(layout, id) {
	const size = atlasSize(layout);
	const image = createImage(size.width, size.height, [71, 85, 105, 255]);
	for (let cell = 0; cell < layout.cells.length; cell++) {
		const col = cell % layout.columns;
		const row = Math.floor(cell / layout.columns);
		const x = col * (TILE_SIZE + GAP);
		const y = row * (TILE_SIZE + GAP);
		const mask = layout.cells[cell];
		if (mask === null) {
			fillRect(image, x, y, TILE_SIZE, TILE_SIZE, [127, 29, 29, 150]);
			for (let i = 0; i < TILE_SIZE; i++) {
				setPixel(image, x + i, y + i, [248, 113, 113, 190]);
			}
			continue;
		}
		// Прозрачная ячейка: зазор остаётся видимой сеткой.
		for (let py = y; py < y + TILE_SIZE; py++) {
			for (let px = x; px < x + TILE_SIZE; px++) {
				setPixel(image, px, py, [0, 0, 0, 0]);
			}
		}
	}
	const file = path.join(outputDir, `autotile-${id}-clean.png`);
	fs.writeFileSync(file, encodePng(image));
	return file;
}

function drawNeighborDiagram(image, mask, x, y) {
	const box = 12;
	const gap = 2;
	const total = box * 3 + gap * 2;
	const startX = x + Math.floor((96 - total) / 2);
	const startY = y;
	for (let gridY = 0; gridY < 3; gridY++) {
		for (let gridX = 0; gridX < 3; gridX++) {
			const bx = startX + gridX * (box + gap);
			const by = startY + gridY * (box + gap);
			let active = false;
			if (gridX === 1 && gridY === 1) {
				active = true;
			} else {
				for (let bit = 0; bit < raw.bits.length; bit++) {
					const [px, py] = DIR_POSITIONS[raw.bits[bit]];
					if (px === gridX && py === gridY && (mask & (1 << bit)) !== 0) {
						active = true;
					}
				}
			}
			fillRect(image, bx, by, box, box, [71, 85, 105, 255]);
			fillRect(
				image,
				bx + 1,
				by + 1,
				box - 2,
				box - 2,
				active ? [56, 189, 248, 255] : [15, 23, 42, 255]
			);
		}
	}
}

function writeLabeledTemplate(layout, id) {
	const size = atlasSize(layout);
	const padding = 18;
	const header = 58;
	const cellSpan = (TILE_SIZE + GAP) * LABEL_SCALE;
	const scaledCell = TILE_SIZE * LABEL_SCALE;
	const width = padding * 2 + size.width * LABEL_SCALE;
	const height = padding * 2 + header + size.height * LABEL_SCALE;
	const image = createImage(width, height, [15, 23, 42, 255]);
	const title = `AUTOTILE ${id.toUpperCase()} - ${layout.columns}X${layout.rows} CELLS, ${TILE_SIZE}PX + ${GAP}PX GAP`;
	drawText(image, title, padding, padding, 2, [226, 232, 240, 255]);
	const subtitle = layout.usesCorners
		? 'CENTER = TILE, BLUE = SAME NEIGHBOR; BITS: N NE E SE S SW W NW'
		: 'CENTER = TILE, BLUE = SAME NEIGHBOR; BITS: N E S W (CORNERS UNUSED)';
	drawText(image, subtitle, padding, padding + 22, 1, [148, 163, 184, 255]);

	for (let cell = 0; cell < layout.cells.length; cell++) {
		const col = cell % layout.columns;
		const row = Math.floor(cell / layout.columns);
		const x = padding + col * cellSpan;
		const y = padding + header + row * cellSpan;
		const mask = layout.cells[cell];
		if (mask === null) {
			fillRect(image, x, y, scaledCell, scaledCell, [63, 29, 46, 255]);
			strokeRect(
				image,
				x,
				y,
				scaledCell,
				scaledCell,
				[248, 113, 113, 255]
			);
			drawText(image, 'SPARE', x + 12, y + 43, 3, [252, 165, 165, 255]);
			continue;
		}
		fillRect(image, x, y, scaledCell, scaledCell, [30, 41, 59, 255]);
		strokeRect(image, x, y, scaledCell, scaledCell, [71, 85, 105, 255]);
		drawText(
			image,
			`#${cell} (${row},${col})`,
			x + 4,
			y + 4,
			2,
			[226, 232, 240, 255]
		);
		drawNeighborDiagram(image, mask, x, y + 22);
		const lines = wrapWords(activeDirections(mask), 11);
		for (let i = 0; i < Math.min(2, lines.length); i++) {
			drawText(image, lines[i], x + 4, y + 65 + i * 12, 2, [148, 163, 184, 255]);
		}
	}
	const file = path.join(outputDir, `autotile-${id}-labeled.png`);
	fs.writeFileSync(file, encodePng(image));
	return file;
}

function main() {
	fs.mkdirSync(outputDir, { recursive: true });
	const generated = [];
	for (const [id, layout] of Object.entries(raw.layouts)) {
		generated.push(writeCleanTemplate(layout, id));
		generated.push(writeLabeledTemplate(layout, id));
	}
	for (const file of generated) {
		console.log(path.relative(root, file));
	}
}

main();
