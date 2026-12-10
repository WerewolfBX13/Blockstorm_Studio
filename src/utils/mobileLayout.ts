export type StudioLayoutMode = 'portrait' | 'landscape_split' | 'desktop';

export interface ViewportSize {
  width: number;
  height: number;
}

export interface StudioLayoutMetrics {
  mode: StudioLayoutMode;
  isLandscape: boolean;
  isCompactHeight: boolean;
  inspectorWidthPx: number;
}

/**
 * Computes the studio layout mode from viewport dimensions.
 * - `desktop` (>= 1100px wide, or >= 1024px wide with height >= 540px):
 *   both Left and Right sidebars flank the 3D viewport simultaneously.
 * - `landscape_split` (landscape phones & compact tablets where 3D viewport + 1 docked
 *   inspector panel sit side-by-side so the 3D preview stays continuously visible).
 * - `portrait` (narrow vertical viewports < 720px wide in portrait):
 *   allows bottom thumb-zone tab switching between 3D View, Controls, and Palette.
 */
export function computeStudioLayout({ width, height }: ViewportSize): StudioLayoutMetrics {
  const safeW = Math.max(320, Number.isFinite(width) ? width : 844);
  const safeH = Math.max(240, Number.isFinite(height) ? height : 390);
  const isLandscape = safeW > safeH;
  const isCompactHeight = safeH <= 540;

  // Full 3-column workstation on desktop & large tablets
  if (safeW >= 1100 || (safeW >= 1024 && safeH >= 540)) {
    return {
      mode: 'desktop',
      isLandscape,
      isCompactHeight,
      inspectorWidthPx: 340,
    };
  }

  // Landscape mobile / compact tablet: prioritize side-by-side 3D viewport + docked inspector
  if (isLandscape || safeW >= 720) {
    // Give 3D viewport >= 58% of horizontal space while keeping inspector usable (240px-310px)
    const target = Math.round(safeW * 0.35);
    const inspectorWidthPx = Math.max(240, Math.min(312, target));
    return {
      mode: 'landscape_split',
      isLandscape,
      isCompactHeight,
      inspectorWidthPx,
    };
  }

  // Narrow vertical / portrait mode: allow tab switching
  return {
    mode: 'portrait',
    isLandscape: false,
    isCompactHeight,
    inspectorWidthPx: safeW,
  };
}
