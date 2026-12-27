import * as THREE from 'three';
import { VfxPixelMode } from '../types/vfx';

/**
 * Maps VFX shader pixelMode + pixelResolution (64 = smooth .. 8 = chunky)
 * into Sandstorm-style screen-space Pixelate Density (0.0 .. 4.0).
 */
export function computeVfxPixelateDensity(
  pixelMode: VfxPixelMode,
  pixelResolution: number
): number {
  if (pixelMode === 'smooth') return 0;
  const clampedRes = Number.isFinite(pixelResolution) ? pixelResolution : 64;
  return Number(Math.max(0, Math.min(4, ((64 - clampedRes) / 56) * 4)).toFixed(2));
}

const FULLSCREEN_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const VFX_PIXEL_FILTER_FRAGMENT = /* glsl */ `
  uniform sampler2D uVfxTex;
  uniform vec2 uTexelSize;
  uniform float uPixelate;
  uniform float uBloomStrength;
  varying vec2 vUv;

  vec2 snapScreenUv(vec2 uv, float pixelate) {
    if (pixelate <= 0.05) return uv;
    float blockPx = mix(1.0, 7.0, clamp(pixelate / 4.0, 0.0, 1.0));
    vec2 grid = 1.0 / max(uTexelSize * blockPx, vec2(0.0001));
    return (floor(uv * grid) + 0.5) / grid;
  }

  void main() {
    vec2 sampleUv = snapScreenUv(vUv, uPixelate);
    vec4 vfx = texture2D(uVfxTex, sampleUv);

    vec3 glow = vec3(0.0);
    float glowA = 0.0;
    if (uBloomStrength > 0.01) {
      float blockPx = mix(1.0, 7.0, clamp(uPixelate / 4.0, 0.0, 1.0));
      vec2 stepUv = uTexelSize * max(blockPx * 1.35, 2.0);
      vec2 offsets[8];
      offsets[0] = vec2( stepUv.x, 0.0);
      offsets[1] = vec2(-stepUv.x, 0.0);
      offsets[2] = vec2(0.0,  stepUv.y);
      offsets[3] = vec2(0.0, -stepUv.y);
      offsets[4] = vec2( stepUv.x,  stepUv.y) * 1.45;
      offsets[5] = vec2(-stepUv.x,  stepUv.y) * 1.45;
      offsets[6] = vec2( stepUv.x, -stepUv.y) * 1.45;
      offsets[7] = vec2(-stepUv.x, -stepUv.y) * 1.45;
      for (int i = 0; i < 8; i++) {
        vec2 nUv = snapScreenUv(clamp(vUv + offsets[i], vec2(0.0), vec2(1.0)), uPixelate);
        vec4 s = texture2D(uVfxTex, nUv);
        float lum = max(s.r, max(s.g, s.b));
        float w = smoothstep(0.68, 1.15, lum) * 0.14;
        glow += s.rgb * w;
        glowA += s.a * w * 0.45;
      }
      float boost = clamp(uBloomStrength, 0.0, 1.6);
      glow *= boost;
      glowA *= boost;
    }

    vec3 outRgb = vfx.rgb + glow;
    float outAlpha = clamp(vfx.a + glowA, 0.0, 1.0);
    if (outAlpha < 0.004 && max(outRgb.r, max(outRgb.g, outRgb.b)) < 0.004) {
      discard;
    }
    gl_FragColor = vec4(outRgb, outAlpha);
  }
`;

export class VfxPixelFilterPass {
  private target: THREE.WebGLRenderTarget;
  private depthOnlyMat: THREE.MeshBasicMaterial;
  private overlayScene: THREE.Scene;
  private orthoCam: THREE.OrthographicCamera;
  private quadGeo: THREE.PlaneGeometry;
  private compositeMat: THREE.ShaderMaterial;
  private quad: THREE.Mesh;
  private clearColorScratch = new THREE.Color();
  private width = 1;
  private height = 1;

  constructor() {
    this.target = new THREE.WebGLRenderTarget(512, 512, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: false,
    });

