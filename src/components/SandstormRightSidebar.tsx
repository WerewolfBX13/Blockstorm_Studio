import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  FileCode2,
  Flame,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  FIREBREATH_X_PRESETS,
  SANDSTORM_CORE_PRESETS,
  SandstormAnyPresetName,
  SandstormPresetCategory,
  SandstormProjectState,
} from '../types/sandstorm';
import {
  SANDSTORM_PRESET_DEFINITIONS,
  applySandstormPreset,
  countSandstormTreeNodes,
} from '../engine/sandstormPresets';
import { VFX_COLOR_PALETTES } from '../engine/vfxPresets';
import {
  generateSandstormModJson,
  generateSandstormSnowstormJson,
  parseSandstormModJson,
} from '../engine/sandstormExport';
import { RenderPreviewSection } from './RenderPreviewSection';
import { TextureSelectionTools } from './TextureSelectionTools';

interface SandstormRightSidebarProps {
  state: SandstormProjectState;
  onChangeState: (updater: (prev: SandstormProjectState) => SandstormProjectState) => void;
  onImportSandstorm: (loaded: SandstormProjectState) => void;
  onSaveJson: (format?: 'mod_json' | 'snowstorm') => void;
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

const CATEGORIES: SandstormPresetCategory[] = [
  'All',
  'Fluid',
  'Energy',
  'Atmospheric',
  'Impact',
];

export const SandstormRightSidebar: React.FC<SandstormRightSidebarProps> = React.memo(
  ({
    state,
    onChangeState,
    onImportSandstorm,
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
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [search, setSearch] = useState('');
    const [importError, setImportError] = useState<string | null>(null);

    const coreFiltered = useMemo(() => {
      const q = search.trim().toLowerCase();
      return SANDSTORM_PRESET_DEFINITIONS.filter((p) => {
        if (p.group !== 'core') return false;
        if (state.category !== 'All' && p.category !== state.category) return false;
        if (!q) return true;
        return p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
      });
    }, [search, state.category]);

    const firebreathFiltered = useMemo(() => {
      const q = search.trim().toLowerCase();
      return SANDSTORM_PRESET_DEFINITIONS.filter((p) => {
        if (p.group !== 'firebreath_x') return false;
        if (!q) return true;
        return p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
      });
    }, [search]);

    const jsonSnippet = useMemo(() => {
      const obj =
        state.exportFormat === 'snowstorm'
          ? generateSandstormSnowstormJson(state)
          : generateSandstormModJson(state);
      return JSON.stringify(obj, null, 2).slice(0, 620);
    }, [state]);

    const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      setImportError(null);
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const text = typeof reader.result === 'string' ? reader.result : '';
          const parsed = parseSandstormModJson(text);
          onImportSandstorm(parsed);
        } catch (err) {
          setImportError(err instanceof Error ? err.message : 'Failed to parse .sandstorm.json');
        }
      };
      reader.readAsText(file);
    };

    const selectPreset = (name: SandstormAnyPresetName) => {
      onChangeState((p) => applySandstormPreset(p, name));
    };

    return (
      <aside
        aria-label="Sandstorm Presets, Firebreath X, and Export"
        className="w-full flex-1 bg-[#171a20] flex flex-col min-h-0"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,.sandstorm.json,application/json"
          className="hidden"
          aria-hidden="true"
          onChange={handleUpload}
        />

        <div className="px-4 py-2.5 border-b border-white/10 bg-[#121418] flex items-center justify-between shrink-0">
          <h2 className="text-xs font-semibold text-slate-100">
            {state.particleMesh === 'sprite' ? 'Textures, Presets & Export' : 'Presets & Dual Export'}
          </h2>
          <span className="text-[11px] font-mono text-amber-300">
            {state.particleMesh === 'sprite' ? 'Sprite Mesh' : 'Liquid Goo'}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Show Texture & Selection Tools only when Particle Mesh is Sprite */}
          {state.particleMesh === 'sprite' && (
            <div className="space-y-3 pb-4 border-b border-white/10">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-100">
                  Texture & Selection Tools
                </h3>
                <span className="text-[10px] font-mono text-amber-300 uppercase">
                  {state.texture.mode}
                </span>
              </div>
              <TextureSelectionTools
                texture={state.texture}
                accentColor="amber"
                idPrefix="sandstorm"
                onChangeTexture={(updater) =>
                  onChangeState((p) => ({
                    ...p,
                    texture: updater(p.texture),
                  }))
                }
              />
            </div>
          )}

