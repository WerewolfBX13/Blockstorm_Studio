import * as THREE from 'three';

export const GLSL_VFX_UTILS = `
  uniform float uTime;
  uniform float uProgress;
  uniform float uOnceFade;
  uniform float uPixelMode; // 0 = pixelated, 1 = dithered, 2 = smooth
  uniform float uScreenPixelFilter; // 1 = apply screen-space pixel filter over VFX, skip mesh-UV snapping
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
  uniform float uDoubleSided;
  uniform float uFadeInLevel;
  uniform float uFadeOutLevel;
  uniform float uFadeStyle; // 0=default, 1=tail_root, 2=root_tail, 3=inside_out, 4=none
  uniform vec3 uBeamOrigin;
  uniform vec3 uBeamDir;
  uniform vec3 uOccluderPos;
  uniform vec3 uOccluderHalf;
  uniform float uHitDist;
  uniform float uBlendMode; // 0 = add, 1 = alpha_cutout, 2 = translucent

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
    for (int i = 0; i < 3; i++) {
      v += a * noise2(p);
      p = p * 2.03 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v / 0.875;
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
    if (uPixelMode > 1.5 || uScreenPixelFilter > 0.5) return uv;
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
  uniform float uSwirl;
  uniform float uSubRole;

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
      uArchetype == 37.0 || uArchetype == 38.0 ||
      uArchetype == 40.0 || uArchetype == 41.0 ||
      uArchetype == 49.0 || uArchetype == 52.0 || uArchetype == 60.0 ||
      uArchetype == 65.0 || uArchetype == 69.0;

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
    } else if (uArchetype == 17.0 || uArchetype == 18.0 || uArchetype == 27.0 || uArchetype == 49.0 || uArchetype == 53.0) {
      // Tornado / Vortex Spiral / Spiral Tornado / Flames Spiral / Acid Tornado sway
      float hNorm = clamp((pos.y + 0.5), 0.0, 1.0);
      pos.x += sin(uTime * 3.8 + pos.y * 3.1) * 0.14 * hNorm * (0.5 + uTurbulence);
      pos.z += cos(uTime * 3.3 + pos.y * 2.8) * 0.14 * hNorm * (0.5 + uTurbulence);
      if (uBillow > 0.01) {
        float funnelNoise = vFbm3(pos * 2.6 + vec3(0.0, -uTime * 1.8, 0.0)) - 0.5;
        pos += normal * funnelNoise * uBillow * 0.16;
      }
    } else if (uArchetype == 16.0 || uArchetype == 23.0) {
      // Blast / Nuke dome pulse
      float expand = uArchetype == 23.0 ? (0.78 + 0.35 * uProgress) : (0.55 + 0.65 * uProgress);
      pos *= expand;
    } else if (uArchetype == 37.0 || uArchetype == 12.0 || uArchetype == 46.0) {
      // Firebreath / Uneven Laser Blast / Kamehameha radial plasma flutter
      float zFade = clamp(pos.z, 0.0, 1.0);
      float flutter = sin(pos.z * 8.0 - uTime * 14.0) * (0.045 + 0.085 * uTurbulence) * zFade;
      pos.x += flutter;
      pos.y += cos(pos.z * 6.5 - uTime * 11.5) * (0.045 + 0.07 * uTurbulence) * zFade;
      if (uArchetype == 12.0) {
        float pulseR = 1.0 + sin(pos.z * 12.0 - uTime * 20.0) * 0.22 * (0.4 + uTurbulence);
        pos.xy *= pulseR;
      }
    } else if (uArchetype == 38.0 || uArchetype == 39.0 || uArchetype == 48.0 || uArchetype == 59.0) {
      // Flame tongue & ki aura mantle wind flicker
      float h = clamp(pos.y, 0.0, 1.5);
      pos.x += sin(pos.y * 6.0 - uTime * 9.0 + pos.z * 4.0) * 0.065 * h * (0.4 + uTurbulence);
      pos.z += cos(pos.y * 5.5 - uTime * 8.0 + pos.x * 4.0) * 0.065 * h * (0.4 + uTurbulence);
    } else if (uArchetype == 52.0) {
      // Lava bubbles elastic wobble
      float wobble = sin(pos.y * 9.0 - uTime * 6.0) * 0.06 * (0.4 + uTurbulence);
      pos.xz *= (1.0 + wobble);
    } else if (uArchetype == 56.0) {
      // Tesla Circuit / Circuit Break live turbulence wave/zigzag modulation
      float env = sin(clamp(pos.z, 0.0, 1.0) * 3.14159);
      float freq = 10.0 + uTurbulence * 18.0;
      float amp = (0.04 + uTurbulence * 0.16) * (0.6 + uDistortion * 0.5) * env;
      float zigX = sin(pos.z * freq - uTime * (8.0 + abs(uScrollSpeed) * 2.0));
      float zigY = cos(pos.z * (freq * 1.15) + uTime * (6.5 + abs(uScrollSpeed) * 1.8));
      pos.x += zigX * amp;
      pos.y += zigY * amp * 0.85;
    } else if (uArchetype == 71.0 || uArchetype == 74.0) {
      // Acid Pool & Acid Spread wavy circle silhouette driven by turbulence (no scale-bobbing)
      float r = length(pos.xz);
      if (r > 0.05) {
        float ang = atan(pos.z, pos.x);
        float wAmp = 0.06 + uTurbulence * 0.14;
        float wave = sin(ang * 6.0 + uTime * 2.4) * 0.65 + cos(ang * 9.0 - uTime * 1.9) * 0.35;
        float radialFactor = smoothstep(0.15, 1.0, clamp(r / 1.45, 0.0, 1.0));
        pos.xz *= (1.0 + wave * wAmp * radialFactor);
      }
    } else if (uArchetype == 30.0) {
      // Signal Flare: wavy & warping flare rings driven by Swirl and Turbulence
      float ang = atan(pos.y, pos.x);
      float swirlW = uSwirl * 0.14;
      float turbW = uTurbulence * 0.28;
      float waveR = sin(ang * (3.0 + floor(clamp(uSwirl, 0.0, 6.0))) - uTime * (3.5 + abs(uScrollSpeed))) * (swirlW + turbW * 0.65);
      float waveZ = cos(ang * 4.0 + uTime * 4.2 + pos.z * 3.0) * (swirlW * 0.8 + turbW * 0.9);
      float warpN = (vFbm3(pos * (2.2 + uTurbulence * 2.5) + vec3(0.0, uTime * 2.2, -uTime * 1.6)) - 0.5) * turbW * 1.35;
      pos.xy *= (1.0 + waveR + warpN);
      pos.z += waveZ + warpN * 0.85;
    } else if (uArchetype == 31.0) {
      // Zig-Zag Wave: amplified Swirl twist and Turbulence jagged jitter
      float zt = clamp(uv.x, 0.0, 1.0);
      float twist = zt * uSwirl * 1.45 - uTime * (2.0 + uSwirl * 0.55);
      float ct = cos(twist);
      float st = sin(twist);
      vec2 rotXY = vec2(pos.x * ct - pos.y * st, pos.x * st + pos.y * ct);
      pos.xy = mix(pos.xy, rotXY, clamp(abs(uSwirl) * 0.35, 0.0, 1.0));
      float jAmp = (0.04 + uTurbulence * 0.36) * (0.65 + uDistortion * 0.5);
      pos.x += sin(zt * (18.0 + uTurbulence * 24.0) - uTime * 11.0) * jAmp;
      pos.y += cos(zt * (15.0 + uTurbulence * 22.0) + uTime * 9.5) * jAmp * 0.85;
    } else if (uArchetype == 79.0) {
      // Crater Nuke: live Swirl twist + Turbulence dome displacement
      float hNorm = clamp(pos.y * 0.8, 0.0, 1.0);
      float swAng = hNorm * uSwirl * 0.45 + uTime * uSwirl * 0.22;
      float cs = cos(swAng);
      float ss = sin(swAng);
      pos.xz = vec2(pos.x * cs - pos.z * ss, pos.x * ss + pos.z * cs);
      float nDisp = (vFbm3(pos * (2.4 + uTurbulence * 2.2) + vec3(0.0, -uTime * 1.4, 0.0)) - 0.48);
      float dispAmp = uSubRole > 3.5 ? (0.05 + uTurbulence * 0.18 + uBillow * 0.08) : (0.02 + uTurbulence * 0.06);
      pos += normal * nDisp * dispAmp;
    } else if (uArchetype == 98.0) {
      // Liquid Aura: unsteady upward fluid slosh wobble
      float h = clamp(pos.y, 0.0, 2.4);
      float sloshX = sin(pos.y * 5.2 - uTime * 5.6 + pos.z * 3.4) * (0.06 + uTurbulence * 0.12) * h;
      float sloshZ = cos(pos.y * 4.8 - uTime * 5.1 + pos.x * 3.1) * (0.06 + uTurbulence * 0.12) * h;
      float pulse = 1.0 + sin(pos.y * 8.0 - uTime * 7.5 + atan(pos.z, pos.x) * (2.0 + uSwirl * 0.5)) * (0.04 + uTurbulence * 0.07);
      pos.x = pos.x * pulse + sloshX;
      pos.z = pos.z * pulse + sloshZ;
    } else if (uArchetype == 101.0) {
      // Geyser & Geyser (Directional): swirl + turbulence surge on column, non-rotating froth on crown
      if (uSubRole < 0.5) {
        float hMask = smoothstep(0.05, 0.95, clamp(pos.y, 0.0, 1.0));
        float swAng = hMask * uSwirl * 0.28 + uTime * uSwirl * 0.14;
        float cs = cos(swAng);
        float ss = sin(swAng);
        pos.xz = vec2(pos.x * cs - pos.z * ss, pos.x * ss + pos.z * cs);
        float nDisp = vFbm3(pos * (2.6 + uTurbulence * 2.4) + vec3(0.0, -uTime * 3.6, 0.0)) - 0.48;
        pos.x += sin(pos.y * 6.5 - uTime * (6.2 + abs(uScrollSpeed))) * (0.015 + uTurbulence * 0.065) * hMask;
        pos.z += cos(pos.y * 5.8 - uTime * 5.4) * (0.015 + uTurbulence * 0.065) * hMask;
        pos += normal * nDisp * (0.015 + uTurbulence * 0.085) * hMask;
      } else if (uSubRole < 1.5) {
        float nDisp = vFbm3(pos * (2.6 + uTurbulence * 2.2) + vec3(0.0, -uTime * 3.2, 0.0)) - 0.48;
        pos += normal * nDisp * (0.01 + uTurbulence * 0.075);
      } else {
        float rimMask = smoothstep(0.08, 0.85, uv.y);
        float nDisp = vFbm3(pos * (3.0 + uTurbulence * 2.5) + vec3(0.0, -uTime * 3.6, 0.0)) - 0.48;
        pos += normal * nDisp * (0.01 + uTurbulence * 0.055) * rimMask;
      }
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

  float computeVfxSpatialFade(vec2 uv, vec3 localPos, vec3 viewDir, vec3 nrm) {
    if (uFadeStyle > 3.5) {
      return clamp(uOnceFade, 0.0, 1.0);
    }
    if (uFadeStyle < 0.5) {
      return clamp(uFadeInLevel * uFadeOutLevel * uOnceFade, 0.0, 1.0);
    }

    float coordRT = clamp(uv.y, 0.0, 1.0);
    bool isBeamAxis =
      uArchetype == 10.0 || uArchetype == 11.0 || uArchetype == 12.0 ||
      uArchetype == 32.0 || uArchetype == 33.0 || uArchetype == 36.0 ||
      uArchetype == 37.0 || uArchetype == 46.0;
    bool isTrailX =
      uArchetype == 13.0 || uArchetype == 14.0 || uArchetype == 30.0 ||
      uArchetype == 31.0 || uArchetype == 42.0 ||
      uArchetype == 89.0 || uArchetype == 107.0 || uArchetype == 111.0 ||
      uArchetype == 112.0 || uArchetype == 113.0 || uArchetype == 114.0;
    bool isDisc =
      uArchetype == 5.0 || uArchetype == 21.0 || uArchetype == 29.0 ||
      uArchetype == 34.0 || uArchetype == 41.0 || uArchetype == 43.0 ||
      uArchetype == 50.0 || uArchetype == 120.0 || uArchetype == 121.0;

    if (isBeamAxis) {
      coordRT = clamp(localPos.z, 0.0, 1.0);
    } else if (uArchetype == 7.0) {
      coordRT = clamp(localPos.z / 3.8, 0.0, 1.0);
    } else if (uArchetype == 13.0) {
      coordRT = 1.0 - clamp(uv.x, 0.0, 1.0);
    } else if (uArchetype == 79.0) {
      coordRT = clamp(localPos.y * 0.72, 0.0, 1.0);
    } else if (isTrailX) {
      coordRT = clamp(uv.x, 0.0, 1.0);
    } else if (isDisc) {
      coordRT = clamp(length((uv - 0.5) * 2.0), 0.0, 1.0);
    }

    float coordCenter = isDisc
      ? clamp(length((uv - 0.5) * 2.0), 0.0, 1.0)
      : clamp(1.0 - abs(dot(viewDir, nrm)), 0.0, 1.0);
    if (uArchetype == 89.0 || uArchetype == 107.0 || uArchetype == 112.0 || uArchetype == 113.0 || uArchetype == 31.0 || uArchetype == 111.0) {
      // Distinct center-outward ribbon fade across the arc/streak width
      coordCenter = clamp(abs(uv.y - 0.5) * 2.0, 0.0, 1.0);
    } else if (isBeamAxis || uArchetype == 14.0 || uArchetype == 7.0) {
      coordCenter = clamp(max(abs(uv.x - 0.5) * 1.4, 1.0 - abs(dot(viewDir, nrm)) * 0.85), 0.0, 1.0);
    }

    float c = (uFadeStyle > 2.5) ? coordCenter : coordRT;
    float w = 0.22;
    float inMask = 1.0;
    float outMask = 1.0;

    if (uFadeInLevel < 0.999) {
      if (uFadeStyle < 1.5) {
        float th = (1.0 - uFadeInLevel) * (1.0 + w);
        inMask = smoothstep(th - w, th, c);
      } else {
        float cutoff = uFadeInLevel * (1.0 + w);
        inMask = 1.0 - smoothstep(cutoff - w, cutoff, c);
      }
    }

    if (uFadeOutLevel < 0.999) {
      if (uFadeStyle < 1.5) {
        float cutoff = uFadeOutLevel * (1.0 + w);
        outMask = 1.0 - smoothstep(cutoff - w, cutoff, c);
      } else {
        float th = (1.0 - uFadeOutLevel) * (1.0 + w);
        outMask = smoothstep(th - w, th, c);
      }
    }

    return clamp(inMask * outMask * uOnceFade, 0.0, 1.0);
  }

  void main() {
    if (uDoubleSided < 0.5 && !gl_FrontFacing) {
      discard;
    }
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
    bool archMatched = false;
    if (uArchetype == 0.0) {
      archMatched = true;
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
    if (uArchetype == 20.0) {
      archMatched = true;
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
    // 2: WATER SPHERE & 28: WATER SPLASH (FROTHY CREST FOAM + CAUSTICS)
    // ------------------------------------------------------------------
    if (uArchetype == 2.0 || uArchetype == 28.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.0, 1.2));
      vec2 flow1 = vec2(qUv.x * 7.0 + uTime * 0.55 * dirSign + uSwirl * 0.05 * qUv.y, qUv.y * 5.0 - uTime * 0.9);
      vec2 flow2 = vec2(qUv.x * 9.0 - uTime * 0.35 * dirSign, qUv.y * 7.0 + uTime * 0.5);
      float n1 = fbm(flow1);
      float n2 = fbm(flow2);
      float caustic = pow(1.0 - abs(n1 - n2) * 2.1, 2.0);
      float crestFoam = uArchetype == 28.0 ? smoothstep(0.55, 0.96, qUv.y) * (0.5 + 0.5 * n1) : 0.0;
      float foam = smoothstep(0.46, 0.9, caustic + fresnel * 0.5 + crestFoam * 0.85);
      float energy = clamp(0.28 + caustic * 0.55 + fresnel * 0.65 + crestFoam * 0.45, 0.0, 1.0);
      finalCol = mix(computeRamp(energy), uAccentColor, posterize(foam) * 0.85);
      alpha = clamp(0.42 + fresnel * 0.55 + foam * 0.4, 0.0, 1.0);
      if (uArchetype == 28.0 && uSubRole < 1.5) {
        // Water Splash crown dissolves upwards into circular bubble cells
        vec2 bGrid = vec2(qUv.x * 16.0, qUv.y * 9.0 - uTime * 2.8);
        vec2 bCell = floor(bGrid);
        vec2 bLocal = fract(bGrid) - 0.5;
        float bRand = hash21(bCell);
        float bDist = length(bLocal);
        float bubbleHole = smoothstep(0.18, 0.46, bDist);
        float dissolveAmt = smoothstep(0.42, 0.98, uProgress);
        float riseWave = qUv.y + (bRand - 0.45) * 0.34;
        float holeCut = smoothstep(dissolveAmt * 1.18 - 0.16, dissolveAmt * 1.18 + 0.08, riseWave);
        float bubbleRim = smoothstep(0.48, 0.28, abs(bDist - 0.32)) * dissolveAmt * (1.0 - holeCut * 0.6);
        float keepBubble = mix(1.0, step(0.24 + dissolveAmt * 0.52, bDist + bRand * 0.25), smoothstep(0.32, 0.88, dissolveAmt));
        finalCol = mix(finalCol, uAccentColor, posterize(clamp(bubbleRim * 1.2 + (1.0 - bubbleHole) * dissolveAmt * 0.5, 0.0, 1.0)));
        alpha *= holeCut * (0.25 + 0.75 * keepBubble) * (1.0 - smoothstep(0.9, 1.0, uProgress));
      } else if (uArchetype == 28.0 && uSubRole >= 1.5) {
        // Rising water splash bubble spheres with crisp white specular rim
        float rimB = pow(fresnel, 1.35);
        finalCol = mix(uPrimaryColor, uAccentColor, posterize(clamp(0.45 + rimB * 0.75, 0.0, 1.0)));
        alpha = clamp((0.32 + rimB * 0.68) * (1.0 - smoothstep(0.84, 1.0, uProgress)), 0.0, 0.95);
      }
    }

    // ------------------------------------------------------------------
    // 3: FIRE SPHERE & 38/39/49: FLAMES GROUND / GEYSER / FLAMES SPIRAL
    // ------------------------------------------------------------------
    if (uArchetype == 3.0 || uArchetype == 38.0 || uArchetype == 39.0 || uArchetype == 49.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.0, 1.8));
      float twistOffset = uArchetype == 49.0 ? qUv.y * (1.8 + uSwirl * 0.35) : sin(qUv.y * 7.0 + uTime * 4.2) * 0.36 * uDistortion;
      vec2 flameUv = vec2(qUv.x * 6.5 + twistOffset, qUv.y * 5.5 - uTime * 2.4 * dirSign);
      float n = fbm(flameUv);
      if (uArchetype == 39.0) {
        // Split-wall jagged flame eruption breaking into embers late in cycle
        float centerRibbon = 1.0 - pow(abs(qUv.x - 0.5) * 2.0, 2.0) * 0.25;
        float baseAndTip = smoothstep(0.0, 0.06, qUv.y) * smoothstep(1.0, 0.82, qUv.y);
        float lateErode = smoothstep(0.68, 0.98, uProgress) * 0.65;
        float lick = clamp(0.42 + n * 0.55 + (1.0 - qUv.y) * 0.34 + fresnel * 0.28, 0.0, 1.0) * centerRibbon;
        float breakup = step(lateErode, n + (1.0 - qUv.y) * 0.25);
        float energy = clamp(lick, 0.0, 1.0);
        finalCol = computeRamp(energy);
        alpha = clamp(smoothstep(0.12, 0.56, energy) * baseAndTip + fresnel * 0.2, 0.0, 1.0) * breakup;
      } else {
        float edgeMask = uArchetype == 3.0 ? 1.0 : (1.0 - abs(qUv.x - 0.5) * 1.45) * smoothstep(1.0, 0.72, qUv.y);
        float tongues = smoothstep(0.18, 0.85, n * 0.85 + (1.0 - qUv.y) * 0.36 + fresnel * 0.35) * clamp(edgeMask, 0.0, 1.0);
        float dissolve = step(uDissolveEdge * 0.52, n + (1.0 - qUv.y) * 0.25);
        float energy = clamp(tongues * 0.92 + fresnel * 0.35, 0.0, 1.0);
        finalCol = computeRamp(energy);
        alpha = clamp(smoothstep(0.12, 0.65, tongues) + fresnel * 0.25, 0.0, 1.0) * dissolve;
      }
    }

    // ------------------------------------------------------------------
    // 4: WIND SPHERE
    // ------------------------------------------------------------------
    if (uArchetype == 4.0) {
      archMatched = true;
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
    if (uArchetype == 5.0) {
      archMatched = true;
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
    // 6: EARTH BENDING & 40: VULCAN ERUPTION & 51: EARTHQUAKE
    // ------------------------------------------------------------------
    if (uArchetype == 6.0 || uArchetype == 40.0 || uArchetype == 51.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(1.2, 1.5));
      float rock = fbm(qUv * 8.0 + vec2(0.0, uArchetype == 40.0 ? -uTime * 0.8 : 0.0));
      float glowVein = smoothstep(0.50, 0.68, 1.0 - abs(rock - 0.5) * 4.5) * (1.0 - qUv.y * 0.45);
      if (uArchetype == 51.0 && uSubRole > 0.5 && uSubRole < 1.5) {
        // Directional Earthquake jagged glowing golden-amber ground fissure (matches eathquake.gif)
        float zig = (fbm(vec2(qUv.x * 14.0, 1.7)) - 0.5) * 0.42 + sin(qUv.x * 26.0) * 0.07;
        float distC = abs((qUv.y - 0.5) * 2.0 + zig);
        float lenMask = smoothstep(0.0, 0.06, qUv.x) * smoothstep(1.0, 0.9, qUv.x);
        float coreCrack = 1.0 - smoothstep(0.04, 0.24, distC);
        float rimGlow = (1.0 - smoothstep(0.14, 0.78, distC)) * (0.65 + 0.35 * fbm(vec2(qUv.x * 18.0 - uTime * 3.0, qUv.y * 8.0)));
        float sideBranch = smoothstep(0.76, 0.92, fbm(vec2(qUv.x * 22.0, qUv.y * 12.0))) * (1.0 - smoothstep(0.2, 0.95, distC));
        float e = clamp(coreCrack * 1.15 + rimGlow * 0.72 + sideBranch * 0.55, 0.0, 1.0);
        vec3 amberCol = mix(uSecondaryColor, uPrimaryColor, posterize(clamp(rimGlow + sideBranch, 0.0, 1.0)));
        finalCol = mix(amberCol, uAccentColor, posterize(clamp(coreCrack * 1.1, 0.0, 1.0)));
        alpha = clamp(e * lenMask, 0.0, 1.0);
      } else {
        finalCol = mix(mix(uSecondaryColor, uPrimaryColor, posterize(rock)), uAccentColor, posterize(glowVein));
        alpha = 1.0;
      }
    }

    // ------------------------------------------------------------------
    // 7, 13, 14, 18, 19: GHOST TRAILS / WATER BENDING RIBBON / SPIRALS
    // ------------------------------------------------------------------
    if (uArchetype == 7.0 || uArchetype == 13.0 || uArchetype == 14.0 || uArchetype == 18.0 || uArchetype == 19.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(3.0, 1.2));
      float flow = qUv.x * 5.0 - uTime * 2.6 * dirSign;
      float n = fbm(vec2(flow, qUv.y * 5.0));
      float edgeCore = 1.0 - abs(qUv.y - 0.5) * 2.0;
      if (uArchetype == 13.0) {
        // Circling Ghost Trail: crisp leading blade tip -> wispy fading ribbon tail
        float tailFade = smoothstep(0.0, 0.88, qUv.x);
        float wisps = smoothstep(0.18, 0.88, edgeCore * 0.9 + n * 0.55);
        float leadEdge = smoothstep(0.78, 1.0, qUv.x) * edgeCore;
        float energy = clamp(wisps * 0.72 + leadEdge * 0.65, 0.0, 1.0);
        finalCol = computeRamp(energy);
        alpha = clamp(wisps * tailFade, 0.0, 1.0);
      } else if (uArchetype == 14.0) {
        // Directional Ghost / Energy Lance Trail
        float stream = qUv.y * 6.0 - uTime * 5.0 * dirSign;
        float ghostStreak = fbm(vec2(qUv.x * 8.0, stream));
        float tip = smoothstep(0.0, 0.15, qUv.y) * smoothstep(1.0, 0.85, qUv.y);
        float chevrons = 0.55 + 0.45 * sin((qUv.y * 10.0 - abs(qUv.x - 0.5) * 6.0) - uTime * 12.0 * dirSign);
        float energy = clamp(ghostStreak * 0.6 + chevrons * 0.45 + fresnel * 0.4, 0.0, 1.0);
        finalCol = computeRamp(energy);
        alpha = clamp((0.35 + energy * 0.65) * tip, 0.0, 1.0);
      } else if (uArchetype == 7.0) {
        // Sculpted Water Bending cresting wave with white-foam edges
        float caustic = fbm(vec2(flow * 1.4, qUv.y * 6.0));
        float foamEdge = smoothstep(0.62, 0.96, abs(qUv.y - 0.5) * 2.0) + smoothstep(0.68, 0.95, caustic);
        float energy = clamp(0.35 + caustic * 0.5 + foamEdge * 0.5, 0.0, 1.0);
        finalCol = mix(computeRamp(energy), uAccentColor, posterize(clamp(foamEdge, 0.0, 1.0)) * 0.8);
        alpha = clamp(0.65 + foamEdge * 0.35, 0.0, 1.0);
      } else {
        float streak = smoothstep(0.16, 0.85, edgeCore * 0.85 + n * 0.5);
        float energy = clamp(streak * (0.65 + 0.35 * sin(flow * 5.0)) + edgeCore * 0.4, 0.0, 1.0);
        finalCol = computeRamp(energy);
        alpha = clamp(streak, 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 8, 9, 17, 27: GEYSER, MULTI GEYSE, TORNADO, SPIRAL TORNADO
    // ------------------------------------------------------------------
    if (uArchetype == 8.0 || uArchetype == 9.0 || uArchetype == 17.0 || uArchetype == 27.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.2, 2.4));
      float twist = qUv.x * 5.0 + qUv.y * (1.8 + uSwirl * 0.4);
      float scrollY = qUv.y * 5.0 - uTime * 3.0 * dirSign;
      float n = fbm(vec2(twist, scrollY));
      float windStreaks = smoothstep(0.32, 0.9, sin(twist * 4.5 + n * 4.2 - uTime * 6.0) * 0.5 + 0.5);
      float hydroCrest = (uArchetype == 8.0 || uArchetype == 9.0) ? smoothstep(0.7, 0.98, qUv.y) * 0.55 : 0.0;
      float endFade = smoothstep(0.0, 0.1, qUv.y) * smoothstep(1.0, 0.8, qUv.y);
      float energy = clamp(n * 0.58 + windStreaks * 0.48 + fresnel * 0.38 + hydroCrest, 0.0, 1.0);
      finalCol = computeRamp(energy);
      alpha = clamp(smoothstep(0.16, 0.74, energy) * endFade, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 10, 11, 32, 33: LASERS & GATLING LASER / PROJECTILE
    // ------------------------------------------------------------------
    if (uArchetype == 10.0 || uArchetype == 11.0 || uArchetype == 32.0 || uArchetype == 33.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(1.5, 4.0));
      float pulse = 0.82 + 0.18 * sin(qUv.y * 20.0 - uTime * 18.0 * dirSign);
      float coreBand = smoothstep(0.28, 0.95, 1.0 - abs(qUv.x - 0.5) * 0.85);
      float streak = fbm(vec2(qUv.x * 7.0, qUv.y * 10.0 - uTime * 6.0 * dirSign));
      float tipFade = uArchetype >= 32.0 ? smoothstep(0.0, 0.12, qUv.y) * smoothstep(1.0, 0.84, qUv.y) : 1.0;
      float energy = clamp(coreBand * 0.68 + streak * 0.45 + fresnel * 0.42, 0.0, 1.0) * pulse;
      finalCol = computeRamp(energy);
      alpha = clamp((0.45 + energy * 0.62) * tipFade, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 12: LASER BLAST (UNEVEN FLUTED TURBULENT BLOW BLAST)
    // ------------------------------------------------------------------
    if (uArchetype == 12.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(1.8, 3.6));
      float blastNoise = fbm(vec2(qUv.x * 6.0, qUv.y * 8.0 - uTime * 8.5 * dirSign));
      float shockChevron = 0.72 + 0.28 * sin(qUv.y * 18.0 - abs(qUv.x - 0.5) * 10.0 - uTime * 24.0 * dirSign);
      float coreStreaks = smoothstep(0.22, 0.88, blastNoise * 0.75 + fresnel * 0.5) * shockChevron;
      float tipFade = smoothstep(0.0, 0.06, qUv.y) * smoothstep(1.0, 0.88, qUv.y);
      finalCol = computeRamp(coreStreaks);
      alpha = clamp((0.36 + coreStreaks * 0.68) * tipFade, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 15, 16: CHARGE BLAST & BLAST DOME (with cel dissolve erosion)
    // ------------------------------------------------------------------
    if (uArchetype == 15.0 || uArchetype == 16.0) {
      archMatched = true;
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
    if (uArchetype == 22.0) {
      archMatched = true;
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
    if (uArchetype == 23.0) {
      archMatched = true;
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
    if (uArchetype == 24.0 || uArchetype == 25.0 || uArchetype == 41.0) {
      archMatched = true;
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
    if (uArchetype == 26.0 || uArchetype == 35.0 || uArchetype == 36.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.0, 3.5));
      float strobe = 0.68 + 0.32 * step(0.32, hash21(vec2(floor(uTime * 26.0), floor(qUv.y * 12.0))));
      float spine = 1.0 - abs(qUv.x - 0.5) * 1.15;
      float crackle = fbm(vec2(qUv.x * 9.0, qUv.y * 11.0 - uTime * 9.0 * dirSign));
      float plasma = smoothstep(0.2, 0.94, spine * 0.68 + crackle * 0.48 + fresnel * 0.45);
      float energy = clamp(plasma * strobe, 0.0, 1.0);
      finalCol = computeRamp(energy);
      alpha = clamp(energy * 0.96, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 29, 30, 31: WATER RIPPLE / SIGNAL WAVE / ZIG-ZAG WAVE
    // ------------------------------------------------------------------
    if (uArchetype == 29.0 || uArchetype == 30.0 || uArchetype == 31.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(1.5, 1.5));
      if (uArchetype == 29.0) {
        vec2 c = (qUv - 0.5) * 2.0;
        float r = length(c);
        float rings = smoothstep(0.35, 0.95, sin(r * 18.0 - uTime * 6.0 * dirSign));
        float edgeFade = (1.0 - smoothstep(0.7, 1.0, r)) * smoothstep(0.05, 0.22, r);
        finalCol = computeRamp(rings);
        alpha = clamp(rings * edgeFade, 0.0, 1.0);
      } else if (uArchetype == 31.0) {
        // Zig-Zag Wave: amplified Swirl, Turbulence, Bloom, and Surface Blending responsiveness
        float swirlShift = qUv.x * (2.5 + uSwirl * 3.2) - uTime * (4.0 + uSwirl * 1.8) * dirSign;
        float turbNoise = fbm(vec2(qUv.x * (6.0 + uTurbulence * 12.0) - uTime * 5.5 * dirSign, qUv.y * 5.0 + swirlShift * 0.25));
        float warpY = abs((qUv.y - 0.5) + (turbNoise - 0.5) * (0.18 + uTurbulence * 0.55) + sin(swirlShift * 2.2) * (0.04 + uSwirl * 0.055));
        float pulse = smoothstep(0.48, 0.06, warpY);
        float travel = 0.42 + 0.58 * sin(qUv.x * (12.0 + uSwirl * 4.5) - uTime * (9.0 + abs(uScrollSpeed) * 2.0) * dirSign + turbNoise * 4.2);
        float energy = clamp(pulse * travel + fresnel * (0.38 + uTurbulence * 0.28) + turbNoise * uTurbulence * 0.35, 0.0, 1.0);
        finalCol = computeRamp(energy);
        if (uBlendMode > 0.5 && uBlendMode < 1.5) {
          // alpha_cutout: crisp opaque graphic band with dark outline edge
          float cutMask = step(max(0.22, uAlphaCutout + 0.14), energy);
          finalCol = mix(uSecondaryColor * 0.45, finalCol, smoothstep(0.28, 0.62, energy));
          alpha = cutMask;
        } else if (uBlendMode >= 1.5) {
          // translucent: soft layered smoky plasma ribbon
          alpha = clamp(energy * 0.62, 0.0, 0.72);
        } else {
          // additive: punchy high-bloom core
          finalCol *= (1.18 + max(0.0, uEmissiveBoost - 1.0) * 0.45);
          alpha = clamp(energy * 1.05, 0.0, 1.0);
        }
      } else {
        // Signal Flare / Signal Wave with swirl & turbulence ripple modulation
        float flareTurb = (fbm(vec2(qUv.x * 8.0 + uTime * 2.5, qUv.y * 6.0 - uTime * 2.0)) - 0.5) * uTurbulence * 0.45;
        float flareSwirl = sin(qUv.x * (10.0 + uSwirl * 4.0) - uTime * 8.0 * dirSign) * (0.08 + uSwirl * 0.04);
        float pulse = smoothstep(0.2, 0.95, 1.0 - abs(qUv.y - 0.5 + flareTurb + flareSwirl) * 1.8);
        float travel = 0.6 + 0.4 * sin(qUv.x * (14.0 + uSwirl * 3.0) - uTime * 10.0 * dirSign);
        float energy = clamp(pulse * travel + fresnel * 0.42, 0.0, 1.0);
        finalCol = computeRamp(energy);
        alpha = clamp(energy, 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 34: RADIATION (TREFOIL / IONIZING HAZARD)
    // ------------------------------------------------------------------
    if (uArchetype == 34.0) {
      archMatched = true;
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
    if (uArchetype == 37.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.2, 3.2));
      float n = fbm(vec2(qUv.x * 7.0 + sin(qUv.y * 8.0) * 0.4, qUv.y * 6.5 - uTime * 6.8 * dirSign));
      float lick = 0.5 + 0.5 * sin(qUv.x * 18.0 + n * 4.0 - uTime * 9.0 * dirSign);
      float coreHeat = smoothstep(0.18, 0.92, n * 0.72 + lick * 0.25 + (1.0 - qUv.y) * 0.35 + fresnel * 0.32);
      float edgeFade = smoothstep(0.0, 0.07, qUv.y) * smoothstep(1.0, 0.74, qUv.y);
      float erode = step(uDissolveEdge * 0.48, n + (1.0 - qUv.y) * 0.2);
      finalCol = computeRamp(coreHeat);
      alpha = clamp(coreHeat * edgeFade * 0.95 * erode, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 42: FLEEN (DIZZY FLY DOTTED MOTION TRAIL)
    // ------------------------------------------------------------------
    if (uArchetype == 42.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(4.0, 1.0));
      float dash = step(0.45, fract(qUv.x * 16.0 - uTime * 4.5 * dirSign));
      float tailMask = smoothstep(0.0, 0.15, qUv.x);
      finalCol = computeRamp(0.75 + 0.25 * dash);
      alpha = clamp(dash * tailMask, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 43: STATIC MAGIC CIRCLE (COMPLETELY STATIC HORIZONTAL RUNE DISC)
    // ------------------------------------------------------------------
    if (uArchetype == 43.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(1.0, 1.0));
      vec2 c = (qUv - 0.5) * 2.0;
      float r = length(c);
      float ang = atan(c.y, c.x);

      float outerRing = smoothstep(0.045, 0.01, abs(r - 0.86));
      float midRing = smoothstep(0.04, 0.01, abs(r - 0.62));
      float innerRing = smoothstep(0.035, 0.01, abs(r - 0.30));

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
    if (uArchetype == 44.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.0, 1.8));
      float rockCrust = fbm(vec2(qUv.x * 6.5, qUv.y * 6.5 - uTime * 2.6));
      float magmaCracks = smoothstep(0.38, 0.64, 1.0 - abs(rockCrust - 0.48) * 3.8);
      float flameSheath = clamp(fresnel * 1.45 + fbm(qUv * 8.0 - vec2(0.0, uTime * 4.8)) * 0.65, 0.0, 1.0);
      vec3 rockDark = mix(vec3(0.07, 0.03, 0.02), uSecondaryColor, 0.45);
      vec3 rockLit = mix(rockDark, uPrimaryColor, posterize(magmaCracks));
      finalCol = mix(rockLit, uAccentColor, posterize(flameSheath * 0.85));
      alpha = uSubRole > 0.5 ? clamp(flameSheath * 0.88, 0.0, 1.0) : 1.0;
    }

    // ------------------------------------------------------------------
    // 45: GROUND SMASH (KINETIC TECTONIC BEDROCK BOULDER)
    // ------------------------------------------------------------------
    if (uArchetype == 45.0) {
      archMatched = true;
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
    if (uArchetype == 46.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.0, 4.0));
      float flow = qUv.y * 8.0 - uTime * 16.0 * dirSign;
      float plasmaStreaks = fbm(vec2(qUv.x * 7.0, flow));
      float ribbon = smoothstep(0.25, 0.92, sin(qUv.x * 12.0 + plasmaStreaks * 3.0) * 0.5 + 0.5);
      float energy = clamp(ribbon * 0.55 + plasmaStreaks * 0.4 + fresnel * 0.45, 0.0, 1.0);
      finalCol = computeRamp(energy);
      alpha = clamp(0.35 + energy * 0.55, 0.0, 0.92);
    }

    // ------------------------------------------------------------------
    // 47 & 48: AURA BLAST & AURA CHARGE
    // ------------------------------------------------------------------
    if (uArchetype == 47.0 || uArchetype == 48.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.2, 2.2));
      if (uArchetype == 48.0) {
        // Aura Charge: nested jagged serrated flame mantle anchored at ground, rising & dissolving from bottom up at end
        float rise = qUv.y * 5.2 - uTime * 3.6 * dirSign;
        float ki = fbm(vec2(qUv.x * 9.0, rise));
        float streaks = 0.5 + 0.5 * sin(qUv.x * 44.0 + ki * 2.4 - uTime * 5.0);
        float bottomAnchor = smoothstep(0.0, 0.07, qUv.y);
        float erodeCut = max(0.0, (uProgress - 0.58) / 0.42) * 1.08;
        float bottomErode = step(erodeCut, qUv.y + (ki - 0.35) * 0.24);
        float topFade = smoothstep(1.0, 0.82, qUv.y);
        float roleBias = uSubRole > 0.5 ? 0.32 : 0.08;
        float energy = clamp(ki * 0.55 + streaks * 0.4 + fresnel * 0.36 + roleBias, 0.0, 1.0);
        finalCol = computeRamp(energy);
        alpha = clamp(smoothstep(0.14, 0.68, energy) * bottomAnchor * bottomErode * topFade, 0.0, 1.0);
      } else if (uSubRole > 3.5) {
        // Aura Blast outer billowing smoky cloud lobes (opaque-feel cel smoke cluster)
        float n = fbm(qUv * 5.2 + vec2(uTime * 0.6, -uTime * 0.8));
        float sunDot = dot(nrm, normalize(vec3(0.45, 0.86, 0.35))) * 0.5 + 0.5;
        float erodeThresh = smoothstep(0.45, 0.98, uProgress) * (0.58 + uDissolveEdge * 0.55);
        float rimGlow = pow(max(0.0, 1.0 - sunDot), 1.4) * (1.0 - smoothstep(0.0, 0.65, uProgress));
        vec3 darkMaroon = mix(vec3(0.14, 0.03, 0.08), uSecondaryColor * 0.55, 0.5);
        vec3 litSmoke = mix(darkMaroon, uPrimaryColor, posterize(clamp(sunDot * 0.55 + rimGlow * 0.65 + n * 0.25, 0.0, 1.0)));
        finalCol = mix(litSmoke, uAccentColor, posterize(rimGlow * 0.45));
        alpha = step(erodeThresh, n + (1.0 - uProgress) * 0.32) * (1.0 - smoothstep(0.84, 1.0, uProgress));
      } else {
        // Aura Blast hot inner core clusters & expanding orbital torus rings
        float rise = qUv.y * 5.0 - uTime * 4.8 * dirSign;
        float ki = fbm(vec2(qUv.x * 6.0, rise));
        float ringFlash = uSubRole > 0.5 ? 0.35 : 0.0;
        float erode = step(smoothstep(0.55, 0.98, uProgress) * 0.68, ki + (1.0 - uProgress) * 0.35);
        float energy = clamp(ki * 0.65 + fresnel * 0.55 + ringFlash + (1.0 - uProgress) * 0.3, 0.0, 1.0);
        finalCol = computeRamp(energy);
        alpha = clamp(energy * erode * (1.0 - smoothstep(0.82, 1.0, uProgress)), 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 50: ENERGY DISC (SERRATED CHAKRAM PLASMA RINGS)
    // ------------------------------------------------------------------
    if (uArchetype == 50.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(1.4, 1.4));
      vec2 c = (qUv - 0.5) * 2.0;
      float r = length(c);
      float ang = atan(c.y, c.x) - uTime * 8.0 * dirSign;
      float sawStreaks = 0.5 + 0.5 * sin(ang * 12.0 + r * 6.0);
      float hotRim = smoothstep(0.45, 0.9, r) * (1.0 - smoothstep(0.95, 1.1, r));
      float innerRing = smoothstep(0.08, 0.01, abs(r - 0.42));
      float energy = clamp(hotRim * 0.75 + sawStreaks * 0.45 + innerRing + fresnel * 0.35, 0.0, 1.0);
      finalCol = computeRamp(energy);
      alpha = clamp(energy * smoothstep(0.15, 0.32, r), 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 52: LAVA BUBBLES (MOLTEN CRUST VEINS + POPPING GLOW BLISTERS)
    // ------------------------------------------------------------------
    if (uArchetype == 52.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(1.6, 1.6));
      float n = fbm(qUv * 6.0 + vec2(0.0, -uTime * 1.2 * dirSign));
      float magma = smoothstep(0.25, 0.88, n + fresnel * 0.5);
      vec3 crust = mix(uSecondaryColor * 0.5, uPrimaryColor, posterize(magma));
      finalCol = mix(crust, uAccentColor, posterize(smoothstep(0.68, 0.95, magma + fresnel * 0.3)));
      alpha = 1.0;
    }

    // ------------------------------------------------------------------
    // 53: ACID TORNADO (CORROSIVE WIDE WIND SLASH RIBBON BANDS)
    // ------------------------------------------------------------------
    if (uArchetype == 53.0) {
      archMatched = true;
      // Dedicated Fluid Acid Tornado PSM: glossy white-green corrosive liquid crescent coils
      vec2 qUv = snapUv(vUv, vec2(3.2, 2.2));
      float flow = qUv.x * 7.5 - uTime * (4.6 + abs(uScrollSpeed) * 0.5) * dirSign;
      float fluid = fbm(vec2(flow, qUv.y * 4.2 + sin(flow * 0.7) * 0.35));
      float streak = 0.5 + 0.5 * sin(qUv.y * 14.0 + fluid * 5.0 - uTime * 3.0);
      float edgeBand = 1.0 - abs(qUv.y - 0.5) * 1.72;
      float liquidMask = smoothstep(0.18, 0.78, edgeBand + (fluid - 0.42) * 0.58);
      float tipTaper = smoothstep(0.0, 0.12, qUv.x) * smoothstep(1.0, 0.86, qUv.x);
      float dripCut = step(0.24, fluid * 0.75 + edgeBand * 0.55);
      float specRim = smoothstep(0.68, 0.96, streak * 0.65 + edgeBand * 0.5 + (uSubRole > 0.5 ? 0.2 : 0.0));
      vec3 acidCol = mix(computeRamp(clamp(0.32 + fluid * 0.65, 0.0, 1.0)), uAccentColor, posterize(specRim * 0.85));
      finalCol = acidCol;
      alpha = clamp(liquidMask * tipTaper * dripCut * (0.85 + fresnel * 0.15), 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 54: AURA SPHERE (LUMINOUS HORIZONTAL BANDED ORB -> CIRCLING WINDS)
    // ------------------------------------------------------------------
    if (uArchetype == 54.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.2, 2.0));
      float windBand = fbm(vec2(qUv.x * 5.0 - uTime * 3.8 * dirSign, qUv.y * 8.0));
      float hStripes = 0.5 + 0.5 * sin(qUv.y * 22.0 + windBand * 4.0 - uTime * 3.2);
      if (uSubRole < 0.5) {
        // Core sphere smoothly dissolves into horizontal circling wind bands after midpoint
        float dissolveOut = smoothstep(0.48, 0.94, uProgress);
        float survive = smoothstep(dissolveOut - 0.12, dissolveOut + 0.18, hStripes * 0.65 + windBand * 0.55);
        float energy = clamp(fresnel * 0.68 + hStripes * 0.38 + windBand * 0.32, 0.0, 1.0);
        finalCol = computeRamp(energy);
        alpha = clamp((0.35 + energy * 0.65) * survive * (1.0 - smoothstep(0.86, 1.0, uProgress)), 0.0, 1.0);
      } else {
        // Circling wind slash arcs & ground ripple
        float edge = 1.0 - abs(qUv.y - 0.5) * 1.75;
        float arcMask = smoothstep(0.08, 0.82, edge + windBand * 0.4);
        float energy = clamp(arcMask * 0.82 + fresnel * 0.3, 0.0, 1.0);
        finalCol = computeRamp(energy);
        alpha = clamp(arcMask * 0.92, 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 55: BULLET ROW / BULLET SPARKLE / BURST (CRACK BASE + THIN NEEDLE EXPLOSION)
    // ------------------------------------------------------------------
    if (uArchetype == 55.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(1.8, 3.6));
      if (uSubRole > 3.5) {
        // Charred dark radial fracture slivers at bullet impact site
        float emberRim = smoothstep(0.45, 0.04, qUv.y);
        vec3 charred = mix(vec3(0.08, 0.04, 0.03), uSecondaryColor * 0.42, 0.45);
        finalCol = mix(charred, uPrimaryColor, posterize(emberRim * 0.75));
        alpha = clamp(smoothstep(1.0, 0.72, qUv.y) * (1.0 - smoothstep(0.76, 1.0, uProgress)), 0.0, 0.95);
      } else {
        // Thin fiery needle explosion plume / delayed burst plasma dart
        float n = fbm(vec2(qUv.x * 7.0, qUv.y * 6.0 - uTime * 9.0 * dirSign));
        float rootHot = smoothstep(0.55, 0.02, qUv.y);
        float tipFade = smoothstep(1.0, 0.78, qUv.y) * smoothstep(0.0, 0.08, qUv.y);
        float roleBoost = uSubRole > 0.5 ? 0.28 : 0.0;
        float energy = clamp(rootHot * 0.65 + n * 0.52 + fresnel * 0.32 + roleBoost, 0.0, 1.0);
        finalCol = computeRamp(energy);
        alpha = clamp((0.42 + energy * 0.58) * tipFade, 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 56: CIRCUIT BREAK & TESLA CIRCUIT (FRACTAL ELECTRIC ARCH & SPARKS)
    // ------------------------------------------------------------------
    if (uArchetype == 56.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(3.0, 4.0));
      float strobe = 0.75 + 0.25 * step(0.28, hash21(vec2(floor(uTime * 28.0), floor(qUv.y * 14.0))));
      float crackle = fbm(vec2(qUv.x * 8.0, qUv.y * 10.0 - uTime * 11.0 * dirSign));
      float apexSplit = smoothstep(0.55, 0.98, uProgress) * 0.62;
      float archSurvive = step(apexSplit, crackle + abs(qUv.y - 0.5) * 0.45);
      float energy = clamp((0.62 + crackle * 0.42 + fresnel * 0.35 + (uSubRole > 0.5 ? 0.24 : 0.0)) * strobe, 0.0, 1.0);
      finalCol = uSubRole > 0.5 && uSubRole < 1.5
        ? mix(uAccentColor, vec3(0.22, 0.85, 0.98), 0.55)
        : computeRamp(energy);
      alpha = clamp(energy * archSurvive * (1.0 - smoothstep(0.84, 1.0, uProgress)), 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 57: CONSECUTIVE PUNCHES & IMPACT PUNCH (CONTOURED SONIC SHOCK FISTS)
    // ------------------------------------------------------------------
    if (uArchetype == 57.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.2, 2.4));
      float noseShock = smoothstep(0.52, 0.96, qUv.y);
      float streak = fbm(vec2(qUv.x * 12.0, qUv.y * 5.0 - uTime * 14.0 * dirSign));
      float tailMask = smoothstep(0.04, 0.48, qUv.y);
      float speedLines = 0.55 + 0.45 * sin(qUv.x * 32.0 + streak * 2.5);
      float energy = clamp(noseShock * 0.75 + streak * 0.45 * speedLines + fresnel * 0.4, 0.0, 1.0);
      finalCol = computeRamp(energy);
      alpha = clamp(energy * tailMask * 0.95, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 58: ELECTRIC STAR / WHITE STAR / STAR GLOW (CRISP 6-AXIS + FLARE)
    // ------------------------------------------------------------------
    if (uArchetype == 58.0) {
      archMatched = true;
      vec2 qUv = mix(vUv, snapUv(vUv, vec2(3.0, 3.0)), 0.35);
      vec2 c = (qUv - 0.5) * 2.0;
      float r = length(c);
      float taperH = max(0.042, 0.24 * pow(max(0.0, 1.0 - abs(c.x)), 0.85));
      float taperV = max(0.042, 0.24 * pow(max(0.0, 1.0 - abs(c.y)), 0.85));
      float armH = (1.0 - smoothstep(0.012, taperH, abs(c.y))) * (1.0 - smoothstep(0.75, 1.0, abs(c.x)));
      float armV = (1.0 - smoothstep(0.012, taperV, abs(c.x))) * (1.0 - smoothstep(0.75, 1.0, abs(c.y)));
      float core = smoothstep(0.46, 0.04, r);
      float halo = smoothstep(0.76, 0.12, r) * 0.26;
      float rotRays = uSubRole > 0.5 ? 0.0 : (0.5 + 0.5 * sin(atan(c.y, c.x) * 8.0 + uTime * 1.5 * dirSign)) * 0.25 * (1.0 - smoothstep(0.35, 0.85, r));
      float energy = clamp(core + max(armH, armV) * 0.95 + halo + rotRays, 0.0, 1.0);
      finalCol = mix(computeRamp(energy), uAccentColor, smoothstep(0.52, 0.94, energy));
      alpha = clamp(energy * (1.0 - smoothstep(0.86, 1.0, max(abs(c.x), abs(c.y)))), 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 59: FIRE COLUMN SINGLE & DIRECTIONAL (CYLINDRICAL ROARING FLAME PILLAR)
    // ------------------------------------------------------------------
    if (uArchetype == 59.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.2, 3.2));
      float rise = qUv.y * 5.2 - uTime * 5.2 * dirSign;
      float fire = fbm(vec2(qUv.x * 7.0, rise));
      float crownCut = smoothstep(1.0, 0.80, qUv.y);
      float lateRiseErode = smoothstep(0.70, 0.99, uProgress) * 0.72;
      float survive = step(lateRiseErode, fire + (1.0 - qUv.y) * 0.38);
      float roleHot = uSubRole > 0.5 ? 0.34 : 0.1;
      float energy = clamp(0.36 + fire * 0.58 + (1.0 - qUv.y) * 0.34 + fresnel * 0.25 + roleHot, 0.0, 1.0);
      finalCol = computeRamp(energy);
      alpha = clamp(smoothstep(0.08, 0.56, energy) * smoothstep(0.0, 0.05, qUv.y) * crownCut * survive, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 60: FIREPLACE SMOKE UPWARDS (BILLOWING CEL-SHADED SMOKE COLUMN)
    // ------------------------------------------------------------------
    if (uArchetype == 60.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(1.4, 1.4));
      float smokeNoise = fbm(qUv * 5.2 + vec2(0.0, -uTime * 1.1 * dirSign));
      float sunDot = dot(nrm, normalize(vec3(0.45, 0.86, 0.35))) * 0.5 + 0.5;
      float band = posterize(clamp(sunDot * 0.78 + smokeNoise * 0.28, 0.0, 1.0));
      vec3 darkSmoke = mix(vec3(0.11, 0.12, 0.15), uSecondaryColor * 0.55, 0.55);
      vec3 lightSmoke = mix(uPrimaryColor * 0.75, uAccentColor, 0.38);
      finalCol = mix(darkSmoke, lightSmoke, band);
      float ageErode = smoothstep(0.55, 0.98, uProgress) * 0.72;
      alpha = clamp(step(ageErode, smokeNoise + 0.25) * (0.85 - uProgress * 0.25), 0.0, 0.92);
    }

    // ------------------------------------------------------------------
    // 61: GLASS FLOOR (SHATTERING 3D CRYSTALLINE SHARDS + GROUND CAUSTICS)
    // ------------------------------------------------------------------
    if (uArchetype == 61.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(1.4, 1.4));
      float facet = abs(dot(nrm, viewDir));
      float glint = smoothstep(0.52, 0.92, fresnel * 0.85 + (1.0 - facet) * 0.55);
      if (uSubRole > 0.5) {
        // Ground shatter crack ring
        vec2 c = (qUv - 0.5) * 2.0;
        float r = length(c);
        float crack = fbm(c * 7.0);
        float line = smoothstep(0.08, 0.01, abs(fract(crack * 3.0) - 0.5));
        float energy = clamp(line * 0.75 + fresnel * 0.45, 0.0, 1.0);
        finalCol = computeRamp(energy);
        alpha = clamp(energy * (1.0 - smoothstep(0.8, 1.0, r)) * (1.0 - smoothstep(0.65, 1.0, uProgress)), 0.0, 0.9);
      } else {
        float energy = clamp(0.42 + glint * 0.65, 0.0, 1.0);
        finalCol = mix(computeRamp(energy), uAccentColor, posterize(glint));
        alpha = clamp((0.68 + glint * 0.32) * (1.0 - smoothstep(0.75, 1.0, uProgress)), 0.0, 0.95);
      }
    }

    // ------------------------------------------------------------------
    // 62: ICE SPIKES (FACETED CRYSTALLINE GLACIAL SPIRES)
    // ------------------------------------------------------------------
    if (uArchetype == 62.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(1.5, 2.5));
      float frost = fbm(qUv * 6.0);
      float ridge = 1.0 - abs(qUv.x - 0.5) * 2.0;
      float prism = smoothstep(0.4, 0.9, ridge * 0.8 + frost * 0.4 + fresnel * 0.7);
      finalCol = mix(mix(uSecondaryColor, uPrimaryColor, posterize(frost)), uAccentColor, posterize(prism));
      alpha = clamp(0.75 + prism * 0.25, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 63: IMPACT (CRISP SPIKY STARBURST RING + RADIAL SPEED LINES)
    // ------------------------------------------------------------------
    if (uArchetype == 63.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(1.5, 1.5));
      vec2 c = (qUv - 0.5) * 2.0;
      float r = length(c);
      float rays = 0.55 + 0.45 * sin(atan(c.y, c.x) * 18.0);
      float breakup = step(smoothstep(0.55, 0.98, uProgress) * 0.75, rays * 0.65 + (1.0 - r * 0.5));
      float energy = clamp(0.58 + fresnel * 0.45 + (uSubRole > 0.5 ? 0.3 : 0.15), 0.0, 1.0);
      finalCol = computeRamp(energy);
      alpha = clamp(energy * breakup * (1.0 - smoothstep(0.72, 1.0, uProgress)), 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 64: LAVA DROPLET (FLUID MOLTEN SPLASH + GLOWING CRESCENT RIMS)
    // ------------------------------------------------------------------
    if (uArchetype == 64.0) {
      archMatched = true;
      // Separated fluid molten bubble & crescent liquid splash arcs
      vec2 qUv = snapUv(vUv, vec2(2.4, 2.2));
      float fluid = fbm(vec2(qUv.x * 6.0 - uTime * 2.4 * dirSign, qUv.y * 4.5 + uTime * 1.8));
      if (uSubRole > 0.5) {
        // Separated curving molten splash wave crescents
        float arcEnv = smoothstep(0.0, 0.14, qUv.x) * smoothstep(1.0, 0.84, qUv.x);
        float crestRim = smoothstep(0.45, 0.95, qUv.y + (fluid - 0.5) * 0.35);
        float cutout = smoothstep(0.18, 0.62, fluid * 0.6 + (1.0 - abs(qUv.y - 0.55) * 1.8) * 0.65);
        vec3 baseMolten = computeRamp(clamp(0.42 + fluid * 0.45 + crestRim * 0.35, 0.0, 1.0));
        finalCol = mix(baseMolten, uAccentColor, posterize(crestRim * 0.8));
        alpha = clamp(arcEnv * cutout * (1.0 - smoothstep(0.84, 1.0, uProgress)), 0.0, 1.0);
      } else {
        // Popping molten core bubble / droplets
        float heat = clamp(0.42 + fluid * 0.42 + fresnel * 0.55, 0.0, 1.0);
        finalCol = mix(computeRamp(heat), uAccentColor, posterize(pow(fresnel, 1.6) * 0.7));
        alpha = clamp((0.82 + heat * 0.18) * (1.0 - smoothstep(0.86, 1.0, uProgress)), 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 65: MEGA DASH & SIDE DUST
    // ------------------------------------------------------------------
    if (uArchetype == 65.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.0, 2.5));
      if (uSubRole > 3.5) {
        // Side Dust: matte cel-shaded opaque directional dust puffs
        float n = fbm(qUv * 4.8 + vec2(-uTime * 1.2, uTime * 0.6));
        float sunDot = dot(nrm, normalize(vec3(0.45, 0.86, 0.35))) * 0.5 + 0.5;
        float erode = step(smoothstep(0.48, 0.98, uProgress) * 0.75, n + 0.25);
        float band = posterize(clamp(sunDot * 0.8 + n * 0.25, 0.0, 1.0));
        finalCol = mix(mix(vec3(0.18, 0.19, 0.22), uSecondaryColor, 0.55), mix(uPrimaryColor, uAccentColor, 0.35), band);
        alpha = clamp(erode * (0.92 - uProgress * 0.25), 0.0, 0.95);
      } else {
        // Mega Dash: aerodynamic forward wind wake breaking into rear wind wisps
        float speedline = 0.5 + 0.5 * sin(qUv.x * 28.0 + fbm(qUv * 7.0) * 3.0);
        float noseBand = smoothstep(0.12, 0.92, qUv.y);
        float rearBreak = step(smoothstep(0.55, 0.98, uProgress) * 0.65, qUv.y * 0.85 + speedline * 0.45);
        float energy = clamp(speedline * 0.42 + noseBand * 0.58 + fresnel * 0.4 + (uSubRole > 0.5 ? 0.28 : 0.0), 0.0, 1.0);
        finalCol = computeRamp(energy);
        alpha = clamp(energy * smoothstep(0.02, 0.22, qUv.y) * rearBreak, 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 66: RAIN (WATER STREAKS, ICE DARTS, LAVA TEARDROPS, WIND FIREBALLS)
    // ------------------------------------------------------------------
    if (uArchetype == 66.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(1.8, 4.0));
      if (uSubRole > 3.5) {
        // Crisp visible falling aqua rain streaks
        float streak = smoothstep(0.02, 0.24, qUv.y) * (1.0 - smoothstep(0.84, 1.0, qUv.y));
        float energy = clamp(0.68 + fresnel * 0.35 + streak * 0.25, 0.0, 1.0);
        finalCol = mix(computeRamp(energy), uAccentColor, 0.42 + fresnel * 0.4);
        alpha = clamp(streak * (0.72 + fresnel * 0.28), 0.0, 0.94);
      } else {
        float flow = fbm(vec2(qUv.x * 5.0, qUv.y * 6.0 - uTime * 8.0 * dirSign));
        float energy = clamp(0.42 + flow * 0.45 + fresnel * 0.5 + (uSubRole > 0.5 ? 0.25 : 0.0), 0.0, 1.0);
        finalCol = computeRamp(energy);
        alpha = clamp(0.65 + energy * 0.35, 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 67: SPARKLES & SPARKLES (DIRECTIONAL)
    // ------------------------------------------------------------------
    if (uArchetype == 67.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(1.6, 1.8));
      if (uSubRole > 2.5 || abs(vLocalPos.z) > 0.25) {
        // Sparkles (Directional) conical jagged golden splinter fan
        float crackle = fbm(vec2(qUv.x * 8.0, qUv.y * 6.0 - uTime * 7.0));
        float tipFade = smoothstep(1.0, 0.72, qUv.y) * smoothstep(0.0, 0.08, qUv.y);
        float energy = clamp(0.65 + crackle * 0.35 + fresnel * 0.25, 0.0, 1.0);
        finalCol = computeRamp(energy);
        alpha = clamp(energy * tipFade, 0.0, 1.0);
      } else {
        vec2 c = (qUv - 0.5) * 2.0;
        float r = length(c);
        float twinkle = 0.5 + 0.5 * sin(uTime * 8.0 + qUv.x * 12.0);
        float starCross = smoothstep(0.08, 0.01, abs(c.x)) * (1.0 - abs(c.y)) + smoothstep(0.08, 0.01, abs(c.y)) * (1.0 - abs(c.x));
        float energy = clamp(starCross * 0.85 + (1.0 - r) * 0.4 + twinkle * 0.3, 0.0, 1.0);
        finalCol = computeRamp(energy);
        alpha = clamp(energy * (1.0 - smoothstep(0.75, 1.0, r)), 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 68: WATER RUN (DIRECTIONAL SURGING HYDRO WAVE TRENCH)
    // ------------------------------------------------------------------
    if (uArchetype == 68.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.5, 4.0));
      float flow = qUv.y * 8.0 - uTime * 4.5 * dirSign;
      float wave = fbm(vec2(qUv.x * 6.0, flow));
      float foam = smoothstep(0.65, 0.95, wave + fresnel * 0.5);
      finalCol = mix(computeRamp(wave), uAccentColor, posterize(foam));
      alpha = clamp(0.7 + foam * 0.3, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 69: THORUS NUKE (MULTI-TIERED UNDERLIT MUSHROOM + HOLLOW RIM EROSION)
    // ------------------------------------------------------------------
    if (uArchetype == 69.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(1.8, 1.6));
      float n = fbm(vec2(qUv.x * 5.0 + uTime * 0.4, qUv.y * 5.0 - uTime * 0.9));
      if (uSubRole > 3.5) {
        // Tiered mushroom cloud discs: dark smoky cap lit orange from underneath, hollowing to rings at end
        float sunDot = dot(nrm, normalize(vec3(0.45, 0.85, 0.35))) * 0.5 + 0.5;
        float underHeat = pow(max(0.0, -nrm.y), 1.35) * (1.0 - smoothstep(0.2, 0.85, uProgress));
        float hollowFade = smoothstep(0.58, 0.98, uProgress);
        float rimBand = mix(1.0, smoothstep(0.32, 0.78, fresnel + 0.15 * n), hollowFade);
        vec3 capDark = mix(vec3(0.14, 0.08, 0.06), uSecondaryColor * 0.5, 0.55);
        vec3 capLit = mix(capDark, uPrimaryColor, posterize(clamp(underHeat * 1.15 + sunDot * 0.25 + n * 0.15, 0.0, 1.0)));
        finalCol = mix(capLit, uAccentColor, posterize(underHeat * 0.55));
        alpha = clamp(rimBand * (1.0 - smoothstep(0.88, 1.0, uProgress)), 0.0, 1.0);
      } else {
        // Hot explosion core orb, fiery stem & thin expanding ground torus ring
        float heat = clamp(n * 0.55 + fresnel * 0.5 + (1.0 - uProgress * 0.45) * 0.4, 0.0, 1.0);
        finalCol = computeRamp(heat);
        alpha = clamp(smoothstep(0.12, 0.72, heat) * (1.0 - smoothstep(0.82, 1.0, uProgress)), 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 70: ACID HAZARD (NEON SLIME RING WITH CONTOUR OUTLINES)
    // ------------------------------------------------------------------
    if (uArchetype == 70.0) {
      archMatched = true;
      // Static Acid Hazard puddle with bubbles & reactive entity/particle ripples
      vec2 qUv = snapUv(vUv, vec2(2.2, 2.2));
      vec2 c = (qUv - 0.5) * 2.0;
      float r = length(c);
      float flow = fbm(vec2(qUv.x * 6.0 + uTime * 0.45, qUv.y * 6.0 - uTime * 0.4));
      float contour = abs(flow - 0.5) * 2.0;
      float darkInk = smoothstep(0.18, 0.04, contour);
      // Ambient gentle bubble ripple + strong reactive ripple on entity/particle overlap (uImpactPulse)
      float reactiveWave = sin(r * 22.0 - uTime * 11.0) * 0.5 + 0.5;
      float reactiveRing = smoothstep(0.72, 0.98, reactiveWave) * clamp(uImpactPulse, 0.0, 1.0) * (1.0 - smoothstep(0.78, 1.0, r));
      if (uSubRole > 0.5) {
        float glint = clamp(0.62 + fresnel * 0.45 + flow * 0.25 + uImpactPulse * 0.25, 0.0, 1.0);
        finalCol = computeRamp(glint);
        alpha = 0.94;
      } else {
        vec3 slime = computeRamp(clamp(0.4 + flow * 0.52, 0.0, 1.0));
        slime = mix(slime, uSecondaryColor * 0.35, darkInk * 0.8);
        finalCol = mix(slime, uAccentColor, posterize(reactiveRing * 0.9));
        float edgeMask = 1.0 - smoothstep(0.86, 1.0, r);
        alpha = clamp((0.86 + flow * 0.14) * edgeMask, 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 71: ACID POOL (STATIC WAVY CIRCLE BOILING TOXIC POOL)
    // ------------------------------------------------------------------
    if (uArchetype == 71.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.0, 2.0));
      vec2 c = (qUv - 0.5) * 2.0;
      float r = length(c);
      float ang = atan(c.y, c.x);
      float boil = fbm(vec2(qUv.x * 7.0 - uTime * 0.45, qUv.y * 7.0 + uTime * 0.6));
      if (uSubRole > 0.5) {
        float glint = clamp(0.65 + fresnel * 0.45 + boil * 0.3, 0.0, 1.0);
        finalCol = computeRamp(glint);
        alpha = 0.94;
      } else {
        float waveEdge = (sin(ang * 6.0 + uTime * 2.2) * 0.6 + cos(ang * 9.0 - uTime * 1.7) * 0.4) * (0.04 + uTurbulence * 0.08);
        float poolEdge = 1.0 - smoothstep(0.82, 0.99, r + waveEdge);
        float rimFoam = smoothstep(0.62, 0.88, r + waveEdge);
        finalCol = mix(computeRamp(clamp(0.35 + boil * 0.65, 0.0, 1.0)), uAccentColor, posterize(rimFoam * 0.55));
        alpha = clamp(poolEdge * 0.96, 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 72: ACID PUDDLE (SMOOTH ORGANIC SLIME DISC WITH SOFT EDGES)
    // ------------------------------------------------------------------
    if (uArchetype == 72.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.0, 2.0));
      vec2 c = (qUv - 0.5) * 2.0;
      float r = length(c);
      float n = fbm(vec2(qUv.x * 5.2 + uTime * 0.22, qUv.y * 5.2 - uTime * 0.18));
      if (uSubRole > 0.5) {
        float dome = clamp(0.62 + fresnel * 0.42 + n * 0.2, 0.0, 1.0);
        finalCol = computeRamp(dome);
        alpha = 0.95;
      } else {
        float hole = smoothstep(0.68, 0.82, n) * (1.0 - smoothstep(0.55, 0.85, r));
        float smoothRim = 1.0 - smoothstep(0.84, 0.99, r);
        vec3 baseSlime = computeRamp(clamp(0.38 + n * 0.56, 0.0, 1.0));
        finalCol = mix(baseSlime, uSecondaryColor * 0.3, hole * 0.78);
        alpha = clamp((1.0 - hole * 0.45) * smoothRim, 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 73: ACID SPLASH (SURGING NEON FLUID CROWN)
    // ------------------------------------------------------------------
    if (uArchetype == 73.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.2, 2.6));
      float flow = fbm(vec2(qUv.x * 8.0, qUv.y * 5.0 - uTime * 3.6 * dirSign));
      float breakup = fbm(vec2(qUv.x * 14.0 + 2.1, qUv.y * 10.0 - uTime * 4.5));
      float crest = smoothstep(0.55, 0.96, qUv.y + flow * 0.25);
      float energy = clamp(0.45 + flow * 0.45 + fresnel * 0.4 + crest * 0.3, 0.0, 1.0);
      float dissolveProg = smoothstep(0.42, 0.98, uProgress);
      float upwardCut = smoothstep(dissolveProg * 1.22 - 0.14, dissolveProg * 1.22 + 0.08, qUv.y + (breakup - 0.42) * 0.42);
      float acidRim = smoothstep(0.0, 0.14, upwardCut) * (1.0 - smoothstep(0.14, 0.42, upwardCut)) * dissolveProg;
      finalCol = mix(computeRamp(energy), uAccentColor, posterize(clamp(crest * 0.7 + acidRim * 0.9, 0.0, 1.0)));
      alpha = clamp((0.72 + energy * 0.28) * upwardCut * smoothstep(1.0, 0.86, qUv.y * 0.88) * (1.0 - smoothstep(0.92, 1.0, uProgress)), 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 74: ACID SPREAD (EXPANDING CHARTREUSE SHOCKWAVE RING + CRACKLE)
    // ------------------------------------------------------------------
    if (uArchetype == 74.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.2, 2.2));
      vec2 c = (qUv - 0.5) * 2.0;
      float r = length(c);
      float crack = fbm(vec2(atan(c.y, c.x) * 4.0, r * 6.0 - uTime * 2.5));
      float energy = clamp(0.45 + crack * 0.45 + (uSubRole > 0.5 ? 0.35 : 0.0) + fresnel * 0.25, 0.0, 1.0);
      finalCol = computeRamp(energy);
      alpha = clamp(smoothstep(0.15, 0.65, energy) * (1.0 - smoothstep(0.84, 1.0, r)), 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 75: AURA FLASH (SURGING GOLDEN SPIKY ENERGY PILLAR)
    // ------------------------------------------------------------------
    if (uArchetype == 75.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.0, 3.0));
      float rays = 0.5 + 0.5 * sin(qUv.x * 26.0 + fbm(qUv * 5.0) * 3.0);
      float climb = fbm(vec2(qUv.x * 6.0, qUv.y * 5.0 - uTime * 4.5));
      float energy = clamp(0.45 + rays * 0.3 + climb * 0.35 + (uSubRole > 0.5 ? 0.3 : fresnel * 0.35), 0.0, 1.0);
      finalCol = computeRamp(energy);
      alpha = clamp(energy * smoothstep(0.0, 0.14, qUv.y) * smoothstep(1.0, 0.78, qUv.y), 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 76: AURA NUKE (DARK MAGENTA ULTIMATE BEAM + CRACKED SIGIL FLOOR)
    // ------------------------------------------------------------------
    if (uArchetype == 76.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.2, 2.4));
      float n = fbm(vec2(qUv.x * 6.0 + uTime * 0.5, qUv.y * 6.0 - uTime * 2.8));
      if (uSubRole > 3.5) {
        // Dark magenta-charcoal shockwave collar
        float darkBand = clamp(0.25 + n * 0.35 + fresnel * 0.45, 0.0, 1.0);
        finalCol = mix(vec3(0.08, 0.02, 0.07), uSecondaryColor, posterize(darkBand));
        alpha = clamp(0.75 + fresnel * 0.25, 0.0, 0.96);
      } else if (uSubRole > 0.5) {
        // Circular shattered glowing crack floor / outer halo ring (no square corners)
        vec2 c = (qUv - 0.5) * 2.0;
        float r = length(c);
        float circleMask = 1.0 - smoothstep(0.80, 0.99, r);
        float crackLine = pow(1.0 - min(1.0, abs(fbm(c * 4.2) - 0.5) * 4.5), 2.5);
        float energy = clamp(0.35 + crackLine * 0.65 + n * 0.25 + fresnel * 0.3, 0.0, 1.0);
        finalCol = computeRamp(energy);
        alpha = clamp(energy * circleMask, 0.0, 1.0);
      } else {
        // Colossal vertical sky-down magenta-gold beam pillar
        float streaks = 0.5 + 0.5 * sin(qUv.x * 22.0 + n * 2.5);
        float energy = clamp(0.55 + streaks * 0.25 + fresnel * 0.35, 0.0, 1.0);
        finalCol = mix(computeRamp(energy), uAccentColor, posterize(clamp(1.0 - fresnel, 0.0, 1.0) * 0.55));
        alpha = clamp(energy * smoothstep(0.0, 0.06, qUv.y) * smoothstep(1.0, 0.88, qUv.y), 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 77: BLADE VORTEX (ORBITING LIME CRESCENT SLASH ARCS)
    // ------------------------------------------------------------------
    if (uArchetype == 77.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.4, 2.0));
      float taper = smoothstep(0.0, 0.25, qUv.x) * pow(1.0 - abs(qUv.y - 0.5) * 2.0, 0.6);
      float slashEdge = smoothstep(0.45, 0.98, qUv.x) + fresnel * 0.35 + (uSubRole > 0.5 ? 0.25 : 0.0);
      finalCol = computeRamp(clamp(slashEdge, 0.0, 1.0));
      alpha = clamp(taper * (0.75 + slashEdge * 0.25), 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 78: BURNING TORNADO (TWISTED S-CURVE FIRE CYCLONE)
    // ------------------------------------------------------------------
    if (uArchetype == 78.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.6, 2.8));
      if (uSubRole > 0.5) {
        // Separated peeling wind-flame ribbon particles around tornado
        float flow = qUv.x * 7.5 - uTime * 6.8 * dirSign;
        float wisp = fbm(vec2(flow, qUv.y * 4.0));
        float band = 1.0 - abs(qUv.y - 0.5) * 1.9;
        float taper = smoothstep(0.0, 0.14, qUv.x) * smoothstep(1.0, 0.72, qUv.x);
        float mask = smoothstep(0.14, 0.68, band + (wisp - 0.38) * 0.55);
        float heat = clamp(0.55 + wisp * 0.45 + band * 0.25, 0.0, 1.0);
        finalCol = mix(computeRamp(heat), uAccentColor, posterize(smoothstep(0.68, 0.96, heat) * 0.75));
        alpha = clamp(mask * taper * 0.96, 0.0, 1.0);
      } else {
        float twist = qUv.x * 10.0 + qUv.y * 8.0 - uTime * 5.2 * dirSign;
        float flame = fbm(vec2(twist, qUv.y * 4.5 - uTime * 3.8));
        float heat = clamp(0.45 + flame * 0.55 + fresnel * 0.3, 0.0, 1.0);
        finalCol = computeRamp(heat);
        alpha = clamp(smoothstep(0.18, 0.72, heat) * smoothstep(0.0, 0.08, qUv.y) * smoothstep(1.0, 0.82, qUv.y), 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 79: CRATER NUKE (CRACKED OBSIDIAN DOME WITH RICH MOLTEN MAGMA)
    // ------------------------------------------------------------------
    if (uArchetype == 79.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.5, 2.5));

      // Dynamic coordinate warping driven by Swirl & scroll
      float swirlRot = qUv.y * (0.28 * uSwirl) + uTime * (0.15 * uSwirl) * dirSign;
      vec2 flowUv = vec2(qUv.x + swirlRot, qUv.y);
      float flowSpeed = (0.25 + abs(uScrollSpeed) * 0.18) * dirSign;

      // Multi-scale noise: primary river network, secondary fissures, micro-texture
      float freq = 3.6 + uTurbulence * 3.8;
      vec2 p1 = vec2(flowUv.x * freq + 0.8, flowUv.y * freq - uTime * flowSpeed);
      vec2 p2 = vec2(flowUv.x * (freq * 1.85) - uTime * (flowSpeed * 1.3), flowUv.y * (freq * 1.85) + 1.7);
      vec2 p3 = vec2(flowUv.x * (freq * 3.8) + uTime * 0.2, flowUv.y * (freq * 3.8));

      float n1 = fbm(p1);
      float n2 = fbm(p2);
      float n3 = fbm(p3);

      if (uSubRole > 3.5) {
        // Outer PSM: Massive molten magma river system breaking through obsidian crust
        // Thickness directly broadens magma rivers; Turbulence multiplies fissures
        float riverWidth = 0.22 + clamp(uThickness * 0.18, 0.0, 0.40) + uTurbulence * 0.12;

        // Primary magma rivers (broad flowing channels)
        float d1 = abs(n1 - 0.48);
        float river1 = 1.0 - smoothstep(0.0, riverWidth, d1);

        // Secondary tributary fissures branching off
        float fissureWidth = 0.10 + clamp(uThickness * 0.08, 0.0, 0.20) + uTurbulence * 0.08;
        float d2 = abs(mix(n1, n2, 0.55 + uTurbulence * 0.25) - 0.46);
        float river2 = 1.0 - smoothstep(0.0, fissureWidth, d2);

        // Micro-cracks and hot porosity
        float d3 = abs(n3 - 0.5);
        float microVeins = (1.0 - smoothstep(0.0, 0.06 + uTurbulence * 0.06, d3)) * smoothstep(0.35, 0.65, n1);

        // Combined magma mask: broad rivers + tributary veins + micro-fractures
        float rawMagma = clamp(river1 * 1.1 + river2 * 0.85 + microVeins * 0.45, 0.0, 1.0);

        // Thermal radiation bleed: heat halo penetrating the dark basalt rock
        float heatHalo = clamp((1.0 - smoothstep(0.0, riverWidth * 2.2, d1)) * 0.75 + (1.0 - smoothstep(0.0, fissureWidth * 2.0, d2)) * 0.5, 0.0, 1.0);

        // White-hot core fissure lines running down the center of each river
        float coreHot = clamp(pow(1.0 - smoothstep(0.0, riverWidth * 0.32, d1), 2.5) + pow(1.0 - smoothstep(0.0, fissureWidth * 0.28, d2), 2.5), 0.0, 1.0);

        // Dark volcanic basalt crust with craggy surface texture
        vec3 darkCrust = mix(vec3(0.05, 0.03, 0.02), uSecondaryColor * 0.65, n3 * 0.4 + 0.1);

        // Thermal glow bleeding into surrounding rock
        vec3 emberBleed = mix(darkCrust, uSecondaryColor * 1.4 + vec3(0.12, 0.02, 0.0), heatHalo * 0.85);

        // Flowing active magma body
        vec3 activeMagma = mix(uPrimaryColor, mix(uPrimaryColor, uAccentColor, 0.45), posterize(rawMagma));

        // Intensely incandescent core veins (blazing white-hot yellow)
        vec3 whiteHot = mix(activeMagma, uAccentColor * 1.25 + vec3(0.1, 0.1, 0.05), coreHot);

        // Composite crust, thermal bleed, and molten magma
        vec3 compositeMagma = mix(emberBleed, whiteHot, smoothstep(0.12, 0.55, rawMagma));

        // Add subtle molten Fresnel rim glow
        compositeMagma += uPrimaryColor * (fresnel * 0.28 * (0.6 + rawMagma * 0.6));

        finalCol = compositeMagma;
        alpha = 1.0; // Completely opaque solid volcanic dome — no transparency
      } else {
        // Inner blast core sphere: blazing internal magma furnace
        float blastHeat = clamp(0.55 + n1 * 0.35 + n2 * 0.25 + fresnel * 0.35, 0.0, 1.0);
        finalCol = computeRamp(blastHeat);
        alpha = 1.0; // Fully solid radiant inner blast
      }
    }

    // ------------------------------------------------------------------
    // 80: DEBRIS (CRAGGY CEL-SHADED STONE CHUNKS)
    // ------------------------------------------------------------------
    if (uArchetype == 80.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.0, 2.0));
      float sunDot = dot(nrm, normalize(vec3(0.45, 0.85, 0.35))) * 0.5 + 0.5;
      float grit = fbm(qUv * 8.0);
      float lum = clamp(sunDot * 0.72 + grit * 0.28, 0.0, 1.0);
      finalCol = computeRamp(lum);
      alpha = 1.0;
    }

    // ------------------------------------------------------------------
    // 81: EARTH MINE (BURIED BOULDER CLUSTER + 3 DIAGONAL BLAST FINS)
    // ------------------------------------------------------------------
    if (uArchetype == 81.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.0, 2.0));
      float sunDot = dot(nrm, normalize(vec3(0.4, 0.85, 0.4))) * 0.5 + 0.5;
      if (uSubRole > 0.5) {
        // Sharp diagonal sand/cream shock blast fins
        float streak = fbm(vec2(qUv.x * 6.0, qUv.y * 4.0 - uTime * 3.0));
        finalCol = mix(uPrimaryColor, uAccentColor, posterize(clamp(0.55 + streak * 0.35 + fresnel * 0.35, 0.0, 1.0)));
        alpha = clamp(smoothstep(0.0, 0.14, qUv.y) * smoothstep(1.0, 0.72, qUv.y), 0.0, 1.0);
      } else {
        // Buried stone & terracotta mine cluster
        float grit = fbm(qUv * 7.0);
        finalCol = mix(uSecondaryColor, uPrimaryColor, posterize(clamp(sunDot * 0.75 + grit * 0.25, 0.0, 1.0)));
        alpha = 1.0;
      }
    }

    // ------------------------------------------------------------------
    // 82: EARTH SPIKES (CIRCLE) (DARK ROCK SPIRES + SANDY SHOCK RING)
    // ------------------------------------------------------------------
    if (uArchetype == 82.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.0, 2.0));
      if (uSubRole > 0.5 && uSubRole < 3.5) {
        // Expanding sandy-gold dust shockwave ring
        vec2 c = (qUv - 0.5) * 2.0;
        float r = length(c);
        float dust = fbm(vec2(atan(c.y, c.x) * 4.0, r * 6.0));
        finalCol = mix(uPrimaryColor, uAccentColor, posterize(clamp(0.45 + dust * 0.55, 0.0, 1.0)));
        alpha = clamp((0.55 + dust * 0.45) * (1.0 - smoothstep(0.84, 1.0, r)), 0.0, 0.92);
      } else {
        // Craggy dark basalt rock spikes
        float sunDot = dot(nrm, normalize(vec3(0.45, 0.85, 0.35))) * 0.5 + 0.5;
        float strata = fbm(vec2(qUv.x * 5.0, qUv.y * 9.0));
        finalCol = mix(uSecondaryColor * 0.85, uPrimaryColor * 0.75, posterize(clamp(sunDot * 0.6 + strata * 0.35, 0.0, 1.0)));
        alpha = 1.0;
      }
    }

    // ------------------------------------------------------------------
    // 83: EXPLOSION CLUSTER (MULTI-POP ORANGE-WHITE STARBURSTS)
    // ------------------------------------------------------------------
    if (uArchetype == 83.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.0, 2.0));
      float n = fbm(vec2(qUv.x * 6.0 + uTime * 2.2, qUv.y * 6.0 - uTime * 1.8));
      float energy = clamp(0.5 + n * 0.45 + fresnel * 0.35 + (uSubRole > 0.5 ? 0.25 : 0.0), 0.0, 1.0);
      finalCol = computeRamp(energy);
      alpha = clamp(smoothstep(0.18, 0.78, energy), 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 84: FIREBALL (INCANDESCENT CORE + CURVED FLAME WHIP WAKE)
    // ------------------------------------------------------------------
    if (uArchetype == 84.0) {
      archMatched = true;
      // Incandescent cel-shaded Fireball core sphere
      vec2 qUv = snapUv(vUv, vec2(2.2, 2.2));
      float churn = fbm(vec2(qUv.x * 6.5 - uTime * 3.8, qUv.y * 6.5 + uTime * 2.9));
      float hotCenter = smoothstep(0.85, 0.1, fresnel);
      float energy = clamp(0.45 + churn * 0.38 + hotCenter * 0.42 + (uSubRole > 0.5 ? 0.2 : 0.0), 0.0, 1.0);
      finalCol = mix(computeRamp(energy), uAccentColor, posterize(hotCenter * 0.78));
      alpha = clamp(0.9 + fresnel * 0.1, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 85: ICE SHARD (FACETED COBALT DIAMOND + STAR GLINTS)
    // ------------------------------------------------------------------
    if (uArchetype == 85.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(1.8, 1.8));
      float sunDot = dot(nrm, normalize(vec3(0.55, 0.85, 0.3))) * 0.5 + 0.5;
      if (uSubRole > 0.5) {
        // Crisp 4-point orbiting ice glints
        float gl = clamp(0.7 + fresnel * 0.4, 0.0, 1.0);
        finalCol = computeRamp(gl);
        alpha = 0.96;
      } else {
        float spec = pow(sunDot, 2.5);
        float facet = clamp(0.35 + sunDot * 0.45 + spec * 0.45 + fresnel * 0.3, 0.0, 1.0);
        finalCol = computeRamp(facet);
        alpha = 0.94;
      }
    }

    // ------------------------------------------------------------------
    // 86: PORTAL (STANDING SWIRLING ELECTRIC-BLUE VORTEX RING)
    // ------------------------------------------------------------------
    if (uArchetype == 86.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(1.6, 1.6));
      vec2 c = (qUv - 0.5) * 2.0;
      float r = length(c);
      float ang = atan(c.y, c.x);
      float swirlArm = sin(ang * 5.0 - r * 7.5 + uTime * 4.8 * dirSign) * 0.5 + 0.5;
      float voidCenter = smoothstep(0.24, 0.48, r);
      float outerFade = 1.0 - smoothstep(0.84, 1.0, r);
      float energy = clamp((0.35 + swirlArm * 0.65 + (uSubRole > 0.5 ? 0.3 : 0.0)) * voidCenter, 0.0, 1.0);
      finalCol = mix(vec3(0.02, 0.03, 0.09), computeRamp(energy), voidCenter);
      alpha = clamp(outerFade * max(voidCenter * (0.45 + swirlArm * 0.55), 1.0 - smoothstep(0.28, 0.4, r) * 0.2), 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 87: RING (CONCENTRIC NEON-GREEN RINGS + LIGHT AURORA CURTAINS)
    // ------------------------------------------------------------------
    if (uArchetype == 87.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.0, 2.4));
      if (uSubRole > 0.5) {
        finalCol = computeRamp(clamp(0.68 + fresnel * 0.35, 0.0, 1.0));
        alpha = 0.96;
      } else {
        float rays = 0.5 + 0.5 * sin(qUv.x * 24.0 + uTime * 2.5);
        float curtain = pow(1.0 - qUv.y, 1.35) * smoothstep(0.0, 0.12, qUv.y);
        float energy = clamp(0.45 + rays * 0.45, 0.0, 1.0);
        finalCol = computeRamp(energy);
        alpha = clamp(curtain * (0.45 + rays * 0.55), 0.0, 0.92);
      }
    }

    // ------------------------------------------------------------------
    // 88: SHIFT SPHERE (PURPLE AURA DISC + JAGGED BLACK VOID SHARDS)
    // ------------------------------------------------------------------
    if (uArchetype == 88.0) {
      archMatched = true;
      // Static Shift Sphere with refraction-style UV distortion & instant fade-in/out
      vec2 warp = vec2(
        sin(vUv.y * 18.0 + uTime * 6.5) * 0.035,
        cos(vUv.x * 18.0 - uTime * 5.8) * 0.035
      ) * (0.4 + uDistortion * 1.4);
      vec2 qUv = snapUv(vUv + warp, vec2(2.4, 2.4));
      if (uSubRole > 3.5) {
        float rim = pow(fresnel, 1.7);
        float refractBand = fbm(qUv * 7.0 + vec2(uTime * 1.2, -uTime * 0.9));
        finalCol = mix(vec3(0.03, 0.01, 0.06), uPrimaryColor, posterize(clamp(rim * 0.75 + refractBand * 0.25, 0.0, 1.0)));
        alpha = clamp(0.55 + rim * 0.45, 0.0, 0.95);
      } else if (uSubRole > 0.5) {
        float rimDistort = 0.5 + 0.5 * sin(qUv.x * 24.0 - uTime * 8.0);
        finalCol = mix(uAccentColor, uPrimaryColor, posterize(clamp(fresnel * 0.55 + rimDistort * 0.2, 0.0, 1.0)));
        alpha = clamp(0.75 + rimDistort * 0.25, 0.0, 0.96);
      } else {
        float ripples = sin((fresnel * 14.0 - uTime * 5.2) + fbm(qUv * 6.0) * (2.5 + uDistortion * 3.0)) * 0.5 + 0.5;
        float rimGlow = pow(fresnel, max(1.1, uFresnelPower));
        float energy = clamp(rimGlow * 0.78 + ripples * 0.32 * clamp(uDistortion + 0.25, 0.0, 1.5), 0.0, 1.0);
        finalCol = mix(computeRamp(energy), uAccentColor, posterize(pow(fresnel, 2.4) * 0.85));
        alpha = clamp(0.24 + rimGlow * 0.72 + ripples * 0.14, 0.0, 0.94);
      }
    }

    // ------------------------------------------------------------------
    // 89: SLASH (MULTI-LAYERED FIERY-GOLD CRESCENT ARC + SPARK FAN)
    // ------------------------------------------------------------------
    if (uArchetype == 89.0) {
      archMatched = true;
      // Slash: crisp sweeping fiery amber-gold crescent arc + circular tip flare ring (matches slash.gif)
      vec2 qUv = snapUv(vUv, vec2(3.0, 2.4));
      float taper = smoothstep(0.0, 0.24, qUv.x) * smoothstep(1.0, 0.88, qUv.x);
      float streakN = fbm(vec2(qUv.x * 11.0 - uTime * 7.5, qUv.y * 6.0));
      if (uSubRole > 3.5) {
        // Inner warm smoky ember wake ribbon
        float wake = pow(clamp(qUv.y, 0.0, 1.0), 1.35) * smoothstep(1.0, 0.35, qUv.y);
        finalCol = mix(vec3(0.24, 0.08, 0.01), uSecondaryColor, 0.82);
        alpha = clamp(taper * wake * (0.45 + streakN * 0.45), 0.0, 0.72);
      } else if (uSubRole > 1.5) {
        // Soft circular cutting-tip flare ring
        vec2 c = (qUv - 0.5) * 2.0;
        float r = length(c);
        float ring = smoothstep(0.28, 0.04, abs(r - 0.58));
        float dotCore = 1.0 - smoothstep(0.05, 0.38, r);
        finalCol = mix(uPrimaryColor, uAccentColor, posterize(clamp(dotCore + ring * 0.7, 0.0, 1.0)));
        alpha = clamp((ring * 0.72 + dotCore * 0.95) * (1.0 - smoothstep(0.85, 1.0, r)), 0.0, 1.0);
      } else if (uSubRole > 0.5) {
        // Thin razor white leading edge highlight filament
        float razor = smoothstep(0.62, 0.98, qUv.y) * smoothstep(1.0, 0.92, qUv.y);
        float leadBias = smoothstep(0.18, 0.92, qUv.x);
        finalCol = mix(uPrimaryColor, uAccentColor, 0.92);
        alpha = clamp(taper * razor * (0.55 + leadBias * 0.45) * 1.35, 0.0, 1.0);
      } else {
        // Primary fiery amber-gold crescent blade with trailing feathered streaks
        float cuttingRim = smoothstep(0.64, 0.97, qUv.y + streakN * 0.08);
        float tailFeathers = smoothstep(0.1, 0.62, qUv.y + (streakN - 0.35) * (0.45 * (1.0 - qUv.x * 0.5)));
        float leadBoost = smoothstep(0.08, 0.88, qUv.x);
        vec3 bladeCol = computeRamp(clamp(0.35 + qUv.y * 0.52 + streakN * 0.18 + leadBoost * 0.12, 0.0, 1.0));
        finalCol = mix(bladeCol, uAccentColor, posterize(cuttingRim * (0.75 + leadBoost * 0.25)));
        alpha = clamp(taper * tailFeathers * (0.68 + cuttingRim * 0.32), 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 90: SMOKE TRAIL (HIGH PARABOLIC CHARCOAL SMOKE ARC)
    // ------------------------------------------------------------------
    if (uArchetype == 90.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.0, 3.0));
      float billow = fbm(vec2(qUv.x * 5.0, qUv.y * 10.0 - uTime * 2.2));
      float sunDot = dot(nrm, normalize(vec3(0.4, 0.85, 0.4))) * 0.5 + 0.5;
      float tipGlow = smoothstep(0.86, 1.0, qUv.y);
      vec3 smoke = mix(uSecondaryColor, uPrimaryColor, posterize(clamp(sunDot * 0.55 + billow * 0.45, 0.0, 1.0)));
      finalCol = mix(smoke, uAccentColor, tipGlow * 0.9);
      alpha = clamp(smoothstep(0.0, 0.08, qUv.y) * (0.82 + billow * 0.18), 0.0, 0.96);
    }

    // ------------------------------------------------------------------
    // 91: SPARKLES (TWINKLING WARM AMBER-GOLD DIAMONDS & + STARS)
    // ------------------------------------------------------------------
    if (uArchetype == 91.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(1.8, 1.8));
      float twinkle = 0.55 + 0.45 * sin(uTime * 9.0 + qUv.x * 14.0 + qUv.y * 9.0);
      float energy = clamp(0.6 + twinkle * 0.35 + fresnel * 0.3, 0.0, 1.0);
      finalCol = computeRamp(energy);
      alpha = clamp(energy, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 92: STRAIGHT NUKE (TOWERING VERTICAL GOLDEN MUSHROOM ANVIL PILLAR)
    // ------------------------------------------------------------------
    if (uArchetype == 92.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.0, 2.2));
      float n = fbm(vec2(qUv.x * 6.0 + uTime * 0.4, qUv.y * 6.0 - uTime * 2.4));
      if (uSubRole > 3.5) {
        // Underlit smoky anvil collars
        float underHeat = pow(max(0.0, -nrm.y), 1.35) * (1.0 - smoothstep(0.3, 0.9, uProgress));
        vec3 darkCloud = mix(vec3(0.14, 0.07, 0.03), uSecondaryColor * 0.6, 0.5);
        finalCol = mix(darkCloud, mix(uPrimaryColor, uAccentColor, 0.55), posterize(clamp(underHeat * 1.15 + n * 0.25, 0.0, 1.0)));
        alpha = clamp(0.9 * (1.0 - smoothstep(0.84, 1.0, uProgress)), 0.0, 1.0);
      } else {
        float verticalStreaks = 0.5 + 0.5 * sin(qUv.x * 20.0 + n * 2.5);
        float energy = clamp(0.5 + verticalStreaks * 0.3 + n * 0.35 + fresnel * 0.3, 0.0, 1.0);
        finalCol = computeRamp(energy);
        alpha = clamp(smoothstep(0.0, 0.08, qUv.y) * (1.0 - smoothstep(0.86, 1.0, uProgress)), 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 93: TELEPORT (WHITE BEAM + MAGENTA RIM + GOLD GROUND SIGIL)
    // ------------------------------------------------------------------
    if (uArchetype == 93.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(1.8, 2.4));
      if (uSubRole > 2.5 && uSubRole < 3.5) {
        // Golden-yellow ground sigil ring
        vec2 c = (qUv - 0.5) * 2.0;
        float r = length(c);
        float ang = atan(c.y, c.x) + uTime * 1.4;
        float outerRing = smoothstep(0.055, 0.015, abs(r - 0.84));
        float innerRing = smoothstep(0.045, 0.015, abs(r - 0.54));
        float runes = step(0.58, r) * step(r, 0.8) * step(0.48, hash21(vec2(floor(ang * 6.0), floor(r * 10.0))));
        float sigil = clamp(outerRing + innerRing + runes * 0.85, 0.0, 1.0);
        finalCol = mix(vec3(0.95, 0.68, 0.12), vec3(1.0, 0.96, 0.65), posterize(sigil));
        alpha = clamp(sigil * (1.0 - smoothstep(0.92, 1.0, r)), 0.0, 1.0);
      } else if (uSubRole > 0.5) {
        finalCol = uAccentColor;
        alpha = 0.95;
      } else {
        // Crisp white vertical beam core with vivid magenta-pink Fresnel edge
        float coreWhite = smoothstep(0.75, 0.15, fresnel);
        finalCol = mix(uPrimaryColor, uAccentColor, posterize(coreWhite));
        alpha = clamp(smoothstep(0.0, 0.1, qUv.y) * smoothstep(1.0, 0.85, qUv.y) * (0.72 + fresnel * 0.28), 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 94: WARP (SWEEPING CYAN DOUBLE HALO RINGS + CURTAIN BAND)
    // ------------------------------------------------------------------
    if (uArchetype == 94.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.0, 2.2));
      if (uSubRole > 0.5) {
        finalCol = computeRamp(clamp(0.7 + fresnel * 0.35, 0.0, 1.0));
        alpha = 0.96;
      } else {
        float rays = 0.55 + 0.45 * sin(qUv.x * 24.0 + uTime * 3.5);
        float band = sin(qUv.y * 3.14159);
        finalCol = computeRamp(clamp(0.45 + rays * 0.45 + fresnel * 0.3, 0.0, 1.0));
        alpha = clamp(band * (0.45 + rays * 0.5), 0.0, 0.88);
      }
    }

    // ------------------------------------------------------------------
    // 95: EARTH MINE (CLUSTER) (EXPLODING VOXEL SHARDS + SHOCK FINS)
    // ------------------------------------------------------------------
    if (uArchetype == 95.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.0, 2.0));
      float sunDot = dot(nrm, normalize(vec3(0.4, 0.85, 0.4))) * 0.5 + 0.5;
      if (uSubRole > 0.5) {
        float streak = fbm(vec2(qUv.x * 6.5, qUv.y * 4.5 - uTime * 3.5));
        finalCol = mix(uPrimaryColor, uAccentColor, posterize(clamp(0.55 + streak * 0.35 + fresnel * 0.35, 0.0, 1.0)));
        alpha = clamp(smoothstep(0.0, 0.14, qUv.y) * smoothstep(1.0, 0.68, qUv.y) * (1.0 - smoothstep(0.76, 1.0, uProgress)), 0.0, 1.0);
      } else {
        float grit = fbm(qUv * 8.0);
        float fissure = smoothstep(0.72, 0.92, grit) * (1.0 - smoothstep(0.2, 0.7, uProgress));
        vec3 rock = mix(uSecondaryColor, uPrimaryColor, posterize(clamp(sunDot * 0.72 + grit * 0.28, 0.0, 1.0)));
        finalCol = mix(rock, uAccentColor, fissure * 0.55);
        alpha = 1.0;
      }
    }

    // ------------------------------------------------------------------
    // 96: SLASH RIFT (DIRECTIONAL GLOWING CYAN DIMENSIONAL CUT BLADE)
    // ------------------------------------------------------------------
    if (uArchetype == 96.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.8, 2.4));
      float spanTaper = smoothstep(0.0, 0.14, qUv.x) * smoothstep(1.0, 0.86, qUv.x);
      float wisp = fbm(vec2(qUv.x * 8.0 - uTime * 4.2, qUv.y * 5.0 + uTime * 2.8));
      if (uSubRole > 3.5) {
        // Dark indigo-cyan dimensional rift aura smoke wake
        float wakeMask = smoothstep(0.08, 0.72, qUv.y + (wisp - 0.45) * 0.45);
        finalCol = mix(vec3(0.04, 0.1, 0.24), uSecondaryColor, posterize(clamp(0.35 + wisp * 0.6, 0.0, 1.0)));
        alpha = clamp(spanTaper * wakeMask * 0.78, 0.0, 0.88);
      } else if (uSubRole > 0.5) {
        // Diamond rift glints & trailing spark shards
        finalCol = mix(uPrimaryColor, uAccentColor, posterize(clamp(0.65 + fresnel * 0.35, 0.0, 1.0)));
        alpha = 0.96;
      } else {
        // Blazing leading white-cyan cutting edge fading into electric blue energy
        float leadCore = smoothstep(0.64, 0.97, qUv.y);
        float trailBody = smoothstep(0.05, 0.58, qUv.y + (wisp - 0.35) * 0.42);
        vec3 riftCol = computeRamp(clamp(0.38 + qUv.y * 0.5 + wisp * 0.24, 0.0, 1.0));
        finalCol = mix(riftCol, uAccentColor, posterize(leadCore * 0.96));
        alpha = clamp(spanTaper * trailBody * (0.85 + leadCore * 0.15), 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 97: AURA CHARGE (CHAKRA) (SPIKY ANIME 3-BAND FLAME MANTLE)
    // ------------------------------------------------------------------
    if (uArchetype == 97.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.6, 2.2));
      float spikes = fbm(vec2(qUv.x * 16.0, qUv.y * 5.0 - uTime * 5.8));
      float riseEdge = smoothstep(0.0, 0.14, qUv.y) * smoothstep(1.0, 0.25, qUv.y + spikes * 0.26);
      float baseSplit = smoothstep(0.55, 0.96, uProgress) * (0.85 - qUv.y + spikes * 0.28);
      float mask = clamp(riseEdge - max(0.0, baseSplit), 0.0, 1.0);
      float bandVal = clamp((1.0 - qUv.y * 0.82) * (1.0 - fresnel * 0.55) + spikes * 0.28, 0.0, 1.0);
      if (bandVal > 0.62) {
        finalCol = uAccentColor;
      } else if (bandVal > 0.34) {
        finalCol = uPrimaryColor;
      } else {
        finalCol = uSecondaryColor;
      }
      alpha = clamp(step(0.18, mask) * (0.82 + 0.18 * bandVal), 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 98: AURA SHADOW (LIQUID UPWARD SHADOW INK FLOW)
    // ------------------------------------------------------------------
    if (uArchetype == 98.0) {
      archMatched = true;
      // Liquid Aura: undulating base mantle + glossy unsteady liquid splash ribbons & rising droplets
      vec2 qUv = snapUv(vUv, vec2(2.2, 2.6));
      float flow1 = fbm(vec2(qUv.x * 7.5 + sin(qUv.y * 7.0 - uTime * 3.8) * (0.4 + uTurbulence * 0.35), qUv.y * 6.5 - uTime * 4.2));
      float flow2 = fbm(vec2(qUv.x * 12.0 - uTime * 1.1, qUv.y * 10.5 - uTime * 5.6));
      float liquid = clamp(flow1 * 0.6 + flow2 * 0.4, 0.0, 1.0);
      vec3 inkBase = mix(uSecondaryColor, uPrimaryColor, posterize(liquid * 0.9));
      float rimGleam = smoothstep(0.36, 0.88, fresnel + liquid * 0.28);
      if (uSubRole > 0.5) {
        // Liquid droplet globs & unsteady splash arcs (Lava Droplet-inspired glossy sheen)
        float spec = smoothstep(0.62, 0.95, pow(fresnel, 1.2) + liquid * 0.38);
        finalCol = mix(inkBase, uAccentColor, posterize(clamp(spec * 0.92 + rimGleam * 0.35, 0.0, 1.0)));
        alpha = clamp(0.78 + spec * 0.22, 0.0, 0.96);
      } else {
        float vEnv = smoothstep(0.0, 0.1, qUv.y) * smoothstep(1.0, 0.2, qUv.y + (1.0 - liquid) * 0.38);
        finalCol = mix(inkBase, uAccentColor, posterize(rimGleam * 0.75));
        alpha = clamp(vEnv * smoothstep(0.22, 0.65, liquid + 0.2), 0.0, 0.92);
      }
    }

    // ------------------------------------------------------------------
    // 99: AURA (ELDRITCH) (DARK GROUND CIRCLE PLANE + SHADOW TENTACLES)
    // ------------------------------------------------------------------
    if (uArchetype == 99.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.0, 2.0));
      if (uSubRole > 0.5) {
        vec2 c = (qUv - 0.5) * 2.0;
        float r = length(c);
        float ang = atan(c.y, c.x);
        float swirlN = fbm(vec2(ang * 2.5 + uTime * 0.9, r * 4.5 - uTime * 1.4));
        float poolMask = 1.0 - smoothstep(0.68, 0.98, r + (swirlN - 0.5) * 0.18);
        vec3 darkPool = mix(uSecondaryColor, uPrimaryColor, posterize(clamp(swirlN * 0.85 + (1.0 - r) * 0.25, 0.0, 1.0)));
        finalCol = mix(darkPool, uAccentColor, posterize(smoothstep(0.68, 0.92, swirlN) * 0.45));
        alpha = clamp(poolMask * 0.88, 0.0, 0.92);
      } else {
        float pulse = fbm(vec2(qUv.x * 6.0, qUv.y * 8.0 - uTime * 2.6));
        vec3 body = mix(uSecondaryColor, uPrimaryColor, posterize(clamp(pulse * 0.65 + qUv.y * 0.25, 0.0, 1.0)));
        finalCol = mix(body, uAccentColor, posterize(pow(fresnel, 1.35) * 0.75));
        alpha = clamp(smoothstep(0.0, 0.06, qUv.y) * smoothstep(1.0, 0.88, qUv.y) * 0.94, 0.0, 0.96);
      }
    }

    // ------------------------------------------------------------------
    // 100: GEYSER FLAMES (SEPARATED UPWARD FIRE SPLASH SHADER)
    // ------------------------------------------------------------------
    if (uArchetype == 100.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.6, 2.8));
      float flameA = fbm(vec2(qUv.x * 11.0, qUv.y * 6.5 - uTime * 6.2));
      float flameB = fbm(vec2(qUv.x * 18.0 + 1.3, qUv.y * 12.0 - uTime * 8.4));
      float lick = clamp(flameA * 0.65 + flameB * 0.35, 0.0, 1.0);
      float breakup = smoothstep(0.58, 0.98, uProgress) * 0.55;
      float vMask = smoothstep(0.0, 0.08, qUv.y) * smoothstep(1.0, 0.12, qUv.y + (1.0 - lick) * 0.48 + breakup);
      float heat = clamp((1.0 - qUv.y * 0.78) * 0.65 + lick * 0.55 - breakup * 0.45, 0.0, 1.0);
      if (heat > 0.68) {
        finalCol = uAccentColor;
      } else if (heat > 0.38) {
        finalCol = uPrimaryColor;
      } else {
        finalCol = uSecondaryColor;
      }
      alpha = clamp(smoothstep(0.18, 0.48, vMask * (0.45 + lick * 0.8)), 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 101: GEYSER (DEDICATED SEPARATED WATER GEYSER PSM)
    // ------------------------------------------------------------------
    if (uArchetype == 101.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.4, 3.0));
      float turbAmt = clamp(uTurbulence, 0.0, 4.0);
      float swirlTwist = uSwirl * 0.38;
      float streamU = (uSubRole > 1.5)
        ? (qUv.x + qUv.y * swirlTwist * 0.08)
        : (qUv.x + qUv.y * swirlTwist * 0.24 + uTime * (uSwirl * 0.07));
      float turbWarp = (fbm(vec2(streamU * 5.5, qUv.y * 4.2 - uTime * 3.8)) - 0.5) * (0.06 + turbAmt * 0.26);
      float stream = fbm(vec2(
        streamU * (11.0 + turbAmt * 5.0) + turbWarp * 4.0,
        qUv.y * (7.0 + turbAmt * 2.5) - uTime * (6.4 + abs(uScrollSpeed) * 0.7) + turbWarp * 2.2
      ));
      float foam = smoothstep(0.56 - turbAmt * 0.07, 0.86, stream + qUv.y * 0.28 + fresnel * 0.32 + turbAmt * 0.08);
      if (uSubRole > 1.5) {
        // Geyser top crown remains intact until fade-out event, then dissolves upwards cleanly with frothy breakup
        float crownNoise = fbm(vec2(
          streamU * (12.5 + turbAmt * 5.5) + 1.7 + turbWarp * 2.5,
          qUv.y * (8.5 + turbAmt * 3.0) - uTime * (6.8 + abs(uScrollSpeed) * 0.5)
        ));
        float dissolveUp = clamp(1.0 - uFadeOutLevel, 0.0, 1.0);
        float cutRaw = smoothstep(dissolveUp * 1.24 - 0.16, dissolveUp * 1.24 + 0.08, qUv.y + (crownNoise - 0.42) * 0.44);
        float cutUp = mix(1.0, cutRaw, smoothstep(0.0, 0.08, dissolveUp));
        float crestWhite = smoothstep(0.42 - turbAmt * 0.06, 0.88, crownNoise + qUv.y * 0.35 + dissolveUp * 0.35 + turbAmt * 0.08);
        finalCol = mix(uPrimaryColor, uAccentColor, posterize(clamp(0.45 + crestWhite * 0.55, 0.0, 1.0)));
        alpha = clamp(smoothstep(0.0, 0.12, qUv.y) * smoothstep(1.0, 0.35, qUv.y) * cutUp * (0.58 + foam * 0.38), 0.0, 0.94);
      } else if (uSubRole > 0.5) {
        finalCol = mix(uPrimaryColor, uAccentColor, posterize(clamp(0.48 + foam * 0.52, 0.0, 1.0)));
        alpha = clamp(smoothstep(0.0, 0.14, qUv.y) * smoothstep(1.0, 0.18, qUv.y) * (0.55 + foam * 0.4), 0.0, 0.9);
      } else {
        vec3 hydro = mix(uSecondaryColor, uPrimaryColor, posterize(clamp(0.35 + stream * 0.65, 0.0, 1.0)));
        finalCol = mix(hydro, uAccentColor, posterize(foam * 0.88));
        alpha = clamp(smoothstep(0.0, 0.06, qUv.y) * smoothstep(1.0, 0.72, qUv.y) * (0.62 + foam * 0.32), 0.0, 0.92);
      }
    }

    // ------------------------------------------------------------------
    // 102: SLASH RIFT (GROUND BREACH DIMENSIONAL FISSURE)
    // ------------------------------------------------------------------
    if (uArchetype == 102.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(3.0, 2.0));
      float crack = fbm(vec2(qUv.x * 12.0 - uTime * 2.5, qUv.y * 7.0));
      float edgeDist = abs(qUv.y - 0.5) * 2.0;
      float lenTaper = smoothstep(0.0, 0.12, qUv.x) * smoothstep(1.0, 0.88, qUv.x);
      if (uSubRole > 3.5) {
        float seam = 1.0 - smoothstep(0.08, 0.52, edgeDist + (crack - 0.5) * 0.25);
        finalCol = mix(vec3(0.02, 0.02, 0.08), uSecondaryColor, posterize(crack * 0.6));
        alpha = clamp(lenTaper * seam * 0.96, 0.0, 0.98);
      } else if (uSubRole > 0.5) {
        float tear = smoothstep(0.0, 0.14, qUv.y) * smoothstep(1.0, 0.2, qUv.y + (1.0 - crack) * 0.35);
        finalCol = mix(uPrimaryColor, uAccentColor, posterize(clamp(0.45 + crack * 0.55, 0.0, 1.0)));
        alpha = clamp(lenTaper * tear * 0.92, 0.0, 1.0);
      } else {
        float rim = smoothstep(0.96, 0.42, edgeDist + (crack - 0.5) * 0.24) * smoothstep(0.12, 0.38, edgeDist);
        finalCol = mix(uPrimaryColor, uAccentColor, posterize(clamp(rim * 0.85 + crack * 0.35, 0.0, 1.0)));
        alpha = clamp(lenTaper * rim * 1.15, 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 103: WHIRLWIND (TEARING TORUS CYCLONE WIND BANDS)
    // ------------------------------------------------------------------
    if (uArchetype == 103.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(3.2, 1.8));
      float streak = fbm(vec2(qUv.x * 14.0 - uTime * 7.2, qUv.y * 3.5));
      float slip = smoothstep(0.28, 0.78, sin(qUv.x * 18.85 - uTime * 9.0 + streak * 3.0) * 0.5 + 0.5);
      float edgeEnv = sin(qUv.y * 3.14159);
      vec3 windCol = computeRamp(clamp(0.35 + slip * 0.48 + fresnel * 0.25, 0.0, 1.0));
      finalCol = mix(windCol, uAccentColor, posterize(smoothstep(0.68, 0.96, slip) * 0.85));
      alpha = clamp(edgeEnv * (0.28 + slip * 0.72), 0.0, 0.96);
    }

    // ------------------------------------------------------------------
    // 104: WIND BLOW (CURVED RUSHING WIND WAVE PANEL)
    // ------------------------------------------------------------------
    if (uArchetype == 104.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.6, 2.2));
      float g = fbm(vec2(qUv.x * 9.0 - uTime * 5.0, qUv.y * 10.0));
      float bands = smoothstep(0.25, 0.82, 0.5 + 0.5 * sin(qUv.y * 22.0 + g * 3.2 - uTime * 6.0));
      float xEnv = smoothstep(0.0, 0.22, qUv.x) * smoothstep(1.0, 0.78, qUv.x);
      float yEnv = smoothstep(0.0, 0.2, qUv.y) * smoothstep(1.0, 0.8, qUv.y);
      finalCol = mix(computeRamp(clamp(0.4 + bands * 0.45, 0.0, 1.0)), uAccentColor, posterize(bands * xEnv * 0.85));
      alpha = clamp(xEnv * yEnv * (0.25 + bands * 0.72), 0.0, 0.94);
    }

    // ------------------------------------------------------------------
    // 105: EXPLOSION (DOME) (LAYERED HEMISPHERICAL BLAST DOME)
    // ------------------------------------------------------------------
    if (uArchetype == 105.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.2, 2.2));
      float plasma = fbm(vec2(qUv.x * 9.0 + uTime * 1.4, qUv.y * 8.0 - uTime * 3.8));
      float veins = smoothstep(0.58, 0.86, plasma + fresnel * 0.35);
      float groundFade = smoothstep(0.0, 0.14, qUv.y);
      if (uSubRole > 0.5) {
        finalCol = mix(uPrimaryColor, uAccentColor, posterize(clamp(0.55 + veins * 0.45, 0.0, 1.0)));
        alpha = clamp(groundFade * (0.45 + fresnel * 0.55) * (1.0 - smoothstep(0.75, 1.0, uProgress)), 0.0, 0.98);
      } else {
        vec3 domeCol = computeRamp(clamp(0.28 + plasma * 0.5 + fresnel * 0.42, 0.0, 1.0));
        finalCol = mix(domeCol, uAccentColor, posterize(veins * 0.85));
        alpha = clamp(groundFade * (0.58 + veins * 0.38) * (1.0 - smoothstep(0.78, 1.0, uProgress)), 0.0, 0.95);
      }
    }

    // ------------------------------------------------------------------
    // 106: AURA DEBRIS (CRAGGY LEVITATION PEBBLES + GROUND RING + GRAVITY STREAKS)
    // ------------------------------------------------------------------
    if (uArchetype == 106.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.0, 2.2));
      if (uSubRole > 1.5) {
        // Subtle vertical upward gravity dust-streak ribbons
        float sx = 1.0 - abs(qUv.x - 0.5) * 2.0;
        float sy = smoothstep(0.0, 0.18, qUv.y) * smoothstep(1.0, 0.25, qUv.y);
        float drift = 0.55 + 0.45 * sin(qUv.y * 12.0 - uTime * 8.0);
        finalCol = mix(uPrimaryColor, uAccentColor, posterize(clamp(sx * 0.7 + drift * 0.3, 0.0, 1.0)));
        alpha = clamp(sx * sy * drift * 0.52, 0.0, 0.65);
      } else if (uSubRole > 0.5) {
        // Ground fracture aura ring
        vec2 c = (qUv - 0.5) * 2.0;
        float r = length(c);
        float ang = atan(c.y, c.x);
        float cracks = fbm(vec2(ang * 4.5, r * 6.0));
        float ring = smoothstep(0.24, 0.04, abs(r - 0.74 + (cracks - 0.5) * 0.14));
        float spokes = smoothstep(0.62, 0.86, sin(ang * 8.0 + cracks * 4.0) * 0.5 + 0.5) * smoothstep(0.32, 0.78, r) * (1.0 - smoothstep(0.82, 0.98, r));
        float m = clamp(ring * 0.8 + spokes * 0.55, 0.0, 1.0);
        finalCol = mix(uSecondaryColor, uAccentColor, posterize(m * 0.75));
        alpha = clamp(m * 0.72, 0.0, 0.85);
      } else {
        // Faceted dark stone pebbles & splinter shards with subtle aura rim highlight
        float sunDot = dot(nrm, normalize(vec3(0.42, 0.86, 0.35))) * 0.5 + 0.5;
        float grit = fbm(qUv * 9.0);
        vec3 rock = mix(uSecondaryColor, uPrimaryColor, posterize(clamp(sunDot * 0.7 + grit * 0.3, 0.0, 1.0)));
        finalCol = mix(rock, uAccentColor, posterize(pow(fresnel, 2.2) * 0.48));
        alpha = 1.0;
      }
    }

    // ------------------------------------------------------------------
    // 107: CLAW SLASH (TRIPLE PARALLEL DIAGONAL FIERY CLAW RAKE MARKS)
    // ------------------------------------------------------------------
    if (uArchetype == 107.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(3.2, 2.4));
      float taper = smoothstep(0.0, 0.16, qUv.x) * smoothstep(1.0, 0.82, qUv.x);
      float rakeN = fbm(vec2(qUv.x * 14.0 - uTime * 9.0, qUv.y * 8.0));
      float dCenter = abs(qUv.y - 0.5) * 2.0;
      if (uSubRole > 0.5) {
        // Incandescent white inner claw core
        float core = 1.0 - smoothstep(0.08, 0.58, dCenter + (rakeN - 0.5) * 0.16);
        finalCol = mix(uPrimaryColor, uAccentColor, posterize(clamp(core * 1.15, 0.0, 1.0)));
        alpha = clamp(taper * core * 1.15, 0.0, 1.0);
      } else {
        // Fiery red-orange outer claw streak wake with serrated edges
        float outerMask = 1.0 - smoothstep(0.28, 0.96, dCenter + (rakeN - 0.45) * 0.32);
        float hotSpine = 1.0 - smoothstep(0.0, 0.38, dCenter);
        vec3 fireCol = mix(uSecondaryColor, uPrimaryColor, posterize(clamp(outerMask + rakeN * 0.25, 0.0, 1.0)));
        finalCol = mix(fireCol, uAccentColor, posterize(hotSpine * 0.95));
        alpha = clamp(taper * outerMask * (0.78 + hotSpine * 0.22), 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 108: LIGHTING SWORD (GROUND SMASH LUMINOUS FISSURED LIGHT BLADE)
    // ------------------------------------------------------------------
    if (uArchetype == 108.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.2, 2.8));
      float strata = fbm(vec2(qUv.x * 7.5 + sin(qUv.y * 9.0) * 0.3, qUv.y * 9.0 - uTime * 3.8));
      float fissure = smoothstep(0.42, 0.68, 1.0 - abs(strata - 0.5) * 4.4);
      if (uSubRole > 0.5) {
        // Outer luminous electric-light aura sheath & crackle arcs
        float edgeGlow = pow(fresnel, 1.35);
        float arc = smoothstep(0.58, 0.92, sin(qUv.y * 28.0 - uTime * 16.0 + strata * 6.0) * 0.5 + 0.5);
        finalCol = mix(uPrimaryColor, uAccentColor, posterize(clamp(edgeGlow * 0.7 + arc * 0.5, 0.0, 1.0)));
        alpha = clamp((edgeGlow * 0.62 + arc * 0.45) * smoothstep(0.0, 0.1, qUv.y), 0.0, 0.92);
      } else {
        // Core blade: dark-tinted electric crystal fractured with blazing white-gold Ground Smash light seams
        vec3 baseCol = mix(uSecondaryColor * 0.55, uPrimaryColor, posterize(clamp(0.35 + strata * 0.45 + qUv.y * 0.25, 0.0, 1.0)));
        vec3 seamCol = mix(baseCol, uAccentColor, posterize(clamp(fissure * 0.95 + pow(fresnel, 1.4) * 0.85, 0.0, 1.0)));
        finalCol = seamCol;
        alpha = 0.98;
      }
    }

    // ------------------------------------------------------------------
    // 109: THUNDER DOME (LIGHTNING STRIKE DOME CAGE + GLOWING BASE RING)
    // ------------------------------------------------------------------
    if (uArchetype == 109.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(3.0, 1.6));
      float strobe = 0.62 + 0.38 * sin(uTime * 34.0 + qUv.x * 24.0);
      if (uSubRole > 0.5) {
        // Glowing electric ground base ring
        float rCore = 1.0 - abs(qUv.y - 0.5) * 2.0;
        float arcWave = 0.55 + 0.45 * sin(qUv.x * 36.0 - uTime * 14.0 + fbm(vec2(qUv.x * 12.0, uTime * 4.0)) * 5.0);
        finalCol = mix(uPrimaryColor, uAccentColor, posterize(clamp(rCore * 0.8 + arcWave * 0.4, 0.0, 1.0)));
        alpha = clamp(rCore * (0.65 + arcWave * 0.35), 0.0, 1.0);
      } else {
        // Branching hemispherical lightning arc ribbons (no solid sphere)
        float boltCore = 1.0 - abs(qUv.y - 0.5) * 2.0;
        float crackle = fbm(vec2(qUv.x * 18.0 - uTime * 16.0, qUv.y * 4.0));
        float pulse = smoothstep(0.08, 0.72, boltCore + (crackle - 0.45) * 0.35);
        finalCol = mix(uPrimaryColor, uAccentColor, posterize(clamp(boltCore * 1.15 * strobe, 0.0, 1.0)));
        alpha = clamp(pulse * strobe * 1.15, 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 110: THUNDER BLAST (MULTI-DIRECTIONAL OUTWARD LIGHTNING BOLTS)
    // ------------------------------------------------------------------
    if (uArchetype == 110.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(3.2, 1.6));
      float boltCore = 1.0 - abs(qUv.y - 0.5) * 2.0;
      float flicker = 0.58 + 0.42 * sin(uTime * 42.0 + qUv.x * 28.0);
      float tipGrow = 1.0 - smoothstep(clamp(uProgress * 2.8, 0.05, 1.15), clamp(uProgress * 2.8 + 0.14, 0.18, 1.3), qUv.x);
      float energy = clamp(boltCore * 1.2 * flicker, 0.0, 1.0);
      finalCol = mix(mix(uSecondaryColor, uPrimaryColor, posterize(energy)), uAccentColor, posterize(smoothstep(0.35, 0.85, boltCore)));
      alpha = clamp(smoothstep(0.06, 0.65, boltCore) * tipGrow * (1.0 - smoothstep(0.76, 1.0, uProgress)), 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 111: WHOOSH (CRISP HORIZONTAL SPEED-LINE STREAKS + THIN GROUND RING)
    // ------------------------------------------------------------------
    if (uArchetype == 111.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(3.5, 1.5));
      if (uSubRole > 0.5) {
        // Subtle thin expanding ground ring at start (no dust)
        vec2 c = (qUv - 0.5) * 2.0;
        float r = length(c);
        float ring = smoothstep(0.08, 0.015, abs(r - 0.82));
        finalCol = mix(uPrimaryColor, uAccentColor, 0.85);
        alpha = clamp(ring * 0.65 * (1.0 - smoothstep(0.35, 0.82, uProgress)), 0.0, 0.8);
      } else {
        // Crisp razor speed-line streak
        float lenEnv = smoothstep(0.0, 0.25, qUv.x) * smoothstep(1.0, 0.78, qUv.x);
        float wCore = 1.0 - abs(qUv.y - 0.5) * 2.0;
        finalCol = mix(uPrimaryColor, uAccentColor, posterize(clamp(0.5 + wCore * 0.5, 0.0, 1.0)));
        alpha = clamp(lenEnv * smoothstep(0.05, 0.72, wCore), 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 112: SABER SLASH (STRAIGHT LEADING BLADE + ANGULAR PLASMA WEDGE FAN)
    // ------------------------------------------------------------------
    if (uArchetype == 112.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(3.2, 2.4));
      if (uSubRole > 1.5) {
        // Bright outer tip flare star
        vec2 c = (qUv - 0.5) * 2.0;
        float r = length(c);
        float star = 1.0 - smoothstep(0.04, 0.45, r);
        float crossF = max(smoothstep(0.16, 0.0, abs(c.x)) * (1.0 - abs(c.y)), smoothstep(0.16, 0.0, abs(c.y)) * (1.0 - abs(c.x)));
        finalCol = mix(uPrimaryColor, uAccentColor, posterize(clamp(star + crossF * 0.6, 0.0, 1.0)));
        alpha = clamp((star + crossF * 0.75) * (1.0 - smoothstep(0.85, 1.0, r)), 0.0, 1.0);
      } else if (uSubRole > 0.5) {
        // Straight luminous white-pink leading energy blade bar
        float core = 1.0 - abs(qUv.x - 0.5) * 2.0;
        finalCol = mix(uPrimaryColor, uAccentColor, posterize(clamp(0.45 + core * 0.75, 0.0, 1.0)));
        alpha = clamp(0.78 + core * 0.22, 0.0, 1.0);
      } else {
        // Sweeping angular plasma wedge/fan with speckled dissipation trailing behind u=1
        float speckle = hash21(floor(qUv * vec2(28.0, 18.0) + vec2(-uTime * 4.0, 0.0)));
        float fanTrail = pow(clamp(qUv.x, 0.0, 1.0), 1.45);
        float outerRim = smoothstep(0.68, 0.98, qUv.y);
        float radialFade = smoothstep(0.02, 0.24, qUv.y) * smoothstep(1.0, 0.94, qUv.y);
        float leadEdge = smoothstep(0.82, 0.99, qUv.x);
        float sparkBreak = mix(step(0.68, speckle) * 0.85, 1.0, smoothstep(0.18, 0.72, qUv.x));
        vec3 plasma = mix(uSecondaryColor, uPrimaryColor, posterize(clamp(fanTrail * 0.8 + outerRim * 0.45, 0.0, 1.0)));
        finalCol = mix(plasma, uAccentColor, posterize(clamp(leadEdge * 0.95 + outerRim * leadEdge * 0.5, 0.0, 1.0)));
        alpha = clamp(radialFade * (fanTrail * 0.78 + outerRim * fanTrail * 0.45 + leadEdge * 0.4) * sparkBreak, 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 113: PULSAR WAVE (TWIN OPPOSITE FEATHERED SPIRAL PLASMA TRAILS)
    // ------------------------------------------------------------------
    if (uArchetype == 113.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(3.2, 2.0));
      float taper = smoothstep(0.0, 0.14, qUv.x) * smoothstep(1.0, 0.76, qUv.x);
      float wisp = fbm(vec2(qUv.x * 12.0 - uTime * 6.5, qUv.y * 6.0));
      float dEdge = abs(qUv.y - 0.5) * 2.0;
      float feather = 1.0 - smoothstep(0.18, 0.98, dEdge + (wisp - 0.45) * 0.42);
      float whiteSpine = 1.0 - smoothstep(0.0, 0.36, dEdge);
      vec3 cobalt = mix(uSecondaryColor, uPrimaryColor, posterize(clamp(feather + wisp * 0.3, 0.0, 1.0)));
      finalCol = mix(cobalt, uAccentColor, posterize(clamp(whiteSpine * 0.95 + smoothstep(0.68, 0.95, qUv.x) * 0.35, 0.0, 1.0)));
      alpha = clamp(taper * feather * (0.72 + whiteSpine * 0.28), 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 114: LASER SWEEP (STATIC MOLTEN GROUND-BURN BURROW TRAIL)
    // ------------------------------------------------------------------
    if (uArchetype == 114.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(3.2, 2.2));
      float scorchN = fbm(vec2(qUv.x * 14.0, qUv.y * 8.0 + uTime * 0.45));
      float dC = abs((qUv.y - 0.5) * 2.0 + (scorchN - 0.5) * 0.24);
      float lenMask = smoothstep(0.0, 0.06, qUv.x) * smoothstep(1.0, 0.94, qUv.x);
      float whiteCore = 1.0 - smoothstep(0.0, 0.28, dC);
      float magmaEdge = 1.0 - smoothstep(0.22, 0.88, dC);
      float emberPulse = 0.82 + 0.18 * sin(uTime * 8.0 + qUv.x * 16.0);
      vec3 crimson = mix(uSecondaryColor, uPrimaryColor, posterize(clamp(magmaEdge * emberPulse + scorchN * 0.25, 0.0, 1.0)));
      finalCol = mix(crimson, uAccentColor, posterize(clamp(whiteCore * 1.2 * emberPulse, 0.0, 1.0)));
      alpha = clamp(lenMask * (magmaEdge * 0.92 + whiteCore * 0.35), 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 115: BURROW DUST (FACETED TUMBLING DIRT & EARTH MOUNDS)
    // ------------------------------------------------------------------
    if (uArchetype == 115.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(1.8, 1.8));
      float sunDot = dot(nrm, normalize(vec3(0.45, 0.88, 0.35))) * 0.5 + 0.5;
      float soil = fbm(qUv * 9.0);
      float shade = clamp(sunDot * 0.68 + soil * 0.32, 0.0, 1.0);
      vec3 dirt = mix(uSecondaryColor, uPrimaryColor, posterize(shade));
      finalCol = mix(dirt, uAccentColor, posterize(smoothstep(0.72, 0.98, shade) * 0.55));
      alpha = 1.0;
    }

    // ------------------------------------------------------------------
    // 116: DEBRIS ROCK (CRAGGY SLATE BOULDER CLUSTER + FRACTURE CREVICES)
    // ------------------------------------------------------------------
    if (uArchetype == 116.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.0, 2.0));
      float sunDot = dot(nrm, normalize(vec3(0.45, 0.92, 0.32))) * 0.5 + 0.5;
      float bevelDot = dot(nrm, normalize(vec3(-0.35, 0.45, 0.8))) * 0.5 + 0.5;
      float strata = fbm(qUv * 7.5 + vLocalPos.xz * 2.2);
      float crack = smoothstep(0.68, 0.86, fbm(qUv * 12.0 - vLocalPos.xy * 1.9));
      float cel = posterize(clamp(sunDot * 0.65 + bevelDot * 0.22 + strata * 0.24 - crack * 0.35, 0.0, 1.0));
      vec3 stone = mix(uSecondaryColor, uPrimaryColor, cel);
      vec3 highlight = mix(stone, uAccentColor, posterize(smoothstep(0.76, 0.98, cel) * 0.72));
      finalCol = mix(highlight, uSecondaryColor * 0.45, crack * 0.65);
      alpha = 1.0;
    }

    // ------------------------------------------------------------------
    // 117: LIGHTING BOLT (ELECTRIC PLUME FLARE -> BROKEN VERTICAL SHAFTS)
    // ------------------------------------------------------------------
    if (uArchetype == 117.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(3.0, 3.6));
      if (uSubRole > 1.5) {
        // Diagonal shattered base splinters flaring outward near origin
        float span = smoothstep(0.0, 0.14, qUv.y) * smoothstep(1.0, 0.68, qUv.y);
        float wCore = 1.0 - abs(qUv.x - 0.5) * 2.0;
        float core = smoothstep(0.15, 0.78, wCore);
        float lifeFade = smoothstep(0.32, 0.44, uProgress) * (1.0 - smoothstep(0.76, 0.98, uProgress));
        finalCol = mix(uPrimaryColor, uAccentColor, posterize(clamp(0.42 + core * 0.65, 0.0, 1.0)));
        alpha = clamp(span * core * lifeFade * 1.15, 0.0, 1.0);
      } else if (uSubRole > 0.5) {
        // Phase 2: Fragmented jagged vertical lightning shaft dissolving into mid-air segments
        float lifeEnv = smoothstep(0.36, 0.46, uProgress) * (1.0 - smoothstep(0.84, 1.0, uProgress));
        float breakN = noise2(vec2(qUv.y * 8.5 + floor(uTime * 10.0) * 0.37, 2.7));
        float segCut = smoothstep(0.16, 0.34, qUv.y) * step(mix(0.12, 0.68, smoothstep(0.45, 0.96, uProgress)), breakN);
        float wEdge = 1.0 - abs(qUv.x - 0.5) * 2.0;
        float rimMask = smoothstep(0.08, 0.42, wEdge);
        float whiteSpine = smoothstep(0.54, 0.88, wEdge);
        vec3 boltCol = mix(uPrimaryColor, uAccentColor, posterize(clamp(whiteSpine * 0.95 + (1.0 - wEdge) * 0.25, 0.0, 1.0)));
        finalCol = mix(uSecondaryColor, boltCol, posterize(clamp(rimMask, 0.0, 1.0)));
        alpha = clamp(rimMask * segCut * lifeEnv * smoothstep(1.0, 0.86, qUv.y), 0.0, 1.0);
      } else {
        // Phase 1: Chunky spiked violet-white electric flame plume flaring at base
        float phaseEnv = (1.0 - smoothstep(0.34, 0.46, uProgress));
        float radialX = abs(qUv.x - 0.5) * 2.0;
        float jag = fbm(vec2(qUv.x * 5.0, qUv.y * 4.5 - uTime * 7.0));
        float baseFlare = mix(0.95, 0.24, pow(qUv.y, 0.72));
        float plumeShape = smoothstep(baseFlare + (jag - 0.5) * 0.34, baseFlare - 0.24, radialX);
        float innerCore = smoothstep(baseFlare * 0.58, 0.04, radialX) * smoothstep(0.92, 0.12, qUv.y);
        float spikeEdge = plumeShape * (1.0 - innerCore * 0.5);
        vec3 col = mix(uSecondaryColor, uPrimaryColor, posterize(clamp(spikeEdge + jag * 0.25, 0.0, 1.0)));
        finalCol = mix(col, uAccentColor, posterize(clamp(innerCore * 1.15, 0.0, 1.0)));
        alpha = clamp(plumeShape * smoothstep(0.0, 0.08, qUv.y) * smoothstep(1.0, 0.75, qUv.y) * phaseEnv, 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 118: TORNADO POLE / FROZEN TORNADO (TWISTED CORE + WIDE HALOS + RIBBONS)
    // ------------------------------------------------------------------
    if (uArchetype == 118.0) {
      archMatched = true;
      float activeT = step(0.01, abs(uScrollSpeed)) * uTime;
      vec2 qUv = snapUv(vUv, vec2(2.6, 2.8));
      if (uSubRole > 1.5) {
        // Outer dark peeling wind/frost ribbons
        float ribBand = sin(qUv.x * 6.28318 * 3.0 + qUv.y * 9.0 - activeT * 5.5) * 0.5 + 0.5;
        float ribNoise = fbm(vec2(qUv.x * 7.0 - activeT * 1.2, qUv.y * 5.0 - activeT * 3.2));
        float ribMask = smoothstep(0.48, 0.76, ribBand * 0.62 + ribNoise * 0.52);
        float vEnv = smoothstep(0.0, 0.12, qUv.y) * smoothstep(1.0, 0.86, qUv.y);
        finalCol = mix(uSecondaryColor * 0.42, uPrimaryColor * 0.65, posterize(ribMask * 0.55));
        alpha = clamp(ribMask * vEnv * 0.88, 0.0, 0.92);
      } else if (uSubRole > 0.5) {
        // Layered top & ground swirling halo discs + outer dark ink ring streaks
        vec2 c = (qUv - 0.5) * 2.0;
        float r = length(c);
        float ang = atan(c.y, c.x);
        float spin = ang + activeT * 4.4 * dirSign - r * 3.8;
        float streak = fbm(vec2(spin * 2.4, r * 9.0));
        float outerDark = smoothstep(0.76, 0.84, r) * (1.0 - smoothstep(0.91, 0.99, r)) * smoothstep(0.32, 0.78, sin(spin * 5.0 + streak * 3.0) * 0.5 + 0.5);
        float glowRing = smoothstep(0.34, 0.54, r) * (1.0 - smoothstep(0.76, 0.90, r));
        float rimBright = smoothstep(0.09, 0.015, abs(r - 0.68)) + smoothstep(0.08, 0.015, abs(r - 0.54)) * 0.75;
        float intensity = clamp(glowRing * (0.45 + streak * 0.65) + rimBright * 0.95, 0.0, 1.0);
        vec3 haloCol = mix(uSecondaryColor, uPrimaryColor, posterize(intensity));
        haloCol = mix(haloCol, uAccentColor, posterize(smoothstep(0.55, 0.98, intensity)));
        finalCol = mix(haloCol, uSecondaryColor * 0.35, outerDark * 0.85);
        alpha = clamp(max(glowRing * (0.42 + streak * 0.55) + rimBright * 0.75, outerDark * 0.82), 0.0, 0.96);
      } else {
        // Twisted S-curved tornado column with diagonal incandescent cyclone bands
        float spiralU = qUv.x * 6.28318 * 3.0 + qUv.y * 14.0 - activeT * 7.2 * dirSign;
        float band = sin(spiralU) * 0.5 + 0.5;
        float turbN = fbm(vec2(qUv.x * 10.0 - activeT * 2.8 * dirSign, qUv.y * 8.0 - activeT * 4.5));
        float vein = smoothstep(0.32, 0.84, band * 0.62 + turbN * 0.52);
        float hotCore = smoothstep(0.68, 0.96, vein + fresnel * 0.18);
        vec3 deep = mix(uSecondaryColor * 0.55, uPrimaryColor, posterize(vein));
        finalCol = mix(deep, uAccentColor, posterize(hotCore));
        float capFade = smoothstep(0.0, 0.06, qUv.y) * smoothstep(1.0, 0.94, qUv.y);
        alpha = clamp(capFade * (0.55 + vein * 0.45), 0.0, 0.96);
      }
    }

    // ------------------------------------------------------------------
    // 119: MAGMA SPHERE (CRACKED OBSIDIAN VORONOI CRUST + LAVA FISSURES)
    // ------------------------------------------------------------------
    if (uArchetype == 119.0) {
      archMatched = true;
      vec3 sp = normalize(vLocalPos + vec3(0.0001)) * 3.35;
      if (uPixelMode < 1.5 && uScreenPixelFilter < 0.5) {
        sp = floor(sp * 10.0) / 10.0;
      }
      vec3 cellBase = floor(sp);
      vec3 cellFrac = fract(sp);
      float d1 = 8.0;
      float d2 = 8.0;
      for (int oz = -1; oz <= 1; oz++) {
        for (int oy = -1; oy <= 1; oy++) {
          for (int ox = -1; ox <= 1; ox++) {
            vec3 off = vec3(float(ox), float(oy), float(oz));
            vec3 cid = cellBase + off;
            vec3 rnd = vec3(
              hash31(cid),
              hash31(cid + vec3(17.3, 41.9, 9.7)),
              hash31(cid + vec3(53.1, 11.3, 29.3))
            );
            vec3 pt = off + 0.14 + rnd * 0.72 - cellFrac;
            float dist = length(pt);
            if (dist < d1) {
              d2 = d1;
              d1 = dist;
            } else if (dist < d2) {
              d2 = dist;
            }
          }
        }
      }
      float seamDist = d2 - d1;
      float seamWidth = mix(0.11, 0.24, clamp(uTurbulence * 0.35 + 0.25, 0.0, 1.0));
      float fissure = 1.0 - smoothstep(seamWidth * 0.45, seamWidth, seamDist);
      float hotCenter = 1.0 - smoothstep(0.015, seamWidth * 0.55, seamDist);
      float pulse = 0.88 + 0.12 * sin(uTime * 3.2 * max(0.2, abs(uScrollSpeed)) + d1 * 6.0);
      vec3 obsidian = uSecondaryColor * (0.28 + 0.16 * fresnel);
      vec3 lava = mix(uPrimaryColor, uAccentColor, posterize(clamp(hotCenter * 1.1 * pulse, 0.0, 1.0)));
      float lavaMask = clamp(fissure * (0.9 + 0.25 * fresnel), 0.0, 1.0);
      finalCol = mix(obsidian, lava, posterize(lavaMask));
      finalCol += uPrimaryColor * fresnel * 0.32;
      alpha = 1.0;
    }

    // ------------------------------------------------------------------
    // 120: MAGMA RING (INSTANT FLAT POLYGONAL MOLTEN CRACK RING + SCORCH RAYS)
    // ------------------------------------------------------------------
    if (uArchetype == 120.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.6, 2.6));
      vec2 c = (qUv - 0.5) * 2.0;
      float r = length(c);
      float ang = atan(c.y, c.x);

      // Broken polygonal outer magma ring (no circular rotation or slow grow-in)
      float facetPoly = cos(mod(ang + 3.14159 / 7.0, 6.28318 / 7.0) - 3.14159 / 7.0);
      float polyR = r * facetPoly;
      float jitter = (fbm(vec2(cos(ang) * 4.5, sin(ang) * 4.5)) - 0.5) * 0.09;
      float mainRing = smoothstep(0.068, 0.014, abs(polyR - (0.58 + jitter)));

      // Sharp jagged interior magma cross-cracks & glowing center fracture
      float crackA = smoothstep(0.055, 0.008, abs(c.y * 0.92 + sin(c.x * 9.5) * 0.075)) * (1.0 - smoothstep(0.45, 0.72, r));
      float crackB = smoothstep(0.052, 0.008, abs(c.x * 0.85 - c.y * 0.52 + cos(c.y * 11.0) * 0.065)) * (1.0 - smoothstep(0.44, 0.70, r));
      float crossSpokes = smoothstep(0.04, 0.008, abs(sin(ang * 5.0 + fbm(c * 4.2) * 1.4))) * step(0.18, r) * (1.0 - smoothstep(0.62, 0.94, r));
      float centerGlow = smoothstep(0.32, 0.03, r);

      // Soft dark radial blast scorch rays extending outward
      float scorchAngle = abs(sin(ang * 14.0 + hash21(vec2(floor(ang * 14.0), 1.0)) * 1.8));
      float scorchRays = smoothstep(0.28, 0.88, scorchAngle) * smoothstep(0.24, 0.45, r) * (1.0 - smoothstep(0.65, 0.99, r));

      float magmaMask = clamp(mainRing + (crackA + crackB) * 0.95 + crossSpokes * 0.65 + centerGlow * 0.95, 0.0, 1.0);
      vec3 emberCol = mix(uSecondaryColor, uPrimaryColor, posterize(clamp(magmaMask * 0.9, 0.0, 1.0)));
      emberCol = mix(emberCol, uAccentColor, posterize(clamp(centerGlow + (crackA + crackB) * 0.55 + mainRing * 0.45, 0.0, 1.0)));

      vec3 scorchCol = uSecondaryColor * 0.18;
      finalCol = mix(scorchCol, emberCol, smoothstep(0.08, 0.35, magmaMask));
      alpha = clamp(max(magmaMask, scorchRays * 0.55) * (1.0 - smoothstep(0.92, 1.0, r)), 0.0, 0.98);
    }

    // ------------------------------------------------------------------
    // 121: SHIFT RING (VIOLET RADIANT DISC + WHITE SPIKED SHOCK RING)
    // ------------------------------------------------------------------
    if (uArchetype == 121.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.8, 2.8));
      vec2 c = (qUv - 0.5) * 2.0;
      float r = length(c);
      float ang = atan(c.y, c.x);

      // Radial violet energy disc
      float innerAura = (1.0 - smoothstep(0.12, 0.78, r)) * smoothstep(0.10, 0.24, r);
      float coreHalo = smoothstep(0.38, 0.14, r) * smoothstep(0.08, 0.20, r);

      // Thin crooked radial white lightning veins spanning inner disc
      float veinWave = sin(ang * 11.0 + fbm(vec2(r * 9.0, ang * 2.5)) * 4.5 + sin(r * 16.0) * 0.55);
      float veins = smoothstep(0.92, 0.995, abs(veinWave)) * smoothstep(0.22, 0.36, r) * (1.0 - smoothstep(0.72, 0.84, r));

      // Crisp bright white outer ring at r = 0.77 with outward-pointing sharp spike teeth
      float ringLine = smoothstep(0.036, 0.008, abs(r - 0.77));
      float toothWave = 1.0 - abs(fract(ang * (26.0 / 6.28318)) * 2.0 - 1.0);
      float spikeHeight = 0.06 + 0.10 * hash21(vec2(floor(ang * (26.0 / 6.28318)), 3.1));
      float spikeBand = step(0.765, r) * (1.0 - smoothstep(0.765, 0.765 + spikeHeight * toothWave, r));

      float outerFade = 1.0 - smoothstep(0.93, 1.0, r);
      float whiteMask = clamp(ringLine + spikeBand * 0.95 + veins * 0.9 + coreHalo * 0.42, 0.0, 1.0);
      vec3 violetBase = mix(uSecondaryColor, uPrimaryColor, posterize(clamp(innerAura * 1.15 + coreHalo * 0.4, 0.0, 1.0)));
      finalCol = mix(violetBase, uAccentColor, posterize(whiteMask));
      alpha = clamp(max(innerAura * 0.76 + coreHalo * 0.45, whiteMask) * outerFade, 0.0, 1.0);
    }

    // ------------------------------------------------------------------
    // 122: SHIFT SPIKES (DARK OBSIDIAN OUTER FANGS + CYAN INNER CROWN)
    // ------------------------------------------------------------------
    if (uArchetype == 122.0) {
      archMatched = true;
      vec2 qUv = snapUv(vUv, vec2(2.4, 2.6));
      float h = clamp(qUv.y, 0.0, 1.0);
      if (uSubRole > 0.5) {
        // Dark obsidian-violet faceted outer spikes with crisp edge rim highlight
        float rim = smoothstep(0.35, 0.98, fresnel + h * 0.28);
        vec3 obsidian = uSecondaryColor * (0.28 + 0.18 * (dot(nrm, normalize(vec3(0.4, 0.85, 0.4))) * 0.5 + 0.5));
        finalCol = mix(obsidian, uPrimaryColor, posterize(rim * 0.65));
        alpha = clamp(smoothstep(0.0, 0.06, h) * 0.96, 0.0, 1.0);
      } else {
        // Radiant cyan-white serrated inner spikes
        float core = clamp(0.42 + h * 0.45 + fresnel * 0.35, 0.0, 1.0);
        finalCol = mix(uPrimaryColor, uAccentColor, posterize(core));
        alpha = clamp(smoothstep(0.0, 0.08, h) * 0.95, 0.0, 1.0);
      }
    }

    // ------------------------------------------------------------------
    // 21: MAGIC CIRCLE (ROTATING ARCANE RUNE DISC)
    // ------------------------------------------------------------------
    if (!archMatched) {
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

    // Apply Fade-In/Out time & spatial fade style smoothly (including additive/bloom brightness)
    float spatialFade = computeVfxSpatialFade(vUv, vLocalPos, viewDir, nrm);
    float baseAlpha = alpha;
    alpha *= spatialFade;

    // Optional Bayer dither mode
    if (uPixelMode > 0.5 && uPixelMode < 1.5) {
      float threshold = bayer4x4(gl_FragCoord.xy);
      if (alpha < threshold * 0.65) discard;
    }

    // Evaluate cutout against pre-fade alpha so fade-in/out smoothly dissolves opacity instead of snapping off
    if (baseAlpha < uAlphaCutout || alpha < 0.004) discard;

    vec3 outCol = finalCol * uEmissiveBoost * mix(1.0, spatialFade, 0.65);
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
  uniform float uPuffStyle; // 0=cel_billow, 1=voxel_blocks, 2=wispy_rings, 3=soft_clouds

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

    if (uKind < 1.5 && uBillow > 0.01 && uPuffStyle < 0.5) {
      float age = aPuffMeta.x;
      float seed = aPuffMeta.y;
      vec3 nSample = pos * 2.1 + vec3(seed * 7.13, -uTime * 1.15 - age * 1.8, seed * 4.37);
      float disp = (pFbm3(nSample) - 0.45) * uBillow * (0.42 + age * 0.25);
      pos += normal * disp;
    } else if (uKind < 1.5 && uPuffStyle > 1.5 && uPuffStyle < 2.5) {
      // Wispy rings ripple
      float seed = aPuffMeta.y;
      pos.y += sin(pos.x * 6.0 + uTime * 4.0 + seed * 6.0) * 0.08;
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
  uniform float uPuffStyle; // 0=cel_billow, 1=voxel_blocks, 2=wispy_rings, 3=soft_clouds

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
      vec2 snapFactor = (uPuffStyle > 0.5 && uPuffStyle < 1.5) ? vec2(0.55, 0.55) : vec2(1.4, 1.4);
      vec2 qUv = snapUv(vUv, snapFactor);
      float n = fbm(qUv * 5.2 + vec2(seed * 5.1, -uTime * 1.4 + seed * 2.7));
      float dissolveWeight = uPuffStyle > 2.5 ? 0.52 : 0.85;
      float clipThreshold = mix(0.08, 0.92, smoothstep(0.18, 1.0, age)) * (0.42 + uDissolveEdge * dissolveWeight);
      float puffEnv = uFadeStyle > 3.5 ? uOnceFade : clamp(uFadeInLevel * uFadeOutLevel * uOnceFade, 0.0, 1.0);
      if (n * 0.88 + (1.0 - age) * 0.38 < clipThreshold || puffEnv < 0.08) discard;

      float sunDot = dot(nrm, normalize(vec3(0.45, 0.86, 0.35))) * 0.5 + 0.5;
      if (uArchetype > 61.5 && uArchetype < 62.5) {
        vec3 frostCol = mix(uPrimaryColor, uAccentColor, posterize(clamp(0.45 + sunDot * 0.45 + n * 0.25, 0.0, 1.0)));
        frostCol *= (0.95 + 0.25 * fresnel);
        if (uNoGlow > 0.5) frostCol = clamp(frostCol, 0.0, 1.0);
        gl_FragColor = vec4(frostCol, 1.0);
        return;
      }

      float fireLevel = clamp(
        (1.0 - age * 0.78) * 0.58 * heat + sunDot * 0.34 + n * 0.32 + fresnel * 0.16,
        0.0,
        1.0
      );
      float qBand = posterize(fireLevel);
      vec3 lowCol = mix(uSecondaryColor, uPrimaryColor, clamp(qBand * 1.65, 0.0, 1.0));
      vec3 celCol = mix(lowCol, uAccentColor, smoothstep(0.62, 0.95, qBand));

      float hotCore = smoothstep(0.72, 0.98, fireLevel) * (1.0 - age * 0.65);
      float subtleBloom = 1.0 + hotCore * max(0.0, uEmissiveBoost - 1.0) * 0.45;
      vec3 finalFire = celCol * subtleBloom;

      float crevice = uPuffStyle > 2.5 ? (0.88 + 0.12 * sunDot) : (0.78 + 0.22 * sunDot);
      vec3 outFire = finalFire * crevice;
      if (uNoGlow > 0.5) outFire = clamp(outFire, 0.0, 1.0);
      gl_FragColor = vec4(outFire, 1.0);
      return;
    }

    // ------------------------------------------------------------------
    // 1: OPAQUE CEL-SHADED ERODING SMOKE PUFF (depthWrite: true)
    // ------------------------------------------------------------------
    if (uKind < 1.5) {
      vec2 snapFactor = (uPuffStyle > 0.5 && uPuffStyle < 1.5) ? vec2(0.55, 0.55) : vec2(1.4, 1.4);
      vec2 qUv = snapUv(vUv, snapFactor);
      float n = fbm(qUv * 5.5 + vec2(seed * 6.3, -uTime * 0.55 + seed * 3.1));
      float dissolveWeight = uPuffStyle > 2.5 ? 0.48 : 0.82;
      float erodeThresh = smoothstep(0.32, 1.0, age) * (0.42 + uDissolveEdge * dissolveWeight);
      float puffEnv = uFadeStyle > 3.5 ? uOnceFade : clamp(uFadeInLevel * uFadeOutLevel * uOnceFade, 0.0, 1.0);
      if (n < erodeThresh || puffEnv < 0.08) discard;

      float sunDot = dot(nrm, normalize(vec3(0.45, 0.86, 0.35))) * 0.5 + 0.5;
      float celBand = posterize(clamp(sunDot * 0.85 + n * 0.22, 0.0, 1.0));
      vec3 smokeDark = mix(vec3(0.09, 0.10, 0.13), uSecondaryColor * 0.35, 0.38);
      vec3 smokeLight = mix(vec3(0.32, 0.35, 0.41), uPrimaryColor * 0.45, 0.26);
      if (uArchetype > 114.5 && uArchetype < 115.5) {
        // Warm tan-brown burrow dust billows matching burrow_dust.gif
        smokeDark = mix(uSecondaryColor * 0.85, uPrimaryColor * 0.72, 0.45);
        smokeLight = mix(uPrimaryColor, uAccentColor, 0.52);
      }
      vec3 smokeCol = mix(smokeDark, smokeLight, celBand);

      float underRim = pow(max(0.0, -nrm.y), 1.35) * (1.0 - smoothstep(0.0, 0.65, age)) * heat;
      smokeCol += uPrimaryColor * underRim * 0.85;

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
      float puffEnv = uFadeStyle > 3.5 ? uOnceFade : clamp(uFadeInLevel * uFadeOutLevel * uOnceFade, 0.0, 1.0);

      vec3 charCol = vec3(0.06, 0.05, 0.06);
      float emberHeat = clamp(cracks * (1.0 - uDecalAge * 0.85) + shockRing * (1.0 - uDecalAge), 0.0, 1.0);
      vec3 col = mix(charCol, puffRamp(0.7 + 0.3 * emberHeat) * uEmissiveBoost, posterize(emberHeat));
      if (uNoGlow > 0.5) col = clamp(col, 0.0, 1.0);
      float alpha = clamp((scorchMask * 0.72 + shockRing * 0.85 + cracks * 0.45) * fade * puffEnv, 0.0, 1.0);
      if (alpha < 0.05) discard;
      gl_FragColor = vec4(col, alpha);
      return;
    }

    // ------------------------------------------------------------------
    // 3: VELOCITY-STRETCHED SPARK STREAK RIBBONS
    // ------------------------------------------------------------------
    vec2 qUv = snapUv(vUv, vec2(1.0, 2.5));
    float core = (1.0 - abs(qUv.x - 0.5) * 2.0) * (1.0 - abs(qUv.y - 0.5) * 1.3);
    float puffEnv = uFadeStyle > 3.5 ? uOnceFade : clamp(uFadeInLevel * uFadeOutLevel * uOnceFade, 0.0, 1.0);
    float sparkAlpha = smoothstep(0.15, 0.85, core) * (1.0 - age) * puffEnv;
    if (sparkAlpha < 0.06) discard;
    vec3 sparkCol = mix(uPrimaryColor, uAccentColor, posterize(core)) * (uEmissiveBoost * 1.45);
    if (uNoGlow > 0.5) sparkCol = clamp(sparkCol, 0.0, 1.0);
    gl_FragColor = vec4(sparkCol, sparkAlpha);
  }
`;

