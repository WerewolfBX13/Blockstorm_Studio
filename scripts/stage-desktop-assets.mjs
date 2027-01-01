import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.allocUnsafe(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.allocUnsafe(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRgbaPng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc(height * (1 + stride));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + stride);
    raw[rowStart] = 0;
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), rowStart + 1);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    PNG_SIG,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function setPixel(rgba, w, h, x, y, r, g, b, a) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= w || iy < 0 || iy >= h) return;
  const idx = (iy * w + ix) * 4;
  const sa = Math.max(0, Math.min(255, Math.round(a))) / 255;
  const da = rgba[idx + 3] / 255;
  const outA = sa + da * (1 - sa);
  if (outA <= 0) return;
  rgba[idx] = Math.round((r * sa + rgba[idx] * da * (1 - sa)) / outA);
  rgba[idx + 1] = Math.round((g * sa + rgba[idx + 1] * da * (1 - sa)) / outA);
  rgba[idx + 2] = Math.round((b * sa + rgba[idx + 2] * da * (1 - sa)) / outA);
  rgba[idx + 3] = Math.round(outA * 255);
}

function fillRect(rgba, w, h, rx, ry, rw, rh, r, g, b, a) {
  const x0 = Math.max(0, Math.floor(rx));
  const y0 = Math.max(0, Math.floor(ry));
  const x1 = Math.min(w, Math.ceil(rx + rw));
  const y1 = Math.min(h, Math.ceil(ry + rh));
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      setPixel(rgba, w, h, x, y, r, g, b, a);
    }
  }
}

function fillRadial(rgba, w, h, cx, cy, radius, stops) {
  const x0 = Math.max(0, Math.floor(cx - radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const x1 = Math.min(w - 1, Math.ceil(cx + radius));
  const y1 = Math.min(h - 1, Math.ceil(cy + radius));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dist = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (dist > radius) continue;
      const t = dist / radius;
      let s0 = stops[0];
      let s1 = stops[stops.length - 1];
      for (let i = 0; i < stops.length - 1; i++) {
        if (t >= stops[i][0] && t <= stops[i + 1][0]) {
          s0 = stops[i];
          s1 = stops[i + 1];
          break;
        }
      }
      const span = Math.max(1e-6, s1[0] - s0[0]);
      const k = Math.max(0, Math.min(1, (t - s0[0]) / span));
      const r = s0[1] + (s1[1] - s0[1]) * k;
      const g = s0[2] + (s1[2] - s0[2]) * k;
      const b = s0[3] + (s1[3] - s0[3]) * k;
      const a = (s0[4] + (s1[4] - s0[4]) * k) * 255;
      setPixel(rgba, w, h, x, y, r, g, b, a);
    }
  }
}

function renderProceduralSprite(id, size = 64) {
  const rgba = new Uint8Array(size * size * 4);
  const half = size / 2;

  switch (id) {
    case 'pixel_spark': {
      const step = size / 8;
      const pattern = [
        '00011000',
        '00122100',
        '01233210',
        '12344321',
        '12344321',
        '01233210',
        '00122100',
        '00011000',
      ];
      const alphas = [0, 0.25, 0.6, 0.9, 1.0];
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const v = Number(pattern[y][x]);
          if (v > 0) {
            fillRect(rgba, size, size, x * step, y * step, step, step, 255, 255, 255, alphas[v] * 255);
          }
        }
      }
      break;
    }
    case 'block_shard': {
      const step = size / 8;
      fillRect(rgba, size, size, step * 2, step * 2, step * 4, step * 4, 255, 255, 255, 242);
      fillRect(rgba, size, size, step * 2, step * 4, step * 2, step * 2, 220, 225, 235, 216);
      fillRect(rgba, size, size, step * 4, step * 2, step * 2, step * 2, 255, 255, 255, 255);
      break;
    }
    case 'smoke_puff': {
      const puffs = [
        [half, half, half * 0.65, 0.7],
        [half - size * 0.14, half + size * 0.06, half * 0.45, 0.55],
        [half + size * 0.15, half - size * 0.08, half * 0.42, 0.5],
        [half, half - size * 0.15, half * 0.4, 0.45],
      ];
      for (const [cx, cy, r, a] of puffs) {
        fillRadial(rgba, size, size, cx, cy, r, [
          [0, 255, 255, 255, a],
          [0.6, 240, 244, 248, a * 0.5],
          [1, 255, 255, 255, 0],
        ]);
      }
      break;
    }
    case 'flame': {
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const ny = (y + 0.5) / size;
          if (ny < 0.12 || ny > 0.88) continue;
          const t = (ny - 0.12) / 0.76;
          const halfW = Math.sin(t * Math.PI) * 0.34 * size;
          const dx = Math.abs(x + 0.5 - half);
          if (dx <= halfW) {
            const distN = Math.hypot((x + 0.5 - half) / (half * 0.85), (y + 0.5 - half * 1.1) / (half * 0.85));
            const a = Math.max(0, Math.min(1, 1 - distN)) * 255;
            setPixel(rgba, size, size, x, y, 255, 245 - distN * 40, 225 - distN * 80, a);
          }
        }
      }
      break;
    }
    case 'star': {
      fillRadial(rgba, size, size, half, half, half * 0.7, [
        [0, 255, 255, 255, 1],
        [0.4, 255, 255, 255, 0.6],
        [1, 255, 255, 255, 0],
      ]);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const nx = Math.abs(x + 0.5 - half) / (size * 0.42);
          const ny = Math.abs(y + 0.5 - half) / (size * 0.42);
          if (nx + ny <= 1 && (nx <= 0.22 || ny <= 0.22 || nx * ny <= 0.04)) {
            setPixel(rgba, size, size, x, y, 255, 255, 255, 250);
          }
        }
      }
      break;
    }
    case 'magic_orb': {
      fillRadial(rgba, size, size, half, half, half * 0.85, [
        [0, 255, 255, 255, 1],
        [0.3, 255, 255, 255, 0.88],
        [0.6, 255, 255, 255, 0.35],
        [1, 255, 255, 255, 0],
      ]);
      break;
    }
    case 'soft_glow':
    default: {
      fillRadial(rgba, size, size, half, half, half * 0.9, [
        [0, 255, 255, 255, 1],
        [0.5, 255, 255, 255, 0.45],
        [1, 255, 255, 255, 0],
      ]);
      break;
    }
  }
  return encodeRgbaPng(size, size, rgba);
}

