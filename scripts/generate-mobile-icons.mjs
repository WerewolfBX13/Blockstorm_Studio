import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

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
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.allocUnsafe(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

export function decodePng(buffer) {
  if (!buffer.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error('Invalid PNG signature');
  }

  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idatChunks = [];

  let offset = 8;
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  if (bitDepth !== 8 || interlace !== 0 || (colorType !== 6 && colorType !== 2)) {
    throw new Error(
      `Unsupported PNG format (depth=${bitDepth}, colorType=${colorType}, interlace=${interlace})`
    );
  }

  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const inflated = zlib.inflateSync(Buffer.concat(idatChunks));
  const raw = new Uint8Array(height * stride);

  let inOff = 0;
  for (let y = 0; y < height; y++) {
    const filter = inflated[inOff++];
    const rowOut = y * stride;
    const prevRowOut = (y - 1) * stride;
    for (let x = 0; x < stride; x++) {
      const val = inflated[inOff++];
      const a = x >= bpp ? raw[rowOut + x - bpp] : 0;
      const b = y > 0 ? raw[prevRowOut + x] : 0;
      const c = y > 0 && x >= bpp ? raw[prevRowOut + x - bpp] : 0;
      let recon = val;
      if (filter === 1) recon = (val + a) & 0xff;
      else if (filter === 2) recon = (val + b) & 0xff;
      else if (filter === 3) recon = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) recon = (val + paethPredictor(a, b, c)) & 0xff;
      raw[rowOut + x] = recon;
    }
  }

  if (colorType === 6) {
    return { width, height, data: raw };
  }

  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0, j = 0; i < raw.length; i += 3, j += 4) {
    rgba[j] = raw[i];
    rgba[j + 1] = raw[i + 1];
    rgba[j + 2] = raw[i + 2];
    rgba[j + 3] = 255;
  }
  return { width, height, data: rgba };
}