const vfxFragShaderCache = new Map<number, string>();
const vfxVertShaderCache = new Map<number, string>();

let parsedFragParts: {
  head: string;
  tail: string;
  fallback: string;
  bodies: Map<number, string>;
} | null = null;

function stripGlslFunctionBlock(src: string, fnSignatureStart: string): string {
  const idx = src.indexOf(fnSignatureStart);
  if (idx === -1) return src;
  const openBrace = src.indexOf('{', idx);
  if (openBrace === -1) return src;
  let depth = 0;
  let end = openBrace;
  for (; end < src.length; end++) {
    if (src[end] === '{') depth++;
    else if (src[end] === '}') {
      depth--;
      if (depth === 0) {
        end++;
        break;
      }
    }
  }
  while (end < src.length && (src[end] === '\n' || src[end] === '\r')) end++;
  return src.slice(0, idx) + src.slice(end);
}

function ensureParsedVfxFragParts() {
  if (parsedFragParts) return parsedFragParts;
  const startMarker = '    bool archMatched = false;\n';
  const endMarker = '\n    // Apply Fade-In/Out time & spatial fade style smoothly';
  const startIdx = VFX_FRAGMENT_SHADER.indexOf(startMarker);
  const endIdx = VFX_FRAGMENT_SHADER.indexOf(endMarker);

  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    parsedFragParts = {
      head: '',
      tail: '',
      fallback: VFX_FRAGMENT_SHADER,
      bodies: new Map(),
    };
    return parsedFragParts;
  }

  const head = VFX_FRAGMENT_SHADER.slice(0, startIdx) + '    bool archMatched = false;\n';
  const middle = VFX_FRAGMENT_SHADER.slice(startIdx + startMarker.length, endIdx);
  const tail = VFX_FRAGMENT_SHADER.slice(endIdx);

  const bodies = new Map<number, string>();
  let fallback = '';
  const midLines = middle.split('\n');
  let i = 0;

  while (i < midLines.length) {
    const line = midLines[i];
    const isArchIf = /^    if \(uArchetype == /.test(line) && line.endsWith('{');
    const isFallbackIf = line === '    if (!archMatched) {';
    if (isArchIf || isFallbackIf) {
      let depth = 0;
      const blockLines: string[] = [];
      for (; i < midLines.length; i++) {
        const cur = midLines[i];
        blockLines.push(cur);
        for (let c = 0; c < cur.length; c++) {
          if (cur[c] === '{') depth++;
          else if (cur[c] === '}') depth--;
        }
        if (depth === 0) {
          i++;
          break;
        }
      }
      const blockStr = blockLines.join('\n') + '\n';
      if (isFallbackIf) {
        fallback = blockStr;
      } else {
        const matches = line.matchAll(/uArchetype == (\d+)\.0/g);
        for (const m of matches) {
          bodies.set(Number(m[1]), blockStr);
        }
      }
    } else {
      i++;
    }
  }

  parsedFragParts = { head, tail, fallback, bodies };
  return parsedFragParts;
}

