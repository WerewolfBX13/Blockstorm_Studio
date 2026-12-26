export interface BuiltinStaticTextureMeta {
  id: string;
  label: string;
  hasAssetPng: boolean;
}

export interface BuiltinFlipbookTextureMeta {
  id: string;
  label: string;
  columns: number;
  rows: number;
  frames: number;
  defaultFps: number;
  hasAssetPng: boolean;
}

export const BUILTIN_STATIC_TEXTURES: BuiltinStaticTextureMeta[] = [
  { id: 'circle', label: 'Circle', hasAssetPng: true },
  { id: 'crit', label: 'Crit', hasAssetPng: true },
  { id: 'fire', label: 'Fire', hasAssetPng: true },
  { id: 'fireplace_smoke', label: 'Fireplace Smoke', hasAssetPng: true },
  { id: 'snowflake', label: 'Snowflake', hasAssetPng: true },
  { id: 'soft_sparkle', label: 'Soft Sparkle', hasAssetPng: true },
  { id: 'spark', label: 'Spark', hasAssetPng: true },
  { id: 'sparkle_shard', label: 'Sparkle Shard', hasAssetPng: true },
  { id: 'magic_orb', label: 'Magic Orb', hasAssetPng: false },
  { id: 'soft_glow', label: 'Soft Glow', hasAssetPng: false },
  { id: 'pixel_spark', label: 'Pixel Spark', hasAssetPng: false },
  { id: 'smoke_puff', label: 'Smoke Puff', hasAssetPng: false },
  { id: 'flame', label: 'Flame', hasAssetPng: false },
  { id: 'star', label: 'Star Sparkle', hasAssetPng: false },
  { id: 'block_shard', label: 'Block Shard', hasAssetPng: false },
];

export const BUILTIN_FLIPBOOK_TEXTURES: BuiltinFlipbookTextureMeta[] = [
  { id: 'bubble', label: 'Bubble', columns: 1, rows: 4, frames: 4, defaultFps: 8, hasAssetPng: true },
  { id: 'bubble_pop', label: 'Bubble Pop', columns: 1, rows: 6, frames: 6, defaultFps: 12, hasAssetPng: true },
  { id: 'circling_flame', label: 'Circling Flame', columns: 1, rows: 3, frames: 3, defaultFps: 10, hasAssetPng: true },
  { id: 'crit_blood', label: 'Crit Blood', columns: 1, rows: 5, frames: 5, defaultFps: 12, hasAssetPng: true },
  { id: 'debris', label: 'Debris', columns: 1, rows: 3, frames: 3, defaultFps: 10, hasAssetPng: true },
  { id: 'dust_puff', label: 'Dust Puff', columns: 1, rows: 5, frames: 5, defaultFps: 12, hasAssetPng: true },
  { id: 'flame', label: 'Flame', columns: 1, rows: 3, frames: 3, defaultFps: 10, hasAssetPng: true },
  { id: 'geyser_fire', label: 'Geyser Fire', columns: 1, rows: 3, frames: 3, defaultFps: 12, hasAssetPng: true },
  { id: 'glowing_light_large', label: 'Glowing Light (Large)', columns: 1, rows: 3, frames: 3, defaultFps: 8, hasAssetPng: true },
  { id: 'glowing_light_small', label: 'Glowing Light (Small)', columns: 1, rows: 3, frames: 3, defaultFps: 8, hasAssetPng: true },
  { id: 'light_glow', label: 'Light Glow', columns: 1, rows: 8, frames: 8, defaultFps: 12, hasAssetPng: true },
  { id: 'out_in', label: 'Out In', columns: 1, rows: 6, frames: 6, defaultFps: 12, hasAssetPng: true },
  { id: 'ripple', label: 'Ripple', columns: 1, rows: 6, frames: 6, defaultFps: 10, hasAssetPng: true },
  { id: 'smoke_dust', label: 'Smoke Dust', columns: 1, rows: 7, frames: 7, defaultFps: 12, hasAssetPng: true },
  { id: 'smoke_puff', label: 'Smoke Puff', columns: 1, rows: 6, frames: 6, defaultFps: 10, hasAssetPng: true },
  { id: 'spinning_flame', label: 'Spinning Flame', columns: 1, rows: 4, frames: 4, defaultFps: 12, hasAssetPng: true },
  { id: 'spiral', label: 'Spiral', columns: 1, rows: 4, frames: 4, defaultFps: 10, hasAssetPng: true },
  { id: 'energy_pulse', label: 'Energy Pulse 4x4', columns: 4, rows: 4, frames: 16, defaultFps: 12, hasAssetPng: false },
];

export function findBuiltinStaticMeta(id: string | undefined): BuiltinStaticTextureMeta | undefined {
  if (!id) return undefined;
  return BUILTIN_STATIC_TEXTURES.find((t) => t.id === id);
}

export function findBuiltinFlipbookMeta(id: string | undefined): BuiltinFlipbookTextureMeta | undefined {
  if (!id) return undefined;
  return BUILTIN_FLIPBOOK_TEXTURES.find((t) => t.id === id);
}
