import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  Upload,
  Image as ImageIcon,
  Layers,
  Grid,
  Volume2,
  VolumeX,
  Play,
  FileCode2,
} from 'lucide-react';
import { MinecraftTarget, ParticleProjectState } from '../types/particle';
import {
  BUILTIN_FLIPBOOK_TEXTURES,
  BUILTIN_TEXTURES,
  getFlipbookPreviewUrl,
  getTexturePreviewDataUrl,
  renderBuiltinSpriteSheetCanvas,
} from '../utils/proceduralTextures';
import { BUILTIN_SOUNDS, soundSynth } from '../utils/soundSynth';
import { MINECRAFT_TARGETS, generateSnowstormJson } from '../engine/snowstormExport';
import { parseSnowstormJson } from '../engine/snowstormImport';
import { clamp } from '../engine/stateRules';
import { RenderPreviewSection } from './RenderPreviewSection';
import { NumericInputWithSteppers } from './NumericInputWithSteppers';

interface RightSidebarProps {
  state: ParticleProjectState;
  particleLibrary: Record<string, ParticleProjectState>;
  onChangeState: (updater: (prev: ParticleProjectState) => ParticleProjectState) => void;
  onImportParticle: (loaded: ParticleProjectState) => void;
  onSaveJson: () => void;
  onOpenJsonModal: () => void;
  isRecordingPreview: boolean;
  recordingProgress: number;
  recordIncludeJson: boolean;
  recordCycleMode: 'cycle' | 'manual';
  onToggleRecordIncludeJson: (next: boolean) => void;
  onChangeRecordCycleMode: (next: 'cycle' | 'manual') => void;
  onStartRenderPreview: () => void;
  onStopRenderPreview: () => void;
}

