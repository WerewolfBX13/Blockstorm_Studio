# Blockstorm Studio

<p align="center">
  <img src="src/assets/icon.png" alt="Blockstorm Studio Icon" width="88" height="88" />
</p>

**Blockstorm Studio** is an offline 3D particle and shader VFX designer for **Minecraft Bedrock Edition**, **Warriors Of Multiverse**, **Blockbench / Snowstorm**, and **Minecraft Java Edition** (NeoForge / Fabric / Forge). It unifies three interoperable particle systems—**Vanilla Particles**, **Blockstorm 3D Shader VFX**, and **Sandstorm Fluid & Sprite Physics** inside a Three.js viewport with real-time hybrid event bridging.

> Looking for the full interactive technical & UI specification? Open [`documentation_ref.html`](documentation_ref.html) in any browser.

---

## Core Editors

### 1. Vanilla Particle Editor (`.particle.json`)
- **43 Flow Presets** spanning Classic, Combat, Elemental, Cosmic, and Debris patterns (`Sphere`, `Vortex`, `Thorus`, `Railgun`, `Kamehameha Charge`, `Multi Geyser`, `Magazine Shells`, `4D`, and more).
- **12 Advanced Particle Flow Modes** + **20 Custom Direction Flags** with cyclic No-Repeat sequencing.
- **Full Particle Lifecycle & Color**: Burst / Steady emission, Scatter, Jitter, Initial/End Size, Fade In/Out, Color Ramp (`Primary`, `Secondary`, `Rim / Core`), and Rainbow variation.
- **Native Export**: Generates Bedrock Snowstorm `1.10.0` `.particle.json` directly usable in vanilla resource packs (`particles/`), plus loader compatibility metadata for NeoForge, Fabric, and Forge.

### 2. Blockstorm VFX Editor (`.vfx.json`)
- **147 Procedural 3D Mesh Shader Presets** including `Hexagon Shield`, `Concentrated Laser Beam`, `Earthcrack`, `Black Hole (Cosmic)`, `Tornado`, `Magic Circle`, `Vulcan Eruption`, and `Thunder Dome`.
- **GLSL Stylized Shader Pipeline**: Screen/UV `Pixelate` grid quantization (`8px`–`64px`), Cel Dissolve, tri-tone posterized bands, HDR UnrealBloom, and Orbit Directions (`Flat`, `Vertical`, `Tilted`, `Chaotic`).
- **Stylized Puffs, Debris & Hitboxes**: Ground/obstacle raycasting (`Stop`, `Hollow`, `Skip Through`, `Bounce`, `Pass`) and secondary smoke/debris bursts.
- **NeoForge 1.21.1 Mod Generator**: One-click export of a complete buildable **NeoForge 1.21.1 (`Java 21`)** mod `.zip` (`build.gradle`, `neoforge.mods.toml`, Java API, shaders, and JSON assets) alongside standalone `.vfx.json`.

### 3. Sandstorm Particle Editor (`.sandstorm.json`)
- **33 Presets**: **21 Core Presets** (`Beam`, `Smoke`, `Fire`, `Hurricane`, `Aura`, `Geyser`, etc.) + **12 Firebreath X Challenge** presets (`Corrosive Breath`, `Glitch Breath`, `Flamethrower`, `Acid Breath`, etc.).
- **Dual Mesh Engine**: Switch dynamically between real-time screen-space **Metaball Goo** (Viscosity, Surface Tension, Metaball Radius, Goo Opacity, Rim Glow, Glitch, Pixelate) and **Sprite** flipbook/single textures.
- **12 Emitter Shapes & Custom 3D Mesh**: `Box`, `Sphere`, `Cone`, `Custom Mesh` (interactive 3D draggable segment spine & root handle), `Ring`, `Cylinder`, `Hemisphere`, `Octahedron`, `Hexagon Cylinder`, `Hexagram`, `Spiral`, and `Star`.
- **Physics & Flow**: `Default`, `Root To Tail`, and `Tail To Root` path motion, `Bound To Cage`, `Truncate Segments`, `Disable All Motion`, and `Disable Particle Rotation`.
- **Dual Export**: Exports both Blockstorm Mod `.sandstorm.json` and Bedrock Snowstorm `.particle.json`.

---

## Cross-Editor Hybrid Events & Auto-Import

