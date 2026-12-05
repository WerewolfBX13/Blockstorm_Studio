export const ORBIT_DIRECTION_STYLES = [
  'circular_horizontal',
  'circular_vertical',
  'x_orbit',
  'cross_orbit',
  'square_orbit',
  'triangular_prism',
] as const;

export type OrbitDirectionStyle = (typeof ORBIT_DIRECTION_STYLES)[number];

export interface OrbitStyleOption {
  id: OrbitDirectionStyle;
  label: string;
  sub: string;
  guide: string;
}

export const ORBIT_STYLE_OPTIONS: OrbitStyleOption[] = [
  {
    id: 'circular_horizontal',
    label: 'Circular (Horizontal)',
    sub: 'Default XZ',
    guide: 'Circular Orbit (Horizontal) | Default smooth ring around the Y axis on the horizontal XZ ground plane.',
  },
  {
    id: 'circular_vertical',
    label: 'Circular (Vertical)',
    sub: 'Vertical XY',
    guide: 'Circular Orbit (Vertical) | Loops vertically over and under the origin like a Ferris wheel or halo arc.',
  },
  {
    id: 'x_orbit',
    label: 'X Orbit',
    sub: 'Diagonal X',
    guide: 'X Orbit | Traces intersecting diagonal arms in an X pattern across the horizontal plane.',
  },
  {
    id: 'cross_orbit',
    label: 'Cross Orbit',
    sub: 'Cardinal +',
    guide: 'Cross Orbit | Traverses orthogonal North-South and East-West cross arms through the origin.',
  },
  {
    id: 'square_orbit',
    label: 'Square Orbit',
    sub: '4-Corner Box',
    guide: 'Square Orbit | Moves along a crisp 4-corner square perimeter around the center point.',
  },
  {
    id: 'triangular_prism',
    label: 'Triangular Orbit',
    sub: '4-Face Prism',
    guide: 'Triangular Orbit (4-Face Prism) | Traces all 6 edges of a 3D 4-face triangular prism/tetrahedron.',
  },
];

function sampleClosedPolyline(
  points: readonly [number, number, number][],
  phaseRad: number
): [number, number, number] {
  const n = points.length;
  if (n === 0) return [0, 0, 0];
  if (n === 1) return [...points[0]] as [number, number, number];
  const twoPi = Math.PI * 2;
  const norm = (((phaseRad % twoPi) + twoPi) % twoPi) / twoPi;
  const scaled = norm * n;
  const idx = Math.floor(scaled) % n;
  const next = (idx + 1) % n;
  const frac = scaled - Math.floor(scaled);
  const a = points[idx];
  const b = points[next];
  return [
    a[0] + (b[0] - a[0]) * frac,
    a[1] + (b[1] - a[1]) * frac,
    a[2] + (b[2] - a[2]) * frac,
  ];
}

/**
 * Computes a local [dx, dy, dz] orbital offset around (0,0,0) for any OrbitDirectionStyle,
 * with optional Wave Orbit perturbation (small unsteady waving while orbiting).
 * Note: At phase=0 on circular_horizontal, returns [+radius, 0, 0].
 */
export function computeOrbitOffset(
  phaseRad: number,
  radius: number,
  style: OrbitDirectionStyle = 'circular_horizontal',
  waveEnabled = false
): [number, number, number] {
  const r = Math.max(0.05, radius);
  let x = 0;
  let y = 0;
  let z = 0;

  switch (style) {
    case 'circular_vertical': {
      x = Math.cos(phaseRad) * r;
      y = Math.sin(phaseRad) * r;
      z = 0;
      break;
    }
    case 'x_orbit': {
      const d = r * 0.70710678;
      // Start at center -> (+d,+d) -> center -> (-d,-d) -> center -> (-d,+d) -> center -> (+d,-d)
      const pts: [number, number, number][] = [
        [0, 0, 0],
        [d, 0, d],
        [0, 0, 0],
        [-d, 0, -d],
        [0, 0, 0],
        [-d, 0, d],
        [0, 0, 0],
        [d, 0, -d],
      ];
      [x, y, z] = sampleClosedPolyline(pts, phaseRad);
      break;
    }
    case 'cross_orbit': {
      const pts: [number, number, number][] = [
        [0, 0, 0],
        [r, 0, 0],
        [0, 0, 0],
        [-r, 0, 0],
        [0, 0, 0],
        [0, 0, r],
        [0, 0, 0],
        [0, 0, -r],
      ];
      [x, y, z] = sampleClosedPolyline(pts, phaseRad);
      break;
    }
    case 'square_orbit': {
      const pts: [number, number, number][] = [
        [r, 0, -r],
        [r, 0, r],
        [-r, 0, r],
        [-r, 0, -r],
      ];
      [x, y, z] = sampleClosedPolyline(pts, phaseRad);
      break;
    }
    case 'triangular_prism': {
      // 4-face triangular prism (tetrahedron): 3 base vertices + 1 apex, tracing all 6 edges cleanly
      const baseY = -r * 0.35;
      const apexY = r * 1.0;
      const v0: [number, number, number] = [r, baseY, 0];
      const v1: [number, number, number] = [r * Math.cos((2 * Math.PI) / 3), baseY, r * Math.sin((2 * Math.PI) / 3)];
      const v2: [number, number, number] = [r * Math.cos((4 * Math.PI) / 3), baseY, r * Math.sin((4 * Math.PI) / 3)];
      const v3: [number, number, number] = [0, apexY, 0];
      const pts: [number, number, number][] = [v0, v1, v2, v0, v3, v1, v3, v2, v3];
      [x, y, z] = sampleClosedPolyline(pts, phaseRad);
      break;
    }
    case 'circular_horizontal':
    default: {
      x = Math.cos(phaseRad) * r;
      y = 0;
      z = Math.sin(phaseRad) * r;
      break;
    }
  }

  if (waveEnabled) {
    // Small unsteady organic multi-frequency waving while orbiting
    const ampY = Math.max(0.14, r * 0.16);
    const ampXZ = Math.max(0.08, r * 0.11);
    y += Math.sin(phaseRad * 3.7) * ampY + Math.cos(phaseRad * 7.3) * (ampY * 0.45);
    x += Math.sin(phaseRad * 5.3 + 0.9) * ampXZ;
    z += Math.cos(phaseRad * 4.7 - 0.5) * ampXZ;
  }

  return [x, y, z];
}
