import * as THREE from 'three';

export const GLSL_VFX_UTILS = `
  uniform float uTime;
  uniform float uProgress;
  uniform float uOnceFade;
  uniform float uPixelMode; // 0 = pixelated, 1 = dithered, 2 = smooth
  uniform float uPixelRes;
  uniform float uColorSteps;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform vec3 uAccentColor;
  uniform float uFresnelPower;
  uniform float uScrollSpeed;
  uniform float uAlphaCutout;
  uniform float uDistortion;
  uniform float uEmissiveBoost;
  uniform float uSwirl;
  uniform float uTurbulence;
  uniform float uThickness;
  uniform float uImpactPulse;
  uniform float uArchetype;
  uniform float uSubRole; // 0 = primary, 1 = ring/secondary, 2 = black hole void core, 3 = cosmic yellow ring
  uniform float uHitMode; // 0 = normal, 1 = hollow shadow behind occluder
  uniform float uBillow;
  uniform float uDissolveEdge;
  uniform float uNoGlow;
  uniform float uGlowRange;
  uniform vec3 uBeamOrigin;
  uniform vec3 uBeamDir;
  uniform vec3 uOccluderPos;
  uniform vec3 uOccluderHalf;
  uniform float uHitDist;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);
    float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
    float nx00 = mix(n000, n100, u.x);
    float nx10 = mix(n010, n110, u.x);
    float nx01 = mix(n001, n101, u.x);
    float nx11 = mix(n011, n111, u.x);
    float nxy0 = mix(nx00, nx10, u.y);
    float nxy1 = mix(nx01, nx11, u.y);
    return mix(nxy0, nxy1, u.z);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise2(p);
      p = p * 2.03 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v;
  }

  float fbm3(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * noise3(p);
      p = p * 2.07 + vec3(13.7, 29.3, 19.1);
      a *= 0.5;
    }
    return v;
  }

  vec2 snapUv(vec2 uv, vec2 scale) {
    if (uPixelMode > 1.5) return uv;
    vec2 grid = max(vec2(4.0), uPixelRes * scale);
    return (floor(uv * grid) + 0.5) / grid;
  }

  float posterize(float v) {
    if (uPixelMode > 1.5) return clamp(v, 0.0, 1.0);
    float steps = max(2.0, uColorSteps);
    return floor(clamp(v, 0.0, 1.0) * steps + 0.5) / steps;
  }

  float bayer4x4(vec2 fragCoord) {
    vec2 p = mod(floor(fragCoord), 4.0);
    float idx = p.x + p.y * 4.0;
    return fract(sin(idx * 12.9898 + 1.23) * 43758.5453);
  }

  float hexEdgeDistance(vec2 p) {
    p = abs(p);
    float c = dot(p, normalize(vec2(1.0, 1.7320508)));
    return max(c, p.x);
  }

  vec4 hexGrid(vec2 uv) {
    vec2 r = vec2(1.0, 1.7320508);
    vec2 h = r * 0.5;
    vec2 a = mod(uv, r) - h;
    vec2 b = mod(uv - h, r) - h;
    vec2 gv = dot(a, a) < dot(b, b) ? a : b;
    float edge = 0.5 - hexEdgeDistance(gv);
    vec2 id = uv - gv;
    return vec4(edge, id.x, id.y, length(gv));
  }

  // Returns true when worldPos lies inside the shadow cone cast by [uOccluderPos - uOccluderHalf, uOccluderPos + uOccluderHalf] from uBeamOrigin
  bool isOccludedByObstacle(vec3 fragWorld) {
    if (uHitMode < 0.5) return false;
    vec3 ray = fragWorld - uBeamOrigin;
    float fragDist = length(ray);
    if (fragDist <= max(0.05, uHitDist) + 0.02) return false;
    vec3 dir = ray / max(0.0001, fragDist);
    vec3 bMin = uOccluderPos - uOccluderHalf;
    vec3 bMax = uOccluderPos + uOccluderHalf;

    vec3 safeDir = vec3(
      abs(dir.x) < 1e-5 ? 1e-5 : dir.x,
      abs(dir.y) < 1e-5 ? 1e-5 : dir.y,
      abs(dir.z) < 1e-5 ? 1e-5 : dir.z
    );
    vec3 t1 = (bMin - uBeamOrigin) / safeDir;
    vec3 t2 = (bMax - uBeamOrigin) / safeDir;
    vec3 tMinV = min(t1, t2);
    vec3 tMaxV = max(t1, t2);
    float tEnter = max(max(tMinV.x, tMinV.y), tMinV.z);
    float tExit = min(min(tMaxV.x, tMaxV.y), tMaxV.z);
    return (tExit >= max(0.02, tEnter)) && (tEnter < fragDist - 0.03);
  }
`;

