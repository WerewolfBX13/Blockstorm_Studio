export interface ParsedFlipbookLayout {
  columns: number;
  rows: number;
  frames: number;
  frameWidth: number;
  frameHeight: number;
  autoDetected: boolean;
}

/**
 * Parses image dimensions to automatically detect flipbook grid layout,
 * prioritizing 16x?? vertical strips (and ??x16 horizontal strips) as well as
 * general square-frame strips.
 */
export function parseFlipbookDimensions(
  width: number,
  height: number
): ParsedFlipbookLayout | null {
  const w = Math.floor(width);
  const h = Math.floor(height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return null;
  }

  // Exact 16px-wide vertical flipbook strip (e.g. 16x48, 16x128, 16x480)
  if (w === 16 && h > 16 && h % 16 === 0) {
    const rows = Math.max(1, Math.min(64, h / 16));
    return {
      columns: 1,
      rows,
      frames: rows,
      frameWidth: 16,
      frameHeight: 16,
      autoDetected: true,
    };
  }

  // Exact 16px-tall horizontal flipbook strip (e.g. 64x16, 128x16)
  if (h === 16 && w > 16 && w % 16 === 0) {
    const columns = Math.max(1, Math.min(64, w / 16));
    return {
      columns,
      rows: 1,
      frames: columns,
      frameWidth: 16,
      frameHeight: 16,
      autoDetected: true,
    };
  }

  // General square-frame vertical strip (e.g. 32x128, 64x256)
  if (h > w && h % w === 0) {
    const rows = Math.max(1, Math.min(64, h / w));
    return {
      columns: 1,
      rows,
      frames: rows,
      frameWidth: w,
      frameHeight: w,
      autoDetected: true,
    };
  }

  // General square-frame horizontal strip (e.g. 128x32)
  if (w > h && w % h === 0) {
    const columns = Math.max(1, Math.min(64, w / h));
    return {
      columns,
      rows: 1,
      frames: columns,
      frameWidth: h,
      frameHeight: h,
      autoDetected: true,
    };
  }

  if (w === h) {
    return {
      columns: 1,
      rows: 1,
      frames: 1,
      frameWidth: w,
      frameHeight: h,
      autoDetected: false,
    };
  }

  return null;
}