          {/* Featured Nuke Star Chain Card */}
          <section className="space-y-2">
            <button
              type="button"
              onClick={() => selectPreset('Nuke Star Chain')}
              data-testid="nuke-star-chain-btn"
              data-guide="Nuke Star Chain | Loads the 4-stage cascading trigger example combining Sphere, Sparkle Suckle, Ground Snap, Lightning, Column, and Shock Rings."
              className={`w-full p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                state.preset === 'Nuke Star Chain'
                  ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                  : 'bg-[#121418] border-amber-500/35 hover:border-amber-400 text-slate-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                  <span>Nuke Star Chain</span>
                </span>
                <span className="text-[10px] font-mono text-amber-300 tabular-nums">
                  {state.preset === 'Nuke Star Chain'
                    ? `${countSandstormTreeNodes(state.events)} nodes`
                    : '4-stage'}
                </span>
              </div>
              <p className="text-[10px] text-slate-300/80 mt-1 leading-snug">
                Sphere → Sparkle Suckle → Ground Snap → Lightning → Column → Rings
              </p>
            </button>
          </section>

          {/* Search & Category Filter */}
          <section className="space-y-2">
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search Sandstorm presets"
                data-guide="Search Presets | Filter core and Firebreath X presets by name or behavior."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search 33 presets..."
                className="w-full pl-8 pr-2.5 py-1.5 bg-[#121418] border border-white/15 rounded text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="flex flex-wrap gap-1">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  data-guide={`${cat} Filter | Shows only ${cat === 'All' ? 'all core' : cat.toLowerCase()} presets.`}
                  onClick={() => onChangeState((p) => ({ ...p, category: cat }))}
                  className={`px-2 py-1 rounded text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    state.category === cat
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-[#121418] text-slate-300 border border-white/10 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </section>

          {/* 21 Core Presets */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-100">Core Presets</h3>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                {coreFiltered.length}/{SANDSTORM_CORE_PRESETS.length}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {coreFiltered.map((p) => {
                const active = state.preset === p.name;
                return (
                  <button
                    key={p.name}
                    type="button"
                    title={p.description}
                    data-guide={`${p.name} | ${p.description}`}
                    onClick={() => selectPreset(p.name)}
                    className={`px-1.5 py-1.5 rounded border text-[11px] font-medium truncate transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-semibold'
                        : 'bg-[#121418] border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 12 Firebreath X Challenge Suite */}
          <section className="space-y-2 pt-3 border-t border-white/10">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-orange-200 flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-orange-400" aria-hidden="true" />
                <span>Firebreath X Challenge</span>
              </h3>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                {firebreathFiltered.length}/{FIREBREATH_X_PRESETS.length}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {firebreathFiltered.map((p) => {
                const active = state.preset === p.name;
                return (
                  <button
                    key={p.name}
                    type="button"
                    title={p.description}
                    data-guide={`${p.name} | ${p.description}`}
                    onClick={() => selectPreset(p.name)}
                    className={`px-2 py-1.5 rounded border text-[11px] font-medium text-left truncate transition-colors cursor-pointer ${
                      active
                        ? 'bg-orange-500/20 border-orange-400 text-orange-200 font-semibold'
                        : 'bg-[#121418] border-white/10 text-slate-300 hover:border-orange-400/40 hover:text-white'
                    }`}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Color Ramp & Quick Elemental Palettes */}
          <section className="space-y-2.5 pt-3 border-t border-white/10">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-100">
                {state.particleMesh === 'sprite' ? 'Sprite Color Ramp' : 'Color Ramp'}
              </h3>
              {state.particleMesh === 'sprite' && (
                <div
                  className="inline-flex rounded bg-[#121418] p-0.5 border border-white/10"
                  role="group"
                  aria-label="Rainbow Sprite Colors"
                >
                  <button
                    type="button"
                    aria-pressed={Boolean(state.fluid.rainbowSprites)}
                    data-guide="Rainbow Sprites | Cycles each spawned sprite across the full rainbow spectrum."
                    onClick={() =>
                      onChangeState((p) => ({
                        ...p,
                        fluid: { ...p.fluid, rainbowSprites: true },
                      }))
                    }
                    className={`px-1.5 py-0.5 text-[9.5px] font-semibold rounded cursor-pointer ${
                      state.fluid.rainbowSprites
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Rainbow
                  </button>
                  <button
                    type="button"
                    aria-pressed={!state.fluid.rainbowSprites}
                    data-guide="Ramp Mode | Tints sprites using your 3-stop Primary, Secondary, and Rim colors."
                    onClick={() =>
                      onChangeState((p) => ({
                        ...p,
                        fluid: { ...p.fluid, rainbowSprites: false },
                      }))
                    }
                    className={`px-1.5 py-0.5 text-[9.5px] font-semibold rounded cursor-pointer ${
                      !state.fluid.rainbowSprites
                        ? 'bg-slate-700 text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Ramp
                  </button>
                </div>
              )}
            </div>
            <div
              className="h-6 w-full rounded border border-white/15"
              data-guide="Color Ramp Preview | Visualizes the active color gradient applied across particles."
              style={{
                background:
                  state.particleMesh === 'sprite' && state.fluid.rainbowSprites
                    ? 'linear-gradient(90deg, #ef4444, #f59e0b, #eab308, #22c55e, #06b6d4, #3b82f6, #a855f7, #ec4899)'
                    : `linear-gradient(90deg, ${state.fluid.secondaryColor} 0%, ${state.fluid.primaryColor} 55%, ${state.fluid.accentColor} 100%)`,
              }}
            />
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { key: 'primaryColor', label: 'Primary', guide: 'Primary Color | Main mid-tone color for the liquid goo or sprite ramp.' },
                  { key: 'secondaryColor', label: 'Secondary', guide: 'Secondary Color | Darker shadow/tail color in the gradient ramp.' },
                  { key: 'accentColor', label: 'Rim / Core', guide: 'Rim / Core Color | Bright highlight and Fresnel rim tint.' },
                ] as const
              ).map(({ key, label, guide }) => (
                <label
                  key={key}
                  data-guide={guide}
                  className="flex flex-col items-center gap-1 p-1.5 rounded bg-[#121418] border border-white/10 cursor-pointer"
                >
                  <input
                    type="color"
                    aria-label={label}
                    value={state.fluid[key]}
                    onChange={(e) =>
                      onChangeState((p) => ({
                        ...p,
                        fluid: { ...p.fluid, [key]: e.target.value, rainbowSprites: false },
                      }))
                    }
                    className="w-7 h-5 bg-transparent border-0 cursor-pointer p-0"
                  />
                  <span className="text-[10px] text-slate-300">{label}</span>
                </label>
              ))}
            </div>
            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-slate-300 block">
                Quick Elemental Palettes
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {VFX_COLOR_PALETTES.map((pal) => (
                  <button
                    key={pal.id}
                    type="button"
                    data-guide={`${pal.label} Palette | Applies the ${pal.label} 3-stop elemental color ramp.`}
                    onClick={() =>
                      onChangeState((p) => ({
                        ...p,
                        fluid: {
                          ...p.fluid,
                          primaryColor: pal.primary,
                          secondaryColor: pal.secondary,
                          accentColor: pal.accent,
                          rainbowSprites: false,
                        },
                      }))
                    }
                    className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#121418] border border-white/10 hover:border-amber-400/50 text-[10px] text-slate-200 cursor-pointer"
                  >
                    <span
                      className="w-3 h-3 rounded-xs shrink-0 border border-white/15"
                      style={{
                        background: `linear-gradient(135deg, ${pal.secondary}, ${pal.primary}, ${pal.accent})`,
                      }}
                    />
                    <span className="truncate">{pal.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Dual Export Preview */}
          <section className="space-y-2.5 pt-3 border-t border-white/10">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-100">Dual JSON Export</h3>
              <button
                type="button"
                data-guide="Full View | Opens the full formatted JSON viewer modal to inspect or copy."
                onClick={onOpenJsonModal}
                className="text-[11px] font-medium text-amber-300 hover:text-amber-200 flex items-center gap-1 cursor-pointer"
              >
                <FileCode2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Full View</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 bg-[#121418] p-0.5 rounded border border-white/10">
              <button
                type="button"
                data-guide="Blockstorm Mod Format | Previews and exports the full .sandstorm.json schema."
                onClick={() => onChangeState((p) => ({ ...p, exportFormat: 'mod_json' }))}
                className={`py-1 text-[10px] font-semibold rounded transition-colors cursor-pointer ${
                  state.exportFormat === 'mod_json'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Blockstorm Mod
              </button>
              <button
                type="button"
                data-guide="Snowstorm Molang Format | Converts this emitter to Bedrock .particle.json syntax."
                onClick={() => onChangeState((p) => ({ ...p, exportFormat: 'snowstorm' }))}
                className={`py-1 text-[10px] font-semibold rounded transition-colors cursor-pointer ${
                  state.exportFormat === 'snowstorm'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Snowstorm Molang
              </button>
            </div>

            <pre className="p-2.5 bg-[#0d0f13] border border-white/10 rounded text-[10px] font-mono text-slate-300 overflow-x-auto max-h-36 leading-relaxed">
              {jsonSnippet}
            </pre>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-guide="Export .sandstorm.json | Saves the full Sandstorm project with custom mesh, fluid, collision, and trigger chain data."
                onClick={() => onSaveJson('mod_json')}
                className="flex items-center justify-center gap-1 py-2 px-2 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>.sandstorm.json</span>
              </button>
              <button
                type="button"
                data-guide="Export .particle.json | Converts this Sandstorm emitter into a Bedrock Snowstorm Molang particle file."
                onClick={() => onSaveJson('snowstorm')}
                className="flex items-center justify-center gap-1 py-2 px-2 rounded bg-[#121418] hover:bg-white/10 border border-amber-400/50 text-amber-200 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>.particle.json</span>
              </button>
            </div>

            <button
              type="button"
              data-guide="Import .sandstorm.json | Loads a previously saved Sandstorm JSON file back into the studio."
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded bg-[#121418] hover:bg-white/10 border border-white/10 text-slate-300 text-[11px] font-medium cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Import .sandstorm.json</span>
            </button>
            {importError && (
              <p className="text-[11px] text-rose-400 font-medium">{importError}</p>
            )}
          </section>

          <RenderPreviewSection
            accentColor="amber"
            isRecording={isRecordingPreview}
            progress={recordingProgress}
            includeJson={recordIncludeJson}
            cycleMode={recordCycleMode}
            jsonExtLabel={state.exportFormat === 'snowstorm' ? '.particle.json' : '.sandstorm.json'}
            onToggleIncludeJson={onToggleRecordIncludeJson}
            onChangeCycleMode={onChangeRecordCycleMode}
            onStartRecording={onStartRenderPreview}
            onStopRecording={onStopRenderPreview}
          />
        </div>
      </aside>
    );
  }
);