let parsedVertParts: {
  head: string;
  tail: string;
  billowSet: Set<number>;
  billowBlock: string;
  branches: Map<number, string>;
} | null = null;

function ensureParsedVfxVertParts() {
  if (parsedVertParts) return parsedVertParts;
  const startMarker = '    vec3 pos = position;\n';
  const endMarker = '\n    vec4 worldPosition = modelMatrix * vec4(pos, 1.0);';
  const startIdx = VFX_VERTEX_SHADER.indexOf(startMarker);
  const endIdx = VFX_VERTEX_SHADER.indexOf(endMarker);

  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    parsedVertParts = {
      head: '',
      tail: '',
      billowSet: new Set(),
      billowBlock: '',
      branches: new Map(),
    };
    return parsedVertParts;
  }

  const head = VFX_VERTEX_SHADER.slice(0, startIdx + startMarker.length);
  const middle = VFX_VERTEX_SHADER.slice(startIdx + startMarker.length, endIdx);
  const tail = VFX_VERTEX_SHADER.slice(endIdx);

  const billowSet = new Set<number>();
  const billowMarker = '    bool isOrganicBillow =';
  const billowIdx = middle.indexOf(billowMarker);
  if (billowIdx !== -1) {
    const semiIdx = middle.indexOf(';', billowIdx);
    const billowDecl = middle.slice(billowIdx, semiIdx);
    for (const m of billowDecl.matchAll(/uArchetype == (\d+)\.0/g)) {
      billowSet.add(Number(m[1]));
    }
  }

  const billowBlock = `
    if (uBillow > 0.01) {
      float tRate = uTime * (0.9 + abs(uScrollSpeed) * 0.35);
      float billowNoise = vFbm3(pos * 2.3 + vec3(0.0, -tRate, tRate * 0.4)) - 0.48;
      pos += normal * billowNoise * uBillow * (0.38 + 0.14 * uTurbulence);
    }
`;

  const branches = new Map<number, string>();
  const branchStart = middle.indexOf('    // Archetype-specific organic motion\n');
  if (branchStart !== -1) {
    const lines = middle.slice(branchStart).split('\n');
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (/^    if \(/.test(line) && line.endsWith('{')) {
        let depth = 0;
        let currentCondLine = line;
        let currentBody: string[] = [];
        const flushClause = (condLine: string, bodyLines: string[]) => {
          const normalizedHead = condLine.replace(/^    \} else if \(/, '    if (');
          const matches = [...condLine.matchAll(/uArchetype == (\d+)\.0/g)];
          if (matches.length === 0) return;
          const clauseText =
            normalizedHead + '\n' + bodyLines.join('\n') + '\n    }\n';
          for (const m of matches) {
            branches.set(Number(m[1]), clauseText);
          }
        };
        for (; i < lines.length; i++) {
          const cur = lines[i];
          if (cur === currentCondLine) {
            depth = 1;
            continue;
          }
          if (/^    \} else if \(/.test(cur) && depth === 1 && cur.endsWith('{')) {
            flushClause(currentCondLine, currentBody);
            currentCondLine = cur;
            currentBody = [];
            continue;
          }
          for (let c = 0; c < cur.length; c++) {
            if (cur[c] === '{') depth++;
            else if (cur[c] === '}') depth--;
          }
          if (depth === 0) {
            flushClause(currentCondLine, currentBody);
            i++;
            break;
          }
          currentBody.push(cur);
        }
      } else {
        i++;
      }
    }
  }

  parsedVertParts = { head, tail, billowSet, billowBlock, branches };
  return parsedVertParts;
}