export const VFX_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;

  uniform float uTime;
  uniform float uDistortion;
  uniform float uTurbulence;
  uniform float uScrollSpeed;
  uniform float uArchetype;
  uniform float uProgress;
  uniform float uBillow;

  float vHash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float vNoise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);
    float n000 = vHash31(i + vec3(0.0, 0.0, 0.0));
    float n100 = vHash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = vHash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = vHash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = vHash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = vHash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = vHash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = vHash31(i + vec3(1.0, 1.0, 1.0));
    float nx00 = mix(n000, n100, u.x);
    float nx10 = mix(n010, n110, u.x);
    float nx01 = mix(n001, n101, u.x);
    float nx11 = mix(n011, n111, u.x);
    float nxy0 = mix(nx00, nx10, u.y);
    float nxy1 = mix(nx01, nx11, u.y);
    return mix(nxy0, nxy1, u.z);
  }

  float vFbm3(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * vNoise3(p);
      p = p * 2.07 + vec3(13.7, 29.3, 19.1);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vUv = uv;
    vec3 pos = position;

    bool isOrganicBillow =
      uArchetype == 2.0 || uArchetype == 3.0 || uArchetype == 4.0 ||
      uArchetype == 15.0 || uArchetype == 16.0 || uArchetype == 23.0 ||
      uArchetype == 24.0 || uArchetype == 25.0 || uArchetype == 28.0 ||
      uArchetype == 37.0 || uArchetype == 38.0 || uArchetype == 39.0 ||
      uArchetype == 40.0 || uArchetype == 41.0;

    // 3D FBM billow displacement to break rigid primitive silhouettes
    if (isOrganicBillow && uBillow > 0.01) {
      float tRate = uTime * (0.9 + abs(uScrollSpeed) * 0.35);
      float billowNoise = vFbm3(pos * 2.3 + vec3(0.0, -tRate, tRate * 0.4)) - 0.48;
      pos += normal * billowNoise * uBillow * (0.38 + 0.14 * uTurbulence);
    }

    // Archetype-specific organic motion
    if (uArchetype == 2.0 || uArchetype == 3.0 || uArchetype == 4.0 || uArchetype == 24.0 || uArchetype == 25.0) {
      float amp = uArchetype == 24.0 || uArchetype == 25.0 ? 0.14 : 0.08;
      float wave = sin(pos.y * 5.0 - uTime * (2.5 + abs(uScrollSpeed)))
                 * cos(pos.x * 5.0 + uTime * 2.0)
                 * sin(pos.z * 5.0 - uTime * 1.7);
      pos += normal * wave * (amp * uDistortion + 0.05 * uTurbulence);
    } else if (uArchetype == 17.0 || uArchetype == 18.0 || uArchetype == 27.0) {
      // Tornado / Vortex Spiral / Spiral Tornado sway
      float hNorm = clamp((pos.y + 0.5), 0.0, 1.0);
      pos.x += sin(uTime * 3.5 + pos.y * 2.8) * 0.14 * hNorm * (0.5 + uTurbulence);
      pos.z += cos(uTime * 3.1 + pos.y * 2.6) * 0.14 * hNorm * (0.5 + uTurbulence);
      if (uBillow > 0.01) {
        float funnelNoise = vFbm3(pos * 2.6 + vec3(0.0, -uTime * 1.6, 0.0)) - 0.5;
        pos += normal * funnelNoise * uBillow * 0.18;
      }
    } else if (uArchetype == 16.0 || uArchetype == 23.0) {
      // Blast / Nuke dome pulse
      float expand = uArchetype == 23.0 ? (0.78 + 0.35 * uProgress) : (0.55 + 0.65 * uProgress);
      pos *= expand;
    } else if (uArchetype == 37.0) {
      // Firebreath flutter
      float flutter = sin(pos.z * 7.0 - uTime * 12.0) * (0.04 + 0.08 * uTurbulence) * clamp(pos.z, 0.0, 1.0);
      pos.x += flutter;
      pos.y += cos(pos.z * 6.0 - uTime * 10.0) * (0.04 + 0.06 * uTurbulence) * clamp(pos.z, 0.0, 1.0);
    }

    vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPosition.xyz;
    vLocalPos = pos;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const VFX_FRAGMENT_SHADER = `
  ${GLSL_VFX_UTILS}

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;

  vec3 computeRamp(float t) {
    float q = posterize(t);
    vec3 low = mix(uSecondaryColor, uPrimaryColor, clamp(q * 1.6, 0.0, 1.0));
    return mix(low, uAccentColor, smoothstep(0.55, 1.0, q));
  }

  void main() {
    if (isOccludedByObstacle(vWorldPos)) {
      discard;
    }

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    vec3 nrm = normalize(gl_FrontFacing ? vNormal : -vNormal);
    float fresnel = pow(clamp(1.0 - dot(viewDir, nrm), 0.0001, 1.0), max(0.2, uFresnelPower));

    float dirSign = uScrollSpeed >= 0.0 ? 1.0 : -1.0;

    vec3 finalCol = uPrimaryColor;
    float alpha = 0.0;

    // ------------------------------------------------------------------
    // 0: HEXAGON SHIELD (3D TRIPLANAR PERFECT HEXAGON HONEYCOMB ON SPHERE)
    // ------------------------------------------------------------------
    if (uArchetype == 0.0) {
      vec3 pDir = normalize(vLocalPos + vec3(0.0001));
      vec3 ap = abs(pDir);
      vec2 triUv;
      if (ap.x >= ap.y && ap.x >= ap.z) {
        triUv = pDir.zy / max(0.35, ap.x * 0.85 + 0.25);
      } else if (ap.y >= ap.x && ap.y >= ap.z) {
        triUv = pDir.xz / max(0.35, ap.y * 0.85 + 0.25);
      } else {
        triUv = pDir.xy / max(0.35, ap.z * 0.85 + 0.25);
      }
      vec2 qUv = snapUv(triUv * 0.5 + 0.5, vec2(1.0, 1.0));
      vec4 hg = hexGrid((qUv - 0.5) * 9.5);
      float hexLine = 1.0 - smoothstep(0.014, 0.058 + 0.045 * uThickness, hg.x);
      float cellPulse = 0.35 + 0.65 * sin(hg.y * 2.2 + hg.z * 3.1 - uTime * 3.4 * dirSign);
      float scan = smoothstep(0.76, 1.0, sin((pDir.y * 2.0 - uTime * 0.7 * dirSign) * 7.0));
      float ripple = smoothstep(0.84, 1.0, sin(length(pDir.xy) * 14.0 - uTime * 7.0)) * uImpactPulse;

      float energy = clamp(hexLine * (0.62 + 0.38 * cellPulse) + fresnel * 0.45 + scan * 0.16 + ripple * 0.6, 0.0, 1.0);
      finalCol = computeRamp(energy);
      alpha = clamp(0.05 + hexLine * 0.88 + fresnel * 0.32 + ripple * 0.42, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 20: PANEL SHIELD (CURVED PLANAR HEXAGON COMB PANEL)
    // ------------------------------------------------------------------
    else if (uArchetype == 20.0) {
      vec2 aspect = vec2(1.4, 1.0);
      vec2 qUv = snapUv(vUv, aspect);
      vec4 hg = hexGrid(qUv * vec2(8.0 * aspect.x, 8.0 * aspect.y));
      float hexLine = 1.0 - smoothstep(0.02, 0.09 + 0.06 * uThickness, hg.x);
      float cellPulse = 0.5 + 0.5 * sin(hg.y * 2.1 + hg.z * 3.4 - uTime * 3.5 * dirSign);
      float scan = smoothstep(0.7, 1.0, sin((qUv.y - uTime * 0.45 * dirSign) * 14.0));
      float ripple = smoothstep(0.85, 1.0, sin(length(qUv - vec2(0.5)) * 18.0 - uTime * 7.0)) * uImpactPulse;

      vec2 c = abs(qUv - 0.5) * 2.0;
      float boxDist = max(c.x, c.y);
      float edgeMask = smoothstep(1.0, 0.78, boxDist);
      float borderGlow = smoothstep(0.82, 0.96, boxDist) * step(boxDist, 0.99);
      hexLine = max(hexLine, borderGlow * 1.2);

      float energy = clamp(hexLine * (0.55 + 0.45 * cellPulse) + fresnel * 0.75 + scan * 0.25 + ripple * 0.7, 0.0, 1.0);
      finalCol = computeRamp(energy);
      alpha = clamp((0.12 + hexLine * 0.78 + fresnel * 0.65 + ripple * 0.5) * edgeMask, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 2: WATER SPHERE & 28: WATER SPLASH
    // ------------------------------------------------------------------
    else if (uArchetype == 2.0 || uArchetype == 28.0) {
      vec2 qUv = snapUv(vUv, vec2(2.0, 1.0));
      vec2 flow1 = vec2(qUv.x * 6.0 + uTime * 0.45 * dirSign + uSwirl * 0.05 * qUv.y, qUv.y * 4.0 - uTime * 0.35);
      vec2 flow2 = vec2(qUv.x * 8.0 - uTime * 0.3 * dirSign, qUv.y * 6.0 + uTime * 0.4);
      float n1 = fbm(flow1);
      float n2 = fbm(flow2);
      float caustic = pow(1.0 - abs(n1 - n2) * 2.1, 2.1);
      float foam = smoothstep(0.52, 0.92, caustic + fresnel * 0.55);
      float energy = clamp(0.28 + caustic * 0.55 + fresnel * 0.65, 0.0, 1.0);
      finalCol = mix(computeRamp(energy), uAccentColor, posterize(foam) * 0.78);
      alpha = clamp(0.45 + fresnel * 0.55 + foam * 0.35, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 3: FIRE SPHERE & 38/39: FLAMES GROUND / GEYSER
    // ------------------------------------------------------------------
    else if (uArchetype == 3.0 || uArchetype == 38.0 || uArchetype == 39.0) {
      vec2 qUv = snapUv(vUv, vec2(2.0, 1.4));
      vec2 flameUv = vec2(qUv.x * 7.0 + sin(qUv.y * 6.0 + uTime * 3.4) * 0.38 * uDistortion, qUv.y * 5.0 - uTime * 1.8 * dirSign);
      float n = fbm(flameUv);
      float tongues = smoothstep(0.20, 0.85, n + (1.0 - qUv.y) * 0.28 + fresnel * 0.42);
      float dissolve = step(uDissolveEdge * 0.55, n);
      float energy = clamp(tongues * 0.88 + fresnel * 0.4, 0.0, 1.0);
      finalCol = computeRamp(energy);
      alpha = clamp(smoothstep(0.14, 0.68, tongues) + fresnel * 0.32, 0.0, 1.0) * dissolve;
    }

    // ------------------------------------------------------------------
    // 4: WIND SPHERE
    // ------------------------------------------------------------------
    else if (uArchetype == 4.0) {
      vec2 qUv = snapUv(vUv, vec2(2.0, 1.0));
      float streakCoord = qUv.x * 5.0 + qUv.y * (1.2 + uSwirl * 0.35) - uTime * 1.8 * dirSign;
      float band = fbm(vec2(streakCoord, qUv.y * 6.0));
      float ribbon = smoothstep(0.45, 0.85, band + sin(streakCoord * 6.283) * 0.22);
      float energy = clamp(ribbon * 0.8 + fresnel * 0.6, 0.0, 1.0);
      finalCol = computeRamp(energy);
      alpha = clamp(ribbon * 0.72 + fresnel * 0.42, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 5: EARTHCRACK (GROUND FISSURE)
    // ------------------------------------------------------------------
    else if (uArchetype == 5.0) {
      vec2 qUv = snapUv(vUv, vec2(1.0, 1.0));
      vec2 c = (qUv - 0.5) * 2.0;
      float r = length(c);
      float ang = atan(c.y, c.x);
      float branchAngle = abs(sin(ang * 3.5 + fbm(c * 4.0) * 2.6));
      float crackLine = smoothstep(0.22, 0.02, branchAngle * (0.35 + r * 0.7));
      float magmaGlow = smoothstep(0.42, 0.04, branchAngle) * (1.0 - smoothstep(0.55, 1.0, r));
      float rockRing = smoothstep(0.96, 0.72, r) * (0.4 + 0.6 * fbm(c * 7.0));
      float pulse = 0.75 + 0.25 * sin(uTime * 4.0 - r * 8.0);
      float energy = clamp(crackLine * pulse + magmaGlow * 0.6, 0.0, 1.0);
      vec3 rockCol = mix(uSecondaryColor * 0.45, uPrimaryColor, posterize(energy));
      finalCol = mix(rockCol, uAccentColor, posterize(crackLine * pulse));
      alpha = clamp(max(crackLine, rockRing * 0.75) * (1.0 - smoothstep(0.84, 1.0, r)), 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 6: EARTH BENDING & 40: VULCAN ERUPTION
    // ------------------------------------------------------------------
    else if (uArchetype == 6.0 || uArchetype == 40.0) {
      vec2 qUv = snapUv(vUv, vec2(1.0, 1.5));
      float rock = fbm(qUv * 8.0 + vec2(0.0, uArchetype == 40.0 ? -uTime * 0.8 : 0.0));
      float glowVein = smoothstep(0.52, 0.66, 1.0 - abs(rock - 0.5) * 4.5) * (1.0 - qUv.y * 0.5);
      finalCol = mix(mix(uSecondaryColor, uPrimaryColor, posterize(rock)), uAccentColor, posterize(glowVein));
      alpha = 1.0;
    }

    // ------------------------------------------------------------------
    // 7, 13, 14, 18, 19: FLOWING RIBBONS / CIRCLING TRAIL / SPIRALS / WATER BENDING
    // ------------------------------------------------------------------
    else if (uArchetype == 7.0 || uArchetype == 13.0 || uArchetype == 14.0 || uArchetype == 18.0 || uArchetype == 19.0) {
      vec2 qUv = snapUv(vUv, vec2(3.0, 1.0));
      float flow = qUv.x * 4.0 - uTime * 1.9 * dirSign;
      float n = fbm(vec2(flow, qUv.y * 4.0));
      float core = 1.0 - abs(qUv.y - 0.5) * 2.0;
      float tailFade = uArchetype == 13.0
        ? smoothstep(0.0, 0.92, qUv.x)
        : (uArchetype == 14.0 ? smoothstep(0.0, 0.25, qUv.x) * smoothstep(1.0, 0.7, qUv.x) : 1.0);
      float streak = smoothstep(0.16, 0.85, core * 0.85 + n * 0.5);
      float energy = clamp(streak * (0.65 + 0.35 * sin(flow * 5.0)) + core * 0.4, 0.0, 1.0);
      finalCol = computeRamp(energy);
      alpha = clamp(streak * tailFade, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 8, 9, 17, 27: GEYSER, MULTI GEYSE, TORNADO, SPIRAL TORNADO
    // ------------------------------------------------------------------
    else if (uArchetype == 8.0 || uArchetype == 9.0 || uArchetype == 17.0 || uArchetype == 27.0) {
      vec2 qUv = snapUv(vUv, vec2(2.0, 2.0));
      float twist = qUv.x * 4.0 + qUv.y * (1.5 + uSwirl * 0.35);
      float scrollY = qUv.y * 4.0 - uTime * 2.2 * dirSign;
      float n = fbm(vec2(twist, scrollY));
      float bands = 0.5 + 0.5 * sin(twist * 4.0 + n * 4.0 - uTime * 5.0);
      float endFade = smoothstep(0.0, 0.12, qUv.y) * smoothstep(1.0, 0.78, qUv.y);
      float energy = clamp(n * 0.65 + bands * 0.45 + fresnel * 0.35, 0.0, 1.0);
      finalCol = computeRamp(energy);
      alpha = clamp(smoothstep(0.2, 0.75, energy) * endFade, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 10, 11, 32, 33: LASERS & GATLING LASER / PROJECTILE
    // ------------------------------------------------------------------
    else if (uArchetype == 10.0 || uArchetype == 11.0 || uArchetype == 32.0 || uArchetype == 33.0) {
      vec2 qUv = snapUv(vUv, vec2(1.5, 4.0));
      float pulse = 0.84 + 0.16 * sin(qUv.y * 18.0 - uTime * 16.0 * dirSign);
      float coreBand = smoothstep(0.32, 0.95, 1.0 - abs(qUv.x - 0.5) * 0.8);
      float streak = fbm(vec2(qUv.x * 6.0, qUv.y * 8.0 - uTime * 4.5 * dirSign));
      float tipFade = uArchetype >= 32.0 ? smoothstep(0.0, 0.18, qUv.y) * smoothstep(1.0, 0.82, qUv.y) : 1.0;
      float energy = clamp(coreBand * 0.68 + streak * 0.42 + fresnel * 0.4, 0.0, 1.0) * pulse;
      finalCol = computeRamp(energy);
      alpha = clamp((0.42 + energy * 0.62) * tipFade, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 12: LASER BLAST (UNEVEN TURBULENT BLOW BLAST)
    // ------------------------------------------------------------------
    else if (uArchetype == 12.0) {
      vec2 qUv = snapUv(vUv, vec2(1.6, 3.2));
      float blastNoise = fbm(vec2(qUv.x * 5.0, qUv.y * 7.0 - uTime * 6.5 * dirSign));
      float shockPulse = 0.75 + 0.25 * sin(qUv.y * 14.0 - uTime * 22.0 * dirSign);
      float unevenMargin = 0.38 + 0.28 * fbm(vec2(qUv.y * 6.0 - uTime * 4.0 * dirSign, 2.1));
      float coreBand = smoothstep(unevenMargin, 0.04, abs(qUv.x - 0.5));
      float blastWave = smoothstep(0.2, 0.85, blastNoise * 0.7 + coreBand * 0.6 + fresnel * 0.45) * shockPulse;
      finalCol = computeRamp(blastWave);
      alpha = clamp(coreBand * 0.78 + blastWave * 0.55 + fresnel * 0.35, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 15, 16: CHARGE BLAST & BLAST DOME (with cel dissolve erosion)
    // ------------------------------------------------------------------
    else if (uArchetype == 15.0 || uArchetype == 16.0) {
      vec2 qUv = snapUv(vUv, vec2(2.0, 1.0));
      float n = fbm(qUv * 6.0 + vec2(uTime * 1.4, -uTime * 1.4));
      float wave = smoothstep(0.18, 0.9, n + fresnel * 0.75);
      float fade = uArchetype == 16.0 ? (1.0 - smoothstep(0.45, 0.95, uProgress)) : 1.0;
      float erode = uArchetype == 16.0
        ? step(uProgress * (0.4 + uDissolveEdge * 0.7), n)
        : 1.0;
      finalCol = computeRamp(wave);
      alpha = clamp(wave * (0.45 + fresnel * 0.65) * fade * erode, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 22: BLACK HOLE (COSMIC) & BLACK HOLE (SPHERE)
    // ------------------------------------------------------------------
    else if (uArchetype == 22.0) {
      if (uSubRole > 1.5 && uSubRole < 2.5) {
        finalCol = vec3(0.01, 0.01, 0.02);
        alpha = 1.0;
        gl_FragColor = vec4(finalCol, alpha * uOnceFade);
        return;
      } else if (uSubRole > 2.5) {
        vec2 qUv = snapUv(vUv, vec2(1.0, 1.0));
        vec2 c = (qUv - 0.5) * 2.0;
        float r = length(c);
        float ang = atan(c.y, c.x);
        float ringMask = smoothstep(0.46, 0.58, r) * (1.0 - smoothstep(0.74, 0.94, r));
        float streaks = 0.52 + 0.48 * sin(ang * 5.0 - uTime * 6.0 * dirSign + fbm(c * 5.0) * 4.0);
        float hotBand = smoothstep(0.50, 0.66, r) * (1.0 - smoothstep(0.68, 0.88, r));
        vec3 goldCol = mix(vec3(0.88, 0.42, 0.04), vec3(1.0, 0.92, 0.36), posterize(hotBand * streaks));
        finalCol = goldCol;
        alpha = clamp(ringMask * (0.55 + 0.45 * streaks), 0.0, 1.0);
      } else {
        vec2 qUv = snapUv(vUv, vec2(2.0, 1.0));
        float warp = fbm(vec2(qUv.x * 6.0 + uTime * 0.8 * dirSign, qUv.y * 5.0));
        float energy = clamp(fresnel * 0.92 + warp * 0.25, 0.0, 1.0);
        finalCol = computeRamp(energy);
        alpha = clamp(fresnel * 0.85, 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 23: NUKE (MUSHROOM CAP + STEM + SHOCKWAVE)
    // ------------------------------------------------------------------
    else if (uArchetype == 23.0) {
      vec2 qUv = snapUv(vUv, vec2(1.8, 1.4));
      float billow = fbm(vec2(qUv.x * 6.0 + uTime * 0.5, qUv.y * 5.0 - uTime * 1.1 * dirSign));
      float heat = clamp((1.0 - qUv.y * 0.45) * 0.55 + billow * 0.55 + fresnel * 0.35, 0.0, 1.0);
      float erode = step(uDissolveEdge * 0.55 * max(0.0, uProgress - 0.15), billow);
      finalCol = computeRamp(heat);
      alpha = clamp(smoothstep(0.18, 0.78, heat) * 0.95 * erode, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 24 & 25: GAS & CLOUD & 41: TOXIC AREA
    // ------------------------------------------------------------------
    else if (uArchetype == 24.0 || uArchetype == 25.0 || uArchetype == 41.0) {
      vec2 qUv = snapUv(vUv, vec2(1.6, 1.2));
      float drift = fbm(vec2(qUv.x * 5.0 + uTime * 0.45 * dirSign, qUv.y * 4.0 - uTime * 0.3));
      float bubble = smoothstep(0.58, 0.82, sin(qUv.x * 16.0 + drift * 5.0) * cos(qUv.y * 16.0 - uTime * 2.0));
      float density = clamp(drift * 0.75 + fresnel * 0.45 + bubble * 0.22, 0.0, 1.0);
      float erode = step(uDissolveEdge * 0.48, drift);
      finalCol = computeRamp(density);
      alpha = clamp(smoothstep(0.16, 0.75, density) * (uArchetype == 25.0 ? 0.88 : 0.72) * erode, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 26, 35, 36: LIGHTING STRIKE / ELECTRICITY ISOLATED / ELECTRIC CIRCUIT
    // ------------------------------------------------------------------
    else if (uArchetype == 26.0 || uArchetype == 35.0 || uArchetype == 36.0) {
      vec2 qUv = snapUv(vUv, vec2(2.0, 3.0));
      float flicker = 0.72 + 0.28 * step(0.35, hash21(vec2(floor(uTime * 24.0), floor(qUv.y * 10.0))));
      float arc = smoothstep(0.25, 0.9, 1.0 - abs(qUv.x - 0.5) * 1.4 + fbm(qUv * 8.0 + uTime * 6.0) * 0.45);
      float energy = clamp(arc * flicker + fresnel * 0.45, 0.0, 1.0);
      finalCol = computeRamp(energy);
      alpha = clamp(energy * 0.95, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 29, 30, 31: WATER RIPPLE / SIGNAL WAVE / ZIG-ZAG WAVE
    // ------------------------------------------------------------------
    else if (uArchetype == 29.0 || uArchetype == 30.0 || uArchetype == 31.0) {
      vec2 qUv = snapUv(vUv, vec2(1.5, 1.5));
      if (uArchetype == 29.0) {
        vec2 c = (qUv - 0.5) * 2.0;
        float r = length(c);
        float rings = smoothstep(0.35, 0.95, sin(r * 18.0 - uTime * 6.0 * dirSign));
        float edgeFade = (1.0 - smoothstep(0.7, 1.0, r)) * smoothstep(0.05, 0.22, r);
        finalCol = computeRamp(rings);
        alpha = clamp(rings * edgeFade, 0.0, 1.0);
      } else {
        float pulse = smoothstep(0.25, 0.95, 1.0 - abs(qUv.y - 0.5) * 1.8);
        float travel = 0.65 + 0.35 * sin(qUv.x * 16.0 - uTime * 10.0 * dirSign);
        float energy = clamp(pulse * travel + fresnel * 0.4, 0.0, 1.0);
        finalCol = computeRamp(energy);
        alpha = clamp(energy, 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 34: RADIATION (TREFOIL / IONIZING HAZARD)
    // ------------------------------------------------------------------
    else if (uArchetype == 34.0) {
      vec2 qUv = snapUv(vUv, vec2(1.4, 1.4));
      vec2 c = (qUv - 0.5) * 2.0;
      float r = length(c);
      float ang = atan(c.y, c.x) + uTime * 1.2 * dirSign;
      float sector = step(0.15, cos(ang * 3.0));
      float blade = smoothstep(0.24, 0.3, r) * (1.0 - smoothstep(0.75, 0.85, r)) * sector;
      float coreDot = 1.0 - smoothstep(0.12, 0.18, r);
      float ionWave = smoothstep(0.72, 1.0, sin(r * 16.0 - uTime * 5.0));
      float sig = clamp(blade + coreDot + ionWave * 0.45 + fresnel * 0.45, 0.0, 1.0);
      finalCol = computeRamp(sig);
      alpha = clamp(sig * (1.0 - smoothstep(0.9, 1.0, r) * (1.0 - fresnel)), 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 37: FIREBREATH (ROARING DRAGON FLAME CONE)
    // ------------------------------------------------------------------
    else if (uArchetype == 37.0) {
      vec2 qUv = snapUv(vUv, vec2(2.0, 3.0));
      float n = fbm(vec2(qUv.x * 6.0, qUv.y * 5.0 - uTime * 5.5 * dirSign));
      float coreHeat = smoothstep(0.18, 0.9, n + (1.0 - qUv.y) * 0.35 + fresnel * 0.35);
      float edgeFade = smoothstep(0.0, 0.08, qUv.y) * smoothstep(1.0, 0.72, qUv.y);
      float erode = step(uDissolveEdge * 0.52, n);
      finalCol = computeRamp(coreHeat);
      alpha = clamp(coreHeat * edgeFade * 0.95 * erode, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 42: FLEEN (DIZZY FLY DOTTED MOTION TRAIL)
    // ------------------------------------------------------------------
    else if (uArchetype == 42.0) {
      vec2 qUv = snapUv(vUv, vec2(4.0, 1.0));
      float dash = step(0.45, fract(qUv.x * 16.0 - uTime * 4.5 * dirSign));
      float tailMask = smoothstep(0.0, 0.15, qUv.x);
      finalCol = computeRamp(0.75 + 0.25 * dash);
      alpha = clamp(dash * tailMask, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 43: STATIC MAGIC CIRCLE (COMPLETELY STATIC HORIZONTAL RUNE DISC)
    // ------------------------------------------------------------------
    else if (uArchetype == 43.0) {
      vec2 qUv = snapUv(vUv, vec2(1.0, 1.0));
      vec2 c = (qUv - 0.5) * 2.0;
      float r = length(c);
      float ang = atan(c.y, c.x);

      float outerRing = smoothstep(0.045, 0.01, abs(r - 0.86));
      float midRing = smoothstep(0.04, 0.01, abs(r - 0.62));
      float innerRing = smoothstep(0.035, 0.01, abs(r - 0.30));

      // Zero time rotation - completely static horizontal runes
      float rot1 = ang;
      float rot2 = ang;

      float runeBand = step(0.66, r) * step(r, 0.82);
      float runePattern = step(0.45, hash21(vec2(floor(rot1 * 7.64), floor(r * 16.0))));

      float starA = smoothstep(0.055, 0.015, abs(cos(rot2 * 3.0) * 0.48 - (r - 0.14)));
      float starB = smoothstep(0.055, 0.015, abs(sin(rot1 * 4.0) * 0.35 - (r - 0.25)));
      float centerCore = smoothstep(0.24, 0.02, r);

      float sigil = clamp(outerRing + midRing + innerRing + runeBand * runePattern * 0.85 + starA * 0.75 + starB * 0.55 + centerCore * 0.7, 0.0, 1.0);
      sigil *= (1.0 - smoothstep(0.92, 1.0, r));
      finalCol = computeRamp(sigil);
      alpha = sigil;
    }

    // ------------------------------------------------------------------
    // 44: METEOR & METEORITES (BLAZING FIERY ROCK CRUST)
    // ------------------------------------------------------------------
    else if (uArchetype == 44.0) {
      vec2 qUv = snapUv(vUv, vec2(2.0, 1.5));
      float rockCrust = fbm(vec2(qUv.x * 6.0, qUv.y * 6.0 - uTime * 2.0));
      float magmaCracks = smoothstep(0.42, 0.62, 1.0 - abs(rockCrust - 0.48) * 3.8);
      float flameSheath = clamp(fresnel * 1.4 + fbm(qUv * 8.0 - vec2(0.0, uTime * 4.0)) * 0.6, 0.0, 1.0);
      vec3 rockDark = mix(vec3(0.08, 0.04, 0.03), uSecondaryColor, 0.5);
      vec3 rockLit = mix(rockDark, uPrimaryColor, posterize(magmaCracks));
      finalCol = mix(rockLit, uAccentColor, posterize(flameSheath * 0.8));
      alpha = 1.0;
    }

    // ------------------------------------------------------------------
    // 45: GROUND SMASH (KINETIC TECTONIC BEDROCK BOULDER)
    // ------------------------------------------------------------------
    else if (uArchetype == 45.0) {
      vec2 qUv = snapUv(vUv, vec2(1.5, 1.5));
      float strata = fbm(qUv * 7.0 + vec2(0.0, uTime * 0.3));
      float fissure = smoothstep(0.48, 0.65, 1.0 - abs(strata - 0.5) * 4.2);
      vec3 stoneBase = mix(vec3(0.12, 0.09, 0.07), uSecondaryColor, 0.65);
      vec3 fissureLit = mix(stoneBase, uPrimaryColor, posterize(fissure));
      finalCol = mix(fissureLit, uAccentColor, posterize(fresnel * 0.75 + fissure * 0.6));
      alpha = 1.0;
    }

    // ------------------------------------------------------------------
    // 46: KAMEHAMEHA CHARGE AND BLAST (HYPER-SURGE ENERGY BEAM)
    // ------------------------------------------------------------------
    else if (uArchetype == 46.0) {
      vec2 qUv = snapUv(vUv, vec2(2.0, 4.0));
      float flow = qUv.y * 10.0 - uTime * 18.0 * dirSign;
      float coreBand = smoothstep(0.42, 0.98, 1.0 - abs(qUv.x - 0.5) * 1.1);
      float plasmaStreaks = fbm(vec2(qUv.x * 8.0, flow));
      float energy = clamp(coreBand * 0.75 + plasmaStreaks * 0.45 + fresnel * 0.55, 0.0, 1.0);
      finalCol = computeRamp(energy);
      alpha = clamp(0.55 + energy * 0.6, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 21: MAGIC CIRCLE (ROTATING ARCANE RUNE DISC)
    // ------------------------------------------------------------------
    else {
      vec2 qUv = snapUv(vUv, vec2(1.0, 1.0));
      vec2 c = (qUv - 0.5) * 2.0;
      float r = length(c);
      float ang = atan(c.y, c.x);

      float outerRing = smoothstep(0.045, 0.01, abs(r - 0.86));
      float midRing = smoothstep(0.04, 0.01, abs(r - 0.62));
      float innerRing = smoothstep(0.035, 0.01, abs(r - 0.30));

      float rot1 = ang + uTime * 0.8 * dirSign;
      float rot2 = ang - uTime * 1.1 * dirSign;

      float runeBand = step(0.66, r) * step(r, 0.82);
      float runePattern = step(0.45, hash21(vec2(floor(rot1 * 7.64), floor(r * 16.0))));

      float starA = smoothstep(0.055, 0.015, abs(cos(rot2 * 3.0) * 0.48 - (r - 0.14)));
      float starB = smoothstep(0.055, 0.015, abs(sin(rot1 * 4.0) * 0.35 - (r - 0.25)));
      float centerCore = smoothstep(0.24, 0.02, r);

      float sigil = clamp(outerRing + midRing + innerRing + runeBand * runePattern * 0.85 + starA * 0.75 + starB * 0.55 + centerCore * 0.7, 0.0, 1.0);
      sigil *= (1.0 - smoothstep(0.92, 1.0, r));
      finalCol = computeRamp(sigil);
      alpha = sigil;
    }

    // Apply Play Once fade-out envelope
    alpha *= clamp(uOnceFade, 0.0, 1.0);

    // Optional Bayer dither mode
    if (uPixelMode > 0.5 && uPixelMode < 1.5) {
      float threshold = bayer4x4(gl_FragCoord.xy);
      if (alpha < threshold * 0.65) discard;
    }

    if (alpha < uAlphaCutout) discard;

    vec3 outCol = finalCol * uEmissiveBoost;
    if (uNoGlow > 0.5) {
      outCol = clamp(outCol, 0.0, 1.0);
    }
    gl_FragColor = vec4(outCol, alpha);
  }
`;

export type StylizedPuffKind = 'fire' | 'smoke' | 'decal' | 'spark';

const PUFF_VERTEX_SHADER = `
  attribute vec4 aPuffMeta; // x=ageNorm, y=seed, z=heat, w=rim

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;
  varying vec4 vMeta;

  uniform float uTime;
  uniform float uBillow;
  uniform float uKind; // 0=fire, 1=smoke, 2=decal, 3=spark

  float pHash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float pNoise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);
    float n000 = pHash31(i + vec3(0.0, 0.0, 0.0));
    float n100 = pHash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = pHash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = pHash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = pHash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = pHash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = pHash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = pHash31(i + vec3(1.0, 1.0, 1.0));
    float nx00 = mix(n000, n100, u.x);
    float nx10 = mix(n010, n110, u.x);
    float nx01 = mix(n001, n101, u.x);
    float nx11 = mix(n011, n111, u.x);
    float nxy0 = mix(nx00, nx10, u.y);
    float nxy1 = mix(nx01, nx11, u.y);
    return mix(nxy0, nxy1, u.z);
  }

  float pFbm3(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * pNoise3(p);
      p = p * 2.09 + vec3(11.3, 27.1, 17.9);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vUv = uv;
    vMeta = aPuffMeta;
    vec3 pos = position;

    if (uKind < 1.5 && uBillow > 0.01) {
      float age = aPuffMeta.x;
      float seed = aPuffMeta.y;
      vec3 nSample = pos * 2.1 + vec3(seed * 7.13, -uTime * 1.15 - age * 1.8, seed * 4.37);
      float disp = (pFbm3(nSample) - 0.45) * uBillow * (0.42 + age * 0.25);
      pos += normal * disp;
    }

    #ifdef USE_INSTANCING
      vec4 worldPosition = modelMatrix * instanceMatrix * vec4(pos, 1.0);
      vWorldNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    #else
      vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
      vWorldNormal = normalize(mat3(modelMatrix) * normal);
    #endif

    vWorldPos = worldPosition.xyz;
    vLocalPos = pos;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const PUFF_FRAGMENT_SHADER = `
  ${GLSL_VFX_UTILS}

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalPos;
  varying vec4 vMeta;

  uniform float uKind; // 0=fire, 1=smoke, 2=decal, 3=spark
  uniform float uDecalAge;

  vec3 puffRamp(float t) {
    float q = posterize(t);
    vec3 low = mix(uSecondaryColor, uPrimaryColor, clamp(q * 1.65, 0.0, 1.0));
    return mix(low, uAccentColor, smoothstep(0.58, 1.0, q));
  }

  void main() {
    if (isOccludedByObstacle(vWorldPos)) {
      discard;
    }

    vec3 nrm = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(clamp(1.0 - dot(viewDir, nrm), 0.0001, 1.0), 1.6);

    float age = clamp(vMeta.x, 0.0, 1.0);
    float seed = vMeta.y;
    float heat = clamp(vMeta.z, 0.0, 1.0);

    // ------------------------------------------------------------------
    // 0: OPAQUE CEL-SHADED FIREBALL PUFF CLUSTER (depthWrite: true)
    // ------------------------------------------------------------------
    if (uKind < 0.5) {
      vec2 qUv = snapUv(vUv, vec2(1.4, 1.4));
      float n = fbm(qUv * 5.2 + vec2(seed * 5.1, -uTime * 1.4 + seed * 2.7));
      float clipThreshold = mix(0.08, 0.92, smoothstep(0.18, 1.0, age)) * (0.42 + uDissolveEdge * 0.85);
      if (n * 0.88 + (1.0 - age) * 0.38 < clipThreshold || uOnceFade < 0.08) discard;

      float sunDot = dot(nrm, normalize(vec3(0.45, 0.86, 0.35))) * 0.5 + 0.5;
      float fireLevel = clamp(
        (1.0 - age * 0.78) * 0.58 * heat + sunDot * 0.34 + n * 0.32 + fresnel * 0.16,
        0.0,
        1.0
      );
      float qBand = posterize(fireLevel);
      vec3 lowCol = mix(uSecondaryColor, uPrimaryColor, clamp(qBand * 1.65, 0.0, 1.0));
      vec3 celCol = mix(lowCol, uAccentColor, smoothstep(0.62, 0.95, qBand));

      // Keep crisp orange/crimson/gold cel shading without clipping to pure white;
      // selectively boost only the hottest top/core band for HDR UnrealBloomPass
      float hotCore = smoothstep(0.72, 0.98, fireLevel) * (1.0 - age * 0.65);
      float subtleBloom = 1.0 + hotCore * max(0.0, uEmissiveBoost - 1.0) * 0.45;
      vec3 finalFire = celCol * subtleBloom;

      // Darken outer bottom crevices slightly so overlapping puffs stay sculpted
      float crevice = 0.78 + 0.22 * sunDot;
      vec3 outFire = finalFire * crevice;
      if (uNoGlow > 0.5) outFire = clamp(outFire, 0.0, 1.0);
      gl_FragColor = vec4(outFire, 1.0);
      return;
    }

    // ------------------------------------------------------------------
    // 1: OPAQUE CEL-SHADED ERODING SMOKE PUFF (depthWrite: true)
    // ------------------------------------------------------------------
    if (uKind < 1.5) {
      vec2 qUv = snapUv(vUv, vec2(1.4, 1.4));
      float n = fbm(qUv * 5.5 + vec2(seed * 6.3, -uTime * 0.55 + seed * 3.1));
      float erodeThresh = smoothstep(0.32, 1.0, age) * (0.42 + uDissolveEdge * 0.82);
      if (n < erodeThresh || uOnceFade < 0.08) discard;

      float sunDot = dot(nrm, normalize(vec3(0.45, 0.86, 0.35))) * 0.5 + 0.5;
      float celBand = posterize(clamp(sunDot * 0.85 + n * 0.22, 0.0, 1.0));
      vec3 smokeDark = mix(vec3(0.09, 0.10, 0.13), uSecondaryColor * 0.35, 0.38);
      vec3 smokeLight = mix(vec3(0.32, 0.35, 0.41), uPrimaryColor * 0.45, 0.26);
      vec3 smokeCol = mix(smokeDark, smokeLight, celBand);

      // Warm under-glow rim from explosion core fading as smoke cools
      float underRim = pow(max(0.0, -nrm.y), 1.35) * (1.0 - smoothstep(0.0, 0.65, age)) * heat;
      smokeCol += uPrimaryColor * underRim * 0.85;

      // Subtle glowing dissolve edge crust right before fragment disappears
      float edgeBand = smoothstep(erodeThresh, erodeThresh + 0.08, n);
      smokeCol = mix(uAccentColor * 0.65 * (1.0 - age), smokeCol, edgeBand);

      if (uNoGlow > 0.5) smokeCol = clamp(smokeCol, 0.0, 1.0);
      gl_FragColor = vec4(smokeCol, 1.0);
      return;
    }

    // ------------------------------------------------------------------
    // 2: GROUND SCORCH & SHOCKWAVE DECAL
    // ------------------------------------------------------------------
    if (uKind < 2.5) {
      vec2 qUv = snapUv(vUv, vec2(1.2, 1.2));
      vec2 c = (qUv - 0.5) * 2.0;
      float r = length(c);
      float ang = atan(c.y, c.x);
      float jagged = fbm(vec2(ang * 3.2, r * 4.5));
      float scorchMask = 1.0 - smoothstep(0.55, 0.96, r + (jagged - 0.5) * 0.28);
      float shockRing = smoothstep(0.08, 0.01, abs(r - clamp(uDecalAge * 1.45, 0.05, 0.92)));
      float cracks = smoothstep(0.62, 0.82, sin(ang * 7.0 + jagged * 5.0) * 0.5 + 0.5) * (1.0 - smoothstep(0.2, 0.8, r));
      float fade = 1.0 - smoothstep(0.65, 1.0, uDecalAge);

      vec3 charCol = vec3(0.06, 0.05, 0.06);
      float emberHeat = clamp(cracks * (1.0 - uDecalAge * 0.85) + shockRing * (1.0 - uDecalAge), 0.0, 1.0);
      vec3 col = mix(charCol, puffRamp(0.7 + 0.3 * emberHeat) * uEmissiveBoost, posterize(emberHeat));
      if (uNoGlow > 0.5) col = clamp(col, 0.0, 1.0);
      float alpha = clamp((scorchMask * 0.72 + shockRing * 0.85 + cracks * 0.45) * fade * uOnceFade, 0.0, 1.0);
      if (alpha < 0.05) discard;
      gl_FragColor = vec4(col, alpha);
      return;
    }

    // ------------------------------------------------------------------
    // 3: VELOCITY-STRETCHED SPARK STREAK RIBBONS
    // ------------------------------------------------------------------
    vec2 qUv = snapUv(vUv, vec2(1.0, 2.5));
    float core = (1.0 - abs(qUv.x - 0.5) * 2.0) * (1.0 - abs(qUv.y - 0.5) * 1.3);
    float sparkAlpha = smoothstep(0.15, 0.85, core) * (1.0 - age) * uOnceFade;
    if (sparkAlpha < 0.06) discard;
    vec3 sparkCol = mix(uPrimaryColor, uAccentColor, posterize(core)) * (uEmissiveBoost * 1.45);
    if (uNoGlow > 0.5) sparkCol = clamp(sparkCol, 0.0, 1.0);
    gl_FragColor = vec4(sparkCol, sparkAlpha);
  }
`;

export function createVfxShaderMaterial(
  initial?: Partial<{
    primaryColor: string;
    secondaryColor: string;
    accentColor: string;
    blendMode: 'add' | 'alpha_cutout' | 'translucent';
    doubleSided: boolean;
    subRole: number;
  }>
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uOnceFade: { value: 1 },
      uPixelMode: { value: 0 },
      uPixelRes: { value: 24 },
      uColorSteps: { value: 6 },
      uPrimaryColor: { value: new THREE.Color(initial?.primaryColor || '#38bdf8') },
      uSecondaryColor: { value: new THREE.Color(initial?.secondaryColor || '#0284c7') },
      uAccentColor: { value: new THREE.Color(initial?.accentColor || '#ffffff') },
      uFresnelPower: { value: 1.8 },
      uScrollSpeed: { value: 1.5 },
      uAlphaCutout: { value: 0.12 },
      uDistortion: { value: 0.25 },
      uEmissiveBoost: { value: 2.0 },
      uSwirl: { value: 1.0 },
      uTurbulence: { value: 0.3 },
      uThickness: { value: 0.3 },
      uImpactPulse: { value: 0.4 },
      uArchetype: { value: 0 },
      uSubRole: { value: initial?.subRole ?? 0 },
      uHitMode: { value: 0 },
      uBillow: { value: 0.0 },
      uDissolveEdge: { value: 0.0 },
      uNoGlow: { value: 0 },
      uGlowRange: { value: 2.0 },
      uBeamOrigin: { value: new THREE.Vector3(0, 1.5, 0) },
      uBeamDir: { value: new THREE.Vector3(0, 0, 1) },
      uOccluderPos: { value: new THREE.Vector3(0, -99, 0) },
      uOccluderHalf: { value: new THREE.Vector3(0.5, 0.5, 0.5) },
      uHitDist: { value: 100 },
    },
    vertexShader: VFX_VERTEX_SHADER,
    fragmentShader: VFX_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: initial?.doubleSided === false ? THREE.FrontSide : THREE.DoubleSide,
    blending: initial?.blendMode === 'add' ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}

export function createStylizedPuffMaterial(kind: StylizedPuffKind): THREE.ShaderMaterial {
  const kindIdx = kind === 'fire' ? 0 : kind === 'smoke' ? 1 : kind === 'decal' ? 2 : 3;
  const isOpaquePuff = kind === 'fire' || kind === 'smoke';
  const isAdditive = kind === 'spark';

  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uOnceFade: { value: 1 },
      uPixelMode: { value: 0 },
      uPixelRes: { value: 24 },
      uColorSteps: { value: 5 },
      uPrimaryColor: { value: new THREE.Color('#f97316') },
      uSecondaryColor: { value: new THREE.Color('#dc2626') },
      uAccentColor: { value: new THREE.Color('#fef08a') },
      uFresnelPower: { value: 1.6 },
      uScrollSpeed: { value: 1.5 },
      uAlphaCutout: { value: 0.1 },
      uDistortion: { value: 0.25 },
      uEmissiveBoost: { value: 2.0 },
      uSwirl: { value: 1.0 },
      uTurbulence: { value: 0.3 },
      uThickness: { value: 0.3 },
      uImpactPulse: { value: 0 },
      uArchetype: { value: 0 },
      uSubRole: { value: 0 },
      uHitMode: { value: 0 },
      uBillow: { value: 0.7 },
      uDissolveEdge: { value: 0.35 },
      uNoGlow: { value: 0 },
      uGlowRange: { value: 2.0 },
      uKind: { value: kindIdx },
      uDecalAge: { value: 0 },
      uBeamOrigin: { value: new THREE.Vector3(0, 1.5, 0) },
      uBeamDir: { value: new THREE.Vector3(0, 0, 1) },
      uOccluderPos: { value: new THREE.Vector3(0, -99, 0) },
      uOccluderHalf: { value: new THREE.Vector3(0.5, 0.5, 0.5) },
      uHitDist: { value: 100 },
    },
    vertexShader: PUFF_VERTEX_SHADER,
    fragmentShader: PUFF_FRAGMENT_SHADER,
    transparent: !isOpaquePuff,
    depthWrite: isOpaquePuff,
    side: kind === 'decal' || kind === 'spark' ? THREE.DoubleSide : THREE.FrontSide,
    blending: isAdditive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}
