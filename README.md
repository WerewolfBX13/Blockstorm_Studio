# Blockstorm Studio
<div align="center">
<img width="1000" height="450" alt="Banner" src="https://github.com/WerewolfBX13/Blockstorm_Studio/blob/1edfe9ddbaf341f3791c2382ba0b8285c4d1b0de/banner.png" />
</div>

**Blockstorm Studio is a offline Snowstorm and Blockbench compatible 3D particle creator.** Minecraft Bedrock and Java particle effects using easier, intuitive presets, directional controls, physics, events, textures, and audio without writing crazy Molang math manually.

---
## Features
### Flow Presets Tab With Directional Controls: **42 Presets** filtered inventory grid across some categories. 
[A] **The Built-in Presets are:**
- `Sphere` (The default)
- `Thorus` (A thorus shaped flow)
- `Vortex` (A vortex shaped flow)
- `Bounce Beam` (To be used with Bounding Box option it bounces off ground)
- `Railgun` (Only actually works with over 1000 spawn rate)
- `Kamehameha Charge` (Yeah, lol)
- `Directional Burst` (Like a blow-shot)
- `Geyser` (Literal)
- `Multi Geyser` (Multiple grounds spawns)
- `Rain` (One of the basics)
## Run Locally

*And so on...*
**Prerequisites:**  Node.js

[B] **12 Advanced Particle Flow Modes: Flow direction presets asides from custom ones.**
- `All Directions (XYZ)` (Default preset)
- `4-Axis (XYZ)` (Spawn and flows in 4 directions)
- `Reverse 4-Axis (XYZ)` (Spawn and flows in a X shape direction)
- `Up & Down (Z)`
- `Forwards & Backwards`
- `Forwards`
- `Dynamic Absolute (26 Directions)`
- `Dynamic Cardinal (12 Directions)`

*And so on...*

[C] **20 Custom Direction Flags:** Instead of using presets above you can checkbox any direction wanted.
- `Up`
- `Down`
- `Left`
- `Front`
- `Etc...`

*Or... Diagonal axis combinations:*
- `Right Up`
- `Front Left`
- `Back Down`
- `Etc...`

*A **No Repeat** cycling toggle allows to flow particles in one direction at time without loop.*

[D] **Emission & Lifetime Sliders:**
- `Spawn Speed` (0.1–60s)
- `Spawn Delay` (0–60s)
- `Particle Lifetime` (0.1–1000s)
- `Particle Amount` (1–1000)
- `Particle Size` (0.1–1)
- `Fade In` and `Fade Out`

[F] **Speed Controls Tab:** Initial velocity, speed variance, gravity acceleration, air drag/friction, spiral/swirl torque, and player facing yaw/pitch sliders with live facing vector preview.

[G] **Physics Controls Tab:**
  - `Particles Collide` — collide with world blocks.
  - `Bounding Box` — bounce restitution off block surfaces (auto-enables collision).
  - `Ghost Particles` — pass through blocks and mobs (auto-disables collision & bounce).
  - `Entity Based` — target Minecraft mob hitboxes only, ignore blocks.

[H] **Preview With Blocks Or Example Mobs:** You can cycle the bottom bar options to show/hide blocks, bounding boxes or example mobs for size comparison, with working hitboxes.

### Events & Multi-Depth Particle Chaining
[J] **There are 4 Particle Lifecycle Event Hooks:**
  - **At Spawn:** Trigger SFX or spawn child particles.
  - **At Lifetime:** Configurable lifetime `Trigger Point (%)` with `Play SFX`, `Spawn Particle`, and `Evolve` (changes particle in-live).
  - **At Collision:** Trigger SFX, spawn other particles, or evolve into another particle on block/entity hit.
  - **At Death:** Trigger SFX, spawn burst particles, or evolve on expiration.

[K] **Recursive Particle Chaining:** Import external or saved `example.particle.json` files into any Spawn/Lifetime/Collision/Death Event slot to build multi-stage particle chains (up to 4 layers deep). Each layer preserves its own real JSON parameters, custom textures, blend mode, and sound triggers without overwriting parent or child layers.

[L] **Advanced Event Options:** `Expire Particle on Contact`, `Inherit Velocity on Evolve`, and `Trigger on Bounce Count`.

### Interactive 3D Viewport
[M] **Multi-Camera View Modes:** `Default` orbit view, `Quad View`, `Front/Right`, `Back/Left`, `Bottom/Up`, etc... Each split pane has independent orbit controls.

[N] **Interactive Rotation Gizmo:** Drag to rotate emitter orientation directly in the viewport, alongside `Loop Mode`, `Play Once`, `Pause/Play`, `Restart`, and `Reset Camera` controls.

### Location Tab
[O] **6-Axis & Corner-Axis Locator Controls:** Nudge emitter coordinates (`X/Y/Z`) by custom step increments (`0.1–100` blocks) toward `Up`, `Down`, `Left`, `Right`, `Forward`, `Backward`, and diagonal corners.

### Textures, Flipbooks, Audio & Export
[P] **Built-in Pixel-Art Textures:** I've added 19 pixel art flipbooks for preview. You can toggle **No Tint (Natural Colors)** to render raw texture colors, currently there's only `Additive` and `Alpha` blending.
  - **Static Textures:** `Circle`, `Crit`, `Fireplace Smoke`, `Snowflake`, `Soft Sparkle`, `Spark`, `Sparkle Shard`.
  - **Animated Flipbooks:** `Bubble`, `Bubble Pop`, `Circling Flame`, `Crit Blood`, `Flame`, `Glowing Light (Large)`, `etc...`.

[Q] **Custom Media Imports:** You can import custom `PNG/WEBP` static textures, animated flipbook strips (with configurable columns, rows, FPS, and lifetime stretching options), sprite sheet atlases, and custom `.wav`/`.ogg`/`.mp3` spawn & collision SFX.
- **Import Particle** to load and edit existing `.particle.json` files directly in the studio.
- Live JSON inspector modal + compatibility guidance for **Minecraft Bedrock (Native)**, **NeoForge (1.20.1 / 1.21.1)**, **Fabric (1.20.1 / 1.21.1)**, and **Forge (1.19.2 / 1.20.1 / 1.21.1)**.
---
