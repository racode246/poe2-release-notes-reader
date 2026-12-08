// Draws the extension icons (src/icons/icon-<size>.png). No dependencies: shapes are rasterised
// by hand with 4x supersampling and written with a minimal PNG encoder.
// Run: node scripts/make-icons.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import { crc32, deflateSync } from 'node:zlib';

const SIZES = [16, 32, 48, 128];
const SAMPLES = 4;

const BACKGROUND = [0x14, 0x11, 0x0f];
const GOLD = [0xc8, 0xa8, 0x6b];
const NEW = [0x74, 0xd6, 0x80];
const CHANGE = [0xf5, 0xa6, 0x52];

/** Shapes on a 0..1 canvas, later ones on top: a tile with a gold rim and three list lines. */
const SHAPES = [
  { x: 0.02, y: 0.02, w: 0.96, h: 0.96, r: 0.2, color: GOLD },
  { x: 0.07, y: 0.07, w: 0.86, h: 0.86, r: 0.15, color: BACKGROUND },
  { x: 0.2, y: 0.22, w: 0.44, h: 0.13, r: 0.065, color: GOLD },
  { x: 0.2, y: 0.435, w: 0.6, h: 0.13, r: 0.065, color: NEW },
  { x: 0.2, y: 0.65, w: 0.6, h: 0.13, r: 0.065, color: CHANGE },
];

/** Is the point inside the rounded rectangle? */
function inside({ x, y, w, h, r }, px, py) {
  if (px < x || px > x + w || py < y || py > y + h) return false;
  const cx = Math.min(Math.max(px, x + r), x + w - r);
  const cy = Math.min(Math.max(py, y + r), y + h - r);
  return (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
}

/** @returns {Buffer} RGBA pixels */
function draw(size) {
  const pixels = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0, 0];
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          const px = (x + (sx + 0.5) / SAMPLES) / size;
          const py = (y + (sy + 0.5) / SAMPLES) / size;
          const shape = SHAPES.findLast((s) => inside(s, px, py));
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

function png(size, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8 bit, RGBA
  const rows = Buffer.alloc((size * 4 + 1) * size); // each row starts with filter byte 0
  for (let y = 0; y < size; y++) pixels.copy(rows, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

await mkdir('src/icons', { recursive: true });
for (const size of SIZES) {
  await writeFile(`src/icons/icon-${size}.png`, png(size, draw(size)));
  console.log(`src/icons/icon-${size}.png`);
}