/**
 * Returns a compact cached GLSL vertex shader containing ONLY the active
 * archetype's displacement branch and stripping 3D FBM noise when unused.
 */
export function getVfxVertexShaderForArchetype(archetypeIndex: number): string {
  const key = Math.round(archetypeIndex);
  const cached = vfxVertShaderCache.get(key);
  if (cached) return cached;

  const parts = ensureParsedVfxVertParts();
  if (!parts.head && !parts.tail) {
    vfxVertShaderCache.set(key, VFX_VERTEX_SHADER);
    return VFX_VERTEX_SHADER;
  }

  const billowCode = parts.billowSet.has(key) ? parts.billowBlock : '';
  const branchCode = parts.branches.get(key) ?? '';
  const activeLogic = billowCode + branchCode;

  let head = parts.head;
  if (!activeLogic.includes('vFbm3')) {
    head = stripGlslFunctionBlock(head, '  float vFbm3(');
    head = stripGlslFunctionBlock(head, '  float vNoise3(');
    head = stripGlslFunctionBlock(head, '  float vHash31(');
  }

  const shader = head + activeLogic + parts.tail;
  vfxVertShaderCache.set(key, shader);
  return shader;
}

/**
 * Returns a compact (~200-line) cached GLSL fragment shader containing ONLY the
 * active archetype's branch and pruning unused heavy helpers (3D FBM, hexGrid).
 */