export function encodePng(width, height, rgba, { opaqueRgb = false } = {}) {
  const bpp = opaqueRgb ? 3 : 4;
  const stride = width * bpp;
  const scanlines = Buffer.allocUnsafe((stride + 1) * height);

  for (let y = 0; y < height; y++) {
    const rowHeader = y * (stride + 1);
    scanlines[rowHeader] = 0; // Filter None
    const rowSrc = y * width * 4;
    if (opaqueRgb) {
      for (let x = 0; x < width; x++) {
        const s = rowSrc + x * 4;
        const d = rowHeader + 1 + x * 3;
        scanlines[d] = rgba[s];
        scanlines[d + 1] = rgba[s + 1];
        scanlines[d + 2] = rgba[s + 2];
      }
    } else {
      scanlines.set(rgba.subarray(rowSrc, rowSrc + width * 4), rowHeader + 1);
    }
  }

  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = opaqueRgb ? 2 : 6; // color type RGB or RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(scanlines, { level: 9 });
  return Buffer.concat([
    PNG_SIG,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

export function resizeNearest(src, targetW, targetH) {
  const out = new Uint8Array(targetW * targetH * 4);
  for (let y = 0; y < targetH; y++) {
    const sy = Math.min(src.height - 1, Math.floor((y * src.height) / targetH));
    for (let x = 0; x < targetW; x++) {
      const sx = Math.min(src.width - 1, Math.floor((x * src.width) / targetW));
      const si = (sy * src.width + sx) * 4;
      const di = (y * targetW + x) * 4;
      out[di] = src.data[si];
      out[di + 1] = src.data[si + 1];
      out[di + 2] = src.data[si + 2];
      out[di + 3] = src.data[si + 3];
    }
  }
  return { width: targetW, height: targetH, data: out };
}

export function maskCircle(img) {
  const size = img.width;
  const out = new Uint8Array(img.data);
  const center = size / 2;
  const r2 = center * center;
  for (let y = 0; y < size; y++) {
    const dy = y + 0.5 - center;
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - center;
      if (dx * dx + dy * dy > r2) {
        out[(y * size + x) * 4 + 3] = 0;
      }
    }
  }
  return { width: size, height: img.height, data: out };
}

export function padCentered(innerImg, canvasSize) {
  const out = new Uint8Array(canvasSize * canvasSize * 4);
  const offsetX = Math.floor((canvasSize - innerImg.width) / 2);
  const offsetY = Math.floor((canvasSize - innerImg.height) / 2);
  for (let y = 0; y < innerImg.height; y++) {
    const ty = offsetY + y;
    if (ty < 0 || ty >= canvasSize) continue;
    for (let x = 0; x < innerImg.width; x++) {
      const tx = offsetX + x;
      if (tx < 0 || tx >= canvasSize) continue;
      const si = (y * innerImg.width + x) * 4;
      const di = (ty * canvasSize + tx) * 4;
      out[di] = innerImg.data[si];
      out[di + 1] = innerImg.data[si + 1];
      out[di + 2] = innerImg.data[si + 2];
      out[di + 3] = innerImg.data[si + 3];
    }
  }
  return { width: canvasSize, height: canvasSize, data: out };
}

export function generateAndroidIcons(srcPath = 'src/assets/icon.png', resRoot = 'android/app/src/main/res') {
  const src = decodePng(fs.readFileSync(srcPath));
  const r = src.data[0];
  const g = src.data[1];
  const b = src.data[2];
  const bgHex = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;

  const legacySizes = {
    'mipmap-mdpi': 48,
    'mipmap-hdpi': 72,
    'mipmap-xhdpi': 96,
    'mipmap-xxhdpi': 144,
    'mipmap-xxxhdpi': 192,
  };
  const fgSizes = {
    'mipmap-mdpi': 108,
    'mipmap-hdpi': 162,
    'mipmap-xhdpi': 216,
    'mipmap-xxhdpi': 324,
    'mipmap-xxxhdpi': 432,
  };

  for (const [folder, size] of Object.entries(legacySizes)) {
    const outDir = path.join(resRoot, folder);
    fs.mkdirSync(outDir, { recursive: true });
    const icon = resizeNearest(src, size, size);
    fs.writeFileSync(path.join(outDir, 'ic_launcher.png'), encodePng(size, size, icon.data));
    const roundIcon = maskCircle(icon);
    fs.writeFileSync(
      path.join(outDir, 'ic_launcher_round.png'),
      encodePng(size, size, roundIcon.data)
    );
  }

  for (const [folder, size] of Object.entries(fgSizes)) {
    const outDir = path.join(resRoot, folder);
    fs.mkdirSync(outDir, { recursive: true });
    const inner = Math.round(size * 0.66);
    const resized = resizeNearest(src, inner, inner);
    const fg = padCentered(resized, size);
    fs.writeFileSync(
      path.join(outDir, 'ic_launcher_foreground.png'),
      encodePng(size, size, fg.data)
    );
  }

  const valuesDir = path.join(resRoot, 'values');
  fs.mkdirSync(valuesDir, { recursive: true });
  fs.writeFileSync(
    path.join(valuesDir, 'ic_launcher_background.xml'),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${bgHex}</color>\n</resources>\n`
  );

  // Remove Capacitor's stock vector foreground/background drawables so adaptive XML resolves cleanly to our PNGs
  for (const stale of [
    path.join(resRoot, 'drawable', 'ic_launcher_background.xml'),
    path.join(resRoot, 'drawable', 'ic_launcher_foreground.xml'),
    path.join(resRoot, 'drawable-v24', 'ic_launcher_foreground.xml'),
  ]) {
    if (fs.existsSync(stale)) {
      fs.unlinkSync(stale);
    }
  }

  const anydpiDir = path.join(resRoot, 'mipmap-anydpi-v26');
  fs.mkdirSync(anydpiDir, { recursive: true });
  const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@color/ic_launcher_background"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n`;
  for (const name of ['ic_launcher.xml', 'ic_launcher_round.xml']) {
    fs.writeFileSync(path.join(anydpiDir, name), adaptiveXml);
  }

  return { bgHex };
}

export function generateIosAppIcon(
  srcPath = 'src/assets/icon.png',
  iconDir = 'ios/App/App/Assets.xcassets/AppIcon.appiconset'
) {
  const src = decodePng(fs.readFileSync(srcPath));
  fs.mkdirSync(iconDir, { recursive: true });
  const resized = src.width === 1024 && src.height === 1024 ? src : resizeNearest(src, 1024, 1024);
  const outPath = path.join(iconDir, 'AppIcon-512@2x.png');
  fs.writeFileSync(outPath, encodePng(1024, 1024, resized.data, { opaqueRgb: true }));
  return { outPath };
}

const isMainModule =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  const platformArg = process.argv.find((a) => a.startsWith('--platform='))?.split('=')[1];
  const srcPath = fs.existsSync('src/assets/icon.png')
    ? 'src/assets/icon.png'
    : 'public/icon-512.png';

  if (platformArg === 'android') {
    const { bgHex } = generateAndroidIcons(srcPath);
    console.log(`Generated Android icons cleanly from ${srcPath} with background ${bgHex}`);
  } else if (platformArg === 'ios') {
    const { outPath } = generateIosAppIcon(srcPath);
    console.log(`Generated iOS 1024x1024 AppIcon cleanly at ${outPath}`);
  } else {
    console.error('Usage: node scripts/generate-mobile-icons.mjs --platform=<android|ios>');
    process.exit(1);
  }
}