export const RightSidebar: React.FC<RightSidebarProps> = ({
  state,
  particleLibrary,
  onChangeState,
  onImportParticle,
  onSaveJson,
  onOpenJsonModal,
  isRecordingPreview,
  recordingProgress,
  recordIncludeJson,
  recordCycleMode,
  onToggleRecordIncludeJson,
  onChangeRecordCycleMode,
  onStartRenderPreview,
  onStopRenderPreview,
}) => {
  const textureInputRef = useRef<HTMLInputElement | null>(null);
  const flipbookInputRef = useRef<HTMLInputElement | null>(null);
  const spritesheetInputRef = useRef<HTMLInputElement | null>(null);
  const particleJsonInputRef = useRef<HTMLInputElement | null>(null);
  const spawnSoundInputRef = useRef<HTMLInputElement | null>(null);
  const collisionSoundInputRef = useRef<HTMLInputElement | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const previewUrl = useMemo(() => {
    if (state.texture.mode === 'flipbook') {
      return (
        state.texture.flipbook.dataUrl ||
        getFlipbookPreviewUrl(
          state.texture.flipbook.presetId,
          state.texture.flipbook.columns,
          state.texture.flipbook.rows
        )
      );
    }
    if (state.texture.mode === 'spritesheet') {
      return (
        state.texture.spritesheet.dataUrl ||
        renderBuiltinSpriteSheetCanvas(
          state.texture.spritesheet.columns,
          state.texture.spritesheet.rows,
          24
        ).toDataURL()
      );
    }
    return state.texture.customDataUrl || getTexturePreviewDataUrl(state.texture.presetId);
  }, [state.texture]);

  const jsonSnippet = useMemo(() => {
    const obj = generateSnowstormJson(state);
    return JSON.stringify(obj, null, 2).slice(0, 700);
  }, [state]);

  const handleImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'single' | 'flipbook' | 'spritesheet'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : null;
      if (!dataUrl) return;
      onChangeState((prev) => {
        if (kind === 'single') {
          return {
            ...prev,
            texture: {
              ...prev.texture,
              mode: 'single',
              textureName: file.name,
              customDataUrl: dataUrl,
            },
          };
        }
        if (kind === 'flipbook') {
          return {
            ...prev,
            texture: {
              ...prev.texture,
              mode: 'flipbook',
              flipbook: {
                ...prev.texture.flipbook,
                presetId: undefined,
                name: file.name,
                dataUrl,
              },
            },
          };
        }
        return {
          ...prev,
          texture: {
            ...prev.texture,
            mode: 'spritesheet',
            spritesheet: {
              ...prev.texture.spritesheet,
              name: file.name,
              dataUrl,
            },
          },
        };
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSoundUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'spawnSound' | 'collisionSound'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : null;
      if (!dataUrl) return;
      onChangeState((prev) => ({
        ...prev,
        sound: {
          ...prev.sound,
          muted: false,
          [target]: {
            ...prev.sound[target],
            enabled: true,
            name: file.name,
            dataUrl,
          },
        },
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleParticleJsonUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const parsed = parseSnowstormJson(text, {
          fallbackFilename: file.name,
          library: particleLibrary,
        });
        onImportParticle(parsed);
      } catch (err) {
        setImportError(err instanceof Error ? err.message : 'Failed to parse .particle.json file.');
      }
    };
    reader.readAsText(file);
  };

  const compat = MINECRAFT_TARGETS[state.minecraftTarget];

  return (
    <aside
      aria-label="Texture Selection Tools and Sound"
      className="w-full flex-1 bg-[#171a20] flex flex-col min-h-0"
    >
      {/* Hidden File Inputs */}
      <input
        ref={textureInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        aria-hidden="true"
        onChange={(e) => handleImageUpload(e, 'single')}
      />
      <input
        ref={flipbookInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        aria-hidden="true"
        onChange={(e) => handleImageUpload(e, 'flipbook')}
      />
      <input
        ref={spritesheetInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        aria-hidden="true"
        onChange={(e) => handleImageUpload(e, 'spritesheet')}
      />
      <input
        ref={particleJsonInputRef}
        type="file"
        accept=".json,.particle.json,application/json"
        className="hidden"
        aria-hidden="true"
        onChange={handleParticleJsonUpload}
      />
      <input
        ref={spawnSoundInputRef}
        type="file"
        accept="audio/*,.wav,.ogg,.mp3"
        className="hidden"
        aria-hidden="true"
        onChange={(e) => handleSoundUpload(e, 'spawnSound')}
      />
      <input
        ref={collisionSoundInputRef}
        type="file"
        accept="audio/*,.wav,.ogg,.mp3"
        className="hidden"
        aria-hidden="true"
        onChange={(e) => handleSoundUpload(e, 'collisionSound')}
      />

      <div className="px-4 py-2.5 border-b border-white/10 bg-[#121418] flex items-center justify-between shrink-0">
        <h2 className="text-xs font-semibold text-slate-100">
          Texture & Selection Tools
        </h2>
        <span className="text-[11px] font-mono text-slate-400">
          {state.texture.mode}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Texture Preview & Mode */}
        <section className="space-y-3">
          <div className="flex items-center gap-3 bg-[#121418] border border-white/10 rounded-md p-2.5">
            <div className="w-14 h-14 rounded bg-[#0c0e11] border border-white/10 flex items-center justify-center shrink-0 overflow-hidden">
              {state.texture.mode === 'flipbook' ? (
                <div className="w-12 h-12 overflow-hidden shrink-0">
                  <img
                    src={previewUrl}
                    alt="Active particle texture preview"
                    className="max-w-none pixelated block"
                    style={{
                      width: `${Math.max(1, state.texture.flipbook.columns) * 100}%`,
                      height: `${Math.max(1, state.texture.flipbook.rows) * 100}%`,
                      filter: `drop-shadow(0 0 4px ${state.texture.tintColor}55)`,
                    }}
                  />
                </div>
              ) : (
                <img
                  src={previewUrl}
                  alt="Active particle texture preview"
                  className="w-12 h-12 object-contain pixelated"
                  style={{
                    filter: `drop-shadow(0 0 4px ${state.texture.tintColor}55)`,
                  }}
                />
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-xs font-semibold text-slate-100 truncate">
                {state.texture.mode === 'flipbook'
                  ? state.texture.flipbook.name
                  : state.texture.mode === 'spritesheet'
                    ? state.texture.spritesheet.name
                    : state.texture.textureName}
              </div>
              <div className="flex items-center gap-2" data-guide="Tint & Blend Mode | Tints your particle texture or toggles No Tint for raw pixel colors, plus selects Additive vs Alpha blending.">
                <label htmlFor="tint-color" className="text-[11px] text-slate-400">
                  Tint
                </label>
                <input
                  id="tint-color"
                  type="color"
                  disabled={state.texture.noTint}
                  value={state.texture.tintColor}
                  onChange={(e) =>
                    onChangeState((p) => ({
                      ...p,
                      texture: { ...p.texture, tintColor: e.target.value },
                    }))
                  }
                  className={`w-6 h-5 bg-transparent border-0 cursor-pointer p-0 ${state.texture.noTint ? 'opacity-40 cursor-not-allowed' : ''}`}
                />
                <button
                  type="button"
                  onClick={() =>
                    onChangeState((p) => ({
                      ...p,
                      texture: { ...p.texture, noTint: !p.texture.noTint },
                    }))
                  }
                  className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border transition-colors cursor-pointer ${
                    state.texture.noTint
                      ? 'bg-amber-500/20 text-amber-300 border-amber-400'
                      : 'bg-[#1a1e26] text-slate-400 border-white/10 hover:text-slate-200'
                  }`}
                  title="Toggle No Tint (bypasses color modulation to render raw texture colors)"
                >
                  {state.texture.noTint ? 'No Tint' : 'Tinted'}
                </button>
                <select
                  aria-label="Blend mode"
                  value={state.texture.blendMode}
                  onChange={(e) =>
                    onChangeState((p) => ({
                      ...p,
                      texture: {
                        ...p.texture,
                        blendMode: e.target.value as 'alpha' | 'add',
                      },
                    }))
                  }
                  className="ml-auto px-1.5 py-0.5 text-[11px] bg-[#1a1e26] border border-white/10 rounded text-slate-200"
                >
                  <option value="add">Additive</option>
                  <option value="alpha">Alpha</option>
                </select>
              </div>
            </div>
          </div>

          {/* Primary Right-Sidebar Tool Buttons */}
          <div className="space-y-1.5">
            <button
              type="button"
              data-guide="No Tint (Natural Colors) | Preserves original custom/built-in PNG colors without multiplying by a tint color."
              onClick={() =>
                onChangeState((p) => ({
                  ...p,
                  texture: { ...p.texture, noTint: !p.texture.noTint },
                }))
              }
              className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                state.texture.noTint
                  ? 'bg-amber-500/15 border-amber-400 text-amber-200'
                  : 'bg-[#121418] hover:bg-white/5 border-white/10 text-slate-200'
              }`}
            >
              <span className="flex items-center gap-2">
                <span
                  className={`w-2 h-2 rounded-full ${
                    state.texture.noTint ? 'bg-amber-400 ring-2 ring-amber-400/40' : 'bg-slate-500'
                  }`}
                />
                <span>No Tint (Natural Colors)</span>
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                {state.texture.noTint ? 'ACTIVE' : 'OFF'}
              </span>
            </button>
            <button
              type="button"
              data-guide="Import Texture | Upload a static 16x16 or custom PNG/WEBP particle image."
              onClick={() => textureInputRef.current?.click()}
              className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium bg-[#121418] hover:bg-sky-500/15 hover:border-sky-400 border border-white/10 rounded-md text-slate-100 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <ImageIcon className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                <span>Import Texture</span>
              </span>
              <span className="text-[10px] text-slate-400">PNG / WEBP</span>
            </button>

            <button
              type="button"
              data-guide="Import Flipbook Animation | Upload a vertical/grid animated PNG strip and set columns, rows, and FPS."
              onClick={() => flipbookInputRef.current?.click()}
              className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium bg-[#121418] hover:bg-sky-500/15 hover:border-sky-400 border border-white/10 rounded-md text-slate-100 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Layers className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span>Import Flipbook Animation</span>
              </span>
              <span className="text-[10px] text-slate-400">Animated</span>
            </button>

            <button
              type="button"
              data-guide="Import Sprite Sheet | Upload an atlas sheet to pick a fixed cell frame or cycle frames over particle age."
              onClick={() => spritesheetInputRef.current?.click()}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium bg-[#121418] hover:bg-sky-500/15 hover:border-sky-400 border border-white/10 rounded-md text-slate-100 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Grid className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                <span className="truncate">Import Animated Texture Sprite Sheet</span>
              </span>
              <span className="text-[10px] text-slate-400 shrink-0">Atlas</span>
            </button>

            <button
              type="button"
              data-guide="Save Particle JSON | Saves your .particle.json file with isolated textures, sounds, and chained events."
              onClick={onSaveJson}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 rounded-md transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Save Particle JSON</span>
            </button>

            <button
              type="button"
              data-guide="Import Particle | Load a saved .particle.json file to edit its exact parameters, custom texture, or register it for event chaining."
              onClick={() => {
                if (particleJsonInputRef.current) {
                  particleJsonInputRef.current.value = '';
                  particleJsonInputRef.current.click();
                }
              }}
              className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium bg-[#121418] hover:bg-emerald-500/15 hover:border-emerald-400 border border-white/10 rounded-md text-slate-100 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Upload className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span>Import Particle</span>
              </span>
              <span className="text-[10px] text-slate-400">.particle.json</span>
            </button>

            {importError && (
              <p role="alert" className="text-[11px] text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded px-2.5 py-1.5">
                {importError}
              </p>
            )}
          </div>

          {/* Built-in Texture Presets & Mode Switch */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-slate-300">
                Built-in Particle Textures
              </span>
              <div className="flex gap-1">
                {(['single', 'flipbook', 'spritesheet'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() =>
                      onChangeState((p) => ({
                        ...p,
                        texture: { ...p.texture, mode: m },
                      }))
                    }
                    className={`px-1.5 py-0.5 text-[10px] font-medium rounded capitalize cursor-pointer ${
                      state.texture.mode === m
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'bg-[#121418] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {m === 'spritesheet' ? 'Sheet' : m}
                  </button>
                ))}
              </div>
            </div>

            {state.texture.mode === 'single' && (
              <div className="grid grid-cols-4 gap-1.5">
                {BUILTIN_TEXTURES.map((tex) => {
                  const selected =
                    !state.texture.customDataUrl && state.texture.presetId === tex.id;
                  return (
                    <button
                      key={tex.id}
                      type="button"
                      onClick={() =>
                        onChangeState((p) => ({
                          ...p,
                          texture: {
                            ...p.texture,
                            mode: 'single',
                            presetId: tex.id,
                            textureName: `${tex.label} (Built-in)`,
                            customDataUrl: null,
                          },
                        }))
                      }
                      title={tex.label}
                      className={`p-1.5 rounded border flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                        selected
                          ? 'bg-sky-500/15 border-sky-400'
                          : 'bg-[#121418] border-white/10 hover:border-white/25'
                      }`}
                    >
                      <img
                        src={getTexturePreviewDataUrl(tex.id)}
                        alt={tex.label}
                        className="w-7 h-7 object-contain pixelated"
                      />
                      <span className="text-[9px] text-slate-300 truncate w-full text-center">
                        {tex.id === 'smoke_puff'
                          ? 'Smoke'
                          : tex.id === 'star'
                            ? 'Star'
                            : tex.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {state.texture.mode === 'flipbook' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-1.5">
                  {BUILTIN_FLIPBOOK_TEXTURES.map((tex) => {
                    const selected =
                      !state.texture.flipbook.dataUrl &&
                      state.texture.flipbook.presetId === tex.id;
                    const shortLabel = tex.label
                      .replace('Glowing Light ', 'Glow ')
                      .replace(' 4x4', '');
                    return (
                      <button
                        key={tex.id}
                        type="button"
                        onClick={() =>
                          onChangeState((p) => ({
                            ...p,
                            texture: {
                              ...p.texture,
                              mode: 'flipbook',
                              flipbook: {
                                ...p.texture.flipbook,
                                presetId: tex.id,
                                name: `${tex.label} (Built-in)`,
                                dataUrl: null,
                                columns: tex.columns,
                                rows: tex.rows,
                                fps: tex.defaultFps,
                              },
                            },
                          }))
                        }
                        title={`${tex.label} (${tex.frames} frames)`}
                        className={`relative p-1.5 rounded border flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                          selected
                            ? 'bg-sky-500/15 border-sky-400'
                            : 'bg-[#121418] border-white/10 hover:border-white/25'
                        }`}
                      >
                        <span className="absolute top-1 right-1 text-[8px] font-mono text-sky-300/80">
                          {tex.frames}f
                        </span>
                        <div className="w-7 h-7 overflow-hidden shrink-0">
                          <img
                            src={getFlipbookPreviewUrl(tex.id, tex.columns, tex.rows)}
                            alt={tex.label}
                            className="max-w-none pixelated block"
                            style={{
                              width: `${tex.columns * 100}%`,
                              height: `${tex.rows * 100}%`,
                            }}
                          />
                        </div>
                        <span className="text-[9px] text-slate-300 truncate w-full text-center">
                          {shortLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="bg-[#121418] border border-white/10 rounded p-2.5 space-y-2">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="flipbook-cols" className="text-[11px] text-slate-300">
                        Cols
                      </label>
                      <NumericInputWithSteppers
                        id="flipbook-cols"
                        ariaLabel="Flipbook columns"
                        value={state.texture.flipbook.columns}
                        min={1}
                        max={16}
                        step={1}
                        integer
                        onChange={(v) =>
                          onChangeState((p) => ({
                            ...p,
                            texture: {
                              ...p.texture,
                              flipbook: {
                                ...p.texture.flipbook,
                                columns: Math.round(clamp(v, 1, 16)),
                              },
                            },
                          }))
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="flipbook-rows" className="text-[11px] text-slate-300">
                        Rows
                      </label>
                      <NumericInputWithSteppers
                        id="flipbook-rows"
                        ariaLabel="Flipbook rows"
                        value={state.texture.flipbook.rows}
                        min={1}
                        max={16}
                        step={1}
                        integer
                        onChange={(v) =>
                          onChangeState((p) => ({
                            ...p,
                            texture: {
                              ...p.texture,
                              flipbook: {
                                ...p.texture.flipbook,
                                rows: Math.round(clamp(v, 1, 16)),
                              },
                            },
                          }))
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="flipbook-fps" className="text-[11px] text-slate-300">
                        FPS
                      </label>
                      <NumericInputWithSteppers
                        id="flipbook-fps"
                        ariaLabel="Flipbook FPS"
                        value={state.texture.flipbook.fps}
                        min={1}
                        max={60}
                        step={1}
                        integer
                        onChange={(v) =>
                          onChangeState((p) => ({
                            ...p,
                            texture: {
                              ...p.texture,
                              flipbook: {
                                ...p.texture.flipbook,
                                fps: Math.round(clamp(v, 1, 60)),
                              },
                            },
                          }))
                        }
                      />
                    </div>
                  </div>
                  <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
                    <span>Stretch to Particle Lifetime</span>
                    <input
                      type="checkbox"
                      checked={state.texture.flipbook.stretchToLifetime}
                      onChange={(e) =>
                        onChangeState((p) => ({
                          ...p,
                          texture: {
                            ...p.texture,
                            flipbook: {
                              ...p.texture.flipbook,
                              stretchToLifetime: e.target.checked,
                            },
                          },
                        }))
                      }
                      className="accent-sky-500"
                    />
                  </label>
                </div>
              </div>
            )}

            {state.texture.mode === 'spritesheet' && (
              <div className="bg-[#121418] border border-white/10 rounded p-2.5 space-y-2">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="spritesheet-cols" className="text-[11px] text-slate-300">
                      Cols
                    </label>
                    <NumericInputWithSteppers
                      id="spritesheet-cols"
                      ariaLabel="Spritesheet columns"
                      value={state.texture.spritesheet.columns}
                      min={1}
                      max={16}
                      step={1}
                      integer
                      onChange={(v) =>
                        onChangeState((p) => ({
                          ...p,
                          texture: {
                            ...p.texture,
                            spritesheet: {
                              ...p.texture.spritesheet,
                              columns: Math.round(clamp(v, 1, 16)),
                            },
                          },
                        }))
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="spritesheet-rows" className="text-[11px] text-slate-300">
                      Rows
                    </label>
                    <NumericInputWithSteppers
                      id="spritesheet-rows"
                      ariaLabel="Spritesheet rows"
                      value={state.texture.spritesheet.rows}
                      min={1}
                      max={16}
                      step={1}
                      integer
                      onChange={(v) =>
                        onChangeState((p) => ({
                          ...p,
                          texture: {
                            ...p.texture,
                            spritesheet: {
                              ...p.texture.spritesheet,
                              rows: Math.round(clamp(v, 1, 16)),
                            },
                          },
                        }))
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="spritesheet-frame" className="text-[11px] text-slate-300">
                      Frame
                    </label>
                    <NumericInputWithSteppers
                      id="spritesheet-frame"
                      ariaLabel="Spritesheet frame index"
                      value={state.texture.spritesheet.frameIndex}
                      min={0}
                      max={Math.max(
                        0,
                        state.texture.spritesheet.columns * state.texture.spritesheet.rows - 1
                      )}
                      step={1}
                      integer
                      onChange={(v) =>
                        onChangeState((p) => ({
                          ...p,
                          texture: {
                            ...p.texture,
                            spritesheet: {
                              ...p.texture.spritesheet,
                              frameIndex: Math.max(0, Math.round(v)),
                            },
                          },
                        }))
                      }
                    />
                  </div>
                </div>
                <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
                  <span>Animate Sheet Frames</span>
                  <input
                    type="checkbox"
                    checked={state.texture.spritesheet.animateFrames}
                    onChange={(e) =>
                      onChangeState((p) => ({
                        ...p,
                        texture: {
                          ...p.texture,
                          spritesheet: {
                            ...p.texture.spritesheet,
                            animateFrames: e.target.checked,
                          },
                        },
                      }))
                    }
                    className="accent-sky-500"
                  />
                </label>
              </div>
            )}
          </div>
        </section>

        <hr className="border-white/10" />

        {/* Sound & Collision Sound Tools */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-100">Sound & Collision SFX</h3>
            <button
              type="button"
              onClick={() =>
                onChangeState((p) => ({
                  ...p,
                  sound: { ...p.sound, muted: !p.sound.muted },
                }))
              }
              className="flex items-center gap-1 px-2 py-0.5 text-[11px] bg-[#121418] border border-white/10 rounded text-slate-300 hover:text-white cursor-pointer"
            >
              {state.sound.muted ? (
                <>
                  <VolumeX className="w-3 h-3 text-slate-400" aria-hidden="true" />
                  <span>Muted</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3 h-3 text-sky-400" aria-hidden="true" />
                  <span>Audio On</span>
                </>
              )}
            </button>
          </div>

          {/* Import Sound */}
          <div className="bg-[#121418] border border-white/10 rounded-md p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={state.sound.spawnSound.enabled}
                  onChange={(e) =>
                    onChangeState((p) => ({
                      ...p,
                      sound: {
                        ...p.sound,
                        muted: e.target.checked ? false : p.sound.muted,
                        spawnSound: { ...p.sound.spawnSound, enabled: e.target.checked },
                      },
                    }))
                  }
                  className="accent-sky-500"
                />
                <span>Spawn Sound</span>
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Test spawn sound"
                  onClick={() =>
                    state.sound.spawnSound.dataUrl
                      ? soundSynth.playDataUrl(state.sound.spawnSound.dataUrl)
                      : soundSynth.playBuiltin(state.sound.spawnSound.presetId, 0)
                  }
                  className="p-1 bg-[#1b2029] hover:bg-white/10 rounded text-sky-400 cursor-pointer"
                >
                  <Play className="w-3 h-3" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => spawnSoundInputRef.current?.click()}
                  className="px-2 py-1 text-[11px] font-medium bg-[#1b2029] hover:bg-[#252c38] border border-white/10 rounded text-slate-200 cursor-pointer"
                >
                  Import Sound
                </button>
              </div>
            </div>
            <select
              aria-label="Spawn sound preset"
              value={state.sound.spawnSound.presetId}
              onChange={(e) => {
                const id = e.target.value;
                const found = BUILTIN_SOUNDS.find((s) => s.id === id);
                onChangeState((p) => ({
                  ...p,
                  sound: {
                    ...p.sound,
                    spawnSound: {
                      ...p.sound.spawnSound,
                      presetId: id,
                      name: found?.label ?? id,
                      dataUrl: null,
                    },
                  },
                }));
              }}
              className="w-full px-2 py-1 text-[11px] bg-[#181c23] border border-white/10 rounded text-slate-300"
            >
              {BUILTIN_SOUNDS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          {/* Import Collision Sound */}
          <div className="bg-[#121418] border border-white/10 rounded-md p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={state.sound.collisionSound.enabled}
                  onChange={(e) =>
                    onChangeState((p) => ({
                      ...p,
                      sound: {
                        ...p.sound,
                        muted: e.target.checked ? false : p.sound.muted,
                        collisionSound: {
                          ...p.sound.collisionSound,
                          enabled: e.target.checked,
                        },
                      },
                    }))
                  }
                  className="accent-sky-500"
                />
                <span>Collision Sound</span>
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Test collision sound"
                  onClick={() =>
                    state.sound.collisionSound.dataUrl
                      ? soundSynth.playDataUrl(state.sound.collisionSound.dataUrl)
                      : soundSynth.playBuiltin(state.sound.collisionSound.presetId, 0)
                  }
                  className="p-1 bg-[#1b2029] hover:bg-white/10 rounded text-amber-400 cursor-pointer"
                >
                  <Play className="w-3 h-3" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => collisionSoundInputRef.current?.click()}
                  className="px-2 py-1 text-[11px] font-medium bg-[#1b2029] hover:bg-[#252c38] border border-white/10 rounded text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Import Collision Sound
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={state.sound.collisionSound.triggerOnBlock}
                  onChange={(e) =>
                    onChangeState((p) => ({
                      ...p,
                      sound: {
                        ...p.sound,
                        collisionSound: {
                          ...p.sound.collisionSound,
                          triggerOnBlock: e.target.checked,
                        },
                      },
                    }))
                  }
                  className="accent-sky-500"
                />
                <span>Block Collision</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={state.sound.collisionSound.triggerOnEntity}
                  onChange={(e) =>
                    onChangeState((p) => ({
                      ...p,
                      sound: {
                        ...p.sound,
                        collisionSound: {
                          ...p.sound.collisionSound,
                          triggerOnEntity: e.target.checked,
                        },
                      },
                    }))
                  }
                  className="accent-sky-500"
                />
                <span>Entity Based</span>
              </label>
            </div>
          </div>
        </section>

        <hr className="border-white/10" />

        {/* Render Preview above Minecraft Target Version */}
        <RenderPreviewSection
          accentColor="sky"
          isRecording={isRecordingPreview}
          progress={recordingProgress}
          includeJson={recordIncludeJson}
          cycleMode={recordCycleMode}
          jsonExtLabel=".particle.json"
          onToggleIncludeJson={onToggleRecordIncludeJson}
          onChangeCycleMode={onChangeRecordCycleMode}
          onStartRecording={onStartRenderPreview}
          onStopRecording={onStopRenderPreview}
        />

        <hr className="border-white/10" />

        {/* Minecraft Target & Library Mod Guidance */}
        <section className="space-y-2">
          <label htmlFor="mc-target" className="text-xs font-semibold text-slate-100 block">
            Minecraft Target Version
          </label>
          <select
            id="mc-target"
            value={state.minecraftTarget}
            onChange={(e) =>
              onChangeState((p) => ({
                ...p,
                minecraftTarget: e.target.value as MinecraftTarget,
              }))
            }
            className="w-full px-2.5 py-1.5 text-xs bg-[#121418] border border-white/15 rounded text-slate-100"
          >
            {Object.values(MINECRAFT_TARGETS).map((t) => (
              <option key={t.target} value={t.target}>
                {t.label}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-slate-400 leading-snug">
            <strong className={compat.requiresLibraryMod ? 'text-amber-300' : 'text-emerald-300'}>
              {compat.requiresLibraryMod ? 'Library Mod Needed: ' : 'No Mod Needed: '}
            </strong>
            {compat.summary}
          </p>
        </section>

        <hr className="border-white/10" />

        {/* Live Snowstorm JSON Preview */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-100">
              Particle JSON Preview
            </span>
            <button
              type="button"
              onClick={onOpenJsonModal}
              className="flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 cursor-pointer"
            >
              <FileCode2 className="w-3 h-3" aria-hidden="true" />
              <span>Full View</span>
            </button>
          </div>
          <pre className="p-2.5 bg-[#0e1014] border border-white/10 rounded text-[10px] font-mono text-slate-300 overflow-x-auto max-h-36 leading-relaxed">
            {jsonSnippet}...
          </pre>
        </section>
      </div>
    </aside>
  );
};