    this.depthOnlyMat = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: true,
      depthTest: true,
      side: THREE.FrontSide,
    });

    this.overlayScene = new THREE.Scene();
    this.orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadGeo = new THREE.PlaneGeometry(2, 2);
    this.compositeMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: VFX_PIXEL_FILTER_FRAGMENT,
      uniforms: {
        uVfxTex: { value: this.target.texture },
        uTexelSize: { value: new THREE.Vector2(1 / 512, 1 / 512) },
        uPixelate: { value: 1.5 },
        uBloomStrength: { value: 0.0 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendEquationAlpha: THREE.AddEquation,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      toneMapped: false,
    });
    this.quad = new THREE.Mesh(this.quadGeo, this.compositeMat);
    this.quad.frustumCulled = false;
    this.overlayScene.add(this.quad);
  }

  resize(width: number, height: number, pixelRatio = 1) {
    const rw = Math.max(64, Math.floor(width * Math.min(2, Math.max(1, pixelRatio))));
    const rh = Math.max(64, Math.floor(height * Math.min(2, Math.max(1, pixelRatio))));
    if (rw === this.width && rh === this.height) return;
    this.width = rw;
    this.height = rh;
    this.target.setSize(rw, rh);
    this.compositeMat.uniforms.uTexelSize.value.set(1 / rw, 1 / rh);
  }

  /**
   * Captures ONLY the VFX groups (depth-occluded by opaque world occluders) into an
   * offscreen target, then composites a crisp screen-space pixel-filtered overlay over
   * the already-rendered world frame so the grid, blocks, and mobs stay sharp.
   */
  renderPixelatedOverlay(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    vfxGroups: THREE.Object3D[],
    occluderGroups: THREE.Object3D[],
    pixelateDensity: number,
    bloomStrength: number,
    viewportPx?: { x: number; y: number; w: number; h: number }
  ) {
    const drawSize = renderer.getDrawingBufferSize(new THREE.Vector2());
    const targetW = Math.max(64, viewportPx ? viewportPx.w : drawSize.x);
    const targetH = Math.max(64, viewportPx ? viewportPx.h : drawSize.y);
    if (targetW !== this.width || targetH !== this.height) {
      this.width = targetW;
      this.height = targetH;
      this.target.setSize(targetW, targetH);
      this.compositeMat.uniforms.uTexelSize.value.set(1 / targetW, 1 / targetH);
    }

    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    const prevClearAlpha = renderer.getClearAlpha();
    renderer.getClearColor(this.clearColorScratch);
    const prevBackground = scene.background;
    const prevFog = scene.fog;
    const prevOverride = scene.overrideMaterial;
    const prevScissorTest = renderer.getScissorTest();
    const prevViewport = renderer.getViewport(new THREE.Vector4());
    const prevScissor = renderer.getScissor(new THREE.Vector4());

    // Save visibility of all top-level scene children
    const savedVis = scene.children.map((c) => c.visible);
    const vfxSet = new Set(vfxGroups);
    const occSet = new Set(occluderGroups);

    try {
      renderer.setRenderTarget(this.target);
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, this.width, this.height);
      renderer.setClearColor(0x000000, 0);
      renderer.autoClear = false;
      renderer.clear(true, true, false);
      scene.background = null;
      scene.fog = null;

      // 1) Depth-only pass for solid world occluders (blocks/floor/mobs) so VFX hides behind them
      scene.children.forEach((child, idx) => {
        child.visible = occSet.has(child) && savedVis[idx];
      });
      scene.overrideMaterial = this.depthOnlyMat;
      renderer.render(scene, camera);

      // 2) Color pass for VFX meshes only (alpha background stays transparent)
      scene.overrideMaterial = null;
      scene.children.forEach((child, idx) => {
        child.visible = vfxSet.has(child) && savedVis[idx];
      });
      renderer.render(scene, camera);
    } finally {
      scene.overrideMaterial = prevOverride;
      scene.background = prevBackground;
      scene.fog = prevFog;
      scene.children.forEach((child, idx) => {
        child.visible = savedVis[idx];
      });
      renderer.setClearColor(this.clearColorScratch, prevClearAlpha);
      renderer.setRenderTarget(prevTarget);
      renderer.setViewport(prevViewport);
      renderer.setScissor(prevScissor);
      renderer.setScissorTest(prevScissorTest);
      renderer.autoClear = prevAutoClear;
    }

    // 3) Composite screen-space pixelated VFX overlay directly on top of the sharp world scene
    this.compositeMat.uniforms.uPixelate.value = Math.max(0, pixelateDensity);
    this.compositeMat.uniforms.uBloomStrength.value = Math.max(0, bloomStrength);

    const prevAutoClearComp = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(this.overlayScene, this.orthoCam);
    renderer.autoClear = prevAutoClearComp;
  }

  dispose() {
    this.target.dispose();
    this.depthOnlyMat.dispose();
    this.quadGeo.dispose();
    this.compositeMat.dispose();
  }
}