export function getVfxFragmentShaderForArchetype(archetypeIndex: number): string {
  const key = Math.round(archetypeIndex);
  const cached = vfxFragShaderCache.get(key);
  if (cached) return cached;

  const parts = ensureParsedVfxFragParts();
  if (!parts.head && !parts.tail) {
    vfxFragShaderCache.set(key, VFX_FRAGMENT_SHADER);
    return VFX_FRAGMENT_SHADER;
  }

  const body = parts.bodies.get(key) ?? parts.fallback;
  let head = parts.head;
  if (!body.includes('fbm3(') && !body.includes('noise3(')) {
    head = stripGlslFunctionBlock(head, '  float fbm3(');
    head = stripGlslFunctionBlock(head, '  float noise3(');
    head = stripGlslFunctionBlock(head, '  float hash31(');
  }
  if (!body.includes('hexGrid(') && !body.includes('hexEdgeDistance(')) {
    head = stripGlslFunctionBlock(head, '  vec4 hexGrid(');
    head = stripGlslFunctionBlock(head, '  float hexEdgeDistance(');
  }

  const shader = head + body + parts.tail;
  vfxFragShaderCache.set(key, shader);
  return shader;
}

export function createVfxShaderMaterial(
  initial?: Partial<{
    primaryColor: string;
    secondaryColor: string;
    accentColor: string;
    blendMode: 'add' | 'alpha_cutout' | 'translucent';
    doubleSided: boolean;
    subRole: number;
    archetypeIndex: number;
  }>
): THREE.ShaderMaterial {
  const initArch = Math.round(initial?.archetypeIndex ?? 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uOnceFade: { value: 1 },
      uPixelMode: { value: 0 },
      uScreenPixelFilter: { value: 1 },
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
      uArchetype: { value: initArch },
      uSubRole: { value: initial?.subRole ?? 0 },
      uHitMode: { value: 0 },
      uBillow: { value: 0.0 },
      uDissolveEdge: { value: 0.0 },
      uNoGlow: { value: 0 },
      uGlowRange: { value: 2.0 },
      uDoubleSided: { value: initial?.doubleSided === false ? 0 : 1 },
      uFadeInLevel: { value: 1 },
      uFadeOutLevel: { value: 1 },
      uFadeStyle: { value: 0 },
      uBeamOrigin: { value: new THREE.Vector3(0, 1.5, 0) },
      uBeamDir: { value: new THREE.Vector3(0, 0, 1) },
      uOccluderPos: { value: new THREE.Vector3(0, -99, 0) },
      uOccluderHalf: { value: new THREE.Vector3(0.5, 0.5, 0.5) },
      uHitDist: { value: 100 },
      uBlendMode: { value: initial?.blendMode === 'alpha_cutout' ? 1 : initial?.blendMode === 'translucent' ? 2 : 0 },
    },
    vertexShader: getVfxVertexShaderForArchetype(initArch),
    fragmentShader: getVfxFragmentShaderForArchetype(initArch),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
    blending: initial?.blendMode === 'add' ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  mat.customProgramCacheKey = () => `blockstorm-vfx-arch-${initArch}`;
  return mat;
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
      uScreenPixelFilter: { value: 1 },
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
      uDoubleSided: { value: 1 },
      uFadeInLevel: { value: 1 },
      uFadeOutLevel: { value: 1 },
      uFadeStyle: { value: 0 },
      uKind: { value: kindIdx },
      uDecalAge: { value: 0 },
      uPuffStyle: { value: 0 },
      uBeamOrigin: { value: new THREE.Vector3(0, 1.5, 0) },
      uBeamDir: { value: new THREE.Vector3(0, 0, 1) },
      uOccluderPos: { value: new THREE.Vector3(0, -99, 0) },
      uOccluderHalf: { value: new THREE.Vector3(0.5, 0.5, 0.5) },
      uHitDist: { value: 100 },
      uBlendMode: { value: isAdditive ? 0 : 1 },
    },
    vertexShader: PUFF_VERTEX_SHADER,
    fragmentShader: PUFF_FRAGMENT_SHADER,
    transparent: !isOpaquePuff,
    depthWrite: isOpaquePuff,
    toneMapped: false,
    side: kind === 'decal' || kind === 'spark' ? THREE.DoubleSide : THREE.FrontSide,
    blending: isAdditive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}
