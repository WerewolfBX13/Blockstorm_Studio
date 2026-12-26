import bubblePng from '../assets/bubble.png';
import bubblePopPng from '../assets/bubble_pop.png';
import circlePng from '../assets/circle.png';
import circlingFlamePng from '../assets/circling_flame.png';
import critPng from '../assets/crit.png';
import critBloodPng from '../assets/crit_blood.png';
import debrisPng from '../assets/debris.png';
import dustPuffPng from '../assets/dust_puff.png';
import firePng from '../assets/fire.png';
import fireplaceSmokePng from '../assets/fireplace_smoke.png';
import flamePng from '../assets/flame.png';
import geyserFirePng from '../assets/geyser_fire.png';
import glowingLightLargePng from '../assets/glowing_light_large.png';
import glowingLightSmallPng from '../assets/glowing_light_small.png';
import lightGlowPng from '../assets/light_glow.png';
import outInPng from '../assets/out_in.png';
import ripplePng from '../assets/ripple.png';
import smokeDustPng from '../assets/smoke_dust.png';
import smokePuffPng from '../assets/smoke_puff.png';
import snowflakePng from '../assets/snowflake.png';
import softSparklePng from '../assets/soft_sparkle.png';
import sparkPng from '../assets/spark.png';
import sparkleShardPng from '../assets/sparkle_shard.png';
import spinningFlamePng from '../assets/spinning_flame.png';
import spiralPng from '../assets/spiral.png';
import {
  BUILTIN_FLIPBOOK_TEXTURES,
  BUILTIN_STATIC_TEXTURES,
} from '../types/builtinTextures';

export { BUILTIN_STATIC_TEXTURES, BUILTIN_FLIPBOOK_TEXTURES };
export const BUILTIN_TEXTURES = BUILTIN_STATIC_TEXTURES;

export const BUILTIN_SINGLE_ASSET_URLS: Record<string, string> = {
  circle: circlePng,
  crit: critPng,
  fire: firePng,
  fireplace_smoke: fireplaceSmokePng,
  snowflake: snowflakePng,
  soft_sparkle: softSparklePng,
  spark: sparkPng,
  sparkle_shard: sparkleShardPng,
};

export const BUILTIN_FLIPBOOK_ASSET_URLS: Record<string, string> = {
  bubble: bubblePng,
  bubble_pop: bubblePopPng,
  circling_flame: circlingFlamePng,
  crit_blood: critBloodPng,
  debris: debrisPng,
  dust_puff: dustPuffPng,
  flame: flamePng,
  geyser_fire: geyserFirePng,
  glowing_light_large: glowingLightLargePng,
  glowing_light_small: glowingLightSmallPng,
  light_glow: lightGlowPng,
  out_in: outInPng,
  ripple: ripplePng,
  smoke_dust: smokeDustPng,
  smoke_puff: smokePuffPng,
  spinning_flame: spinningFlamePng,
  spiral: spiralPng,
};

export function getBuiltinSingleAssetUrl(id?: string): string | null {
  if (!id) return null;
  return BUILTIN_SINGLE_ASSET_URLS[id] ?? null;
}

export function getBuiltinFlipbookAssetUrl(id?: string): string | null {
  if (!id) return null;
  return BUILTIN_FLIPBOOK_ASSET_URLS[id] ?? null;
}

