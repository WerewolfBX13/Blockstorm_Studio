import * as THREE from 'three';
import {
  SandstormEmitterShape,
  SandstormProjectState,
  SandstormTriggerKind,
  SandstormTriggerNode,
} from '../types/sandstorm';
import {
  SandstormSceneColliders,
  SandstormSimulationEngine,
} from '../engine/sandstormKinematics';
import {
  FULLSCREEN_QUAD_VERTEX,
  METABALL_BILATERAL_FRAGMENT,
  METABALL_COMPOSITE_FRAGMENT,
  METABALL_DEPTH_FRAGMENT,
  METABALL_DEPTH_VERTEX,
  METABALL_FIELD_FRAGMENT,
  METABALL_FIELD_VERTEX,
} from '../engine/sandstormShaders';
import {
  getFlipbookPreviewUrl,
  getTexturePreviewDataUrl,
  renderBuiltinSpriteSheetCanvas,
} from '../utils/proceduralTextures';
import {
  createDefaultCustomMesh,
  getCustomMeshDirectionVector,
  getSegmentDimensions,
} from '../engine/sandstormPresets';

const INITIAL_SANDSTORM_INSTANCES = 4096;
const MAX_SANDSTORM_INSTANCES = 50000;
const MAX_DEBRIS_INSTANCES = 180;

const SPRITE_VERT = /* glsl */ `
  attribute vec3 aColor;
  attribute float aAlpha;
  attribute vec4 aUvRect;
  attribute float aRotation;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vUv = aUvRect.xy + uv * aUvRect.zw;
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 worldCenter = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float sx = length(instanceMatrix[0].xyz);
    float c = cos(aRotation);
    float s = sin(aRotation);
    vec2 rotPos = vec2(position.x * c - position.y * s, position.x * s + position.y * c) * sx;
    vec4 mvPosition = viewMatrix * worldCenter;
    mvPosition.xy += rotPos;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const SPRITE_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uNoTint;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    float a = tex.a * vAlpha;
    if (a < 0.015) discard;
    vec3 col = mix(tex.rgb * vColor, tex.rgb, uNoTint);
    gl_FragColor = vec4(col, a);
  }
`;

const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _color = new THREE.Color();
const _size = new THREE.Vector2();

