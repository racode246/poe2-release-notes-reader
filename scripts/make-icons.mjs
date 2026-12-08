// Draws the extension icons (src/icons/icon-<size>.png): a dark tile with a gold rim, the text
// "PoE2", and a green and an orange line (the reader's colours for new and changed entries).
// No dependencies: shapes and letters are rasterised by hand with supersampling and written with
// a minimal PNG encoder.
// Run: node scripts/make-icons.mjs [--preview <file.png>]   (preview: all sizes enlarged, to check them)
import { mkdir, writeFile } from 'node:fs/promises';
import { crc32, deflateSync } from 'node:zlib';

const SIZES = [16, 32, 48, 128];
const SAMPLES = 6;

const BACKGROUND = [0x14, 0x11, 0x0f];
const GOLD = [0xc8, 0xa8, 0x6b];
const TEXT = [0xf0, 0xd9, 0xa0];
const NEW = [0x74, 0xd6, 0x80];
const CHANGE = [0xf5, 0xa6, 0x52];

/** Points of an arc, angles in degrees, clockwise on screen (y grows downwards). */
function arc(cx, cy, r, from, to) {
  const steps = 24;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
}

/** Letters as pen strokes in a box `width` wide and 1 high (0 = cap line, 1 = baseline). */
const GLYPHS = {
  P: { width: 0.58, strokes: [[[0, 0], [0, 1]], [[0, 0], [0.3, 0], ...arc(0.3, 0.28, 0.28, -90, 90), [0, 0.56]]] },
  o: { width: 0.62, strokes: [arc(0.31, 0.69, 0.31, 0, 360)] },
  E: { width: 0.52, strokes: [[[0.52, 0], [0, 0], [0, 1], [0.52, 1]], [[0, 0.5], [0.44, 0.5]]] },
  2: { width: 0.58, strokes: [[...arc(0.29, 0.29, 0.29, 180, 400), [0, 1], [0.58, 1]]] },
};
const LETTER_GAP = 0.2;

/** Pen strokes of `text`, `height` tall, centred on `centerX`, cap line at `top` (canvas units 0..1). */
function textStrokes(text, centerX, top, height) {
  const glyphs = [...text].map((ch) => GLYPHS[ch]);
  const width = glyphs.reduce((sum, g) => sum + g.width, 0) + LETTER_GAP * (glyphs.length - 1);
  let x = centerX - (width * height) / 2;
  const out = [];
  for (const glyph of glyphs) {
    for (const stroke of glyph.strokes) out.push(stroke.map(([px, py]) => [x + px * height, top + py * height]));
    x += (glyph.width + LETTER_GAP) * height;
  }
  return out;
}

/** "PoE2" as 3x5 dot letters: pen strokes turn to mush when a letter is only 3 pixels wide. */
const DOT_LETTERS = ['##. ... ### ##.', '#.# ... #.. ..#', '##. ### ##. .#.', '#.. #.# #.. #..', '#.. ### ### ###'];

/** The 16 px icon, drawn on its pixel grid: no rim (it would cost 2 of the 16 columns), dot letters, one two-colour line. */
function tinyShapes() {
  const px = 1 / 16;
  const dot = (col, row, color, w = 1) => ({ x: col * px, y: row * px, w: w * px, h: px, r: 0, color });
  const letters = DOT_LETTERS.flatMap((line, row) => [...line].flatMap((ch, col) => (ch === '#' ? [dot(col + 1, row + 3, TEXT)] : [])));
  return [
    { x: 0, y: 0, w: 1, h: 1, r: 0.16, color: BACKGROUND },
    ...letters,
    ...[11, 12].flatMap((row) => [dot(2, row, NEW, 6), dot(8, row, CHANGE, 6)]),
  ];
}