function renderEnergyPulseFlipbook(cols = 4, rows = 4, cellSize = 32) {
  const w = cols * cellSize;
  const h = rows * cellSize;
  const rgba = new Uint8Array(w * h * 4);
  const total = cols * rows;

  for (let i = 0; i < total; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cx = col * cellSize + cellSize / 2;
    const cy = row * cellSize + cellSize / 2;
    const t = i / Math.max(1, total - 1);
    const r = (0.18 + Math.sin(t * Math.PI) * 0.65) * (cellSize / 2);

    fillRadial(rgba, w, h, cx, cy, r, [
      [0, 255, 255, 255, 1],
      [0.65, 255, 255, 255, 1 - t * 0.45],
      [1, 255, 255, 255, 0],
    ]);

    const ringR = (0.25 + t * 0.65) * (cellSize / 2);
    const ringAlpha = 0.7 * (1 - t) * 255;
    for (let y = row * cellSize; y < (row + 1) * cellSize; y++) {
      for (let x = col * cellSize; x < (col + 1) * cellSize; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (Math.abs(d - ringR) <= 1.2) {
          setPixel(rgba, w, h, x, y, 255, 255, 255, ringAlpha);
        }
      }
    }
  }
  return encodeRgbaPng(w, h, rgba);
}

const STATIC_PNG_IDS = [
  'circle',
  'crit',
  'fire',
  'fireplace_smoke',
  'snowflake',
  'soft_sparkle',
  'spark',
  'sparkle_shard',
];

const STATIC_PROCEDURAL_IDS = [
  'magic_orb',
  'soft_glow',
  'pixel_spark',
  'smoke_puff',
  'flame',
  'star',
  'block_shard',
];

const FLIPBOOK_PNG_IDS = [
  'bubble',
  'bubble_pop',
  'circling_flame',
  'crit_blood',
  'debris',
  'dust_puff',
  'flame',
  'geyser_fire',
  'glowing_light_large',
  'glowing_light_small',
  'light_glow',
  'out_in',
  'ripple',
  'smoke_dust',
  'smoke_puff',
  'spinning_flame',
  'spiral',
];

const EXTRA_PNG_IDS = ['thunder', 'thunder_sparkle'];

export function stageDesktopAssets(rootDir = ROOT_DIR) {
  const srcAssetsDir = path.join(rootDir, 'src', 'assets');
  const outRoot = path.join(rootDir, 'desktop-assets');
  const singleDir = path.join(outRoot, 'sprites', 'single');
  const flipbookDir = path.join(outRoot, 'sprites', 'flipbook');
  const examplesOutDir = path.join(outRoot, 'examples');

  fs.mkdirSync(singleDir, { recursive: true });
  fs.mkdirSync(flipbookDir, { recursive: true });
  fs.mkdirSync(examplesOutDir, { recursive: true });

  const written = [];

  for (const id of [...STATIC_PNG_IDS, ...EXTRA_PNG_IDS]) {
    const srcFile = path.join(srcAssetsDir, `${id}.png`);
    if (fs.existsSync(srcFile)) {
      const destFile = path.join(singleDir, `${id}.png`);
      fs.copyFileSync(srcFile, destFile);
      written.push(destFile);
    }
  }

  for (const id of STATIC_PROCEDURAL_IDS) {
    const destFile = path.join(singleDir, `${id}.png`);
    fs.writeFileSync(destFile, renderProceduralSprite(id, 64));
    written.push(destFile);
  }

  for (const id of FLIPBOOK_PNG_IDS) {
    const srcFile = path.join(srcAssetsDir, `${id}.png`);
    if (fs.existsSync(srcFile)) {
      const destFile = path.join(flipbookDir, `${id}.png`);
      fs.copyFileSync(srcFile, destFile);
      written.push(destFile);
    }
  }

  const energyPulseFile = path.join(flipbookDir, 'energy_pulse.png');
  fs.writeFileSync(energyPulseFile, renderEnergyPulseFlipbook(4, 4, 32));
  written.push(energyPulseFile);

  const examplesSrcDir = path.join(rootDir, 'examples');
  if (fs.existsSync(examplesSrcDir)) {
    for (const entry of fs.readdirSync(examplesSrcDir)) {
      if (entry.toLowerCase().endsWith('.json')) {
        const srcEx = path.join(examplesSrcDir, entry);
        const destEx = path.join(examplesOutDir, entry);
        fs.copyFileSync(srcEx, destEx);
        written.push(destEx);
      }
    }
  }

  return { outRoot, singleDir, flipbookDir, examplesOutDir, count: written.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const result = stageDesktopAssets();
  console.log(`Staged ${result.count} desktop assets into ${path.relative(ROOT_DIR, result.outRoot)}/`);
}
