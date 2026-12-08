import * as THREE from 'three';
import { VfxDebrisStyle, VfxPuffStyle } from '../types/vfx';

function seededRand(seed: number): () => number {
  let s = (Math.abs(Math.floor(seed)) * 9301 + 49297) % 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

/**
 * Builds a tapered crescent/ghost ribbon arc in XZ plane (with subtle vertical wave).
 * U = 0 (tail) .. 1 (head), V = 0 .. 1 (inner .. outer edge).
 */
export function buildTaperedRibbonArcGeometry(
  radius = 1.15,
  arcRad = Math.PI * 1.45,
  widthStart = 0.02,
  widthEnd = 0.34,
  waveAmp = 0.08,
  waveFreq = 3,
  segments = 44
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const theta = -arcRad + t * arcRad;
    const width = widthStart + (widthEnd - widthStart) * Math.pow(t, 0.85);
    const y = Math.sin(t * Math.PI * waveFreq) * waveAmp * t;
    const rInner = Math.max(0.05, radius - width * 0.45);
    const rOuter = radius + width * 0.55;

    const c = Math.cos(theta);
    const s = Math.sin(theta);

    positions.push(c * rInner, y - width * 0.08, s * rInner);
    positions.push(c * rOuter, y + width * 0.08, s * rOuter);
    uvs.push(t, 0);
    uvs.push(t, 1);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const cIdx = a + 2;
      const dIdx = a + 3;
      indices.push(a, cIdx, b, b, cIdx, dIdx);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an organically undulating liquid/acid ring on the XZ ground plane (Acid Hazard).
 */
export function buildOrganicAcidRingGeometry(
  innerR = 0.48,
  outerR = 1.18,
  lobes = 7,
  radialSegs = 56
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= radialSegs; i++) {
    const u = i / radialSegs;
    const theta = u * Math.PI * 2;
    const wobbleIn =
      0.86 +
      0.24 * Math.sin(theta * lobes + 0.7) +
      0.12 * Math.cos(theta * (lobes + 3) - 1.1);
    const wobbleOut =
      0.92 +
      0.22 * Math.cos(theta * (lobes - 1) + 0.3) +
      0.14 * Math.sin(theta * (lobes + 2) + 1.5);
    const r0 = Math.max(0.12, innerR * wobbleIn);
    const r1 = Math.max(r0 + 0.14, outerR * wobbleOut);
    const c = Math.cos(theta);
    const s = Math.sin(theta);

    positions.push(c * r0, 0.01, s * r0);
    positions.push(c * r1, 0.015, s * r1);
    uvs.push(0.5 + (c * r0) / (outerR * 2.6), 0.5 + (s * r0) / (outerR * 2.6));
    uvs.push(0.5 + (c * r1) / (outerR * 2.6), 0.5 + (s * r1) / (outerR * 2.6));

    if (i < radialSegs) {
      const a = i * 2;
      const b = a + 1;
      const cIdx = a + 2;
      const dIdx = a + 3;
      indices.push(a, cIdx, b, b, cIdx, dIdx);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an irregular multi-lobe splatter ground puddle disc (Acid Puddle / Acid Spread base).
 */
export function buildAcidSplatDiscGeometry(
  radius = 1.35,
  lobes = 9,
  radialSegs = 54
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  positions.push(0, 0.015, 0);
  uvs.push(0.5, 0.5);

  for (let i = 0; i <= radialSegs; i++) {
    const u = i / radialSegs;
    const theta = u * Math.PI * 2;
    const splat =
      0.84 +
      0.22 * Math.sin(theta * lobes + 0.4) +
      0.13 * Math.cos(theta * (lobes + 4) - 0.9);
    const r = radius * splat;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;
    positions.push(x, 0.015, z);
    uvs.push(0.5 + x / (radius * 2.5), 0.5 + z / (radius * 2.5));
  }

  for (let i = 1; i <= radialSegs; i++) {
    indices.push(0, i + 1, i);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an S-curved, fluted and twisted fiery vortex funnel along +Y (Burning Tornado).
 */
export function buildTwistedTornadoGeometry(
  height = 3.6,
  radiusBottom = 0.34,
  radiusTop = 1.28,
  swayAmp = 0.38,
  radialSegs = 28,
  heightSegs = 20
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let yi = 0; yi <= heightSegs; yi++) {
    const v = yi / heightSegs;
    const y = v * height;
    const baseR = radiusBottom + (radiusTop - radiusBottom) * Math.pow(v, 0.78);
    const centerX = Math.sin(v * Math.PI * 1.45) * swayAmp;
    const centerZ = Math.cos(v * Math.PI * 1.15) * swayAmp * 0.45 - swayAmp * 0.45;

    for (let ri = 0; ri <= radialSegs; ri++) {
      const u = ri / radialSegs;
      const theta = u * Math.PI * 2;
      const flute = 1.0 + 0.24 * Math.cos(theta * 5 + v * Math.PI * 4.5);
      const r = baseR * flute;
      positions.push(centerX + Math.cos(theta) * r, y, centerZ + Math.sin(theta) * r);
      uvs.push(u, v);
    }
  }

  const stride = radialSegs + 1;
  for (let yi = 0; yi < heightSegs; yi++) {
    for (let ri = 0; ri < radialSegs; ri++) {
      const a = yi * stride + ri;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a high parabolic smoke trail tube arching along +Z (Smoke Trail).
 */
export function buildParabolicArcTubeGeometry(
  span = 3.8,
  peakHeight = 2.1,
  tubeRadius = 0.095,
  segments = 38
): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const z = (t - 0.5) * span;
    const y = Math.max(0.03, 4.0 * peakHeight * t * (1.0 - t));
    const x = Math.sin(t * Math.PI * 1.5) * 0.14;
    pts.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, segments, tubeRadius, 7, false);
}


/**
 * Builds a stylized S-curved tapering flame tongue / aura blade extending along +Y.
 */
export function buildFlameTongueGeometry(
  height = 1.35,
  baseWidth = 0.42,
  curvePull = 0.22,
  twistRad = 0.65,
  segments = 18
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    // Swells near bottom-mid, tapers to sharp flame point at top
    const taper = Math.sin(Math.pow(t, 0.55) * Math.PI) * (1 - t * 0.45);
    const halfW = Math.max(0.01, baseWidth * 0.5 * (t < 0.05 ? 0.6 : taper + 0.08 * (1 - t)));
    const y = t * height;
    const bendX = Math.sin(t * Math.PI * 1.6) * curvePull * t;
    const bendZ = Math.cos(t * Math.PI * 1.1) * curvePull * 0.5 * t;
    const rot = t * twistRad;

    const dx = Math.cos(rot) * halfW;
    const dz = Math.sin(rot) * halfW;

    positions.push(bendX - dx, y, bendZ - dz);
    positions.push(bendX + dx, y, bendZ + dz);
    uvs.push(0, t);
    uvs.push(1, t);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const cIdx = a + 2;
      const dIdx = a + 3;
      indices.push(a, b, cIdx, b, dIdx, cIdx);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a radially fluted, twisted, and flared tube oriented along +Z (0 .. length).
 * Great for uneven Laser Blast shock sheaths, Firebreath flame cones, Kamehameha blasts,
 * and flared Geyser / Spiral Tornado columns.
 */
export function buildFlutedBeamGeometry(
  length = 1.0,
  radiusStart = 0.14,
  radiusEnd = 0.42,
  fluteAmp = 0.28,
  fluteFreq = 6,
  twistTurns = 1.2,
  radialSegs = 28,
  lengthSegs = 18
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let zi = 0; zi <= lengthSegs; zi++) {
    const v = zi / lengthSegs;
    const z = v * length;
    const baseR = radiusStart + (radiusEnd - radiusStart) * Math.pow(v, 0.85);
    const bellWave = 1.0 + Math.sin(v * Math.PI * 3.0) * fluteAmp * 0.35;

    for (let ri = 0; ri <= radialSegs; ri++) {
      const u = ri / radialSegs;
      const theta = u * Math.PI * 2;
      const flute = 1.0 + fluteAmp * Math.cos(theta * fluteFreq + v * twistTurns * Math.PI * 2);
      const r = Math.max(0.015, baseR * bellWave * flute);
      positions.push(Math.cos(theta) * r, Math.sin(theta) * r, z);
      uvs.push(u, v);
    }
  }

  const rowStride = radialSegs + 1;
  for (let zi = 0; zi < lengthSegs; zi++) {
    for (let ri = 0; ri < radialSegs; ri++) {
      const a = zi * rowStride + ri;
      const b = a + 1;
      const c = a + rowStride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sleek cresting C-channel water ribbon arching forward along +Z,
 * with undulating wave height and tapering whip head.
 */
export function buildWaterBendingRibbonGeometry(
  length = 3.8,
  width = 0.58,
  segments = 42
): THREE.BufferGeometry {
  const crossSegs = 6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const centerZ = t * length;
    const centerX = Math.sin(t * Math.PI * 2.4) * 0.55 * Math.sin(t * Math.PI * 0.9);
    const centerY = Math.sin(t * Math.PI) * 0.92 + Math.sin(t * Math.PI * 4.0) * 0.12;
    const localW = width * (0.35 + 0.9 * Math.sin(Math.pow(t, 0.7) * Math.PI));

    for (let j = 0; j <= crossSegs; j++) {
      const s = j / crossSegs;
      const side = (s - 0.5) * 2.0; // -1 .. 1
      const curlAngle = side * 0.95;
      const rx = centerX + Math.sin(curlAngle) * localW * 0.55;
      const ry = centerY - (1 - Math.cos(curlAngle)) * localW * 0.48 + Math.sin(t * 10 + side * 2) * 0.04;
      positions.push(rx, ry, centerZ);
      uvs.push(t * 2.0, s);
    }
  }

  const stride = crossSegs + 1;
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < crossSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an explosive flaring water splash crown with sculpted outward-curling droplet crests.
 */
export function buildWaterSplashCrownGeometry(
  baseRadius = 0.28,
  topRadius = 1.05,
  height = 1.15,
  crestCount = 9,
  radialSegs = 45,
  heightSegs = 12
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let yi = 0; yi <= heightSegs; yi++) {
    const v = yi / heightSegs;
    for (let ri = 0; ri <= radialSegs; ri++) {
      const u = ri / radialSegs;
      const theta = u * Math.PI * 2;
      const crest = 0.5 + 0.5 * Math.cos(theta * crestCount);
      const r =
        (baseRadius + (topRadius - baseRadius) * Math.pow(v, 0.72)) *
        (1.0 + Math.pow(v, 1.4) * crest * 0.34);
      const y = v * height * (0.72 + crest * 0.42 * Math.pow(v, 0.9));
      positions.push(Math.cos(theta) * r, y, Math.sin(theta) * r);
      uvs.push(u, v);
    }
  }

  const stride = radialSegs + 1;
  for (let yi = 0; yi < heightSegs; yi++) {
    for (let ri = 0; ri < radialSegs; ri++) {
      const a = yi * stride + ri;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a serrated spinning energy chakram/disc in XZ plane for Energy Disc.
 */
export function buildSerratedDiscGeometry(
  innerR = 0.25,
  outerR = 1.15,
  teeth = 12,
  toothDepth = 0.26,
  radialSegs = 60
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= radialSegs; i++) {
    const u = i / radialSegs;
    const theta = u * Math.PI * 2;
    const sawPhase = (u * teeth) % 1;
    const sawTooth = sawPhase < 0.75 ? sawPhase / 0.75 : (1 - sawPhase) / 0.25;
    const rOut = outerR + sawTooth * toothDepth;

    const c = Math.cos(theta);
    const s = Math.sin(theta);

    positions.push(c * innerR, 0, s * innerR);
    positions.push(c * rOut, 0.02 * sawTooth, s * rOut);

    // Planar radial UV for shader rings + saw blades
    uvs.push(0.5 + (c * innerR) / (outerR * 2.6), 0.5 + (s * innerR) / (outerR * 2.6));
    uvs.push(0.5 + (c * rOut) / (outerR * 2.6), 0.5 + (s * rOut) / (outerR * 2.6));

    if (i < radialSegs) {
      const a = i * 2;
      const b = a + 1;
      const cIdx = a + 2;
      const dIdx = a + 3;
      indices.push(a, cIdx, b, b, cIdx, dIdx);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a craggy deformed rock/meteoroid or tectonic slab via deterministic trig ridges.
 */
export function buildCraggyRockGeometry(
  radius = 0.6,
  detail = 1,
  cragAmp = 0.34,
  seed = 13
): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const len = Math.hypot(x, y, z) || 1;
    const nx = x / len;
    const ny = y / len;
    const nz = z / len;
    const ridge =
      Math.sin(nx * 5.3 + seed) * Math.cos(ny * 4.7 - seed * 0.5) * Math.sin(nz * 6.1 + 1.3) +
      0.5 * Math.cos((nx + ny) * 8.4 + seed);
    const scale = 1.0 + ridge * cragAmp;
    pos.setXYZ(i, x * scale, y * scale, z * scale);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper to append an angular prism segment between two points into vertex buffers.
 */
function appendJaggedSegment(
  positions: number[],
  uvs: number[],
  indices: number[],
  a: THREE.Vector3,
  b: THREE.Vector3,
  rStart: number,
  rEnd: number,
  vStart: number,
  vEnd: number,
  sides = 5
) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 1e-4) return;
  dir.divideScalar(len);
  const up = Math.abs(dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const right = new THREE.Vector3().crossVectors(dir, up).normalize();
  const fwd = new THREE.Vector3().crossVectors(right, dir).normalize();

  const baseIdx = positions.length / 3;
  for (let s = 0; s <= sides; s++) {
    const ang = (s / sides) * Math.PI * 2;
    const c = Math.cos(ang);
    const sn = Math.sin(ang);
    const ox = right.x * c + fwd.x * sn;
    const oy = right.y * c + fwd.y * sn;
    const oz = right.z * c + fwd.z * sn;

    positions.push(a.x + ox * rStart, a.y + oy * rStart, a.z + oz * rStart);
    uvs.push(s / sides, vStart);

    positions.push(b.x + ox * rEnd, b.y + oy * rEnd, b.z + oz * rEnd);
    uvs.push(s / sides, vEnd);
  }

  for (let s = 0; s < sides; s++) {
    const i0 = baseIdx + s * 2;
    const i1 = i0 + 1;
    const i2 = i0 + 2;
    const i3 = i0 + 3;
    indices.push(i0, i1, i2, i1, i3, i2);
  }
}

/**
 * Builds a crisp multi-branch jagged lightning bolt trunk + side forks from top to ground.
 */
export function buildForkedLightningGeometry(
  height = 4.6,
  spread = 0.55,
  trunkThickness = 0.085,
  branchCount = 4,
  seed = 101
): THREE.BufferGeometry {
  const rnd = seededRand(seed);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const mainSegs = 9;
  const trunkPts: THREE.Vector3[] = [];
  for (let i = 0; i <= mainSegs; i++) {
    const t = i / mainSegs;
    const y = (1 - t) * height;
    const amp = t === 0 || t === 1 ? 0 : spread * (0.5 + 0.5 * Math.sin(t * Math.PI));
    const px = (i % 2 === 0 ? 1 : -1) * amp * (0.45 + rnd() * 0.65);
    const pz = ((i % 3 === 0 ? -1 : 1) * amp * 0.6) * (0.4 + rnd() * 0.6);
    trunkPts.push(new THREE.Vector3(px, y, pz));
  }

  for (let i = 0; i < mainSegs; i++) {
    const t0 = i / mainSegs;
    const t1 = (i + 1) / mainSegs;
    const r0 = trunkThickness * (1.25 - t0 * 0.55);
    const r1 = trunkThickness * (1.25 - t1 * 0.55);
    appendJaggedSegment(positions, uvs, indices, trunkPts[i], trunkPts[i + 1], r0, r1, t0, t1);
  }

  // Side lightning forks
  for (let b = 0; b < branchCount; b++) {
    const anchorIdx = Math.min(mainSegs - 2, 1 + Math.floor((b / Math.max(1, branchCount)) * (mainSegs - 2)));
    const start = trunkPts[anchorIdx].clone();
    const sideAng = (b * 2.15 + rnd() * 0.8) % (Math.PI * 2);
    const forkSegs = 4;
    let prev = start;
    for (let f = 1; f <= forkSegs; f++) {
      const ft = f / forkSegs;
      const stepDown = height * 0.11;
      const out = (0.35 + rnd() * 0.35) * spread * 1.4;
      const next = new THREE.Vector3(
        prev.x + Math.cos(sideAng + (f % 2 === 0 ? 0.5 : -0.5)) * out,
        Math.max(0.05, prev.y - stepDown),
        prev.z + Math.sin(sideAng + (f % 2 === 0 ? -0.4 : 0.4)) * out
      );
      const fr0 = trunkThickness * 0.58 * (1 - (ft - 0.25) * 0.75);
      const fr1 = trunkThickness * 0.58 * Math.max(0.12, 1 - ft * 0.85);
      appendJaggedSegment(positions, uvs, indices, prev, next, fr0, fr1, ft - 0.25, ft, 4);
      prev = next;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds spherical jagged lightning arcs wrapping around an isolated electric sphere.
 */
export function buildSphericalElectricArcsGeometry(
  radius = 0.92,
  arcCount = 6,
  thickness = 0.036,
  seed = 77
): THREE.BufferGeometry {
  const rnd = seededRand(seed);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let a = 0; a < arcCount; a++) {
    const phi0 = (a / arcCount) * Math.PI * 2;
    const tilt = (a % 2 === 0 ? 1 : -1) * (0.45 + rnd() * 0.7);
    const steps = 10;
    let prev: THREE.Vector3 | null = null;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const ang = phi0 + t * Math.PI * 1.35;
      const r = radius * (0.88 + rnd() * 0.28);
      const pt = new THREE.Vector3(
        Math.cos(ang) * r,
        Math.sin(ang * 1.5 + tilt) * r * 0.72 + (rnd() - 0.5) * 0.16,
        Math.sin(ang) * Math.cos(tilt) * r
      );
      if (prev) {
        const taper = thickness * (0.45 + Math.sin(t * Math.PI) * 0.75);
        appendJaggedSegment(positions, uvs, indices, prev, pt, taper, taper, (s - 1) / steps, t, 4);
      }
      prev = pt;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds jagged forward electric circuit conduit along +Z [0..1] with magnetized branch tendrils.
 */
export function buildConductiveCircuitGeometry(
  seed = 55,
  zigzagAmp = 0.24,
  waveFreq = 12
): THREE.BufferGeometry {
  const rnd = seededRand(seed);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const mainSegs = Math.max(6, Math.min(28, Math.round(waveFreq)));
  const ampScale = Math.max(0.02, Math.min(0.85, zigzagAmp));
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= mainSegs; i++) {
    const t = i / mainSegs;
    const amp = t === 0 || t === 1 ? 0 : ampScale * Math.sin(t * Math.PI);
    pts.push(
      new THREE.Vector3(
        (i % 2 === 0 ? 1 : -1) * amp * (0.65 + rnd() * 0.55),
        (i % 3 === 0 ? -1 : 1) * amp * 0.72,
        t
      )
    );
  }

  for (let i = 0; i < mainSegs; i++) {
    appendJaggedSegment(positions, uvs, indices, pts[i], pts[i + 1], 0.14, 0.12, i / mainSegs, (i + 1) / mainSegs, 5);
    if (i > 1 && i < mainSegs - 1 && i % 2 === 0) {
      const forkStart = pts[i];
      const ang = (i * 1.9) % (Math.PI * 2);
      const branchReach = 0.22 + ampScale * 0.5;
      const mid = new THREE.Vector3(
        forkStart.x + Math.cos(ang) * branchReach,
        forkStart.y + Math.sin(ang) * branchReach * 0.85,
        Math.min(0.98, forkStart.z + 0.08)
      );
      const tip = new THREE.Vector3(
        mid.x + Math.cos(ang + 0.6) * branchReach * 0.7,
        mid.y - branchReach * 0.5,
        Math.min(1.0, mid.z + 0.1)
      );
      appendJaggedSegment(positions, uvs, indices, forkStart, mid, 0.08, 0.055, 0.2, 0.6, 4);
      appendJaggedSegment(positions, uvs, indices, mid, tip, 0.055, 0.02, 0.6, 1.0, 4);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds Puff geometry matching the selected VfxPuffStyle.
 */
export function buildPuffGeometryByStyle(style: VfxPuffStyle): THREE.BufferGeometry {
  switch (style) {
    case 'voxel_blocks':
      return new THREE.BoxGeometry(0.76, 0.76, 0.76, 2, 2, 2);
    case 'wispy_rings': {
      const geo = new THREE.TorusGeometry(0.38, 0.15, 8, 20);
      geo.rotateX(Math.PI * 0.35);
      return geo;
    }
    case 'soft_clouds':
      return new THREE.SphereGeometry(0.48, 16, 12);
    case 'cel_billow':
    default:
      return new THREE.IcosahedronGeometry(0.46, 2);
  }
}

/**
 * Builds 3D Pixel Debris geometry matching the selected VfxDebrisStyle.
 */
export function buildDebrisGeometryByStyle(style: VfxDebrisStyle): THREE.BufferGeometry {
  switch (style) {
    case 'shard_crystals': {
      const geo = new THREE.OctahedronGeometry(0.11, 0);
      geo.scale(0.62, 1.9, 0.62);
      return geo;
    }
    case 'ember_motes':
      return new THREE.TetrahedronGeometry(0.11, 0);
    case 'stone_chunks':
      return buildCraggyRockGeometry(0.11, 0, 0.38, 29);
    case 'pixel_cubes':
    default:
      return new THREE.BoxGeometry(0.12, 0.12, 0.12);
  }
}

/**
 * Builds faceted 3D diamond star prism geometry (4 or 8 points) with extruded front/back caps.
 */
export function buildStarPrismGeometry(points = 4, rInner = 0.28, rOuter = 1.0, depth = 0.14): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const totalVerts = points * 2;

  // Front center apex, back center apex
  positions.push(0, 0, depth * 0.5); // 0
  uvs.push(0.5, 0.5);
  positions.push(0, 0, -depth * 0.5); // 1
  uvs.push(0.5, 0.5);

  for (let i = 0; i < totalVerts; i++) {
    const ang = (i / totalVerts) * Math.PI * 2;
    const r = i % 2 === 0 ? rOuter : rInner;
    const x = Math.cos(ang) * r;
    const y = Math.sin(ang) * r;
    positions.push(x, y, 0);
    uvs.push(0.5 + (x / (rOuter * 2)), 0.5 + (y / (rOuter * 2)));
  }

  // Ring indices start at 2
  for (let i = 0; i < totalVerts; i++) {
    const curr = 2 + i;
    const next = 2 + ((i + 1) % totalVerts);
    // Front face
    indices.push(0, curr, next);
    // Back face
    indices.push(1, next, curr);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds sharp faceted glacial ice spire thrusting upward.
 */
export function buildPrismaticSpireGeometry(height = 3.0, radius = 0.35, sides = 5): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Tip vertex
  positions.push(0, height, 0); // 0
  uvs.push(0.5, 1.0);
  // Base center
  positions.push(0, 0, 0); // 1
  uvs.push(0.5, 0.0);

  // Ring vertices
  for (let i = 0; i < sides; i++) {
    const ang = (i / sides) * Math.PI * 2;
    const rVar = radius * (0.85 + (i % 2) * 0.3);
    const x = Math.cos(ang) * rVar;
    const z = Math.sin(ang) * rVar;
    positions.push(x, 0, z);
    uvs.push(i / sides, 0);
  }

  for (let i = 0; i < sides; i++) {
    const curr = 2 + i;
    const next = 2 + ((i + 1) % sides);
    // Side facet
    indices.push(0, curr, next);
    // Base facet
    indices.push(1, next, curr);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds fluted sonic shock cone geometry along +Z.
 */
export function buildShockConeGeometry(length = 3.5, rStart = 0.15, rEnd = 1.35, segments = 24): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(rEnd, rStart, length, segments, 2, true);
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0, length * 0.5);
  return geo;
}

/**
 * Builds fractured glass floor mosaic plane with angular polygon shards.
 */
export function buildShatteredFloorGeometry(radius = 1.8, shards = 12): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Center hub
  positions.push(0, 0.02, 0); // 0
  uvs.push(0.5, 0.5);

  for (let i = 0; i < shards; i++) {
    const ang = (i / shards) * Math.PI * 2;
    const r = radius * (0.75 + (i % 3) * 0.25);
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    const yTilt = ((i % 4) - 1.5) * 0.015;
    positions.push(x, yTilt, z);
    uvs.push(0.5 + x / (radius * 2), 0.5 + z / (radius * 2));
  }

  for (let i = 0; i < shards; i++) {
    const curr = 1 + i;
    const next = 1 + ((i + 1) % shards);
    indices.push(0, curr, next);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a vertical jagged Saiyan-style aura flame mantle crown open at top/bottom along +Y.
 */
export function buildAuraMantleGeometry(
  height = 1.65,
  baseRadius = 0.68,
  topRadius = 0.42,
  spikes = 14,
  radialSegs = 56,
  heightSegs = 14
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let yi = 0; yi <= heightSegs; yi++) {
    const v = yi / heightSegs;
    for (let ri = 0; ri <= radialSegs; ri++) {
      const u = ri / radialSegs;
      const theta = u * Math.PI * 2;
      const spikeWave = Math.pow(0.5 + 0.5 * Math.cos(theta * spikes + Math.sin(theta * 3) * 0.6), 1.6);
      const secWave = 0.5 + 0.5 * Math.sin(theta * (spikes * 0.5) - 0.8);
      const belly = Math.sin(Math.pow(v, 0.55) * Math.PI * 0.85);
      const r =
        (baseRadius * (0.78 + belly * 0.34) * (1 - v * 0.35) + topRadius * v * 0.45) *
        (0.84 + spikeWave * 0.28 * Math.pow(v, 0.4));
      const tipHeight = height * (0.64 + 0.36 * (spikeWave * 0.72 + secWave * 0.28));
      const y = v * tipHeight;
      positions.push(Math.cos(theta) * r, y, Math.sin(theta) * r);
      uvs.push(u, v);
    }
  }

  const stride = radialSegs + 1;
  for (let yi = 0; yi < heightSegs; yi++) {
    for (let ri = 0; ri < radialSegs; ri++) {
      const a = yi * stride + ri;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an aerodynamic bell/crescent Mega Dash blast shell along +Z
 * with a curved nose at +length tapering back into uneven jagged wind spikes.
 */
export function buildMegaDashShellGeometry(
  length = 2.6,
  maxRadius = 1.45,
  spikes = 14,
  radialSegs = 56,
  lengthSegs = 16
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let zi = 0; zi <= lengthSegs; zi++) {
    const v = zi / lengthSegs; // 0 = rear jagged edge, 1 = curved nose front
    for (let ri = 0; ri <= radialSegs; ri++) {
      const u = ri / radialSegs;
      const theta = u * Math.PI * 2;
      const saw = Math.abs(((u * spikes) % 1) * 2 - 1);
      const bigSpike = 0.5 + 0.5 * Math.cos(theta * 5 + 0.7);
      const rearOffset = (1 - v) * (saw * 0.52 + bigSpike * 0.24) * length * 0.45;
      const z = v * length - rearOffset;
      const profile = Math.pow(Math.max(0.05, 1 - Math.pow(v, 1.85)), 0.48);
      const r = maxRadius * profile * (0.86 + (1 - v) * saw * 0.24);
      positions.push(Math.cos(theta) * r, Math.sin(theta) * r, z);
      uvs.push(u, v);
    }
  }

  const stride = radialSegs + 1;
  for (let zi = 0; zi < lengthSegs; zi++) {
    for (let ri = 0; ri < radialSegs; ri++) {
      const a = zi * stride + ri;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an uneven radial jagged starburst ring in XY plane for crisp Impact bursts.
 */
export function buildSpikyImpactRingGeometry(
  innerRadius = 0.52,
  outerRadius = 1.45,
  spikes = 18,
  seed = 19
): THREE.BufferGeometry {
  const rnd = seededRand(seed);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const steps = spikes * 2;

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const ang = u * Math.PI * 2;
    const isPeak = i % 2 === 1;
    const peakJitter = isPeak ? 0.65 + rnd() * 0.75 : 0.85 + rnd() * 0.2;
    const rOut = isPeak ? outerRadius * peakJitter : (innerRadius + outerRadius * 0.35) * peakJitter;
    const rIn = innerRadius * (0.88 + (i % 3) * 0.08);
    const c = Math.cos(ang);
    const s = Math.sin(ang);

    positions.push(c * rIn, s * rIn, 0);
    positions.push(c * rOut, s * rOut, (isPeak ? 1 : -1) * 0.03);
    uvs.push(0.5 + (c * rIn) / (outerRadius * 2.4), 0.5 + (s * rIn) / (outerRadius * 2.4));
    uvs.push(0.5 + (c * rOut) / (outerRadius * 2.4), 0.5 + (s * rOut) / (outerRadius * 2.4));

    if (i < steps) {
      const a = i * 2;
      const b = a + 1;
      const cIdx = a + 2;
      const dIdx = a + 3;
      indices.push(a, cIdx, b, b, cIdx, dIdx);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an overarching jagged lightning bridge across X [-span/2 .. +span/2] rising to peakHeight in Y.
 */
export function buildArchedCircuitGeometry(
  span = 2.4,
  peakHeight = 1.45,
  strands = 2,
  thickness = 0.075,
  seed = 33
): THREE.BufferGeometry {
  const rnd = seededRand(seed);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const segs = 14;
  for (let st = 0; st < strands; st++) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = (t - 0.5) * span;
      const env = Math.sin(t * Math.PI);
      const jitterY = i === 0 || i === segs ? 0 : ((i % 2 === 0 ? 1 : -1) * 0.16 * (0.5 + rnd()) * env);
      const jitterZ = i === 0 || i === segs ? 0 : (st === 0 ? 1 : -1) * 0.22 * Math.sin(t * Math.PI * 2 + st) + (rnd() - 0.5) * 0.12 * env;
      const y = 0.04 + env * peakHeight * (st === 0 ? 1.0 : 0.84) + jitterY;
      pts.push(new THREE.Vector3(x, Math.max(0.03, y), jitterZ));
    }

    for (let i = 0; i < segs; i++) {
      const r0 = thickness * (st === 0 ? 1.0 : 0.65);
      const r1 = thickness * (st === 0 ? 0.95 : 0.6);
      appendJaggedSegment(positions, uvs, indices, pts[i], pts[i + 1], r0, r1, i / segs, (i + 1) / segs, 5);
      if (i > 2 && i < segs - 2 && i % 4 === 0 && st === 0) {
        const branchStart = pts[i];
        const mid = new THREE.Vector3(
          branchStart.x + (rnd() - 0.5) * 0.35,
          branchStart.y + 0.22 + rnd() * 0.18,
          branchStart.z + (rnd() - 0.5) * 0.35
        );
        appendJaggedSegment(positions, uvs, indices, branchStart, mid, thickness * 0.55, thickness * 0.18, 0.2, 0.9, 4);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sleek swept-back concave fist shock dome + wind-streak fins along +Z.
 */
export function buildPunchShockShellGeometry(
  length = 1.45,
  radius = 0.62,
  fins = 8,
  radialSegs = 32,
  lengthSegs = 14
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let zi = 0; zi <= lengthSegs; zi++) {
    const v = zi / lengthSegs; // 0 = rear fin tips, 1 = rounded punch nose
    for (let ri = 0; ri <= radialSegs; ri++) {
      const u = ri / radialSegs;
      const theta = u * Math.PI * 2;
      const finWave = Math.pow(0.5 + 0.5 * Math.cos(theta * fins), 1.4);
      const zPull = (1 - v) * finWave * length * 0.35;
      const z = v * length - zPull;
      const dome = Math.sqrt(Math.max(0.04, 1 - Math.pow(v, 2.2)));
      const r = radius * dome * (0.78 + 0.32 * finWave * (1 - v * 0.6));
      positions.push(Math.cos(theta) * r, Math.sin(theta) * r, z);
      uvs.push(u, v);
    }
  }

  const stride = radialSegs + 1;
  for (let zi = 0; zi < lengthSegs; zi++) {
    for (let ri = 0; ri < radialSegs; ri++) {
      const a = zi * stride + ri;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a fluid teardrop/comet globule pointing along -Y (bulbous bottom drop head, tapered tail top).
 */
export function buildTeardropDropletGeometry(
  length = 0.72,
  radius = 0.2,
  radialSegs = 14,
  heightSegs = 12
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= heightSegs; i++) {
    const t = i / heightSegs; // 0 = bottom nose (-length*0.35), 1 = top tail (+length*0.65)
    const profile = Math.sin(Math.pow(t, 0.42) * Math.PI) * (1 - t * 0.55);
    const r = i === 0 || i === heightSegs ? 0.004 : Math.max(0.01, radius * profile);
    const y = (t - 0.35) * length;
    pts.push(new THREE.Vector2(r, y));
  }
  return new THREE.LatheGeometry(pts, radialSegs);
}

/**
 * Builds a sharp faceted beveled diamond/rhomboid crystal shard for Glass Floor shattering.
 */
export function buildDiamondShardGeometry(
  length = 0.72,
  width = 0.38,
  thickness = 0.08
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hl = length * 0.5;
  const ht = thickness * 0.5;

  const verts = [
    0, ht, 0,       // 0 top ridge center
    0, -ht, 0,      // 1 bottom ridge center
    0, 0, hl,       // 2 front tip (+Z)
    hw, 0, 0,       // 3 right tip (+X)
    0, 0, -hl,      // 4 back tip (-Z)
    -hw, 0, 0,      // 5 left tip (-X)
  ];

  const uvCoords = [
    0.5, 0.5,
    0.5, 0.5,
    0.5, 1.0,
    1.0, 0.5,
    0.5, 0.0,
    0.0, 0.5,
  ];

  const indices = [
    0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 2,
    1, 3, 2, 1, 4, 3, 1, 5, 4, 1, 2, 5,
  ];

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvCoords, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds radiating jagged charred bullet-hole fracture slivers in the XY plane.
 */
export function buildBulletCrackBaseGeometry(
  radius = 0.65,
  rays = 9,
  seed = 41
): THREE.BufferGeometry {
  const rnd = seededRand(seed);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < rays; i++) {
    const ang = (i / rays) * Math.PI * 2 + (rnd() - 0.5) * 0.35;
    const len = radius * (0.65 + rnd() * 0.55);
    const midAng = ang + (rnd() - 0.5) * 0.32;
    const p0 = new THREE.Vector3(Math.cos(ang) * 0.04, Math.sin(ang) * 0.04, 0.02);
    const p1 = new THREE.Vector3(Math.cos(midAng) * len * 0.52, Math.sin(midAng) * len * 0.52, 0.05);
    const p2 = new THREE.Vector3(Math.cos(ang) * len, Math.sin(ang) * len, 0.02);
    appendJaggedSegment(positions, uvs, indices, p0, p1, 0.045, 0.032, 0.1, 0.55, 3);
    appendJaggedSegment(positions, uvs, indices, p1, p2, 0.032, 0.008, 0.55, 1.0, 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a thin razor-sharp needle explosion plume extending along +Z (0 .. length).
 */
export function buildNeedlePlumeGeometry(
  length = 1.9,
  maxRadius = 0.24,
  fins = 5,
  radialSegs = 20,
  lengthSegs = 12
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let zi = 0; zi <= lengthSegs; zi++) {
    const v = zi / lengthSegs;
    const z = v * length;
    const bulge = Math.sin(Math.pow(v, 0.45) * Math.PI) * Math.pow(1 - v * 0.65, 0.8);
    for (let ri = 0; ri <= radialSegs; ri++) {
      const u = ri / radialSegs;
      const theta = u * Math.PI * 2;
      const flute = 0.72 + 0.42 * (0.5 + 0.5 * Math.cos(theta * fins + v * 1.4));
      const r = Math.max(0.006, maxRadius * bulge * flute);
      positions.push(Math.cos(theta) * r, Math.sin(theta) * r, z);
      uvs.push(u, v);
    }
  }

  const stride = radialSegs + 1;
  for (let zi = 0; zi < lengthSegs; zi++) {
    for (let ri = 0; ri < radialSegs; ri++) {
      const a = zi * stride + ri;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a directional spray of jagged sparkle/lightning splinters fanning outward along +Z.
 */
export function buildSparkleFanGeometry(
  length = 2.0,
  spreadRadius = 0.95,
  rays = 9,
  seed = 73
): THREE.BufferGeometry {
  const rnd = seededRand(seed);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < rays; i++) {
    const ang = (i / rays) * Math.PI * 2 + rnd() * 0.4;
    const raySpread = spreadRadius * (0.28 + rnd() * 0.72);
    const rayLen = length * (0.55 + rnd() * 0.55);
    const p0 = new THREE.Vector3(0, 0, 0);
    const p1 = new THREE.Vector3(
      Math.cos(ang + 0.22) * raySpread * 0.48,
      Math.sin(ang + 0.22) * raySpread * 0.48,
      rayLen * 0.48
    );
    const p2 = new THREE.Vector3(
      Math.cos(ang - 0.14) * raySpread,
      Math.sin(ang - 0.14) * raySpread,
      rayLen
    );
    const wBase = 0.08 + rnd() * 0.04;
    appendJaggedSegment(positions, uvs, indices, p0, p1, wBase, wBase * 0.65, 0.05, 0.55, 4);
    appendJaggedSegment(positions, uvs, indices, p1, p2, wBase * 0.65, 0.008, 0.55, 1.0, 4);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds 3 orthogonal intersecting slender diamond "+" flare ribbons along X, Y, and Z axes (6-axis glow).
 */
export function buildSixAxisGlowGeometry(armLength = 1.65, armWidth = 0.26): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const appendPlane = (planeAxis: 'xy' | 'xz' | 'yz') => {
    const base = positions.length / 3;
    // 4-pointed crisp diamond cross quad on the plane mapped to UV [0..1]
    const corners: [number, number, number, number, number][] = [
      [-armLength, -armLength, 0, 0, 0],
      [armLength, -armLength, 0, 1, 0],
      [armLength, armLength, 0, 1, 1],
      [-armLength, armLength, 0, 0, 1],
    ];
    for (const [a, b, c, u, v] of corners) {
      if (planeAxis === 'xy') {
        positions.push(a, b, c);
      } else if (planeAxis === 'xz') {
        positions.push(a, c, b);
      } else {
        positions.push(c, a, b);
      }
      uvs.push(u, v);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  // Scale slightly so center thickness feels volumetric
  const _w = armWidth;
  void _w;
  appendPlane('xy');
  appendPlane('xz');
  appendPlane('yz');

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a clean nearly-uniform cylindrical fire column with ragged flame-tip crown along +Y.
 */
export function buildCylinderFlameColumnGeometry(
  height = 1.0,
  radius = 0.46,
  fluteAmp = 0.14,
  radialSegs = 28,
  heightSegs = 14
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let yi = 0; yi <= heightSegs; yi++) {
    const v = yi / heightSegs;
    for (let ri = 0; ri <= radialSegs; ri++) {
      const u = ri / radialSegs;
      const theta = u * Math.PI * 2;
      const crownWave = Math.pow(0.5 + 0.5 * Math.cos(theta * 9 + v * 2.2), 1.3);
      const slightTaper = 1.0 - Math.max(0, v - 0.8) * 0.35;
      const r = radius * slightTaper * (1.0 + fluteAmp * Math.cos(theta * 7 + v * 3.0));
      const tipCut = v > 0.8 ? (v - 0.8) * (crownWave - 0.4) * 0.25 : 0;
      const y = (v + tipCut) * height;
      positions.push(Math.cos(theta) * r, y, Math.sin(theta) * r);
      uvs.push(u, v);
    }
  }

  const stride = radialSegs + 1;
  for (let yi = 0; yi < heightSegs; yi++) {
    for (let ri = 0; ri < radialSegs; ri++) {
      const a = yi * stride + ri;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a smooth, rounded organic puddle disc (less jagged edges for Acid Puddle).
 */
export function buildSmoothAcidPuddleGeometry(
  radius = 1.35,
  radialSegs = 64
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  positions.push(0, 0.015, 0);
  uvs.push(0.5, 0.5);

  for (let i = 0; i <= radialSegs; i++) {
    const u = i / radialSegs;
    const theta = u * Math.PI * 2;
    const smoothLobe =
      0.94 +
      0.065 * Math.sin(theta * 4 + 0.5) +
      0.035 * Math.cos(theta * 6 - 0.8);
    const r = radius * smoothLobe;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;
    positions.push(x, 0.015, z);
    uvs.push(0.5 + x / (radius * 2.2), 0.5 + z / (radius * 2.2));
  }

  for (let i = 1; i <= radialSegs; i++) {
    indices.push(0, i + 1, i);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a radially subdivided circular disc for wavy turbulence deformation (Acid Pool & Acid Spread).
 */
export function buildWavyAcidPoolGeometry(
  radius = 1.45,
  radialSegs = 64,
  ringSegs = 8
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let ri = 0; ri <= ringSegs; ri++) {
    const t = ri / ringSegs;
    const r = t * radius;
    for (let si = 0; si <= radialSegs; si++) {
      const u = si / radialSegs;
      const theta = u * Math.PI * 2;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      positions.push(x, 0.018, z);
      uvs.push(0.5 + (x / (radius * 2.0)), 0.5 + (z / (radius * 2.0)));
    }
  }

  const stride = radialSegs + 1;
  for (let ri = 0; ri < ringSegs; ri++) {
    for (let si = 0; si < radialSegs; si++) {
      const a = ri * stride + si;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a separated fluid swirling crescent ribbon coil along +Y for Acid Tornado.
 */
export function buildFluidAcidTornadoRibbonGeometry(
  radiusBottom = 0.34,
  radiusTop = 1.18,
  height = 3.2,
  turns = 1.65,
  width = 0.44,
  segs = 56
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const theta = t * Math.PI * 2 * turns;
    const rCenter = THREE.MathUtils.lerp(radiusBottom, radiusTop, Math.pow(t, 0.78))
      + Math.sin(t * Math.PI * 3.0) * 0.09;
    const yCenter = t * height;
    const taper = Math.sin(t * Math.PI);
    const halfW = width * (0.28 + 0.72 * Math.pow(taper, 0.65));

    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    // Slight outward bell cup tilt for fluid crescent silhouette
    const rLow = Math.max(0.08, rCenter - halfW * 0.24);
    const rHigh = rCenter + halfW * 0.34;
    const yLow = yCenter - halfW * 0.78;
    const yHigh = yCenter + halfW * 0.78;

    positions.push(cosT * rLow, yLow, sinT * rLow);
    positions.push(cosT * rHigh, yHigh, sinT * rHigh);
    uvs.push(t, 0.0);
    uvs.push(t, 1.0);

    if (i < segs) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a separated wind-flame ribbon strip peeling outward around Burning Tornado.
 */
export function buildWindFlameRibbonGeometry(
  radius = 0.72,
  height = 1.45,
  width = 0.28,
  peelOut = 0.48,
  segs = 28
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const theta = t * Math.PI * 1.15;
    const r = radius + Math.pow(t, 1.35) * peelOut;
    const y = t * height + Math.sin(t * Math.PI * 2.0) * 0.06;
    const w = width * Math.sin(Math.pow(t, 0.55) * Math.PI);

    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    positions.push(cosT * (r - w * 0.2), y - w * 0.65, sinT * (r - w * 0.2));
    positions.push(cosT * (r + w * 0.3), y + w * 0.65, sinT * (r + w * 0.3));
    uvs.push(t, 0.0);
    uvs.push(t, 1.0);

    if (i < segs) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a separated curving molten fluid splash crescent arc for Lava Droplet.
 */
export function buildMoltenSplashArcGeometry(
  radius = 0.85,
  arcSpan = Math.PI * 0.72,
  width = 0.26,
  lift = 0.42,
  segs = 24
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const ang = (t - 0.5) * arcSpan;
    const env = Math.sin(t * Math.PI);
    const rInner = Math.max(0.08, radius * (0.85 + 0.15 * env) - width * 0.55 * env);
    const rOuter = radius * (0.88 + 0.26 * env) + width * 0.45 * env;
    const yInner = Math.pow(env, 0.8) * lift * 0.32;
    const yOuter = Math.pow(env, 0.7) * lift;

    const c = Math.cos(ang);
    const s = Math.sin(ang);
    positions.push(c * rInner, yInner, s * rInner);
    positions.push(c * rOuter, yOuter, s * rOuter);
    uvs.push(t, 0.0);
    uvs.push(t, 1.0);

    if (i < segs) {
      const a = i * 2;
      const b = a + 1;
      const cIdx = a + 2;
      const dIdx = a + 3;
      indices.push(a, cIdx, b, b, cIdx, dIdx);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a crisp static dimensional slash blade in XY with a slight forward bow along +Z for Slash Rift.
 */
export function buildSlashRiftBladeGeometry(
  span = 2.6,
  width = 0.58,
  bow = 0.34,
  segs = 32
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const env = Math.sin(t * Math.PI);
    const sharpEnv = Math.pow(env, 0.72);
    const x = (t - 0.5) * span;
    const zLead = sharpEnv * bow;
    const zTrail = zLead - width * Math.pow(env, 1.15);
    const yBow = (env - 0.5) * 0.16;

    positions.push(x, yBow, zTrail);
    positions.push(x, yBow, zLead);
    uvs.push(t, 0.0);
    uvs.push(t, 1.0);

    if (i < segs) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a curling tapered organic tentacle rising from y=0 for Aura (Eldritch).
 */
export function buildEldritchTentacleGeometry(
  height = 2.6,
  baseRadius = 0.16,
  curlAmp = 0.42,
  seed = 1.0,
  segs = 22,
  radialSegs = 8
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const y = t * height;
    const rad = Math.max(0.012, baseRadius * Math.pow(1.0 - t, 1.35));
    const swayX = Math.sin(t * Math.PI * 2.2 + seed * 3.1) * curlAmp * Math.pow(t, 0.85);
    const swayZ = Math.cos(t * Math.PI * 1.8 + seed * 5.7) * curlAmp * Math.pow(t, 0.95);
    const tipHook = Math.pow(Math.max(0, t - 0.55) / 0.45, 1.6) * curlAmp * 0.65;

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const ang = u * Math.PI * 2;
      const x = swayX + tipHook + Math.cos(ang) * rad;
      const z = swayZ + Math.sin(ang) * rad;
      positions.push(x, y, z);
      uvs.push(u, t);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a razor-spiked anime chakra flame mantle shell (wide rounded base, tall sharp spikes)
 * matching aura_charge.png for Aura Charge (Chakra).
 */
export function buildChakraAuraMantleGeometry(
  radius = 0.95,
  height = 2.6,
  spikes = 12,
  radialSegs = 48,
  heightSegs = 14
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= heightSegs; i++) {
    const v = i / heightSegs;
    const baseBelly = Math.sin(Math.pow(v, 0.65) * Math.PI);
    const rBase = radius * (0.58 + 0.52 * baseBelly) * (1.0 - v * 0.56);

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const ang = u * Math.PI * 2;
      const sWave = Math.abs(Math.sin(ang * spikes * 0.5));
      const spikeSharp = Math.pow(sWave, 2.2);
      const subSpike = Math.pow(Math.abs(Math.sin(ang * spikes + 0.9)), 3.0) * 0.35;
      const hMul = 0.56 + (spikeSharp * 0.44 + subSpike * 0.22);
      const y = v * height * hMul;
      const flare = 1.0 + v * spikeSharp * 0.22;
      const r = Math.max(0.06, rBase * flare);
      positions.push(Math.cos(ang) * r, y, Math.sin(ang) * r);
      uvs.push(u, v);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < heightSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a serrated upward erupting flame splash curtain matching geyser_flames.png for Geyser Flames.
 */
export function buildGeyserFlameCurtainGeometry(
  radius = 0.68,
  height = 2.6,
  flareTop = 0.35,
  teeth = 10,
  radialSegs = 40,
  heightSegs = 12
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= heightSegs; i++) {
    const v = i / heightSegs;
    const rProfile = radius * (0.78 + v * flareTop + Math.sin(v * Math.PI) * 0.14);
    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const ang = u * Math.PI * 2;
      const tooth = Math.pow(Math.abs(Math.sin(ang * teeth * 0.5)), 1.8);
      const flankBoost = 0.72 + 0.42 * Math.abs(Math.cos(ang)); // Twin V-flank emphasis
      const y = v * height * (0.64 + tooth * 0.36) * flankBoost;
      const r = rProfile * (0.9 + tooth * 0.16 * v);
      positions.push(Math.cos(ang) * r, y, Math.sin(ang) * r);
      uvs.push(u, v);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < heightSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a curved forward-bowed wind wave panel along +Z for Wind Blow.
 */
export function buildCurvedWindPanelGeometry(
  width = 2.2,
  height = 1.4,
  bowDepth = 0.62,
  segsX = 24,
  segsY = 10
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segsY; iy++) {
    const v = iy / segsY;
    const ny = (v - 0.5) * 2.0;
    const y = ny * (height * 0.5);
    const vBow = Math.max(0, 1.0 - ny * ny * 0.55);

    for (let ix = 0; ix <= segsX; ix++) {
      const u = ix / segsX;
      const nx = (u - 0.5) * 2.0;
      const x = nx * (width * 0.5);
      const uBow = Math.max(0, 1.0 - nx * nx);
      const z = (uBow * 0.78 + vBow * 0.22) * bowDepth;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const stride = segsX + 1;
  for (let iy = 0; iy < segsY; iy++) {
    for (let ix = 0; ix < segsX; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a jagged dimensional ground breach fissure lying flat on XZ along +Z for Slash Rift.
 */
export function buildGroundRiftFissureGeometry(
  length = 4.2,
  maxWidth = 0.78,
  zigSeed = 11,
  segs = 30
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const z = (t - 0.5) * length;
    const env = Math.sin(t * Math.PI);
    const jag =
      Math.sin(t * 21.0 + zigSeed) * 0.14 +
      Math.cos(t * 37.0 + zigSeed * 1.7) * 0.08;
    const centerX = jag * env;
    const halfW = Math.max(0.02, maxWidth * 0.5 * Math.pow(env, 0.75) * (0.82 + 0.32 * Math.abs(Math.sin(t * 17.0 + zigSeed))));

    positions.push(centerX - halfW, 0.03, z);
    positions.push(centerX, 0.035, z);
    positions.push(centerX + halfW, 0.03, z);
    uvs.push(t, 0.0);
    uvs.push(t, 0.5);
    uvs.push(t, 1.0);

    if (i < segs) {
      const row = i * 3;
      const next = row + 3;
      indices.push(row, next, row + 1, row + 1, next, next + 1);
      indices.push(row + 1, next + 1, row + 2, row + 2, next + 1, next + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a warped, razor-edged torus wind band for Whirlwind.
 */
export function buildWhirlwindTorusBandGeometry(
  radius = 1.05,
  bandWidth = 0.34,
  tiltWaves = 2,
  segs = 44
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const ang = u * Math.PI * 2;
    const waveY = Math.sin(ang * tiltWaves) * 0.16;
    const wMod = bandWidth * (0.55 + 0.45 * Math.sin(ang * 3.0 + 0.7));
    const rIn = Math.max(0.12, radius - wMod * 0.45);
    const rOut = radius + wMod * 0.55;
    const c = Math.cos(ang);
    const s = Math.sin(ang);

    positions.push(c * rIn, waveY - wMod * 0.38, s * rIn);
    positions.push(c * rOut, waveY + wMod * 0.38, s * rOut);
    uvs.push(u, 0.0);
    uvs.push(u, 1.0);

    if (i < segs) {
      const a = i * 2;
      const b = a + 1;
      const cIdx = a + 2;
      const dIdx = a + 3;
      indices.push(a, cIdx, b, b, cIdx, dIdx);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a stylized diamond-section sword geometry pointing along +Z for Lighting Sword.
 */
export function buildLightningSwordGeometry(
  bladeLength = 2.4,
  bladeWidth = 0.28,
  bladeDepth = 0.14
): THREE.BufferGeometry {
  const parts: Array<{ pos: number[]; uv: number[]; idx: number[] }> = [];

  const pushQuadBox = (
    x0: number, x1: number,
    y0: number, y1: number,
    z0: number, z1: number,
    u0 = 0, u1 = 1, v0 = 0, v1 = 1
  ) => {
    const pos = [
      x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1,
      x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0,
      x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0,
      x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1,
      x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1,
      x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0,
    ];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let f = 0; f < 6; f++) {
      uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
      const b = f * 4;
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    parts.push({ pos, uv, idx });
  };

  const segs = 10;
  const bPos: number[] = [];
  const bUv: number[] = [];
  const bIdx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const z = t * bladeLength;
    const tipTaper = t < 0.72 ? 1.0 - t * 0.14 : Math.max(0.015, 0.9 * (1.0 - (t - 0.72) / 0.28));
    const w = bladeWidth * tipTaper;
    const d = bladeDepth * tipTaper;
    const ring: Array<[number, number]> = [
      [w, 0],
      [0, d],
      [-w, 0],
      [0, -d],
      [w, 0],
    ];
    for (let k = 0; k < 5; k++) {
      bPos.push(ring[k][0], ring[k][1], z);
      bUv.push(k / 4, t);
    }
    if (i < segs) {
      const r0 = i * 5;
      const r1 = (i + 1) * 5;
      for (let k = 0; k < 4; k++) {
        bIdx.push(r0 + k, r1 + k, r0 + k + 1, r0 + k + 1, r1 + k, r1 + k + 1);
      }
    }
  }
  parts.push({ pos: bPos, uv: bUv, idx: bIdx });

  const gw = bladeWidth * 2.55;
  pushQuadBox(-gw, gw, -bladeDepth * 0.68, bladeDepth * 0.68, -0.14, 0.08, 0.1, 0.9, 0.05, 0.22);
  pushQuadBox(-bladeWidth * 0.28, bladeWidth * 0.28, -bladeDepth * 0.52, bladeDepth * 0.52, -0.68, -0.14, 0.2, 0.8, 0.0, 0.12);
  pushQuadBox(-bladeWidth * 0.48, bladeWidth * 0.48, -bladeDepth * 0.78, bladeDepth * 0.78, -0.84, -0.64, 0.25, 0.75, 0.0, 0.08);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let offset = 0;
  for (const p of parts) {
    positions.push(...p.pos);
    uvs.push(...p.uv);
    for (const id of p.idx) indices.push(id + offset);
    offset += p.pos.length / 3;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an angular sweeping plasma wedge/fan for Saber Slash (uv.x = sweep 0->1, uv.y = radial inner->outer 0->1).
 */
export function buildSaberSweepFanGeometry(
  innerRadius = 0.28,
  outerRadius = 1.85,
  arcAngle = Math.PI * 0.72,
  segs = 32
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const start = -arcAngle * 0.5;

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const ang = start + u * arcAngle;
    const rIn = innerRadius * (0.65 + 0.35 * u);
    const rOut = outerRadius * (0.72 + 0.28 * Math.pow(u, 0.55));
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const tiltY = Math.sin(u * Math.PI) * 0.06;

    positions.push(c * rIn, tiltY * 0.2, s * rIn);
    positions.push(c * rOut, tiltY, s * rOut);
    uvs.push(u, 0.0);
    uvs.push(u, 1.0);

    if (i < segs) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a single sweeping spiral ribbon trail arm for Pulsar Wave (uv.x = tail->head 0->1, uv.y = width 0->1).
 */
export function buildPulsarSpiralTrailGeometry(
  startRadius = 0.14,
  endRadius = 1.65,
  turns = 0.85,
  maxWidth = 0.36,
  phaseOffset = 0,
  segs = 44
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const ang = phaseOffset + u * Math.PI * 2 * turns;
    const r = startRadius + (endRadius - startRadius) * Math.pow(u, 0.82);
    const widthEnv = Math.sin(Math.pow(u, 0.72) * Math.PI) * maxWidth;
    const rIn = Math.max(0.02, r - widthEnv * 0.55);
    const rOut = r + widthEnv * 0.45;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const waveY = Math.sin(u * Math.PI * 2.0 + phaseOffset) * 0.06 * u;

    positions.push(c * rIn, waveY - widthEnv * 0.08, s * rIn);
    positions.push(c * rOut, waveY + widthEnv * 0.08, s * rOut);
    uvs.push(u, 0.0);
    uvs.push(u, 1.0);

    if (i < segs) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function appendBoltRibbon(
  pts: THREE.Vector3[],
  baseWidth: number,
  positions: number[],
  uvs: number[],
  indices: number[]
): void {
  const n = pts.length;
  if (n < 2) return;
  const up = new THREE.Vector3(0, 1, 0);
  const altUp = new THREE.Vector3(1, 0, 0);
  const tangent = new THREE.Vector3();
  const sideA = new THREE.Vector3();
  const sideB = new THREE.Vector3();

  for (let pass = 0; pass < 2; pass++) {
    const startIdx = positions.length / 3;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      if (i < n - 1) tangent.subVectors(pts[i + 1], pts[i]).normalize();
      else tangent.subVectors(pts[i], pts[i - 1]).normalize();
      const ref = Math.abs(tangent.dot(up)) > 0.92 ? altUp : up;
      sideA.crossVectors(tangent, ref).normalize();
      sideB.crossVectors(tangent, sideA).normalize();
      const dir = pass === 0 ? sideA : sideB;
      const w = baseWidth * (0.28 + 0.72 * Math.sin(u * Math.PI * 0.92 + 0.1));
      const p = pts[i];
      positions.push(p.x - dir.x * w, p.y - dir.y * w, p.z - dir.z * w);
      positions.push(p.x + dir.x * w, p.y + dir.y * w, p.z + dir.z * w);
      uvs.push(u, 0.0, u, 1.0);
      if (i < n - 1) {
        const a = startIdx + i * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
  }
}

/**
 * Builds a hemispherical cage of jagged branching lightning strike arcs for Thunder Dome (no solid sphere).
 */
export function buildThunderDomeArcsGeometry(
  radius = 1.45,
  arcCount = 12,
  seed = 17
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const hash = (x: number) => {
    const s = Math.sin(x * 127.1 + seed * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  for (let a = 0; a < arcCount; a++) {
    const basePhi = (a / arcCount) * Math.PI * 2 + (hash(a * 3.1) - 0.5) * 0.26;
    const steps = 11;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const theta = t * (Math.PI * 0.5);
      const jitterPhi = i === 0 || i === steps ? 0 : (hash(a * 19.7 + i * 7.3) - 0.5) * 0.34;
      const jitterR = i === 0 || i === steps ? 0 : (hash(a * 31.3 + i * 11.1) - 0.5) * 0.14;
      const r = radius + jitterR;
      const phi = basePhi + jitterPhi;
      pts.push(
        new THREE.Vector3(
          Math.sin(theta) * Math.cos(phi) * r,
          Math.max(0.02, Math.cos(theta) * r),
          Math.sin(theta) * Math.sin(phi) * r
        )
      );
    }
    appendBoltRibbon(pts, 0.042, positions, uvs, indices);

    if (a % 2 === 0) {
      const bStart = Math.floor(steps * 0.42);
      const bPts: THREE.Vector3[] = [pts[bStart].clone()];
      const branchDir = hash(a * 9.3) > 0.5 ? 1 : -1;
      for (let j = 1; j <= 4; j++) {
        const bt = j / 4;
        const theta = (0.42 + bt * 0.42) * Math.PI * 0.5;
        const phi = basePhi + branchDir * bt * 0.52 + (hash(a * 41.0 + j * 13.7) - 0.5) * 0.16;
        const r = radius + (hash(a * 53.0 + j * 5.9) - 0.5) * 0.1;
        bPts.push(
          new THREE.Vector3(
            Math.sin(theta) * Math.cos(phi) * r,
            Math.max(0.03, Math.cos(theta) * r),
            Math.sin(theta) * Math.sin(phi) * r
          )
        );
      }
      appendBoltRibbon(bPts, 0.026, positions, uvs, indices);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds jagged branching lightning bolts shooting outward in random 3D directions for Thunder Blast.
 */
export function buildThunderBlastBoltsGeometry(
  maxRadius = 2.0,
  boltCount = 14,
  seed = 43
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const hash = (x: number) => {
    const s = Math.sin(x * 127.1 + seed * 269.5) * 43758.5453;
    return s - Math.floor(s);
  };
  const up = new THREE.Vector3(0, 1, 0);
  const altUp = new THREE.Vector3(1, 0, 0);

  for (let b = 0; b < boltCount; b++) {
    const yBase = 1 - ((b + 0.5) / boltCount) * 2;
    const radXZ = Math.sqrt(Math.max(0, 1 - yBase * yBase));
    const golden = b * 2.3999632 + (hash(b * 5.1) - 0.5) * 0.55;
    const dir = new THREE.Vector3(
      Math.cos(golden) * radXZ,
      yBase + (hash(b * 7.7) - 0.5) * 0.25,
      Math.sin(golden) * radXZ
    ).normalize();
    const ref = Math.abs(dir.dot(up)) > 0.9 ? altUp : up;
    const tA = new THREE.Vector3().crossVectors(dir, ref).normalize();
    const tB = new THREE.Vector3().crossVectors(dir, tA).normalize();

    const len = maxRadius * (0.68 + hash(b * 13.3) * 0.36);
    const steps = 9;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const env = i === 0 ? 0 : Math.sin(t * Math.PI * 0.85 + 0.15);
      const jA = (hash(b * 29.1 + i * 7.1) - 0.5) * 0.38 * env;
      const jB = (hash(b * 37.7 + i * 11.3) - 0.5) * 0.38 * env;
      pts.push(
        dir
          .clone()
          .multiplyScalar(t * len)
          .addScaledVector(tA, jA)
          .addScaledVector(tB, jB)
      );
    }
    appendBoltRibbon(pts, 0.045, positions, uvs, indices);

    if (b % 2 === 0) {
      const forkIdx = 4;
      const origin = pts[forkIdx].clone();
      const forkDir = dir
        .clone()
        .addScaledVector(tA, (hash(b * 61.1) - 0.5) * 1.15)
        .addScaledVector(tB, (hash(b * 71.3) - 0.5) * 1.15)
        .normalize();
      const fPts: THREE.Vector3[] = [origin];
      for (let j = 1; j <= 4; j++) {
        const ft = j / 4;
        fPts.push(
          origin
            .clone()
            .addScaledVector(forkDir, ft * len * 0.45)
            .addScaledVector(tA, (hash(b * 83.0 + j * 9.1) - 0.5) * 0.14)
        );
      }
      appendBoltRibbon(fPts, 0.025, positions, uvs, indices);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a Panel Shield mesh that smoothly interpolates from completely flat (curvature = 0)
 * to a curved cylindrical arc (curvature = 1), with independent width and height side lengths.
 */
export function buildFlatOrCurvedShieldGeometry(
  width = 2.0,
  height = 1.65,
  curvature = 0.5,
  segsX = 24,
  segsY = 12
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const clampedCurve = Math.max(0, Math.min(1, curvature));
  const arcAngle = clampedCurve * Math.PI * 0.56;

  for (let iy = 0; iy <= segsY; iy++) {
    const v = iy / segsY;
    const y = (v - 0.5) * height;
    for (let ix = 0; ix <= segsX; ix++) {
      const u = ix / segsX;
      const sx = u - 0.5;
      let x = sx * width;
      let z = 0;
      if (arcAngle > 0.005) {
        const radius = width / arcAngle;
        const ang = sx * arcAngle;
        x = Math.sin(ang) * radius;
        z = (Math.cos(ang) - 1.0) * radius;
      }
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const row = segsX + 1;
  for (let iy = 0; iy < segsY; iy++) {
    for (let ix = 0; ix < segsX; ix++) {
      const a = iy * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a crisp crossed tapered speed-line streak along +Z for Whoosh (uv.x = tail->tip 0->1, uv.y = width 0->1).
 */
export function buildSpeedStreakGeometry(
  length = 2.4,
  halfWidth = 0.045,
  segs = 10
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let pass = 0; pass < 2; pass++) {
    const start = positions.length / 3;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const z = u * length;
      const w = halfWidth * Math.sin(Math.pow(u, 0.7) * Math.PI);
      if (pass === 0) {
        positions.push(-w, 0, z, w, 0, z);
      } else {
        positions.push(0, -w, z, 0, w, z);
      }
      uvs.push(u, 0, u, 1);
      if (i < segs) {
        const a = start + i * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sharp 3D faceted ice dart projectile pointing strictly along +Z (tip at +Z, beveled tail at -Z).
 */
export function buildIceDartGeometry(
  length = 1.05,
  width = 0.19,
  thickness = 0.14
): THREE.BufferGeometry {
  const zTail = -length * 0.34;
  const zWaist = length * 0.04;
  const zTip = length * 0.66;

  // Center + hexagon ring at waist + sharp rear point
  const ringPts: Array<[number, number, number]> = [
    [width, 0, zWaist],
    [width * 0.45, thickness, zWaist],
    [-width * 0.45, thickness, zWaist],
    [-width, 0, zWaist],
    [-width * 0.45, -thickness, zWaist],
    [width * 0.45, -thickness, zWaist],
  ];

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vIdx = 0;

  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    ua: [number, number],
    ub: [number, number],
    uc: [number, number]
  ) => {
    positions.push(...a, ...b, ...c);
    uvs.push(...ua, ...ub, ...uc);
    indices.push(vIdx, vIdx + 1, vIdx + 2);
    vIdx += 3;
  };

  const tip: [number, number, number] = [0, 0, zTip];
  const tail: [number, number, number] = [0, 0, zTail];

  for (let i = 0; i < 6; i++) {
    const p0 = ringPts[i];
    const p1 = ringPts[(i + 1) % 6];
    const u0 = i / 6;
    const u1 = (i + 1) / 6;
    // Front pyramid toward +Z tip
    pushTri(p0, p1, tip, [u0, 0.38], [u1, 0.38], [(u0 + u1) * 0.5, 1.0]);
    // Rear facet toward -Z tail
    pushTri(p1, p0, tail, [u1, 0.38], [u0, 0.38], [(u0 + u1) * 0.5, 0.0]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a serrated jagged electric flame-bolt plume shell tapering upward for Lighting Bolt (no ground ring).
 */
export function buildLightingBoltPlumeGeometry(
  height = 2.4,
  baseRadius = 0.56,
  seed = 13,
  radialSegs = 28,
  heightSegs = 14
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= heightSegs; i++) {
    const v = i / heightSegs;
    const profile = Math.pow(1.0 - v, 1.18);
    const jagOffset = Math.sin(v * Math.PI * 3.5 + seed) * 0.14 * Math.sin(v * Math.PI);
    const zOffset = Math.cos(v * Math.PI * 2.8 + seed * 1.4) * 0.11 * Math.sin(v * Math.PI);

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const ang = u * Math.PI * 2;
      const fin = Math.pow(Math.abs(Math.sin(ang * 3.0 + seed * 0.4 + v * 1.8)), 1.45);
      const r = Math.max(0.015, baseRadius * profile * (0.58 + 0.65 * fin));
      const y = v * height * (0.85 + fin * 0.22);
      positions.push(
        jagOffset + Math.cos(ang) * r,
        y,
        zOffset + Math.sin(ang) * r
      );
      uvs.push(u, v);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < heightSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds crossed vertical lightning planes with slight jagged kink for Lighting Bolt fragmented bolt & splinters.
 */
export function buildLightingBoltShaftGeometry(
  height = 2.5,
  halfWidth = 0.28,
  seed = 29,
  segs = 16
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let pass = 0; pass < 2; pass++) {
    const start = positions.length / 3;
    const rot = pass === 0 ? 0 : Math.PI * 0.5;
    const cx = Math.cos(rot);
    const sx = Math.sin(rot);
    for (let i = 0; i <= segs; i++) {
      const v = i / segs;
      const y = v * height;
      const kink = Math.sin(v * 14.0 + seed) * 0.08 * Math.sin(v * Math.PI);
      const w = halfWidth * (1.0 - v * 0.45);
      positions.push(kink - cx * w, y, -sx * w);
      positions.push(kink + cx * w, y, sx * w);
      uvs.push(0, v, 1, v);
      if (i < segs) {
        const a = start + i * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an S-curved tapered vertical cyclone funnel column for Tornado Pole and Frozen Tornado.
 */
export function buildTornadoPoleCoreGeometry(
  height = 1.0,
  baseRadius = 0.34,
  topRadius = 0.44,
  radialSegs = 28,
  heightSegs = 22
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= heightSegs; i++) {
    const v = i / heightSegs;
    const y = v * height;
    const pinch = 1.0 - Math.sin(v * Math.PI) * 0.24;
    const flareEnds = Math.pow(Math.max(0, v - 0.78) / 0.22, 1.5) * 0.28 + Math.pow(Math.max(0, 0.14 - v) / 0.14, 1.5) * 0.22;
    const rBase = (baseRadius + (topRadius - baseRadius) * v) * pinch + flareEnds;
    // S-curve bend in X/Z
    const sBend = Math.sin(v * Math.PI * 2.0) * 0.13;
    const cBend = Math.cos(v * Math.PI * 1.65) * 0.09;

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const ang = u * Math.PI * 2 + v * 2.2;
      const rib = 1.0 + Math.sin(ang * 4.0) * 0.08;
      const r = rBase * rib;
      positions.push(sBend + Math.cos(ang) * r, y, cBend + Math.sin(ang) * r);
      uvs.push(u, v);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < heightSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a slightly cupped annular energy halo disc for the top & base rings of Tornado Pole and Frozen Tornado.
 */
export function buildTornadoPoleHaloDiscGeometry(
  innerR = 0.22,
  outerR = 0.96,
  cupLift = 0.09,
  radialSegs = 40
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= radialSegs; i++) {
    const u = i / radialSegs;
    const ang = u * Math.PI * 2;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    positions.push(c * innerR, 0, s * innerR);
    positions.push(c * outerR, cupLift, s * outerR);
    uvs.push(u, 0);
    uvs.push(u, 1);
    if (i < radialSegs) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a jagged ring of 3D sharp triangular spikes angling radially & upward around an open core for Shift Spikes.
 */
export function buildShiftSpikesCrownGeometry(
  innerRadius = 0.52,
  outerRadius = 1.05,
  height = 1.15,
  spikeCount = 12,
  seed = 7
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vIdx = 0;

  const hash = (x: number) => {
    const s = Math.sin(x * 127.1 + seed * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    ua: [number, number],
    ub: [number, number],
    uc: [number, number]
  ) => {
    positions.push(...a, ...b, ...c);
    uvs.push(...ua, ...ub, ...uc);
    indices.push(vIdx, vIdx + 1, vIdx + 2);
    vIdx += 3;
  };

  for (let i = 0; i < spikeCount; i++) {
    const ang = (i / spikeCount) * Math.PI * 2 + (hash(i * 3.1) - 0.5) * 0.14;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const tx = -s;
    const tz = c;

    const hMul = 0.62 + hash(i * 7.3) * 0.68;
    const rBase = innerRadius + hash(i * 11.7) * 0.18;
    const wHalf = 0.11 + hash(i * 13.9) * 0.08;
    const outReach = outerRadius * (0.82 + hash(i * 17.1) * 0.34);

    const bL: [number, number, number] = [c * rBase - tx * wHalf, 0.0, s * rBase - tz * wHalf];
    const bR: [number, number, number] = [c * rBase + tx * wHalf, 0.0, s * rBase + tz * wHalf];
    const bBack: [number, number, number] = [c * (rBase + 0.24), 0.0, s * (rBase + 0.24)];
    const bIn: [number, number, number] = [c * (rBase - 0.12), 0.04, s * (rBase - 0.12)];
    const tip: [number, number, number] = [c * outReach, height * hMul, s * outReach];

    // 4-sided jagged pyramid faces; uv.y runs 0 (base) -> 1 (razor tip)
    pushTri(bL, bR, tip, [0.0, 0.0], [1.0, 0.0], [0.5, 1.0]);
    pushTri(bR, bBack, tip, [0.0, 0.0], [1.0, 0.0], [0.5, 1.0]);
    pushTri(bBack, bL, tip, [0.0, 0.0], [1.0, 0.0], [0.5, 1.0]);
    pushTri(bIn, bL, tip, [0.2, 0.0], [0.8, 0.0], [0.5, 1.0]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}