- **4 Lifecycle Triggers**: `At Spawn`, `At Lifetime`, `At Collision`, and `At Death` (plus `Advance Events`: `Chain Spawn Origin` `From Emitter` / `From Particles`, `Expire On Contact`, and `Trigger On Bounce Count`).
- **Per-Item Trigger Points**: Every enabled `At Lifetime` SFX, `Spawn VFX` (`Spawn Another`), and `Evolve` item has its own independent `Trigger Point` (`5%`–`95%`) slider.
- **Full 3D Viewport Bridging**: Vanilla, Blockstorm VFX, and Sandstorm effects can evolve into or spawn each other simultaneously in the same 3D scene while preserving each child chain's own mesh, texture, palette, and `Bound To Cage` settings.
- **Collision Hitbox Modes**: `Stop`, `Bounce`, `Splat Pool`, `Pass`, and `Skip Through` (collisions fire `At Collision` events without trapping skip-through projectiles).
- **Smart Cross-Format Import**: Importing a `.particle.json`, `.vfx.json`, or `.sandstorm.json` from any sidebar automatically detects the schema and switches to the matching editor mode.

---

## Built-In Sprites & Desktop `assets/` Folder

Blockstorm includes **15 Built-in Single Textures** (`8` handcrafted PNGs + `7` procedural textures) and **18 Built-in Flipbook Animations** (`17` PNG strips + `1` `4x4` Energy Pulse flipbook), with automatic `16x??` vertical strip parsing and **No Tint** natural-color support.

On desktop builds (Windows `.exe` / portable `.zip`, macOS `.app`, Linux `.AppImage` / `.deb`), the installation directory exposes a ready-to-use `assets/` folder directly beside the application binary instead of only creating it upon texture import:

```text
Blockstorm Studio/
├── Blockstorm Studio.exe          # (or platform binary)
└── assets/
    ├── sprites/
    │   ├── single/                # circle.png, fire.png, magic_orb.png, pixel_spark.png, ...
    │   └── flipbook/              # bubble.png, smoke_dust.png, energy_pulse.png, ...
    ├── examples/                  # Multi-stage example chains (pixel_beam_1..5.sandstorm.json)
    └── <your_imported_texture>.png
```

- **Windows / Linux Unpacked & Portable**: `assets/` is packaged directly alongside the executable via `electron-builder` `extraFiles` and initialized on launch.
- **Mobile (Android / iOS)**: Custom imported textures persist to native `AppData/textures/`, while JSON exports write to `Downloads/Blockstorm/` (Android) or `Documents/Blockstorm/` (iOS).

---

## 3D Viewport & Workflow Tools

- **7 Camera Modes**: `Default`, `Quad View`, `Front/Right`, `Front/Left`, `Back/Right`, `Back/Left`, and `Bottom/Up`.
- **Environment & Entities**: Test collisions against `Ground`, `Hollow 4x4`, `Hollow 8x8`, `Obstacles`, and Minecraft entity hitboxes (`Steve`, `Warden`, `Enderman`).
- **Playback & Video Capture**: `Loop`, `Play Once`, `0.25x` Slow-Mo (`S` key or viewport double-tap), 3D Transform Gizmo, Global HDR Bloom / Unlock Parameters settings (`999` / `10,000` numeric cap), Interactive `GUIDE` inspector, and `.mp4`/`.webm` video rendering.

---

## Development & Build Commands

### Prerequisites
- **Node.js 20+** (CI uses Node `22`/`24`)
- **npm**

### Local Development
```bash
npm install
npm run dev          # Starts Vite dev server on http://localhost:3000
```

### Verification & Builds
```bash
npm run lint         # TypeScript check (tsc --noEmit)
npx --yes tsx --test \
  src/engine/particleEngine.test.ts \
  src/engine/vfxEngine.test.ts \
  src/engine/sandstormEngine.test.ts \
  src/utils/mobileLayout.test.ts \
  src/utils/viewportVisibility.test.ts

npm run stage:assets # Materializes all built-in sprites & examples into desktop-assets/
npm run build        # Stages desktop assets + compiles production dist/ bundle
```

### Cross-Platform Installers (GitHub Actions)
The manual workflow `.github/workflows/build-installers.yml` (`workflow_dispatch`) produces:
- **Windows**: NSIS installer (`.exe`) and portable folder (`.zip`) with bundled `assets/`
- **macOS**: `.dmg` and `.zip` (`arm64` & `x64`)
- **Linux**: `.AppImage` and `.deb` (`x64`)
- **Android**: Debug & unsigned Release `.apk` with adaptive launcher icons generated from `src/assets/icon.png`
- **iOS**: Unsigned `.ipa` package with full `AppIcon` set