function buildEmitterWireframeGeometry(shape: SandstormEmitterShape): THREE.BufferGeometry {
  switch (shape) {
    case 'box':
      return new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    case 'sphere':
      return new THREE.EdgesGeometry(new THREE.SphereGeometry(0.5, 16, 10));
    case 'cone':
      return new THREE.EdgesGeometry(new THREE.ConeGeometry(0.5, 1, 16, 1, true));
    case 'ring': {
      const g = new THREE.TorusGeometry(0.5, 0.04, 8, 28);
      g.rotateX(Math.PI / 2);
      const edges = new THREE.EdgesGeometry(g);
      g.dispose();
      return edges;
    }
    case 'cylinder': {
      const g = new THREE.CylinderGeometry(0.5, 0.5, 1, 18, 1, false);
      const edges = new THREE.EdgesGeometry(g);
      g.dispose();
      return edges;
    }
    case 'hemisphere': {
      const g = new THREE.SphereGeometry(0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
      g.translate(0, -0.25, 0);
      const edges = new THREE.EdgesGeometry(g);
      g.dispose();
      return edges;
    }
    case 'octahedron': {
      const g = new THREE.OctahedronGeometry(0.5, 0);
      const edges = new THREE.EdgesGeometry(g);
      g.dispose();
      return edges;
    }
    case 'hexagon_cylinder': {
      const g = new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1, false);
      const edges = new THREE.EdgesGeometry(g);
      g.dispose();
      return edges;
    }
    case 'hexagram': {
      const pts: number[] = [];
      for (const yOff of [-0.5, 0.5]) {
        for (const tri of [0, Math.PI / 3]) {
          for (let i = 0; i < 3; i++) {
            const a0 = tri + (i * Math.PI * 2) / 3;
            const a1 = tri + ((i + 1) * Math.PI * 2) / 3;
            pts.push(
              Math.cos(a0) * 0.5, yOff, Math.sin(a0) * 0.5,
              Math.cos(a1) * 0.5, yOff, Math.sin(a1) * 0.5
            );
          }
        }
      }
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        pts.push(Math.cos(a) * 0.5, -0.5, Math.sin(a) * 0.5, Math.cos(a) * 0.5, 0.5, Math.sin(a) * 0.5);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      return g;
    }
    case 'spiral': {
      const pts: number[] = [];
      const steps = 64;
      for (let i = 0; i < steps; i++) {
        const t0 = i / steps;
        const t1 = (i + 1) / steps;
        const a0 = t0 * Math.PI * 6;
        const a1 = t1 * Math.PI * 6;
        const r0 = 0.12 + 0.38 * t0;
        const r1 = 0.12 + 0.38 * t1;
        pts.push(
          Math.cos(a0) * r0, t0 - 0.5, Math.sin(a0) * r0,
          Math.cos(a1) * r1, t1 - 0.5, Math.sin(a1) * r1
        );
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      return g;
    }
    case 'star': {
      const pts: number[] = [];
      const points = 5;
      for (const yOff of [-0.5, 0.5]) {
        for (let i = 0; i < points * 2; i++) {
          const a0 = (i * Math.PI) / points - Math.PI / 2;
          const a1 = ((i + 1) * Math.PI) / points - Math.PI / 2;
          const r0 = i % 2 === 0 ? 0.5 : 0.21;
          const r1 = (i + 1) % 2 === 0 ? 0.5 : 0.21;
          pts.push(
            Math.cos(a0) * r0, yOff, Math.sin(a0) * r0,
            Math.cos(a1) * r1, yOff, Math.sin(a1) * r1
          );
        }
      }
      for (let i = 0; i < points * 2; i++) {
        const a = (i * Math.PI) / points - Math.PI / 2;
        const r = i % 2 === 0 ? 0.5 : 0.21;
        pts.push(Math.cos(a) * r, -0.5, Math.sin(a) * r, Math.cos(a) * r, 0.5, Math.sin(a) * r);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      return g;
    }
    case 'mesh': {
      // Custom mesh is rendered by customMeshGroup (segmented cylinder + root/tail spheres)
      return new THREE.BufferGeometry();
    }
  }
}

export class SandstormViewportController {
  readonly sim = new SandstormSimulationEngine();
  readonly overlayScene = new THREE.Scene();
  readonly metaballScene = new THREE.Scene();
  readonly wireframeGroup = new THREE.Group();

  private readonly quadGeo = new THREE.PlaneGeometry(1, 1);
  private readonly fsQuadGeo = new THREE.PlaneGeometry(2, 2);
  private readonly debrisGeo = new THREE.BoxGeometry(1, 1, 1);

  private fieldMesh: THREE.InstancedMesh;
  private depthMesh: THREE.InstancedMesh;
  private spriteMesh: THREE.InstancedMesh;
  private readonly debrisMesh: THREE.InstancedMesh;
  private readonly mainSceneRef: THREE.Scene;
  private particleCapacity = INITIAL_SANDSTORM_INSTANCES;

  private fieldColorAttr: THREE.InstancedBufferAttribute;
  private fieldAlphaAttr: THREE.InstancedBufferAttribute;
  private fieldRadiusAttr: THREE.InstancedBufferAttribute;
  private depthRadiusAttr: THREE.InstancedBufferAttribute;

  private spriteColorAttr: THREE.InstancedBufferAttribute;
  private spriteAlphaAttr: THREE.InstancedBufferAttribute;
  private spriteUvAttr: THREE.InstancedBufferAttribute;
  private spriteRotAttr: THREE.InstancedBufferAttribute;

  private readonly fieldMat: THREE.ShaderMaterial;
  private readonly depthMat: THREE.ShaderMaterial;
  private readonly blurMat: THREE.ShaderMaterial;
  private readonly compositeMat: THREE.ShaderMaterial;
  private readonly spriteMat: THREE.ShaderMaterial;
  private readonly debrisMat: THREE.MeshStandardMaterial;

  private readonly blurScene = new THREE.Scene();
  private readonly orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly blurQuad: THREE.Mesh;
  private readonly compositeQuad: THREE.Mesh;

  private fieldTarget: THREE.WebGLRenderTarget;
  private depthTarget: THREE.WebGLRenderTarget;
  private blurTargetA: THREE.WebGLRenderTarget;
  private blurTargetB: THREE.WebGLRenderTarget;

  private currentShape: SandstormEmitterShape | null = null;
  private wireframeLines: THREE.LineSegments | null = null;
  private wireframeMat = new THREE.LineBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.72,
  });

  // Custom Mesh Segmented Cylinder (blue root sphere + individually pinned red segment spheres + per-segment bounding boxes)
  private readonly customMeshGroup = new THREE.Group();
  private readonly customMeshSegGroup = new THREE.Group();
  private readonly customMeshHandleGroup = new THREE.Group();
  private readonly customMeshGuideGroup = new THREE.Group();
  private readonly cmCylMat = new THREE.MeshStandardMaterial({
    color: 0x675b91,
    roughness: 0.55,
    metalness: 0.2,
    transparent: true,
    opacity: 0.72,
  });
  private readonly cmWireMat = new THREE.LineBasicMaterial({
    color: 0xa78bfa,
    transparent: true,
    opacity: 0.55,
  });
  private readonly cmBoxMat = new THREE.LineBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.35,
  });
  private readonly cmBoxActiveMat = new THREE.LineBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.9,
  });
  private readonly cmRootGeo = new THREE.SphereGeometry(0.18, 16, 12);
  private readonly cmRootMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.95,
    roughness: 0.25,
    metalness: 0.15,
    transparent: true,
    opacity: 0.98,
    depthTest: false,
    depthWrite: false,
  });
  private readonly cmTailGeo = new THREE.SphereGeometry(0.17, 14, 10);
  private readonly cmTailMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xe11d48,
    emissiveIntensity: 0.95,
    roughness: 0.25,
    metalness: 0.15,
    transparent: true,
    opacity: 0.98,
    depthTest: false,
    depthWrite: false,
  });
  private readonly cmTailActiveMat = new THREE.MeshStandardMaterial({
    color: 0xfb7185,
    emissive: 0xf43f5e,
    emissiveIntensity: 1.3,
    roughness: 0.2,
    metalness: 0.2,
    transparent: true,
    opacity: 1.0,
    depthTest: false,
    depthWrite: false,
  });
  private readonly cmRootHandle: THREE.Mesh;
  private readonly cmTailHandle: THREE.Mesh;
  private cmSegmentHandles: THREE.Mesh[] = [];
  private lastCustomMeshSig = '';

  private readonly texLoader = new THREE.TextureLoader();
  private activeTexSig = '';
  private activeTexture: THREE.Texture | null = null;
  private fallbackTexture: THREE.DataTexture;

  private targetW = 1;
  private targetH = 1;
  private readonly isSoftwareGl: boolean;
  private elapsed = 0;
  private activeMeshMode: 'metaball' | 'sprite' = 'metaball';

  constructor(mainScene: THREE.Scene, isSoftwareGl: boolean) {
    this.mainSceneRef = mainScene;
    this.isSoftwareGl = isSoftwareGl;
    mainScene.add(this.wireframeGroup);
    this.wireframeGroup.visible = false;

    this.cmRootHandle = new THREE.Mesh(this.cmRootGeo, this.cmRootMat);
    this.cmTailHandle = new THREE.Mesh(this.cmTailGeo, this.cmTailMat);
    this.cmRootHandle.name = 'sandstorm_custom_mesh_root';
    this.cmTailHandle.name = 'sandstorm_custom_mesh_tail';
    this.cmRootHandle.renderOrder = 22;
    this.cmTailHandle.renderOrder = 20;
    this.cmTailHandle.visible = false;
    this.customMeshGroup.add(this.customMeshGuideGroup);
    this.customMeshGroup.add(this.customMeshSegGroup);
    this.customMeshGroup.add(this.customMeshHandleGroup);
    this.customMeshGroup.add(this.cmRootHandle);
    this.customMeshGroup.visible = false;
    this.wireframeGroup.add(this.customMeshGroup);

    this.fallbackTexture = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    this.fallbackTexture.needsUpdate = true;

    const rtOpts: THREE.RenderTargetOptions = {
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    };

    this.fieldTarget = new THREE.WebGLRenderTarget(256, 256, rtOpts);
    this.depthTarget = new THREE.WebGLRenderTarget(256, 256, {
      ...rtOpts,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: true,
    });
    this.blurTargetA = new THREE.WebGLRenderTarget(256, 256, {
      ...rtOpts,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    this.blurTargetB = new THREE.WebGLRenderTarget(256, 256, {
      ...rtOpts,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });

    const initialCap = this.particleCapacity;
    // Instanced metaball buffers
    const fieldGeo = this.quadGeo.clone();
    this.fieldColorAttr = new THREE.InstancedBufferAttribute(
      new Float32Array(initialCap * 3),
      3
    );
    this.fieldColorAttr.setUsage(THREE.DynamicDrawUsage);
    fieldGeo.setAttribute('aColor', this.fieldColorAttr);

    this.fieldAlphaAttr = new THREE.InstancedBufferAttribute(
      new Float32Array(initialCap),
      1
    );
    this.fieldAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    fieldGeo.setAttribute('aAlpha', this.fieldAlphaAttr);

    this.fieldRadiusAttr = new THREE.InstancedBufferAttribute(
      new Float32Array(initialCap),
      1
    );
    this.fieldRadiusAttr.setUsage(THREE.DynamicDrawUsage);
    fieldGeo.setAttribute('aRadius', this.fieldRadiusAttr);

    const depthGeo = this.quadGeo.clone();
    this.depthRadiusAttr = new THREE.InstancedBufferAttribute(
      new Float32Array(initialCap),
      1
    );
    this.depthRadiusAttr.setUsage(THREE.DynamicDrawUsage);
    depthGeo.setAttribute('aRadius', this.depthRadiusAttr);

    // Instanced sprite buffers (for Particle Mesh = Sprite)
    const spriteGeo = this.quadGeo.clone();
    this.spriteColorAttr = new THREE.InstancedBufferAttribute(
      new Float32Array(initialCap * 3),
      3
    );
    this.spriteColorAttr.setUsage(THREE.DynamicDrawUsage);
    spriteGeo.setAttribute('aColor', this.spriteColorAttr);

    this.spriteAlphaAttr = new THREE.InstancedBufferAttribute(
      new Float32Array(initialCap),
      1
    );
    this.spriteAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    spriteGeo.setAttribute('aAlpha', this.spriteAlphaAttr);

    this.spriteUvAttr = new THREE.InstancedBufferAttribute(
      new Float32Array(initialCap * 4),
      4
    );
    this.spriteUvAttr.setUsage(THREE.DynamicDrawUsage);
    spriteGeo.setAttribute('aUvRect', this.spriteUvAttr);

    this.spriteRotAttr = new THREE.InstancedBufferAttribute(
      new Float32Array(initialCap),
      1
    );
    this.spriteRotAttr.setUsage(THREE.DynamicDrawUsage);
    spriteGeo.setAttribute('aRotation', this.spriteRotAttr);

    this.spriteMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.fallbackTexture },
        uNoTint: { value: 0 },
      },
      vertexShader: SPRITE_VERT,
      fragmentShader: SPRITE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.spriteMesh = new THREE.InstancedMesh(spriteGeo, this.spriteMat, initialCap);
    this.spriteMesh.frustumCulled = false;
    this.spriteMesh.count = 0;
    this.spriteMesh.visible = false;
    mainScene.add(this.spriteMesh);

    this.debrisMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.1,
    });
    this.debrisMesh = new THREE.InstancedMesh(this.debrisGeo, this.debrisMat, MAX_DEBRIS_INSTANCES);
    this.debrisMesh.frustumCulled = false;
    this.debrisMesh.count = 0;
    this.debrisMesh.visible = false;
    mainScene.add(this.debrisMesh);

    this.fieldMat = new THREE.ShaderMaterial({
      vertexShader: METABALL_FIELD_VERTEX,
      fragmentShader: METABALL_FIELD_FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.depthMat = new THREE.ShaderMaterial({
      uniforms: {
        uNear: { value: 0.1 },
        uFar: { value: 60 },
      },
      vertexShader: METABALL_DEPTH_VERTEX,
      fragmentShader: METABALL_DEPTH_FRAGMENT,
      transparent: false,
      depthTest: true,
      depthWrite: true,
    });

    this.fieldMesh = new THREE.InstancedMesh(fieldGeo, this.fieldMat, initialCap);
    this.fieldMesh.frustumCulled = false;
    this.fieldMesh.count = 0;

    this.depthMesh = new THREE.InstancedMesh(depthGeo, this.depthMat, initialCap);
    this.depthMesh.frustumCulled = false;
    this.depthMesh.count = 0;

    this.metaballScene.add(this.fieldMesh);
    this.metaballScene.add(this.depthMesh);
    this.depthMesh.visible = false;

    this.blurMat = new THREE.ShaderMaterial({
      uniforms: {
        uDepthTex: { value: this.depthTarget.texture },
        uTexelSize: { value: new THREE.Vector2(1 / 256, 1 / 256) },
        uDirection: { value: new THREE.Vector2(1, 0) },
        uBlurRadius: { value: 1.5 },
      },
      vertexShader: FULLSCREEN_QUAD_VERTEX,
      fragmentShader: METABALL_BILATERAL_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });
    this.blurQuad = new THREE.Mesh(this.fsQuadGeo, this.blurMat);
    this.blurScene.add(this.blurQuad);

    this.compositeMat = new THREE.ShaderMaterial({
      uniforms: {
        uFieldTex: { value: this.fieldTarget.texture },
        uDepthTex: { value: this.blurTargetB.texture },
        uTexelSize: { value: new THREE.Vector2(1 / 256, 1 / 256) },
        uTime: { value: 0 },
        uSurfaceTension: { value: 0.55 },
        uGooOpacity: { value: 0.9 },
        uRimGlow: { value: 1.1 },
        uEmissive: { value: 0.65 },
        uViscosity: { value: 1.8 },
        uGlitch: { value: 0 },
        uPixelate: { value: 0 },
        uPrimaryColor: { value: new THREE.Color('#f59e0b') },
        uSecondaryColor: { value: new THREE.Color('#92400e') },
        uAccentColor: { value: new THREE.Color('#fef3c7') },
      },
      vertexShader: FULLSCREEN_QUAD_VERTEX,
      fragmentShader: METABALL_COMPOSITE_FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.compositeQuad = new THREE.Mesh(this.fsQuadGeo, this.compositeMat);
    this.overlayScene.add(this.compositeQuad);
  }

  private syncSpriteTexture(state: SandstormProjectState) {
    const tex = state.texture;
    const sig =
      tex.mode === 'flipbook'
        ? `fb:${tex.flipbook.presetId || ''}:${tex.flipbook.dataUrl?.slice(0, 48) || ''}`
        : tex.mode === 'spritesheet'
          ? `ss:${tex.spritesheet.columns}x${tex.spritesheet.rows}:${tex.spritesheet.dataUrl?.slice(0, 48) || ''}`
          : `s:${tex.presetId}:${tex.customDataUrl?.slice(0, 48) || ''}`;

    this.spriteMat.uniforms.uNoTint.value = tex.noTint ? 1 : 0;
    const nextBlend = tex.blendMode === 'add' ? THREE.AdditiveBlending : THREE.NormalBlending;
    if (this.spriteMat.blending !== nextBlend) {
      this.spriteMat.blending = nextBlend;
      this.spriteMat.needsUpdate = true;
    }

    if (sig === this.activeTexSig) return;
    this.activeTexSig = sig;

    let url = '';
    if (tex.mode === 'flipbook') {
      url =
        tex.flipbook.dataUrl ||
        getFlipbookPreviewUrl(tex.flipbook.presetId, tex.flipbook.columns, tex.flipbook.rows);
    } else if (tex.mode === 'spritesheet') {
      url =
        tex.spritesheet.dataUrl ||
        renderBuiltinSpriteSheetCanvas(tex.spritesheet.columns, tex.spritesheet.rows, 24).toDataURL();
    } else {
      url = tex.customDataUrl || getTexturePreviewDataUrl(tex.presetId);
    }

    this.texLoader.load(url, (loaded) => {
      loaded.magFilter = THREE.NearestFilter;
      loaded.minFilter = THREE.NearestFilter;
      loaded.generateMipmaps = false;
      loaded.needsUpdate = true;
      if (this.activeTexture && this.activeTexture !== this.fallbackTexture) {
        this.activeTexture.dispose();
      }
      this.activeTexture = loaded;
      this.spriteMat.uniforms.uMap.value = loaded;
    });
  }

  resize(width: number, height: number) {
    const scale = this.isSoftwareGl ? 0.5 : 0.75;
    const rw = Math.max(64, Math.floor(width * scale));
    const rh = Math.max(64, Math.floor(height * scale));
    if (rw === this.targetW && rh === this.targetH) return;
    this.targetW = rw;
    this.targetH = rh;
    this.fieldTarget.setSize(rw, rh);
    this.depthTarget.setSize(rw, rh);
    this.blurTargetA.setSize(rw, rh);
    this.blurTargetB.setSize(rw, rh);
    this.blurMat.uniforms.uTexelSize.value.set(1 / rw, 1 / rh);
    this.compositeMat.uniforms.uTexelSize.value.set(1 / rw, 1 / rh);
  }

  reset() {
    this.sim.reset();
    this.elapsed = 0;
  }

  private growParticleBuffers(nextCap: number) {
    if (nextCap <= this.particleCapacity) return;
    this.particleCapacity = nextCap;

    // Rebuild metaball field mesh
    this.metaballScene.remove(this.fieldMesh);
    this.fieldMesh.geometry.dispose();
    const fieldGeo = this.quadGeo.clone();
    this.fieldColorAttr = new THREE.InstancedBufferAttribute(new Float32Array(nextCap * 3), 3);
    this.fieldColorAttr.setUsage(THREE.DynamicDrawUsage);
    fieldGeo.setAttribute('aColor', this.fieldColorAttr);
    this.fieldAlphaAttr = new THREE.InstancedBufferAttribute(new Float32Array(nextCap), 1);
    this.fieldAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    fieldGeo.setAttribute('aAlpha', this.fieldAlphaAttr);
    this.fieldRadiusAttr = new THREE.InstancedBufferAttribute(new Float32Array(nextCap), 1);
    this.fieldRadiusAttr.setUsage(THREE.DynamicDrawUsage);
    fieldGeo.setAttribute('aRadius', this.fieldRadiusAttr);
    this.fieldMesh = new THREE.InstancedMesh(fieldGeo, this.fieldMat, nextCap);
    this.fieldMesh.frustumCulled = false;
    this.fieldMesh.count = 0;
    this.metaballScene.add(this.fieldMesh);

    // Rebuild metaball depth mesh
    this.metaballScene.remove(this.depthMesh);
    this.depthMesh.geometry.dispose();
    const depthGeo = this.quadGeo.clone();
    this.depthRadiusAttr = new THREE.InstancedBufferAttribute(new Float32Array(nextCap), 1);
    this.depthRadiusAttr.setUsage(THREE.DynamicDrawUsage);
    depthGeo.setAttribute('aRadius', this.depthRadiusAttr);
    this.depthMesh = new THREE.InstancedMesh(depthGeo, this.depthMat, nextCap);
    this.depthMesh.frustumCulled = false;
    this.depthMesh.count = 0;
    this.depthMesh.visible = false;
    this.metaballScene.add(this.depthMesh);

    // Rebuild sprite mesh
    this.mainSceneRef.remove(this.spriteMesh);
    this.spriteMesh.geometry.dispose();
    const spriteGeo = this.quadGeo.clone();
    this.spriteColorAttr = new THREE.InstancedBufferAttribute(new Float32Array(nextCap * 3), 3);
    this.spriteColorAttr.setUsage(THREE.DynamicDrawUsage);
    spriteGeo.setAttribute('aColor', this.spriteColorAttr);
    this.spriteAlphaAttr = new THREE.InstancedBufferAttribute(new Float32Array(nextCap), 1);
    this.spriteAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    spriteGeo.setAttribute('aAlpha', this.spriteAlphaAttr);
    this.spriteUvAttr = new THREE.InstancedBufferAttribute(new Float32Array(nextCap * 4), 4);
    this.spriteUvAttr.setUsage(THREE.DynamicDrawUsage);
    spriteGeo.setAttribute('aUvRect', this.spriteUvAttr);
    this.spriteRotAttr = new THREE.InstancedBufferAttribute(new Float32Array(nextCap), 1);
    this.spriteRotAttr.setUsage(THREE.DynamicDrawUsage);
    spriteGeo.setAttribute('aRotation', this.spriteRotAttr);
    this.spriteMesh = new THREE.InstancedMesh(spriteGeo, this.spriteMat, nextCap);
    this.spriteMesh.frustumCulled = false;
    this.spriteMesh.count = 0;
    this.spriteMesh.visible = this.activeMeshMode === 'sprite';
    this.mainSceneRef.add(this.spriteMesh);
  }

  getCustomMeshTailHandle(): THREE.Mesh | null {
    if (!this.wireframeGroup.visible || !this.customMeshGroup.visible) return null;
    return this.cmSegmentHandles.length > 0
      ? this.cmSegmentHandles[this.cmSegmentHandles.length - 1]
      : null;
  }

  getCustomMeshSegmentHandles(): THREE.Mesh[] {
    if (!this.wireframeGroup.visible || !this.customMeshGroup.visible) return [];
    return this.cmSegmentHandles;
  }

  getCustomMeshRootHandle(): THREE.Mesh | null {
    if (!this.wireframeGroup.visible || !this.customMeshGroup.visible) return null;
    return this.cmRootHandle;
  }

  private clearGroupMeshes(group: THREE.Group) {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
        if (child.geometry !== this.cmTailGeo && child.geometry !== this.cmRootGeo) {
          child.geometry.dispose();
        }
        if (
          child instanceof THREE.LineSegments &&
          child.material !== this.cmWireMat &&
          child.material !== this.cmBoxMat &&
          child.material !== this.cmBoxActiveMat
        ) {
          (child.material as THREE.Material).dispose();
        }
      }
    }
  }

  private syncCustomMesh(state: SandstormProjectState) {
    const cm = state.emitter.customMesh ?? createDefaultCustomMesh('right', 0.28);
    const activeIdx = Math.max(
      0,
      Math.min(cm.segments.length - 1, cm.activeSegmentIndex ?? cm.segments.length - 1)
    );
    const sig = `${cm.direction}|${Boolean(cm.directionLocked)}|${activeIdx}|${cm.radius.toFixed(3)}|${cm.segments
      .map((s) => {
        const d = getSegmentDimensions(s, cm.radius);
        return `${s.start[0].toFixed(2)},${s.start[1].toFixed(2)},${s.start[2].toFixed(2)}-${s.end[0].toFixed(2)},${s.end[1].toFixed(2)},${s.end[2].toFixed(2)}:${s.radius.toFixed(2)}:${d[0].toFixed(2)}x${d[1].toFixed(2)}x${d[2].toFixed(2)}`;
      })
      .join(';')}`;

    if (sig === this.lastCustomMeshSig) return;
    this.lastCustomMeshSig = sig;

    this.clearGroupMeshes(this.customMeshSegGroup);
    this.clearGroupMeshes(this.customMeshHandleGroup);
    this.clearGroupMeshes(this.customMeshGuideGroup);
    this.cmSegmentHandles = [];

    // Subtle 4-axis spatial reference lines (green +X, red -X, cyan +Z, yellow -Z)
    const guides: { dir: 'right' | 'left' | 'front' | 'back'; color: number }[] = [
      { dir: 'right', color: 0x22c55e },
      { dir: 'left', color: 0xef4444 },
      { dir: 'front', color: 0x38bdf8 },
      { dir: 'back', color: 0xeab308 },
    ];
    for (const g of guides) {
      const [dx, dy, dz] = getCustomMeshDirectionVector(g.dir);
      const isActive = Boolean(cm.directionLocked) && cm.direction === g.dir;
      const len = isActive ? 4.2 : 2.2;
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(dx * len, dy * len, dz * len),
      ]);
      const mat = new THREE.LineBasicMaterial({
        color: g.color,
        transparent: true,
        opacity: isActive ? 0.9 : 0.28,
      });
      this.customMeshGuideGroup.add(new THREE.LineSegments(geo, mat));
    }

    // Build smooth capsule-like segmented cylinders + per-segment bounding boxes + pinned red sphere handles
    const up = new THREE.Vector3(0, 1, 0);
    const segStart = new THREE.Vector3();
    const segEnd = new THREE.Vector3();
    const segDir = new THREE.Vector3();
    const mid = new THREE.Vector3();

    for (let i = 0; i < cm.segments.length; i++) {
      const seg = cm.segments[i];
      const segDims = getSegmentDimensions(seg, cm.radius);
      const radW = Math.max(0.06, segDims[0] * 0.5);
      const radD = Math.max(0.06, segDims[2] * 0.5);
      const rad = Math.max(radW, radD);
      segStart.set(seg.start[0], seg.start[1], seg.start[2]);
      segEnd.set(seg.end[0], seg.end[1], seg.end[2]);
      segDir.subVectors(segEnd, segStart);
      const len = Math.max(0.05, segDir.length());
      mid.addVectors(segStart, segEnd).multiplyScalar(0.5);

      const cylGeo = new THREE.CylinderGeometry(rad, rad, len, 18, 1, false);
      const cylMesh = new THREE.Mesh(cylGeo, this.cmCylMat);
      cylMesh.position.copy(mid);
      segDir.normalize();
      cylMesh.quaternion.setFromUnitVectors(up, segDir);
      // Scale X/Z cross-section to honor individual segment width/depth
      cylMesh.scale.set(radW / rad, 1, radD / rad);
      this.customMeshSegGroup.add(cylMesh);

      const capGeo = new THREE.SphereGeometry(rad, 14, 10);
      const capA = new THREE.Mesh(capGeo, this.cmCylMat);
      capA.position.copy(segStart);
      capA.scale.set(radW / rad, 1, radD / rad);
      this.customMeshSegGroup.add(capA);

      if (i === cm.segments.length - 1) {
        const capBGeo = new THREE.SphereGeometry(rad, 14, 10);
        const capB = new THREE.Mesh(capBGeo, this.cmCylMat);
        capB.position.copy(segEnd);
        capB.scale.set(radW / rad, 1, radD / rad);
        this.customMeshSegGroup.add(capB);
      }

      // Per-segment Bounding Box wireframe reflecting [width, height, depth]
      const isSelected = i === activeIdx;
      const tmpBox = new THREE.BoxGeometry(
        Math.max(0.1, segDims[0]),
        Math.max(0.1, len),
        Math.max(0.1, segDims[2])
      );
      const boxEdges = new THREE.EdgesGeometry(tmpBox);
      tmpBox.dispose();
      const boxLines = new THREE.LineSegments(
        boxEdges,
        isSelected ? this.cmBoxActiveMat : this.cmBoxMat
      );
      boxLines.position.copy(mid);
      boxLines.quaternion.copy(cylMesh.quaternion);
      this.customMeshSegGroup.add(boxLines);

      // Joint collar wireframe ring
      const tmpRingCyl = new THREE.CylinderGeometry(rad * 1.01, rad * 1.01, 0.01, 16);
      const ringGeo = new THREE.EdgesGeometry(tmpRingCyl);
      tmpRingCyl.dispose();
      const ringLines = new THREE.LineSegments(ringGeo, this.cmWireMat);
      ringLines.position.copy(segEnd);
      ringLines.quaternion.copy(cylMesh.quaternion);
      ringLines.scale.set(radW / rad, 1, radD / rad);
      this.customMeshSegGroup.add(ringLines);

      // Individual pinned red sphere handle at each segment's end point
      const isTip = i === cm.segments.length - 1;
      const handle = new THREE.Mesh(
        this.cmTailGeo,
        isSelected || isTip ? this.cmTailActiveMat : this.cmTailMat
      );
      handle.name = `sandstorm_custom_mesh_handle_${i}`;
      handle.position.copy(segEnd);
      const hs = isSelected ? 1.15 : isTip ? 1.08 : 0.78;
      handle.scale.set(hs, hs, hs);
      handle.renderOrder = isSelected ? 24 : 21;
      handle.userData = { segmentIndex: i };
      this.customMeshHandleGroup.add(handle);
      this.cmSegmentHandles.push(handle);
    }

    const first = cm.segments[0];
    this.cmRootHandle.position.set(first.start[0], first.start[1], first.start[2]);
  }

  private syncWireframe(state: SandstormProjectState, visible: boolean) {
    this.wireframeGroup.visible = visible && state.showEmitterWireframe;
    if (!this.wireframeGroup.visible) return;

    const isCustomMesh = state.emitter.shape === 'mesh';
    this.customMeshGroup.visible = isCustomMesh;

    if (this.currentShape !== state.emitter.shape) {
      if (this.wireframeLines) {
        this.wireframeGroup.remove(this.wireframeLines);
        this.wireframeLines.geometry.dispose();
        this.wireframeLines = null;
      }
      if (!isCustomMesh) {
        const edges = buildEmitterWireframeGeometry(state.emitter.shape);
        this.wireframeLines = new THREE.LineSegments(edges, this.wireframeMat);
        this.wireframeGroup.add(this.wireframeLines);
      }
      this.currentShape = state.emitter.shape;
    }

    if (this.wireframeLines) {
      this.wireframeLines.visible = !isCustomMesh;
    }

    this.wireframeGroup.position.set(state.origin[0], state.origin[1], state.origin[2]);
    const rot = state.emitter.cageRotation || [0, 0, 0];
    this.wireframeGroup.rotation.set(
      THREE.MathUtils.degToRad(rot[0]),
      THREE.MathUtils.degToRad(rot[1]),
      THREE.MathUtils.degToRad(rot[2])
    );

    if (isCustomMesh) {
      // Keep unit scale so customMesh segment coordinates and radius match kinematics 1:1
      this.wireframeGroup.scale.set(1, 1, 1);
      this.syncCustomMesh(state);
    } else {
      this.wireframeGroup.scale.set(
        Math.max(0.1, state.emitter.dimensions[0]),
        Math.max(0.1, state.emitter.dimensions[1]),
        Math.max(0.1, state.emitter.dimensions[2])
      );
    }
  }

  step(
    dt: number,
    state: SandstormProjectState,
    isPlaying: boolean,
    playbackMode: 'loop' | 'once',
    onTrigger?: (
      kind: SandstormTriggerKind,
      node: SandstormTriggerNode,
      worldPos?: [number, number, number]
    ) => void,
    sceneColliders?: SandstormSceneColliders
  ): number {
    this.elapsed += dt;
    this.sim.step(dt, state, isPlaying, playbackMode, { onTrigger }, sceneColliders);
    this.syncWireframe(state, true);
    this.activeMeshMode = state.particleMesh;

    const list = this.sim.particles;
    if (list.length > this.particleCapacity && this.particleCapacity < MAX_SANDSTORM_INSTANCES) {
      let nextCap = this.particleCapacity;
      while (nextCap < list.length && nextCap < MAX_SANDSTORM_INSTANCES) {
        nextCap = Math.min(MAX_SANDSTORM_INSTANCES, nextCap * 2);
      }
      this.growParticleBuffers(nextCap);
    }
    const count = Math.min(list.length, this.particleCapacity);
    const radiusMult = Math.max(0.25, state.fluid.metaballRadius * 1.45);

    if (state.particleMesh === 'sprite') {
      this.syncSpriteTexture(state);
      this.fieldMesh.count = 0;
      this.depthMesh.count = 0;
      this.spriteMesh.visible = true;
      this.spriteMesh.count = count;

      const tex = state.texture;
      const cols = tex.mode === 'flipbook' ? Math.max(1, tex.flipbook.columns) : tex.mode === 'spritesheet' ? Math.max(1, tex.spritesheet.columns) : 1;
      const rows = tex.mode === 'flipbook' ? Math.max(1, tex.flipbook.rows) : tex.mode === 'spritesheet' ? Math.max(1, tex.spritesheet.rows) : 1;
      const totalCells = cols * rows;

      for (let i = 0; i < count; i++) {
        const p = list[i];
        _pos.set(p.x, p.y, p.z);
        const s = Math.max(0.08, p.size * 1.4);
        _scale.set(s, s, s);
        _quat.identity();
        _mat4.compose(_pos, _quat, _scale);
        this.spriteMesh.setMatrixAt(i, _mat4);

        _color.set(tex.noTint ? '#ffffff' : p.color);
        this.spriteColorAttr.setXYZ(i, _color.r, _color.g, _color.b);
        this.spriteAlphaAttr.setX(i, p.alpha * state.fluid.gooOpacity);
        this.spriteRotAttr.setX(i, THREE.MathUtils.degToRad(p.rotation));

        let cell = 0;
        if (tex.mode === 'flipbook' && totalCells > 1) {
          const t = tex.flipbook.stretchToLifetime
            ? Math.min(0.999, p.age / Math.max(0.01, p.lifetime))
            : ((p.age * tex.flipbook.fps) / totalCells) % 1;
          cell = Math.floor(t * totalCells) % totalCells;
        } else if (tex.mode === 'spritesheet' && totalCells > 1) {
          cell = tex.spritesheet.animateFrames
            ? Math.floor((p.age / Math.max(0.01, p.lifetime)) * totalCells) % totalCells
            : tex.spritesheet.frameIndex % totalCells;
        }
        const col = cell % cols;
        const row = Math.floor(cell / cols);
        const u0 = col / cols;
        const v0 = 1 - (row + 1) / rows;
        this.spriteUvAttr.setXYZW(i, u0, v0, 1 / cols, 1 / rows);
      }

      if (count > 0) {
        this.spriteMesh.instanceMatrix.needsUpdate = true;
        this.spriteColorAttr.needsUpdate = true;
        this.spriteAlphaAttr.needsUpdate = true;
        this.spriteUvAttr.needsUpdate = true;
        this.spriteRotAttr.needsUpdate = true;
      }
    } else {
      this.spriteMesh.visible = false;
      this.spriteMesh.count = 0;
      this.fieldMesh.count = count;
      this.depthMesh.count = count;

      for (let i = 0; i < count; i++) {
        const p = list[i];
        _pos.set(p.x, p.y, p.z);
        _scale.set(1, 1, 1);
        _quat.identity();
        _mat4.compose(_pos, _quat, _scale);
        this.fieldMesh.setMatrixAt(i, _mat4);
        this.depthMesh.setMatrixAt(i, _mat4);

        const rad = Math.max(0.08, p.size * radiusMult);
        this.fieldRadiusAttr.setX(i, rad);
        this.depthRadiusAttr.setX(i, rad);

        _color.set(p.color);
        this.fieldColorAttr.setXYZ(i, _color.r, _color.g, _color.b);
        this.fieldAlphaAttr.setX(i, p.alpha);
      }

      if (count > 0) {
        this.fieldMesh.instanceMatrix.needsUpdate = true;
        this.depthMesh.instanceMatrix.needsUpdate = true;
        this.fieldRadiusAttr.needsUpdate = true;
        this.depthRadiusAttr.needsUpdate = true;
        this.fieldColorAttr.needsUpdate = true;
        this.fieldAlphaAttr.needsUpdate = true;
      }
    }

    // Update 3D Pixel Debris mesh
    const debrisList = this.sim.debris;
    const dCount = Math.min(debrisList.length, MAX_DEBRIS_INSTANCES);
    this.debrisMesh.visible = dCount > 0 && state.collision.debrisEnabled;
    this.debrisMesh.count = dCount;
    for (let i = 0; i < dCount; i++) {
      const d = debrisList[i];
      _pos.set(d.x, d.y, d.z);
      _euler.set(d.rotX, d.rotY, 0);
      _quat.setFromEuler(_euler);
      const s = Math.max(0.01, d.scale * (1 - d.age / Math.max(0.01, d.lifetime)));
      _scale.set(s, s, s);
      _mat4.compose(_pos, _quat, _scale);
      this.debrisMesh.setMatrixAt(i, _mat4);
      _color.set(d.color);
      this.debrisMesh.setColorAt(i, _color);
    }
    if (dCount > 0) {
      this.debrisMesh.instanceMatrix.needsUpdate = true;
      if (this.debrisMesh.instanceColor) this.debrisMesh.instanceColor.needsUpdate = true;
    }

    const u = this.compositeMat.uniforms;
    u.uTime.value = this.elapsed;
    u.uSurfaceTension.value = state.fluid.surfaceTension;
    u.uGooOpacity.value = state.fluid.gooOpacity;
    u.uRimGlow.value = state.fluid.rimGlow;
    u.uEmissive.value = state.fluid.emissive;
    u.uViscosity.value = state.fluid.viscosity;
    u.uGlitch.value = state.fluid.glitchAmount;
    u.uPixelate.value = state.fluid.pixelate;
    u.uPrimaryColor.value.set(state.fluid.primaryColor);
    u.uSecondaryColor.value.set(state.fluid.secondaryColor);
    u.uAccentColor.value.set(state.fluid.accentColor);

    this.blurMat.uniforms.uBlurRadius.value = Math.max(0.8, state.fluid.viscosity * 0.65);
    return count;
  }

  hideWireframe() {
    this.wireframeGroup.visible = false;
    this.spriteMesh.visible = false;
    this.debrisMesh.visible = false;
  }

  renderLiquidOverlay(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) {
    if (this.activeMeshMode !== 'metaball' || this.fieldMesh.count === 0) return;

    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    const prevClearColor = renderer.getClearColor(_color).clone();
    const prevClearAlpha = renderer.getClearAlpha();

    this.depthMat.uniforms.uNear.value = camera.near;
    this.depthMat.uniforms.uFar.value = Math.min(40, camera.far);

    renderer.getSize(_size);
    this.resize(_size.x, _size.y);

    renderer.autoClear = true;
    renderer.setClearColor(0x000000, 0);

    // Pass 1: Metaball additive density & color field
    this.fieldMesh.visible = true;
    this.depthMesh.visible = false;
    renderer.setRenderTarget(this.fieldTarget);
    renderer.clear();
    renderer.render(this.metaballScene, camera);

    // Pass 2: Depth-tested spherical impostors
    this.fieldMesh.visible = false;
    this.depthMesh.visible = true;
    renderer.setRenderTarget(this.depthTarget);
    renderer.clear();
    renderer.render(this.metaballScene, camera);

    // Pass 3: Bilateral surface-tension smoothing
    this.blurMat.uniforms.uDepthTex.value = this.depthTarget.texture;
    this.blurMat.uniforms.uDirection.value.set(1, 0);
    renderer.setRenderTarget(this.blurTargetA);
    renderer.clear();
    renderer.render(this.blurScene, this.orthoCam);

    this.blurMat.uniforms.uDepthTex.value = this.blurTargetA.texture;
    this.blurMat.uniforms.uDirection.value.set(0, 1);
    renderer.setRenderTarget(this.blurTargetB);
    renderer.clear();
    renderer.render(this.blurScene, this.orthoCam);

    // Pass 4: Composite liquid metaballs directly over the main 3D scene
    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.overlayScene, this.orthoCam);

    renderer.setClearColor(prevClearColor, prevClearAlpha);
    renderer.autoClear = prevAutoClear;
  }

  dispose(mainScene: THREE.Scene) {
    mainScene.remove(this.wireframeGroup);
    mainScene.remove(this.spriteMesh);
    mainScene.remove(this.debrisMesh);
    if (this.wireframeLines) {
      this.wireframeLines.geometry.dispose();
    }
    this.clearGroupMeshes(this.customMeshSegGroup);
    this.clearGroupMeshes(this.customMeshHandleGroup);
    this.clearGroupMeshes(this.customMeshGuideGroup);
    this.cmSegmentHandles = [];
    this.cmCylMat.dispose();
    this.cmWireMat.dispose();
    this.cmBoxMat.dispose();
    this.cmBoxActiveMat.dispose();
    this.cmRootGeo.dispose();
    this.cmRootMat.dispose();
    this.cmTailGeo.dispose();
    this.cmTailMat.dispose();
    this.cmTailActiveMat.dispose();
    this.wireframeMat.dispose();
    this.quadGeo.dispose();
    this.fsQuadGeo.dispose();
    this.debrisGeo.dispose();
    this.fieldMesh.geometry.dispose();
    this.depthMesh.geometry.dispose();
    this.spriteMesh.geometry.dispose();
    this.fieldMat.dispose();
    this.depthMat.dispose();
    this.blurMat.dispose();
    this.compositeMat.dispose();
    this.spriteMat.dispose();
    this.debrisMat.dispose();
    if (this.activeTexture && this.activeTexture !== this.fallbackTexture) {
      this.activeTexture.dispose();
    }
    this.fallbackTexture.dispose();
    this.fieldTarget.dispose();
    this.depthTarget.dispose();
    this.blurTargetA.dispose();
    this.blurTargetB.dispose();
  }
}