/** What to draw, later shapes on top. Small icons get a thinner rim and heavier letters. */
function shapesFor(size) {
  if (size < 24) return tinyShapes();
  const small = size < 48;
  const rim = small ? 0.045 : 0.05;
  const text = small ? { top: 0.24, height: 0.24, pen: 0.075 } : { top: 0.2, height: 0.25, pen: 0.058 };
  const bars = small
    ? [{ x: 0.14, y: 0.68, w: 0.72, h: 0.1, r: 0.05, color: NEW }, { x: 0.14, y: 0.68, w: 0.36, h: 0.1, r: 0.05, color: NEW }, { x: 0.5, y: 0.68, w: 0.36, h: 0.1, r: 0.05, color: CHANGE }]
    : [{ x: 0.18, y: 0.585, w: 0.64, h: 0.085, r: 0.0425, color: NEW }, { x: 0.18, y: 0.735, w: 0.64, h: 0.085, r: 0.0425, color: CHANGE }];
  return [
    { x: 0.02, y: 0.02, w: 0.96, h: 0.96, r: 0.2, color: GOLD },
    { x: 0.02 + rim, y: 0.02 + rim, w: 0.96 - rim * 2, h: 0.96 - rim * 2, r: 0.2 - rim, color: BACKGROUND },
    ...bars,
    ...textStrokes('PoE2', 0.5, text.top, text.height).map((points) => ({ points, pen: text.pen, color: TEXT })),
  ];
}

function distanceToSegment(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/** Is the point inside the shape (a rounded rectangle, or a pen stroke along `points`)? */
function inside(shape, px, py) {
  if (shape.points) {
    return shape.points.some((point, i) => i > 0 && distanceToSegment(px, py, shape.points[i - 1], point) <= shape.pen / 2);
  }
  const { x, y, w, h, r } = shape;
  if (px < x || px > x + w || py < y || py > y + h) return false;
  const cx = Math.min(Math.max(px, x + r), x + w - r);
  const cy = Math.min(Math.max(py, y + r), y + h - r);
  return (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
}

/** @returns {Buffer} RGBA pixels */
function draw(size) {
  const shapes = shapesFor(size);
  const pixels = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0, 0];
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          const px = (x + (sx + 0.5) / SAMPLES) / size;
          const py = (y + (sy + 0.5) / SAMPLES) / size;
          const shape = shapes.findLast((s) => inside(s, px, py));
          if (!shape) continue;
          for (let c = 0; c < 3; c++) sum[c] += shape.color[c];
          sum[3]++;
        }
      }
      const at = (y * size + x) * 4;
      // Straight (non-premultiplied) alpha: colour is the average of the covered samples.
      for (let c = 0; c < 3; c++) pixels[at + c] = sum[3] ? Math.round(sum[c] / sum[3]) : 0;
      pixels[at + 3] = Math.round((sum[3] / SAMPLES ** 2) * 255);
    }
  }
  return pixels;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

function png(width, height, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8 bit, RGBA
  const rows = Buffer.alloc((width * 4 + 1) * height); // each row starts with filter byte 0
  for (let y = 0; y < height; y++) pixels.copy(rows, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** All sizes side by side on a grey background, each pixel enlarged so every icon is 256 px tall. */
function previewSheet(icons) {
  const cell = 256;
  const width = (cell + 16) * icons.length + 16;
  const height = cell + 32;
  const sheet = Buffer.alloc(width * height * 4);
  for (let i = 0; i < sheet.length; i += 4) sheet.set([0x40, 0x44, 0x48, 0xff], i);
  icons.forEach(({ size, pixels }, index) => {
    const scale = cell / size;
    for (let y = 0; y < cell; y++) {
      for (let x = 0; x < cell; x++) {
        const from = (Math.floor(y / scale) * size + Math.floor(x / scale)) * 4;
        const to = ((y + 16) * width + 16 + index * (cell + 16) + x) * 4;
        const alpha = pixels[from + 3] / 255;
        for (let c = 0; c < 3; c++) sheet[to + c] = Math.round(pixels[from + c] * alpha + sheet[to + c] * (1 - alpha));
      }
    }
  });
  return png(width, height, sheet);
}

const icons = SIZES.map((size) => ({ size, pixels: draw(size) }));
await mkdir('src/icons', { recursive: true });
for (const { size, pixels } of icons) {
  await writeFile(`src/icons/icon-${size}.png`, png(size, size, pixels));
  console.log(`src/icons/icon-${size}.png`);
}
const previewAt = process.argv.indexOf('--preview');
if (previewAt > 0) await writeFile(process.argv[previewAt + 1], previewSheet(icons));
