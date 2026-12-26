/**
 * Screen-space liquid metaballs with surface tension bilateral smoothing,
 * Beer-Lambert subsurface tinting, Fresnel rim glow, specular highlights,
 * and optional digital glitch / pixelation passes for Sandstorm Particles.
 */

export const METABALL_FIELD_VERTEX = /* glsl */ `
  attribute vec3 aColor;
  attribute float aAlpha;
  attribute float aRadius;
  varying vec2 vQuadUv;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vQuadUv = uv * 2.0 - 1.0;
    vColor = aColor;
    vAlpha = aAlpha;

    vec4 worldCenter = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vec4 mvPosition = viewMatrix * worldCenter;
    mvPosition.xy += position.xy * aRadius;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const METABALL_FIELD_FRAGMENT = /* glsl */ `
  varying vec2 vQuadUv;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float r2 = dot(vQuadUv, vQuadUv);
    if (r2 > 1.0) discard;
    // Smooth quartic metaball falloff for cohesive liquid surface tension blending
    float w = (1.0 - r2);
    float density = w * w * vAlpha;
    if (density < 0.002) discard;
    gl_FragColor = vec4(vColor * density, density);
  }
`;

export const METABALL_DEPTH_VERTEX = /* glsl */ `
  attribute float aRadius;
  varying vec2 vQuadUv;
  varying float vViewZ;
  varying float vRadius;

  void main() {
    vQuadUv = uv * 2.0 - 1.0;
    vRadius = aRadius;

    vec4 worldCenter = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vec4 mvPosition = viewMatrix * worldCenter;
    mvPosition.xy += position.xy * aRadius;
    vViewZ = -mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const METABALL_DEPTH_FRAGMENT = /* glsl */ `
  uniform float uNear;
  uniform float uFar;
  varying vec2 vQuadUv;
  varying float vViewZ;
  varying float vRadius;

  void main() {
    float r2 = dot(vQuadUv, vQuadUv);
    if (r2 > 1.0) discard;
    float h = sqrt(max(0.0, 1.0 - r2));
    // Push front hemisphere depth toward camera for smooth spherical normals
    float surfaceZ = max(uNear, vViewZ - h * vRadius * 0.6);
    float normZ = clamp((surfaceZ - uNear) / max(0.001, uFar - uNear), 0.0, 1.0);

    // Pack 16-bit normalized depth into RG for smooth gradient reconstruction
    float hi = floor(normZ * 255.0) / 255.0;
    float lo = fract(normZ * 255.0);
    gl_FragColor = vec4(hi, lo, h, 1.0);
  }
`;

export const FULLSCREEN_QUAD_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const METABALL_BILATERAL_FRAGMENT = /* glsl */ `
  uniform sampler2D uDepthTex;
  uniform vec2 uTexelSize;
  uniform vec2 uDirection;
  uniform float uBlurRadius;
  varying vec2 vUv;

  float unpackDepth(vec4 d) {
    return d.r + d.g / 255.0;
  }

  void main() {
    vec4 center = texture2D(uDepthTex, vUv);
    if (center.a < 0.1) {
      gl_FragColor = vec4(0.0);
      return;
    }

    float centerD = unpackDepth(center);
    float sumD = centerD;
    float sumH = center.b;
    float wSum = 1.0;

    float depthFalloff = 180.0;
    for (int i = -4; i <= 4; i++) {
      if (i == 0) continue;
      float fi = float(i);
      vec2 offset = uDirection * uTexelSize * fi * uBlurRadius;
      vec4 s = texture2D(uDepthTex, vUv + offset);
      if (s.a < 0.1) continue;
      float sd = unpackDepth(s);
      float spatial = exp(-fi * fi / 8.0);
      float rangeDiff = (sd - centerD) * depthFalloff;
      float rangeW = exp(-rangeDiff * rangeDiff);
      float w = spatial * rangeW;
      sumD += sd * w;
      sumH += s.b * w;
      wSum += w;
    }

    float outD = sumD / wSum;
    float hi = floor(outD * 255.0) / 255.0;
    float lo = fract(outD * 255.0);
    gl_FragColor = vec4(hi, lo, sumH / wSum, center.a);
  }
`;

export const METABALL_COMPOSITE_FRAGMENT = /* glsl */ `
  uniform sampler2D uFieldTex;
  uniform sampler2D uDepthTex;
  uniform vec2 uTexelSize;
  uniform float uTime;
  uniform float uSurfaceTension;
  uniform float uGooOpacity;
  uniform float uRimGlow;
  uniform float uEmissive;
  uniform float uViscosity;
  uniform float uGlitch;
  uniform float uPixelate;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform vec3 uAccentColor;
  varying vec2 vUv;

  float unpackDepth(vec4 d) {
    return d.r + d.g / 255.0;
  }

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    vec2 sampleUv = vUv;

    // Optional chunky retro goo pixelation
    if (uPixelate > 0.2) {
      float blockPx = mix(1.0, 7.0, clamp(uPixelate / 4.0, 0.0, 1.0));
      vec2 grid = 1.0 / max(uTexelSize * blockPx, vec2(0.0001));
      sampleUv = floor(sampleUv * grid) / grid;
    }

    // Optional horizontal glitch scanline slice (Glitch Breath)
    float glitchShift = 0.0;
    if (uGlitch > 0.01) {
      float band = floor(sampleUv.y * 55.0 + floor(uTime * 18.0));
      float n = hash12(vec2(band, floor(uTime * 14.0)));
      if (n > 0.72) {
        glitchShift = (n - 0.85) * 0.065 * uGlitch;
      }
    }

    vec2 uvMain = clamp(sampleUv + vec2(glitchShift, 0.0), vec2(0.0), vec2(1.0));
    vec4 field = texture2D(uFieldTex, uvMain);
    float density = field.a;

    // Iso-surface threshold controlled by surface tension
    float threshold = mix(0.14, 0.58, clamp(uSurfaceTension * 0.55, 0.0, 1.0));
    float softness = mix(0.11, 0.025, clamp(uViscosity / 4.5, 0.0, 1.0));
    float mask = smoothstep(threshold - softness, threshold + softness, density);
    if (mask < 0.01) discard;

    // Reconstruct smoothed view-space normal from depth & field gradient
    vec4 dC = texture2D(uDepthTex, uvMain);
    vec4 dR = texture2D(uDepthTex, clamp(uvMain + vec2(uTexelSize.x * 2.0, 0.0), 0.0, 1.0));
    vec4 dL = texture2D(uDepthTex, clamp(uvMain - vec2(uTexelSize.x * 2.0, 0.0), 0.0, 1.0));
    vec4 dU = texture2D(uDepthTex, clamp(uvMain + vec2(0.0, uTexelSize.y * 2.0), 0.0, 1.0));
    vec4 dD = texture2D(uDepthTex, clamp(uvMain - vec2(0.0, uTexelSize.y * 2.0), 0.0, 1.0));

    float fR = texture2D(uFieldTex, clamp(uvMain + vec2(uTexelSize.x * 2.5, 0.0), 0.0, 1.0)).a;
    float fL = texture2D(uFieldTex, clamp(uvMain - vec2(uTexelSize.x * 2.5, 0.0), 0.0, 1.0)).a;
    float fU = texture2D(uFieldTex, clamp(uvMain + vec2(0.0, uTexelSize.y * 2.5), 0.0, 1.0)).a;
    float fD = texture2D(uFieldTex, clamp(uvMain - vec2(0.0, uTexelSize.y * 2.5), 0.0, 1.0)).a;

    // Combine field slope (smooth goo meniscus) with depth slope (spherical volume)
    vec2 fieldGrad = vec2(fL - fR, fD - fU) * mix(1.4, 2.8, clamp(uViscosity / 4.0, 0.0, 1.0));
    vec2 depthGrad = vec2(0.0);
    if (dR.a > 0.1 && dL.a > 0.1 && dU.a > 0.1 && dD.a > 0.1 && dC.a > 0.1) {
      depthGrad = clamp(
        vec2(unpackDepth(dR) - unpackDepth(dL), unpackDepth(dU) - unpackDepth(dD)) * 22.0,
        vec2(-0.65),
        vec2(0.65)
      );
    }
    vec3 N = normalize(vec3(fieldGrad + depthGrad, 1.0));

    // Average color from overlapping particles (preserves multi-color Nuke Star chains!)
    vec3 avgColor = field.rgb / max(0.001, density);
    float thickness = clamp((density - threshold) / 1.85, 0.0, 1.0);

    // Subsurface viscous goo absorption (darker deep center, glowing bright edge/top)
    vec3 deepTint = mix(avgColor * 0.45, uSecondaryColor, 0.45);
    vec3 bodyColor = mix(avgColor, deepTint, thickness * 0.55);

    // Lighting: warm key light + cool fill + sharp Blinn-Phong liquid specular
    vec3 lightDir = normalize(vec3(0.45, 0.72, 0.52));
    vec3 viewDir = vec3(0.0, 0.0, 1.0);
    vec3 halfVec = normalize(lightDir + viewDir);

    float ndl = max(0.0, dot(N, lightDir));
    float diffuse = mix(0.42, 1.0, ndl);
    float specPower = mix(18.0, 64.0, clamp(uViscosity / 3.5, 0.0, 1.0));
    float spec = pow(max(0.0, dot(N, halfVec)), specPower) * mix(0.55, 1.25, uRimGlow * 0.4);

    // Fresnel rim highlight for liquid goo / plasma bubble readability
    float fresnel = pow(1.0 - max(0.0, N.z), 2.4);
    vec3 rimCol = mix(avgColor, uAccentColor, 0.72) * fresnel * uRimGlow;

    // Hot emissive core for fire/plasma/magic attacks
    float coreMask = smoothstep(0.55, 1.35, thickness + density * 0.25);
    vec3 emissiveCol = mix(avgColor, uAccentColor, coreMask * 0.55) * uEmissive * 0.58;

    vec3 color = bodyColor * diffuse + rimCol + vec3(1.0, 0.98, 0.94) * spec + emissiveCol;

    // Chromatic RGB split for Glitch Breath
    if (uGlitch > 0.01) {
      float split = 0.008 * uGlitch * (0.5 + 0.5 * sin(uTime * 35.0));
      float dRed = texture2D(uFieldTex, clamp(uvMain + vec2(split, 0.0), 0.0, 1.0)).a;
      float dBlu = texture2D(uFieldTex, clamp(uvMain - vec2(split, 0.0), 0.0, 1.0)).a;
      color.r += smoothstep(0.08, 0.4, dRed) * 0.35 * uGlitch;
      color.b += smoothstep(0.08, 0.4, dBlu) * 0.4 * uGlitch;
    }

    float outAlpha = mask * clamp(mix(uGooOpacity * 0.65, uGooOpacity, thickness + fresnel * 0.35), 0.08, 1.0);
    gl_FragColor = vec4(color, outAlpha);
  }
`;
