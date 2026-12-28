export type CustomTextureMode = 'single' | 'flipbook' | 'spritesheet';

export interface SavedCustomTextureEntry {
  id: string;
  mode: CustomTextureMode;
  name: string;
  label: string;
  dataUrl: string;
  columns: number;
  rows: number;
  fps: number;
  savedAt: number;
}

export const CUSTOM_TEXTURES_STORAGE_KEY = 'blockstorm_custom_textures_v1';
const CUSTOM_TEXTURES_EVENT = 'blockstorm:custom-textures-changed';
const MAX_CUSTOM_TEXTURES = 60;

export function makeCustomTextureLabel(filename: string): string {
  const leaf = filename.split(/[/\\]+/).pop() || filename;
  const stem = leaf.replace(/\.(png|jpe?g|webp)$/i, '').trim();
  const cleaned = stem.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned || 'Custom';
}

export function makeCustomTextureId(mode: CustomTextureMode, filename: string): string {
  const slug = filename
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `custom_${mode}_${slug || 'tex'}`;
}

export function addOrUpdateCustomTextureEntry(
  list: SavedCustomTextureEntry[],
  input: {
    mode: CustomTextureMode;
    name: string;
    dataUrl: string;
    columns?: number;
    rows?: number;
    fps?: number;
    now?: number;
  }
): SavedCustomTextureEntry[] {
  const id = makeCustomTextureId(input.mode, input.name);
  const entry: SavedCustomTextureEntry = {
    id,
    mode: input.mode,
    name: input.name,
    label: makeCustomTextureLabel(input.name),
    dataUrl: input.dataUrl,
    columns: Math.max(1, Math.min(64, Math.round(input.columns ?? 1))),
    rows: Math.max(1, Math.min(64, Math.round(input.rows ?? 1))),
    fps: Math.max(1, Math.min(60, Math.round(input.fps ?? 10))),
    savedAt: input.now ?? Date.now(),
  };
  const filtered = list.filter((item) => item.id !== id);
  return [entry, ...filtered].slice(0, MAX_CUSTOM_TEXTURES);
}

export function removeCustomTextureEntry(
  list: SavedCustomTextureEntry[],
  id: string
): SavedCustomTextureEntry[] {
  return list.filter((item) => item.id !== id);
}

function isValidEntry(raw: unknown): raw is SavedCustomTextureEntry {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    (obj.mode === 'single' || obj.mode === 'flipbook' || obj.mode === 'spritesheet') &&
    typeof obj.name === 'string' &&
    typeof obj.label === 'string' &&
    typeof obj.dataUrl === 'string' &&
    obj.dataUrl.startsWith('data:image/') &&
    typeof obj.columns === 'number' &&
    typeof obj.rows === 'number' &&
    typeof obj.fps === 'number'
  );
}

export function loadCustomTextures(): SavedCustomTextureEntry[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_TEXTURES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidEntry);
  } catch {
    return [];
  }
}

function writeCustomTextures(entries: SavedCustomTextureEntry[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(CUSTOM_TEXTURES_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // If quota is exceeded, drop oldest entries until it fits
    const trimmed = [...entries];
    while (trimmed.length > 0) {
      trimmed.pop();
      try {
        window.localStorage.setItem(CUSTOM_TEXTURES_STORAGE_KEY, JSON.stringify(trimmed));
        break;
      } catch {
        // Keep trimming
      }
    }
  }
  window.dispatchEvent(new CustomEvent(CUSTOM_TEXTURES_EVENT));
}

export function upsertCustomTexture(input: {
  mode: CustomTextureMode;
  name: string;
  dataUrl: string;
  columns?: number;
  rows?: number;
  fps?: number;
}): SavedCustomTextureEntry[] {
  const next = addOrUpdateCustomTextureEntry(loadCustomTextures(), input);
  writeCustomTextures(next);
  return next;
}

export function removeCustomTexture(id: string): SavedCustomTextureEntry[] {
  const next = removeCustomTextureEntry(loadCustomTextures(), id);
  writeCustomTextures(next);
  return next;
}

export function subscribeCustomTextures(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const onStorage = (e: StorageEvent) => {
    if (!e.key || e.key === CUSTOM_TEXTURES_STORAGE_KEY) {
      listener();
    }
  };
  window.addEventListener(CUSTOM_TEXTURES_EVENT, listener);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CUSTOM_TEXTURES_EVENT, listener);
    window.removeEventListener('storage', onStorage);
  };
}
