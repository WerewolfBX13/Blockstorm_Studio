import { ParticleProjectState } from '../types/particle';
import { VfxProjectState } from '../types/vfx';
import { ColliderBox, getCollidersForState } from './particleKinematics';

export interface RaycastHit {
  hit: boolean;
  distance: number;
  point: [number, number, number];
  normal: [number, number, number];
  kind: 'block' | 'entity' | 'none';
  box?: ColliderBox;
  exitDistance?: number;
}

export interface VfxRaySegment {
  start: [number, number, number];
  end: [number, number, number];
  dir: [number, number, number];
  length: number;
  bounceDepth: number;
}

export interface VfxOccluderVolume {
  center: [number, number, number];
  halfSize: [number, number, number];
  hitDist: number;
}

export interface VfxRaycastResult {
  primaryHit: RaycastHit;
  segments: VfxRaySegment[];
  impacts: RaycastHit[];
  occluder: VfxOccluderVolume | null;
}

export function computeAimDirection(
  yawDeg: number,
  pitchDeg: number
): [number, number, number] {
  const yaw = (yawDeg * Math.PI) / 180;
  const pitch = (pitchDeg * Math.PI) / 180;
  const cosP = Math.cos(pitch);
  const dx = Math.sin(yaw) * cosP;
  const dy = Math.sin(pitch);
  const dz = Math.cos(yaw) * cosP;
  const len = Math.hypot(dx, dy, dz) || 1;
  return [dx / len, dy / len, dz / len];
}

export function intersectRayAabbFull(
  origin: [number, number, number],
  dir: [number, number, number],
  box: ColliderBox,
  maxDist: number
): { tEnter: number; tExit: number; normal: [number, number, number] } | null {
  let tMin = 0.001;
  let tMax = maxDist;
  let hitNormal: [number, number, number] = [0, 1, 0];

  const mins = [box.minX, box.minY, box.minZ];
  const maxs = [box.maxX, box.maxY, box.maxZ];

  for (let axis = 0; axis < 3; axis++) {
    const o = origin[axis];
    const d = dir[axis];
    if (Math.abs(d) < 1e-7) {
      if (o < mins[axis] || o > maxs[axis]) return null;
    } else {
      const invD = 1 / d;
      let t1 = (mins[axis] - o) * invD;
      let t2 = (maxs[axis] - o) * invD;
      let nSign = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        nSign = 1;
      }
      if (t1 > tMin) {
        tMin = t1;
        hitNormal = [0, 0, 0];
        hitNormal[axis] = nSign;
      }
      if (t2 < tMax) {
        tMax = t2;
      }
      if (tMin > tMax) return null;
    }
  }

  return { tEnter: tMin, tExit: tMax, normal: hitNormal };
}

export function intersectRayAabb(
  origin: [number, number, number],
  dir: [number, number, number],
  box: ColliderBox,
  maxDist: number
): { t: number; normal: [number, number, number] } | null {
  const full = intersectRayAabbFull(origin, dir, box, maxDist);
  if (!full) return null;
  return { t: full.tEnter, normal: full.normal };
}

function getActiveCandidates(
  vfxState: VfxProjectState,
  envState: ParticleProjectState
): ColliderBox[] {
  if (vfxState.collision.collideWith === 'none') return [];
  const { blocks, entities } = getCollidersForState(envState);
  const candidates: ColliderBox[] = [];
  if (
    vfxState.collision.collideWith === 'both' ||
    vfxState.collision.collideWith === 'blocks'
  ) {
    // Skip infinite ground plane when casting horizontal/general beam occlusion unless angled down
    candidates.push(...blocks);
  }
  if (
    vfxState.collision.collideWith === 'both' ||
    vfxState.collision.collideWith === 'entities'
  ) {
    candidates.push(...entities);
  }
  return candidates;
}

export function raycastVfxBeam(
  origin: [number, number, number],
  dir: [number, number, number],
  maxLength: number,
  vfxState: VfxProjectState,
  envState: ParticleProjectState
): RaycastHit {
  const mode = vfxState.collision.stopOnCollision ? vfxState.collision.hitBehavior : 'pass';
  if (mode === 'pass' || vfxState.collision.collideWith === 'none') {
    return {
      hit: false,
      distance: maxLength,
      point: [
        origin[0] + dir[0] * maxLength,
        origin[1] + dir[1] * maxLength,
        origin[2] + dir[2] * maxLength,
      ],
      normal: [-dir[0], -dir[1], -dir[2]],
      kind: 'none',
    };
  }

  const candidates = getActiveCandidates(vfxState, envState);

  let bestT = maxLength;
  let bestExit = maxLength;
  let bestNormal: [number, number, number] = [-dir[0], -dir[1], -dir[2]];
  let bestKind: 'block' | 'entity' | 'none' = 'none';
  let bestBox: ColliderBox | undefined;

  for (const box of candidates) {
    const res = intersectRayAabbFull(origin, dir, box, bestT);
    if (res && res.tEnter < bestT) {
      bestT = res.tEnter;
      bestExit = res.tExit;
      bestNormal = res.normal;
      bestKind = box.kind;
      bestBox = box;
    }
  }

  return {
    hit: bestKind !== 'none',
    distance: bestT,
    exitDistance: bestExit,
    point: [
      origin[0] + dir[0] * bestT,
      origin[1] + dir[1] * bestT,
      origin[2] + dir[2] * bestT,
    ],
    normal: bestNormal,
    kind: bestKind,
    box: bestBox,
  };
}