export function renderBuiltinTextureCanvas(id: string, size = 64): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  ctx.clearRect(0, 0, size, size);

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
            ctx.fillStyle = `rgba(255,255,255,${alphas[v]})`;
            ctx.fillRect(x * step, y * step, step, step);
          }
        }
      }
      break;
    }

    case 'block_shard': {
      const step = size / 8;
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.fillRect(step * 2, step * 2, step * 4, step * 4);
      ctx.fillStyle = 'rgba(220,225,235,0.85)';
      ctx.fillRect(step * 2, step * 4, step * 2, step * 2);
      ctx.fillStyle = 'rgba(255,255,255,1)';
      ctx.fillRect(step * 4, step * 2, step * 2, step * 2);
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
        const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
        g.addColorStop(0, `rgba(255,255,255,${a})`);
        g.addColorStop(0.6, `rgba(240,244,248,${a * 0.5})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'flame': {
      const g = ctx.createRadialGradient(half, half * 1.15, size * 0.05, half, half, half * 0.85);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.35, 'rgba(255,245,220,0.9)');
      g.addColorStop(0.7, 'rgba(255,200,140,0.45)');
      g.addColorStop(1, 'rgba(255,200,140,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(half, size * 0.12);
      ctx.quadraticCurveTo(size * 0.85, half, half, size * 0.88);
      ctx.quadraticCurveTo(size * 0.15, half, half, size * 0.12);
      ctx.fill();
      break;
    }

    case 'snowflake': {
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = Math.max(2, size / 16);
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const angle = (i * Math.PI) / 3;
        const dx = Math.cos(angle) * half * 0.72;
        const dy = Math.sin(angle) * half * 0.72;
        ctx.beginPath();
        ctx.moveTo(half, half);
        ctx.lineTo(half + dx, half + dy);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(half, half, size * 0.08, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'star': {
      const g = ctx.createRadialGradient(half, half, 1, half, half, half * 0.7);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.4, 'rgba(255,255,255,0.6)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(half, half, half * 0.7, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.98)';
      ctx.beginPath();
      ctx.moveTo(half, size * 0.08);
      ctx.lineTo(half + size * 0.09, half - size * 0.09);
      ctx.lineTo(size * 0.92, half);
      ctx.lineTo(half + size * 0.09, half + size * 0.09);
      ctx.lineTo(half, size * 0.92);
      ctx.lineTo(half - size * 0.09, half + size * 0.09);
      ctx.lineTo(size * 0.08, half);
      ctx.lineTo(half - size * 0.09, half - size * 0.09);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'magic_orb': {
      const g = ctx.createRadialGradient(half, half, size * 0.04, half, half, half * 0.85);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.3, 'rgba(255,255,255,0.88)');
      g.addColorStop(0.6, 'rgba(255,255,255,0.35)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(half, half, half * 0.85, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'soft_glow':
    default: {
      const g = ctx.createRadialGradient(half, half, 0, half, half, half * 0.9);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.45)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      break;
    }
  }

  return canvas;
}

export function renderBuiltinFlipbookCanvas(cols = 4, rows = 4, cellSize = 32): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = cols * cellSize;
  canvas.height = rows * cellSize;
  const ctx = canvas.getContext('2d')!;
  const total = cols * rows;

  for (let i = 0; i < total; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cx = col * cellSize + cellSize / 2;
    const cy = row * cellSize + cellSize / 2;
    const t = i / Math.max(1, total - 1);
    const r = (0.18 + Math.sin(t * Math.PI) * 0.65) * (cellSize / 2);

    const g = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.65, `rgba(255,255,255,${(1 - t * 0.45).toFixed(2)})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(255,255,255,${(0.7 * (1 - t)).toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, (0.25 + t * 0.65) * (cellSize / 2), 0, Math.PI * 2);
    ctx.stroke();
  }

  return canvas;
}

export function renderBuiltinSpriteSheetCanvas(cols = 4, rows = 4, cellSize = 32): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = cols * cellSize;
  canvas.height = rows * cellSize;
  const ctx = canvas.getContext('2d')!;
  const ids = BUILTIN_STATIC_TEXTURES.filter((t) => !t.hasAssetPng).map((t) => t.id);

  for (let i = 0; i < cols * rows; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const sprite = renderBuiltinTextureCanvas(ids[i % ids.length], cellSize);
    ctx.drawImage(sprite, col * cellSize, row * cellSize);
  }
  return canvas;
}

const proceduralPreviewCache = new Map<string, string>();

export function getTexturePreviewDataUrl(id: string): string {
  const assetUrl = getBuiltinSingleAssetUrl(id);
  if (assetUrl) return assetUrl;
  const cached = proceduralPreviewCache.get(id);
  if (cached) return cached;
  const dataUrl = renderBuiltinTextureCanvas(id, 64).toDataURL();
  proceduralPreviewCache.set(id, dataUrl);
  return dataUrl;
}

export function getFlipbookPreviewUrl(id: string | undefined, cols = 4, rows = 4): string {
  const assetUrl = getBuiltinFlipbookAssetUrl(id);
  if (assetUrl) return assetUrl;
  const key = `fb:${cols}x${rows}`;
  const cached = proceduralPreviewCache.get(key);
  if (cached) return cached;
  const dataUrl = renderBuiltinFlipbookCanvas(cols, rows, 24).toDataURL();
  proceduralPreviewCache.set(key, dataUrl);
  return dataUrl;
}
