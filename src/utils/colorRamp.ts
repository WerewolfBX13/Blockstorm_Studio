/**
 * Pure color ramp & rainbow palette sampling helpers used by both
 * Sandstorm Sprite mode and Vanilla Color Ramp rendering.
 */
function parseHex(hex: string): [number, number, number] {
  const clean = (hex || '#ffffff').trim().replace(/^#/, '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) || 0;
    const g = parseInt(clean[1] + clean[1], 16) || 0;
    const b = parseInt(clean[2] + clean[2], 16) || 0;
    return [r, g, b];
  }
  const num = parseInt(clean.slice(0, 6), 16);
  if (Number.isNaN(num)) return [255, 255, 255];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function toHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function hslToHex(h01: number, s = 0.88, l = 0.6): string {
  const h = ((h01 % 1) + 1) % 1;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return toHex(hue2rgb(h + 1 / 3) * 255, hue2rgb(h) * 255, hue2rgb(h - 1 / 3) * 255);
}

/**
 * Samples a 3-stop elemental ramp (secondary -> primary -> accent).
 */
export function sampleThreeStopRamp(
  secondary: string,
  primary: string,
  accent: string,
  t01: number
): string {
  const t = Math.max(0, Math.min(1, t01));
  if (t <= 0.5) {
    const k = t * 2;
    const [r0, g0, b0] = parseHex(secondary);
    const [r1, g1, b1] = parseHex(primary);
    return toHex(r0 + (r1 - r0) * k, g0 + (g1 - g0) * k, b0 + (b1 - b0) * k);
  }
  const k = (t - 0.5) * 2;
  const [r0, g0, b0] = parseHex(primary);
  const [r1, g1, b1] = parseHex(accent);
  return toHex(r0 + (r1 - r0) * k, g0 + (g1 - g0) * k, b0 + (b1 - b0) * k);
}

/**
 * Returns a varied particle color for rainbow or elemental ramp modes.
 */
export function sampleVariedParticleColor(
  secondary: string,
  primary: string,
  accent: string,
  rainbow: boolean,
  seed: number
): string {
  const frac = ((Math.sin(seed * 12.9898) * 43758.5453) % 1 + 1) % 1;
  if (rainbow) {
    return hslToHex(frac, 0.9, 0.62);
  }
  return sampleThreeStopRamp(secondary, primary, accent, frac);
}