/**
 * Multi-mode hitbox solver supporting Stop, Hollow Behind, Skip Through, Bounce Back, and Pass Through.
 */
export function raycastVfxSegments(
  origin: [number, number, number],
  dir: [number, number, number],
  maxLength: number,
  vfxState: VfxProjectState,
  envState: ParticleProjectState
): VfxRaycastResult {
  const behavior = vfxState.collision.stopOnCollision ? vfxState.collision.hitBehavior : 'pass';

  if (behavior === 'pass' || vfxState.collision.collideWith === 'none') {
    const end: [number, number, number] = [
      origin[0] + dir[0] * maxLength,
      origin[1] + dir[1] * maxLength,
      origin[2] + dir[2] * maxLength,
    ];
    return {
      primaryHit: {
        hit: false,
        distance: maxLength,
        point: end,
        normal: [-dir[0], -dir[1], -dir[2]],
        kind: 'none',
      },
      segments: [{ start: origin, end, dir, length: maxLength, bounceDepth: 0 }],
      impacts: [],
      occluder: null,
    };
  }

  const candidates = getActiveCandidates(vfxState, envState);
  const findNearest = (
    o: [number, number, number],
    d: [number, number, number],
    limit: number
  ): RaycastHit => {
    let bestT = limit;
    let bestExit = limit;
    let bestNormal: [number, number, number] = [-d[0], -d[1], -d[2]];
    let bestKind: 'block' | 'entity' | 'none' = 'none';
    let bestBox: ColliderBox | undefined;
    for (const box of candidates) {
      // For full AABB intersection test with full limit so exitDistance is accurate
      const res = intersectRayAabbFull(o, d, box, limit);
      if (res && res.tEnter < bestT) {
        bestT = res.tEnter;
        bestExit = res.tExit;
        bestNormal = res.normal;
        bestKind = box.kind;
        bestBox = box;
      }
    }
    return {
      hit: bestKind !== 'none',
      distance: bestT,
      exitDistance: bestExit,
      point: [o[0] + d[0] * bestT, o[1] + d[1] * bestT, o[2] + d[2] * bestT],
      normal: bestNormal,
      kind: bestKind,
      box: bestBox,
    };
  };

  if (behavior === 'stop') {
    const hit = findNearest(origin, dir, maxLength);
    const len = Math.max(0.15, hit.distance);
    const end: [number, number, number] = [
      origin[0] + dir[0] * len,
      origin[1] + dir[1] * len,
      origin[2] + dir[2] * len,
    ];
    return {
      primaryHit: hit,
      segments: [{ start: origin, end, dir, length: len, bounceDepth: 0 }],
      impacts: hit.hit ? [hit] : [],
      occluder: null,
    };
  }

  if (behavior === 'hollow') {
    const hit = findNearest(origin, dir, maxLength);
    const end: [number, number, number] = [
      origin[0] + dir[0] * maxLength,
      origin[1] + dir[1] * maxLength,
      origin[2] + dir[2] * maxLength,
    ];
    let occluder: VfxOccluderVolume | null = null;
    if (hit.hit && hit.box) {
      occluder = {
        center: [
          (hit.box.minX + hit.box.maxX) * 0.5,
          (hit.box.minY + hit.box.maxY) * 0.5,
          (hit.box.minZ + hit.box.maxZ) * 0.5,
        ],
        halfSize: [
          Math.max(0.2, (hit.box.maxX - hit.box.minX) * 0.5),
          Math.max(0.2, (hit.box.maxY - hit.box.minY) * 0.5),
          Math.max(0.2, (hit.box.maxZ - hit.box.minZ) * 0.5),
        ],
        hitDist: hit.distance,
      };
    }
    return {
      primaryHit: hit,
      segments: [{ start: origin, end, dir, length: maxLength, bounceDepth: 0 }],
      impacts: hit.hit ? [hit] : [],
      occluder,
    };
  }

  if (behavior === 'skip') {
    const hit = findNearest(origin, dir, maxLength);
    if (!hit.hit || !hit.box) {
      const end: [number, number, number] = [
        origin[0] + dir[0] * maxLength,
        origin[1] + dir[1] * maxLength,
        origin[2] + dir[2] * maxLength,
      ];
      return {
        primaryHit: hit,
        segments: [{ start: origin, end, dir, length: maxLength, bounceDepth: 0 }],
        impacts: [],
        occluder: null,
      };
    }

    const segments: VfxRaySegment[] = [];
    const preLen = Math.max(0.1, hit.distance);
    segments.push({
      start: origin,
      end: [origin[0] + dir[0] * preLen, origin[1] + dir[1] * preLen, origin[2] + dir[2] * preLen],
      dir,
      length: preLen,
      bounceDepth: 0,
    });

    // Compute exact exit distance from box along dir
    const fullBoxTest = intersectRayAabbFull(origin, dir, hit.box, maxLength + 10);
    const exitT = fullBoxTest ? Math.min(maxLength, fullBoxTest.tExit + 0.04) : preLen + 0.8;
    const postLen = maxLength - exitT;
    if (postLen > 0.15) {
      const postStart: [number, number, number] = [
        origin[0] + dir[0] * exitT,
        origin[1] + dir[1] * exitT,
        origin[2] + dir[2] * exitT,
      ];
      segments.push({
        start: postStart,
        end: [
          postStart[0] + dir[0] * postLen,
          postStart[1] + dir[1] * postLen,
          postStart[2] + dir[2] * postLen,
        ],
        dir,
        length: postLen,
        bounceDepth: 0,
      });
    }

    return {
      primaryHit: hit,
      segments,
      impacts: [hit],
      occluder: {
        center: [
          (hit.box.minX + hit.box.maxX) * 0.5,
          (hit.box.minY + hit.box.maxY) * 0.5,
          (hit.box.minZ + hit.box.maxZ) * 0.5,
        ],
        halfSize: [
          Math.max(0.2, (hit.box.maxX - hit.box.minX) * 0.5),
          Math.max(0.2, (hit.box.maxY - hit.box.minY) * 0.5),
          Math.max(0.2, (hit.box.maxZ - hit.box.minZ) * 0.5),
        ],
        hitDist: hit.distance,
      },
    };
  }

  // Bounce Back (up to 3 total segments = 2 reflections)
  const segments: VfxRaySegment[] = [];
  const impacts: RaycastHit[] = [];
  let remaining = maxLength;
  let curOrigin: [number, number, number] = [...origin];
  let curDir: [number, number, number] = [...dir];
  let primaryHit: RaycastHit | null = null;

  for (let depth = 0; depth < 3 && remaining > 0.15; depth++) {
    const hit = findNearest(curOrigin, curDir, remaining);
    if (depth === 0) primaryHit = hit;
    const segLen = Math.max(0.12, hit.distance);
    const end: [number, number, number] = [
      curOrigin[0] + curDir[0] * segLen,
      curOrigin[1] + curDir[1] * segLen,
      curOrigin[2] + curDir[2] * segLen,
    ];
    segments.push({
      start: curOrigin,
      end,
      dir: curDir,
      length: segLen,
      bounceDepth: depth,
    });

    if (!hit.hit) break;
    impacts.push(hit);
    remaining -= segLen;
    if (remaining <= 0.15) break;

    const dot = curDir[0] * hit.normal[0] + curDir[1] * hit.normal[1] + curDir[2] * hit.normal[2];
    const rx = curDir[0] - 2 * dot * hit.normal[0];
    const ry = curDir[1] - 2 * dot * hit.normal[1];
    const rz = curDir[2] - 2 * dot * hit.normal[2];
    const rLen = Math.hypot(rx, ry, rz) || 1;
    curDir = [rx / rLen, ry / rLen, rz / rLen];
    curOrigin = [
      hit.point[0] + hit.normal[0] * 0.03,
      hit.point[1] + hit.normal[1] * 0.03,
      hit.point[2] + hit.normal[2] * 0.03,
    ];
  }

  return {
    primaryHit: primaryHit || {
      hit: false,
      distance: maxLength,
      point: [
        origin[0] + dir[0] * maxLength,
        origin[1] + dir[1] * maxLength,
        origin[2] + dir[2] * maxLength,
      ],
      normal: [-dir[0], -dir[1], -dir[2]],
      kind: 'none',
    },
    segments,
    impacts,
    occluder: null,
  };
}

export function getGroundSnapY(
  x: number,
  y: number,
  z: number,
  envState: ParticleProjectState
): number {
  const { blocks } = getCollidersForState(envState);
  let surfaceY = 0;
  for (const b of blocks) {
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
      if (b.maxY <= y + 0.3 && b.maxY > surfaceY) {
        surfaceY = b.maxY;
      }
    }
  }
  return surfaceY;
}
