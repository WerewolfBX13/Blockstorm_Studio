import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Plus, RotateCcw, Search, Trash2, Upload, X } from 'lucide-react';
import { FLOW_PRESETS, ParticleProjectState } from '../types/particle';
import {
  VFX_PRESETS,
  VfxAimMode,
  VfxBlendMode,
  VfxCategory,
  VfxCollideTarget,
  VfxDebrisStyle,
  VfxExtraSpawnTarget,
  VfxFadeStyle,
  VfxHitBehavior,
  VfxLeftTab,
  VfxProjectState,
  VfxPuffStyle,
} from '../types/vfx';
import {
  VFX_PRESET_DEFINITIONS,
  applyVfxPreset,
  clampVfxShape,
  computeMaxPuffPlayCount,
  resetPuffLifetimeAuto,
} from '../engine/vfxPresets';
import { parseSnowstormJson } from '../engine/snowstormImport';
import { parseVfxJson } from '../engine/vfxImport';
import { parseSandstormModJson } from '../engine/sandstormExport';
import { SANDSTORM_CORE_PRESETS, SandstormProjectState } from '../types/sandstorm';
import { detectImportEditorMode } from '../utils/jsonImportDetect';
import { BUILTIN_SOUNDS } from '../utils/soundSynth';
import { clamp } from '../engine/stateRules';
import { ORBIT_STYLE_OPTIONS } from '../engine/orbitMath';
import { NumericInputWithSteppers } from './NumericInputWithSteppers';

interface VfxLeftSidebarProps {
  state: VfxProjectState;
  particleLibrary: Record<string, ParticleProjectState>;
  vfxLibrary: Record<string, VfxProjectState>;
  sandstormLibrary?: Record<string, SandstormProjectState>;
  onChangeState: (updater: (prev: VfxProjectState) => VfxProjectState) => void;
  onRegisterLibraryParticle?: (cfg: ParticleProjectState) => void;
  onRegisterLibraryVfx?: (cfg: VfxProjectState) => void;
  onRegisterLibrarySandstorm?: (cfg: SandstormProjectState) => void;
  recentEvents: string[];
  unlockParameters?: boolean;
}

const TABS: { id: VfxLeftTab; label: string; guide: string }[] = [
  { id: 'presets', label: 'Effects', guide: `Effects Tab | Choose from ${VFX_PRESETS.length} pixelated shader VFX presets and tune scale, length, duration, 3D debris style, and puff style.` },
  { id: 'shader', label: 'Shader', guide: 'Shader Tab | Control UV pixel snapping, cel-shaded color bands, surface blending, double-sided faces, and Fresnel glow.' },
  { id: 'directional', label: 'Aim', guide: 'Aim Tab | Steer directional beams, breath cones, and bending trails using aiming modes, yaw/pitch/roll, and origin offsets.' },
  { id: 'collision', label: 'Physics', guide: 'Physics Tab | Configure hitbox contact rules (Stop, Hollow Behind, Skip, Bounce), ground snapping, and debris physics.' },
  { id: 'events', label: 'Events', guide: 'Events Tab | Attach SFX, .particle.json bursts, or chained Blockstorm .vfx.json effects on Start, Impact, Peak, or Expire.' },
];

const CATEGORIES: VfxCategory[] = [
  'All',
  'Shields',
  'Spheres',
  'Beams',
  'Elemental',
  'Trails',
  'Arcane',
];

const CATEGORY_DOTS: Record<Exclude<VfxCategory, 'All'>, string> = {
  Shields: 'bg-sky-400',
  Spheres: 'bg-orange-400',
  Beams: 'bg-rose-400',
  Elemental: 'bg-emerald-400',
  Trails: 'bg-amber-400',
  Arcane: 'bg-purple-400',
};

const BLEND_MODES: { id: VfxBlendMode; label: string; sub: string }[] = [
  { id: 'add', label: 'Additive Glow', sub: 'Lasers / Energy' },
  { id: 'alpha_cutout', label: 'Alpha Cutout', sub: 'Rock / Pixel Fire' },
  { id: 'translucent', label: 'Translucent', sub: 'Water / Gas' },
];

const AIM_MODES: { id: VfxAimMode; label: string; sub: string }[] = [
  { id: 'forward', label: 'Vector Aim', sub: 'Yaw / Pitch' },
  { id: 'entity_facing', label: 'Lock Mob', sub: 'Tracks Target' },
  { id: 'orbit', label: 'Orbit Origin', sub: 'Revolves' },
  { id: 'ground_projected', label: 'Ground Snap', sub: 'Surface Hug' },
];

const COLLIDE_TARGETS: { id: VfxCollideTarget; label: string }[] = [
  { id: 'both', label: 'Blocks & Mobs' },
  { id: 'blocks', label: 'Blocks Only' },
  { id: 'entities', label: 'Entities Only' },
  { id: 'none', label: 'Ghost / Pass' },
];

const HIT_BEHAVIORS: { id: VfxHitBehavior; label: string; sub: string }[] = [
  { id: 'stop', label: 'Stop on Hit', sub: 'Truncate Beam' },
  { id: 'hollow', label: 'Hollow Behind', sub: 'Rock Shadow' },
  { id: 'skip', label: 'Skip Through', sub: 'Cut Inside Box' },
  { id: 'bounce', label: 'Bounce Back', sub: 'Reflect Ray' },
  { id: 'pass', label: 'Pass Through', sub: 'No Clip' },
];

const DEBRIS_STYLES: { id: VfxDebrisStyle; label: string }[] = [
  { id: 'pixel_cubes', label: 'Pixel Cubes' },
  { id: 'shard_crystals', label: 'Shard Crystals' },
  { id: 'ember_motes', label: 'Ember Motes' },
  { id: 'stone_chunks', label: 'Stone Chunks' },
];

const PUFF_STYLES: { id: VfxPuffStyle; label: string }[] = [
  { id: 'cel_billow', label: 'Cel Billows' },
  { id: 'voxel_blocks', label: 'Voxel Cubes' },
  { id: 'wispy_rings', label: 'Ghost Wisps' },
  { id: 'soft_clouds', label: 'Soft Clouds' },
];

const FADE_STYLES: { id: VfxFadeStyle; label: string }[] = [
  { id: 'default', label: 'Default' },
  { id: 'tail_root', label: 'Tail -> Root' },
  { id: 'root_tail', label: 'Root -> Tail' },
  { id: 'inside_out', label: 'Inside Out' },
  { id: 'none', label: 'None' },
];

interface SliderRowProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  hint?: string;
  guide?: string;
  unlockMax?: boolean;
  onChange: (val: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = React.memo(({
  id,
  label,
  value,
  min,
  max,
  step,
  unit = '',
  hint,
  guide,
  unlockMax = false,
  onChange,
}) => {
  const numMin = unlockMax && min < 0 ? -999 : min;
  const numMax = unlockMax ? Math.max(max, 999) : max;
  const sliderVal = Math.min(max, Math.max(min, value));
  return (
    <div className="space-y-1" data-guide={guide}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-medium text-slate-200">
          {label}
        </label>
        <NumericInputWithSteppers
          id={`${id}-num`}
          ariaLabel={`${label} value`}
          value={value}
          min={numMin}
          max={numMax}
          step={step}
          unit={unit}
          accent="violet"
          highlightUnlocked={Boolean(unlockMax && (value > max || value < min))}
          integer={Number.isInteger(step) && step >= 1}
          onChange={onChange}
        />
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={sliderVal}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full h-2 bg-transparent rounded-none cursor-pointer accent-violet-400"
      />
      {hint && <p className="text-[11px] text-slate-400 leading-tight">{hint}</p>}
    </div>
  );
});

interface YesNoSwitchProps {
  id: string;
  label: string;
  description: string;
  value: boolean;
  guide?: string;
  onChange: (next: boolean) => void;
}

const YesNoSwitch: React.FC<YesNoSwitchProps> = ({
  id,
  label,
  description,
  value,
  guide,
  onChange,
}) => (
  <div className="py-2.5 border-b border-white/5 last:border-b-0" data-guide={guide}>
    <div className="flex items-center justify-between gap-3">
      <div>
        <label htmlFor={id} className="text-xs font-semibold text-slate-100 block">
          {label}
        </label>
        <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{description}</p>
      </div>
      <div
        className="inline-flex rounded-md bg-[#121418] p-0.5 border border-white/10 shrink-0"
        role="group"
        aria-label={label}
      >
        <button
          id={id}
          type="button"
          aria-pressed={value}
          onClick={() => onChange(true)}
          className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
            value
              ? 'bg-violet-500 text-slate-950'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Yes
        </button>
        <button
          type="button"
          aria-pressed={!value}
          onClick={() => onChange(false)}
          className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
            !value
              ? 'bg-slate-700 text-slate-100'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          No
        </button>
      </div>
    </div>
  </div>
);

type VfxPresetItem = (typeof VFX_PRESETS)[number];

interface VfxPresetGridProps {
  filtered: VfxPresetItem[];
  selectedPreset: string;
  search: string;
  onSelectPreset: (preset: VfxPresetItem) => void;
}

const VfxPresetGrid: React.FC<VfxPresetGridProps> = React.memo(
  ({ filtered, selectedPreset, search, onSelectPreset }) => (
    <div className="grid grid-cols-2 gap-1.5 max-h-60 overflow-y-auto p-1 bg-[#121418] rounded-md border border-white/10">
      {filtered.map((preset) => {
        const selected = selectedPreset === preset;
        const def = VFX_PRESET_DEFINITIONS[preset];
        const cat =
          def?.category && CATEGORY_DOTS[def.category as Exclude<VfxCategory, 'All'>]
            ? def.category
            : 'Arcane';
        const dotClass =
          CATEGORY_DOTS[cat as Exclude<VfxCategory, 'All'>] || 'bg-violet-400';
        return (
          <button
            key={preset}
            type="button"
            onClick={() => onSelectPreset(preset)}
            title={`${preset} (${cat}) - ${def?.description || ''}`}
            className={`flex items-center gap-1.5 px-2 py-1.5 text-left rounded border transition-colors cursor-pointer ${
              selected
                ? 'bg-violet-500/20 border-violet-400 text-violet-200'
                : 'bg-[#181c23] border-white/5 text-slate-300 hover:border-white/25 hover:bg-[#1e232d]'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} />
            <span className="text-[11px] font-medium truncate flex-1">{preset}</span>
          </button>
        );
      })}
      {filtered.length === 0 && (
        <div className="col-span-2 py-4 text-center text-xs text-slate-400">
          No VFX presets match &quot;{search}&quot;
        </div>
      )}
    </div>
  )
);

export const VfxLeftSidebar: React.FC<VfxLeftSidebarProps> = React.memo(({
  state,
  particleLibrary,
  vfxLibrary,
  sandstormLibrary = {},
  onChangeState,
  onRegisterLibraryParticle,
  onRegisterLibraryVfx,
  onRegisterLibrarySandstorm,
  recentEvents,
  unlockParameters = false,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<VfxCategory>('All');
  const [eventImportError, setEventImportError] = useState<string | null>(null);
  const maxPuffPlayCount = computeMaxPuffPlayCount(state.shape.duration, state.shape.puffLifetime);

  const eventFileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingEventImport = useRef<{
    key: 'atStart' | 'atImpact' | 'atPeak' | 'atEnd';
    kind: 'audio' | 'particle' | 'vfx';
    extraIndex?: number;
  } | null>(null);

  const triggerEventImport = (
    key: 'atStart' | 'atImpact' | 'atPeak' | 'atEnd',
    kind: 'audio' | 'particle' | 'vfx',
    extraIndex?: number
  ) => {
    setEventImportError(null);
    pendingEventImport.current = { key, kind, extraIndex };
    if (eventFileInputRef.current) {
      eventFileInputRef.current.accept =
        kind === 'audio'
          ? 'audio/*,.wav,.ogg,.mp3'
          : '.json,.particle.json,.vfx.json,.sandstorm.json,application/json';
      eventFileInputRef.current.value = '';
      eventFileInputRef.current.click();
    }
  };

  const handleEventFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const target = pendingEventImport.current;
    if (!file || !target) return;
    setEventImportError(null);

    const reader = new FileReader();
    reader.onload = () => {
      const resultText = typeof reader.result === 'string' ? reader.result : undefined;
      if (!resultText) return;

      if (target.kind === 'audio') {
        const cleanName = file.name.replace(/\.(wav|ogg|mp3)$/i, '');
        onChangeState((p) => ({
          ...p,
          muted: false,
          events: {
            ...p.events,
            [target.key]: {
              ...p.events[target.key],
              playSfx: {
                enabled: true,
                presetId: 'custom_audio',
                name: cleanName,
                dataUrl: resultText,
              },
            },
          },
        }));
      } else {
        try {
          const rawObj = JSON.parse(resultText) as Record<string, unknown>;
          const detectedMode = detectImportEditorMode(resultText, file.name);

          if (detectedMode === 'sandstorm') {
            const parsedSs = parseSandstormModJson(resultText);
            onRegisterLibrarySandstorm?.(parsedSs);
            onChangeState((p) => {
              const ev = p.events[target.key];
              const extras = Array.isArray(ev.extraSpawns) ? [...ev.extraSpawns] : [];
              const idx = typeof target.extraIndex === 'number' ? target.extraIndex : extras.length;
              const prevId = extras[idx]?.id || `vfx-extra-ss-${Date.now()}`;
              extras[idx] = {
                id: prevId,
                kind: 'sandstorm',
                enabled: true,
                presetName: parsedSs.preset,
                sourceType: 'imported',
                importedIdentifier: parsedSs.identifier,
                hybridConfig: parsedSs,
              };
              return {
                ...p,
                events: {
                  ...p.events,
                  [target.key]: { ...ev, extraSpawns: extras },
                },
              };
            });
          } else if (detectedMode === 'blockstorm_vfx' || (target.kind === 'vfx' && detectedMode !== 'vanilla')) {
            const parsedVfx = parseVfxJson(rawObj, {
              fallbackFilename: file.name,
              library: vfxLibrary,
            });
            onRegisterLibraryVfx?.(parsedVfx);
            onChangeState((p) => {
              const ev = p.events[target.key];
              if (typeof target.extraIndex === 'number') {
                const extras = Array.isArray(ev.extraSpawns) ? [...ev.extraSpawns] : [];
                const prevId = extras[target.extraIndex]?.id || `vfx-extra-${Date.now()}`;
                extras[target.extraIndex] = {
                  id: prevId,
                  kind: 'vfx',
                  enabled: true,
                  presetName: parsedVfx.preset,
                  sourceType: 'imported',
                  importedIdentifier: parsedVfx.identifier,
                  importedConfig: parsedVfx,
                };
                return {
                  ...p,
                  events: {
                    ...p.events,
                    [target.key]: { ...ev, extraSpawns: extras },
                  },
                };
              }
              return {
                ...p,
                events: {
                  ...p.events,
                  [target.key]: {
                    ...ev,
                    spawnVfx: {
                      enabled: true,
                      presetName: parsedVfx.preset,
                      sourceType: 'imported',
                      importedIdentifier: parsedVfx.identifier,
                      importedConfig: parsedVfx,
                    },
                  },
                },
              };
            });
          } else {
            const parsed = parseSnowstormJson(resultText, {
              fallbackFilename: file.name,
              library: particleLibrary,
            });
            onRegisterLibraryParticle?.(parsed);
            onChangeState((p) => {
              const ev = p.events[target.key];
              if (typeof target.extraIndex === 'number') {
                const extras = Array.isArray(ev.extraSpawns) ? [...ev.extraSpawns] : [];
                const prevId = extras[target.extraIndex]?.id || `vfx-extra-${Date.now()}`;
                extras[target.extraIndex] = {
                  id: prevId,
                  kind: 'particle',
                  enabled: true,
                  presetName: parsed.flowPreset,
                  sourceType: 'imported',
                  importedIdentifier: parsed.identifier,
                  importedConfig: parsed,
                };
                return {
                  ...p,
                  events: {
                    ...p.events,
                    [target.key]: { ...ev, extraSpawns: extras },
                  },
                };
              }
              return {
                ...p,
                events: {
                  ...p.events,
                  [target.key]: {
                    ...ev,
                    spawnParticle: {
                      enabled: true,
                      presetName: parsed.flowPreset,
                      sourceType: 'imported',
                      importedIdentifier: parsed.identifier,
                      importedConfig: parsed,
                    },
                  },
                },
              };
            });
          }
        } catch (err) {
          setEventImportError(
            err instanceof Error ? err.message : 'Failed to parse imported event JSON.'
          );
        }
      }
    };

    if (target.kind === 'audio') {
      reader.readAsDataURL(file);
    } else {
      reader.readAsText(file);
    }
  };

  const addExtraSpawn = (key: 'atStart' | 'atImpact' | 'atPeak' | 'atEnd') => {
    onChangeState((p) => {
      const ev = p.events[key];
      const extras = Array.isArray(ev.extraSpawns) ? [...ev.extraSpawns] : [];
      extras.push({
        id: `vfx-extra-${Date.now()}-${extras.length}`,
        kind: 'vfx',
        enabled: true,
        presetName: 'Water Splash',
        sourceType: 'builtin',
      });
      return {
        ...p,
        events: {
          ...p.events,
          [key]: { ...ev, extraSpawns: extras },
        },
      };
    });
  };

  const updateExtraSpawn = (
    key: 'atStart' | 'atImpact' | 'atPeak' | 'atEnd',
    idx: number,
    patch: Partial<VfxExtraSpawnTarget>
  ) => {
    onChangeState((p) => {
      const ev = p.events[key];
      const extras = Array.isArray(ev.extraSpawns) ? [...ev.extraSpawns] : [];
      if (!extras[idx]) return p;
      extras[idx] = { ...extras[idx], ...patch };
      return {
        ...p,
        events: {
          ...p.events,
          [key]: { ...ev, extraSpawns: extras },
        },
      };
    });
  };

  const removeExtraSpawn = (key: 'atStart' | 'atImpact' | 'atPeak' | 'atEnd', idx: number) => {
    onChangeState((p) => {
      const ev = p.events[key];
      const extras = Array.isArray(ev.extraSpawns) ? [...ev.extraSpawns] : [];
      extras.splice(idx, 1);
      return {
        ...p,
        events: {
          ...p.events,
          [key]: { ...ev, extraSpawns: extras },
        },
      };
    });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return VFX_PRESETS.filter((name) => {
      const def = VFX_PRESET_DEFINITIONS[name];
      if (!def) return false;
      const catOk = category === 'All' || def.category === category;
      const qOk =
        !q ||
        name.toLowerCase().includes(q) ||
        (Boolean(def.description) && def.description.toLowerCase().includes(q));
      return catOk && qOk;
    });
  }, [search, category]);

  const activeDef =
    VFX_PRESET_DEFINITIONS[state.preset] ||
    VFX_PRESET_DEFINITIONS['Hexagon Shield'] ||
    Object.values(VFX_PRESET_DEFINITIONS)[0];
  const importedParticleIds = useMemo(() => Object.keys(particleLibrary), [particleLibrary]);
  const importedVfxIds = useMemo(() => Object.keys(vfxLibrary), [vfxLibrary]);
  const importedSandstormIds = useMemo(() => Object.keys(sandstormLibrary), [sandstormLibrary]);
  const handleSelectPreset = useCallback(
    (preset: VfxPresetItem) => onChangeState((p) => applyVfxPreset(p, preset)),
    [onChangeState]
  );

  return (
    <aside
      aria-label="Blockstorm VFX Controls"
      className="w-full flex-1 bg-[#171a20] flex flex-col min-h-0"
    >
      <input
        ref={eventFileInputRef}
        type="file"
        className="hidden"
        aria-hidden="true"
        onChange={handleEventFileSelected}
      />

      <div
        role="tablist"
        aria-label="VFX control categories"
        className="grid grid-cols-5 bg-[#121418] border-b border-white/10 p-1 gap-1 shrink-0"
      >
        {TABS.map((tab) => {
          const active = state.activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-guide={tab.guide}
              onClick={() => onChangeState((p) => ({ ...p, activeTab: tab.id }))}
              className={`py-1.5 text-[11px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#232832] text-violet-300'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {state.activeTab === 'presets' && (
          <>
            {/* NOTE: VFX Shader Presets window intentionally omits data-guide tooltips */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold text-slate-100">
                  VFX Shader Presets ({VFX_PRESETS.length})
                </h2>
                <span className="text-[11px] font-mono text-violet-300 truncate max-w-[140px]">
                  {state.preset}
                </span>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  aria-label="Search VFX presets"
                  placeholder={`Search ${VFX_PRESETS.length} VFX (e.g. shield, nuke, firebreath)...`}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-8 pr-7 py-1.5 text-xs bg-[#121418] border border-white/15 rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-400"
                />
                {search && (
                  <button
                    type="button"
                    aria-label="Clear VFX search"
                    onClick={() => setSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1 pb-1">
                {CATEGORIES.map((cat) => {
                  const active = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`px-2 py-0.5 text-[10px] font-medium rounded border transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                        active
                          ? 'bg-violet-500 text-slate-950 font-semibold border-violet-400'
                          : 'bg-[#121418] border-white/10 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>

              <VfxPresetGrid
                filtered={filtered}
                selectedPreset={state.preset}
                search={search}
                onSelectPreset={handleSelectPreset}
              />

              <div className="p-2.5 rounded-md bg-[#121418] border border-white/10 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-100">
                    {activeDef?.name || state.preset || 'VFX Preset'}
                  </span>
                  <span className="text-[11px] text-violet-300 font-mono">
                    {activeDef?.category || 'Arcane'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-snug">
                  {activeDef?.description || 'Custom blockstorm shader effect.'}
                </p>
              </div>
            </section>

            <hr className="border-white/10" />

            <section className="space-y-3">
              <h2 className="text-xs font-semibold text-slate-100">Shape & Animation Timing</h2>
              <SliderRow
                id="vfx-scale"
                label="Radius / Scale"
                value={state.shape.scale}
                min={0.2}
                max={6.0}
                step={0.05}
                unit="b"
                unlockMax={unlockParameters}
                guide="Radius / Scale | Overall radius or width of the VFX geometry measured in Minecraft blocks."
                onChange={(v) => onChangeState((p) => clampVfxShape(p, 'scale', v, unlockParameters))}
              />
              <SliderRow
                id="vfx-length"
                label={
                  state.archetype === 'geyser' ||
                  state.archetype === 'multi_geyser' ||
                  state.archetype === 'geyser_flames' ||
                  state.archetype === 'geyser_flames_directional'
                    ? 'Length'
                    : 'Length / Height'
                }
                value={state.shape.length}
                min={0.5}
                max={20.0}
                step={0.1}
                unit="b"
                unlockMax={unlockParameters}
                guide="Length / Height | Controls how far beams, breath cones, and projectile streams extend, or how tall geysers and tornados rise."
                onChange={(v) => onChangeState((p) => clampVfxShape(p, 'length', v, unlockParameters))}
              />
              {(state.archetype === 'geyser' ||
                state.archetype === 'multi_geyser' ||
                state.archetype === 'geyser_flames' ||
                state.archetype === 'geyser_flames_directional') && (
                <SliderRow
                  id="vfx-height"
                  label="Height"
                  value={state.shape.height ?? state.shape.length}
                  min={0.5}
                  max={20.0}
                  step={0.1}
                  unit="b"
                  unlockMax={unlockParameters}
                  guide="Height | Controls the vertical eruption height of Geyser, Geyser (Directional), Geyser Flames, and Geyser Flames (Directional) spouts in Minecraft blocks."
                  onChange={(v) => onChangeState((p) => clampVfxShape(p, 'height', v, unlockParameters))}
                />
              )}
              <SliderRow
                id="vfx-thickness"
                label="Beam / Border Width"
                value={state.shape.thickness}
                min={0.05}
                max={1.5}
                step={0.05}
                unlockMax={unlockParameters}
                guide="Beam / Border Width | Adjusts hex border line stroke weight or cylinder beam radius."
                onChange={(v) => onChangeState((p) => clampVfxShape(p, 'thickness', v, unlockParameters))}
              />
              <SliderRow
                id="vfx-duration"
                label="Effect Duration"
                value={state.shape.duration}
                min={0.3}
                max={10.0}
                step={0.1}
                unit="s"
                unlockMax={unlockParameters}
                guide="Effect Duration | Lifetime of one cycle in seconds. In Play Once mode the VFX smoothly fades out and stops when complete."
                onChange={(v) => onChangeState((p) => clampVfxShape(p, 'duration', v, unlockParameters))}
              />
              <SliderRow
                id="vfx-fade-in"
                label="Fade-In Time"
                value={state.shape.fadeInTime}
                min={0}
                max={5.0}
                step={0.05}
                unit="s"
                unlockMax={unlockParameters}
                guide="Fade-In Time | Seconds to ramp opacity in at the start of each cycle (automatically scaled if Fade-In + Fade-Out exceeds Duration)."
                onChange={(v) => onChangeState((p) => clampVfxShape(p, 'fadeInTime', v, unlockParameters))}
              />
              <SliderRow
                id="vfx-fade-out"
                label="Fade-Out Time"
                value={state.shape.fadeOutTime}
                min={0}
                max={5.0}
                step={0.05}
                unit="s"
                unlockMax={unlockParameters}
                guide="Fade-Out Time | Seconds to fade opacity out at the end of each cycle."
                onChange={(v) => onChangeState((p) => clampVfxShape(p, 'fadeOutTime', v, unlockParameters))}
              />
              <div
                className="space-y-1.5"
                data-guide="Fade Style | Choose Default (uniform), Tail -> Root, Root -> Tail, Inside Out (core to rim), or None (instant cut)."
              >
                <span className="text-[11px] font-medium text-slate-300 block">Fade Style</span>
                <div className="grid grid-cols-2 gap-1">
                  {FADE_STYLES.map((fs) => {
                    const active = state.shape.fadeStyle === fs.id;
                    return (
                      <button
                        key={fs.id}
                        type="button"
                        onClick={() =>
                          onChangeState((p) => ({
                            ...p,
                            shape: { ...p.shape, fadeStyle: fs.id },
                          }))
                        }
                        className={`px-2 py-1 text-[11px] rounded border transition-colors cursor-pointer whitespace-nowrap truncate ${
                          fs.id === 'none' ? 'col-span-2' : ''
                        } ${
                          active
                            ? 'bg-violet-500/20 border-violet-400 text-violet-200 font-semibold'
                            : 'bg-[#121418] border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {fs.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <SliderRow
                id="vfx-anim-speed"
                label="Shader Speed"
                value={state.shape.animSpeed}
                min={0.1}
                max={5.0}
                step={0.1}
                unit="x"
                unlockMax={unlockParameters}
                guide="Shader Speed | Time multiplier for UV scrolling, rotations, and orbital parts."
                onChange={(v) => onChangeState((p) => clampVfxShape(p, 'animSpeed', v, unlockParameters))}
              />
              <SliderRow
                id="vfx-swirl"
                label="Swirl / Twist"
                value={state.shape.swirl}
                min={-10}
                max={10}
                step={0.2}
                unlockMax={unlockParameters}
                guide="Swirl / Twist | Twists spiral ribbons, tornado columns, and orbiting debris velocity."
                onChange={(v) => onChangeState((p) => clampVfxShape(p, 'swirl', v, unlockParameters))}
              />
              <SliderRow
                id="vfx-turbulence"
                label="Turbulence / Wave"
                value={state.shape.turbulence}
                min={0}
                max={2.0}
                step={0.05}
                unlockMax={unlockParameters}
                guide="Turbulence / Wave | Controls vertex displacement flutter on organic spheres, breath cones, and plumes."
                onChange={(v) => onChangeState((p) => clampVfxShape(p, 'turbulence', v, unlockParameters))}
              />
              <SliderRow
                id="vfx-debris"
                label="3D Pixel Debris"
                value={state.shape.debrisCount}
                min={0}
                max={120}
                step={2}
                unlockMax={unlockParameters}
                guide="3D Pixel Debris | Spawns blocky 3D voxel shards and motes around the effect that react to debris gravity and bounce."
                onChange={(v) => onChangeState((p) => clampVfxShape(p, 'debrisCount', v, unlockParameters))}
              />

              <div
                className="space-y-1.5"
                data-guide="Debris Style | Switches 3D debris geometry between Pixel Cubes, Shard Crystals, Ember Motes, and Craggy Stone Chunks."
              >
                <span className="text-[11px] font-medium text-slate-300 block">Debris Style</span>
                <div className="grid grid-cols-2 gap-1">
                  {DEBRIS_STYLES.map((ds) => {
                    const active = state.shape.debrisStyle === ds.id;
                    return (
                      <button
                        key={ds.id}
                        type="button"
                        onClick={() =>
                          onChangeState((p) => ({
                            ...p,
                            shape: { ...p.shape, debrisStyle: ds.id },
                          }))
                        }
                        className={`px-2 py-1 text-[11px] rounded border transition-colors cursor-pointer whitespace-nowrap truncate ${
                          active
                            ? 'bg-violet-500/20 border-violet-400 text-violet-200 font-semibold'
                            : 'bg-[#121418] border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {ds.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <SliderRow
                id="vfx-puff-density"
                label="Stylized Puffs"
                value={state.shape.puffDensity}
                min={0}
                max={48}
                step={2}
                unlockMax={unlockParameters}
                guide="Stylized Puffs | Adds multi-layer billowing cel-shaded fire/smoke puff clusters, velocity spark streaks, and ground scorch decals."
                onChange={(v) => onChangeState((p) => clampVfxShape(p, 'puffDensity', v, unlockParameters))}
              />

              <div
                className="space-y-1"
                data-guide="Stylized Puffs Lifetime | Controls how long each spawned puff lasts in seconds. Automatically follows 25% of Effect Duration until adjusted manually."
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <label
                      htmlFor="vfx-puff-lifetime"
                      className="text-xs font-medium text-slate-200 truncate"
                    >
                      Stylized Puffs Lifetime
                    </label>
                    {state.shape.isPuffLifetimeCustom ? (
                      <button
                        type="button"
                        onClick={() => onChangeState((p) => resetPuffLifetimeAuto(p))}
                        title="Reset puff lifetime to auto-track 25% of Effect Duration"
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-medium rounded bg-violet-500/20 text-violet-200 border border-violet-400/40 hover:bg-violet-500/30 cursor-pointer shrink-0"
                      >
                        <RotateCcw className="w-2.5 h-2.5" />
                        Auto 25%
                      </button>
                    ) : (
                      <span className="text-[10px] font-mono text-emerald-300/90 shrink-0">
                        Auto 25%
                      </span>
                    )}
                  </div>
                  <NumericInputWithSteppers
                    id="vfx-puff-lifetime-num"
                    ariaLabel="Stylized Puffs Lifetime value"
                    value={state.shape.puffLifetime}
                    min={0.05}
                    max={unlockParameters ? 999 : 10.0}
                    step={0.05}
                    unit="s"
                    accent="violet"
                    highlightUnlocked={Boolean(unlockParameters && state.shape.puffLifetime > 10.0)}
                    onChange={(v) =>
                      onChangeState((p) =>
                        clampVfxShape(p, 'puffLifetime', v, unlockParameters)
                      )
                    }
                  />
                </div>
                <input
                  id="vfx-puff-lifetime"
                  type="range"
                  min={0.05}
                  max={10.0}
                  step={0.05}
                  value={Math.min(10.0, Math.max(0.05, state.shape.puffLifetime))}
                  onChange={(e) =>
                    onChangeState((p) =>
                      clampVfxShape(p, 'puffLifetime', parseFloat(e.target.value), unlockParameters)
                    )
                  }
                  className="w-full h-2 bg-transparent rounded-none cursor-pointer accent-violet-400"
                />
                <p className="text-[11px] text-slate-400 leading-tight">
                  {state.shape.isPuffLifetimeCustom
                    ? 'Custom lifetime override active. Click Auto 25% to re-link to Effect Duration.'
                    : 'Auto-linked to 25% of Effect Duration. Drag to set a custom lifetime.'}
                </p>
              </div>

              <SliderRow
                id="vfx-play-count"
                label="Puff Play Count"
                value={state.shape.playCount}
                min={1}
                max={maxPuffPlayCount}
                step={1}
                unit="x"
                hint={`Replays Stylized Puffs within one Effect Duration (max ${maxPuffPlayCount}x; auto rolls back if plays × lifetime exceeds duration).`}
                guide="Puff Play Count | How many consecutive times Stylized Puffs replay after their lifetime ends inside a single Effect Duration. Automatically rolls back when total puff time exceeds Effect Duration."
                onChange={(v) => onChangeState((p) => clampVfxShape(p, 'playCount', v, unlockParameters))}
              />

              <div
                className="space-y-1.5"
                data-guide="Puff Style | Switches Stylized Puffs geometry between Cel Billows, Voxel Cubes, Ghost Wisps, and Soft Clouds."
              >
                <span className="text-[11px] font-medium text-slate-300 block">Puff Style</span>
                <div className="grid grid-cols-2 gap-1">
                  {PUFF_STYLES.map((ps) => {
                    const active = state.shape.puffStyle === ps.id;
                    return (
                      <button
                        key={ps.id}
                        type="button"
                        onClick={() =>
                          onChangeState((p) => ({
                            ...p,
                            shape: { ...p.shape, puffStyle: ps.id },
                          }))
                        }
                        className={`px-2 py-1 text-[11px] rounded border transition-colors cursor-pointer whitespace-nowrap truncate ${
                          active
                            ? 'bg-violet-500/20 border-violet-400 text-violet-200 font-semibold'
                            : 'bg-[#121418] border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {ps.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <SliderRow
                id="vfx-billow-amount"
                label="3D Cloud Billow"
                value={state.shape.billowAmount}
                min={0}
                max={1.5}
                step={0.05}
                unlockMax={unlockParameters}
                guide="3D Cloud Billow | Displaces mesh vertices with 3D fractal noise so explosions, clouds, and breath plumes break out of smooth spheres."
                onChange={(v) => onChangeState((p) => clampVfxShape(p, 'billowAmount', v, unlockParameters))}
              />
            </section>
          </>
        )}

        {state.activeTab === 'shader' && (
          <section className="space-y-4">
            <div>
              <h2 className="text-xs font-semibold text-slate-100">
                Pixelated Minecraft Shader Style
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Snap shader UVs and quantize color ramps so effects look crisp and Minecraft-native without node graphs.
              </p>
            </div>

            <div
              className="space-y-2.5"
              data-guide="Pixel Filter | Adjusts Pixelate Density from 0 (smooth) to 4.0 (chunky retro Minecraft shader texels)."
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-200">Pixel Filter</span>
                <span className="text-[10.5px] font-mono text-violet-300 tabular-nums">
                  {state.shader.pixelMode === 'smooth'
                    ? 'Smooth'
                    : `${state.shader.pixelResolution}px`}
                </span>
              </div>
              <SliderRow
                id="vfx-pixelate-density"
                label="Pixelate Density"
                value={
                  state.shader.pixelMode === 'smooth'
                    ? 0
                    : Number(
                        Math.max(
                          0,
                          Math.min(4, ((64 - state.shader.pixelResolution) / 56) * 4)
                        ).toFixed(1)
                      )
                }
                min={0}
                max={4.0}
                step={0.1}
                unlockMax={unlockParameters}
                hint="0 = smooth shader; higher values = chunkier retro Minecraft texels"
                guide="Pixelate Density | Controls pixel filter strength (0 smooth up to 4.0 chunky texels)."
                onChange={(v) => {
                  const density = clamp(v, 0, unlockParameters ? 999 : 4);
                  const nextRes =
                    density <= 0.05
                      ? 64
                      : Math.round(clamp(64 - (density / 4) * 56, 4, 64));
                  onChangeState((p) => ({
                    ...p,
                    shader: {
                      ...p.shader,
                      pixelMode: density <= 0.05 ? 'smooth' : 'pixelated',
                      pixelResolution: nextRes,
                    },
                  }));
                }}
              />
            </div>
            <SliderRow
              id="vfx-color-steps"
              label="Color Band Steps"
              value={state.shader.colorSteps}
              min={2}
              max={16}
              step={1}
              unlockMax={unlockParameters}
              hint="Quantizes smooth gradients into crisp cel-shaded pixel bands"
              guide="Color Band Steps | Posterizes gradients into discrete color steps for stylized cel-shading."
              onChange={(v) =>
                onChangeState((p) => ({
                  ...p,
                  shader: {
                    ...p.shader,
                    colorSteps: Math.round(clamp(v, 2, unlockParameters ? 999 : 16)),
                  },
                }))
              }
            />

            <hr className="border-white/10" />

            {/* Surface Blending -> Compact Grid */}
            <div
              className="space-y-1.5"
              data-guide="Surface Blending | Additive adds luminous glow (lasers/energy); Alpha Cutout clips sharp solid edges (rock/flames); Translucent blends softly (water/gas)."
            >
              <span className="text-xs font-medium text-slate-200 block">Surface Blending</span>
              <div className="space-y-1">
                {BLEND_MODES.map((bm) => {
                  const active = state.shader.blendMode === bm.id;
                  return (
                    <button
                      key={bm.id}
                      type="button"
                      onClick={() =>
                        onChangeState((p) => ({
                          ...p,
                          shader: { ...p.shader, blendMode: bm.id },
                        }))
                      }
                      className={`w-full px-2.5 py-1.5 text-left text-xs rounded border flex items-center justify-between transition-colors cursor-pointer ${
                        active
                          ? 'bg-violet-500/20 border-violet-400 text-violet-200 font-semibold'
                          : 'bg-[#121418] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <span className="truncate">{bm.label}</span>
                      <span className="text-[10px] text-slate-400 ml-2 shrink-0">{bm.sub}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Render Double-Sided Faces moved right beneath Surface Blending (enabled as default) */}
            <div className="bg-[#121418] border border-white/10 rounded-md px-3 space-y-2 pb-2">
              <YesNoSwitch
                id="vfx-double-sided"
                label="Render Double-Sided Faces"
                description="Draws both front and back mesh faces (enabled by default)."
                value={state.shader.doubleSided}
                guide="Render Double-Sided Faces | Renders interior and exterior surfaces so domes, panels, and breath cones remain visible from inside and behind."
                onChange={(v) =>
                  onChangeState((p) => ({
                    ...p,
                    shader: { ...p.shader, doubleSided: v },
                  }))
                }
              />
              <YesNoSwitch
                id="vfx-no-glow"
                label="No Glow"
                description="Suppresses all emissive bloom and blowout glow."
                value={state.shader.noGlow}
                guide="No Glow | Disables bright emissive glow and bloom halo across meshes and puffs."
                onChange={(v) =>
                  onChangeState((p) => ({
                    ...p,
                    shader: { ...p.shader, noGlow: v },
                  }))
                }
              />
              <div className="pt-1">
                <SliderRow
                  id="vfx-glow-range"
                  label="Glow Range"
                  value={state.shader.glowRange}
                  min={0.1}
                  max={32}
                  step={0.1}
                  unit="b"
                  unlockMax={unlockParameters}
                  guide="Glow Range | Configures maximum light propagation distance (0.1 to 32 blocks, default 2 blocks)."
                  onChange={(v) =>
                    onChangeState((p) => ({
                      ...p,
                      shader: { ...p.shader, glowRange: clamp(v, 0.1, unlockParameters ? 999 : 32) },
                    }))
                  }
                />
              </div>
            </div>

            <SliderRow
              id="vfx-fresnel"
              label="Rim / Fresnel Glow"
              value={state.shader.fresnelPower}
              min={0}
              max={3.5}
              step={0.1}
              unlockMax={unlockParameters}
              guide="Rim / Fresnel Glow | Boosts bright edge highlights along grazing silhouettes of shields, spheres, and portals."
              onChange={(v) =>
                onChangeState((p) => ({
                  ...p,
                  shader: { ...p.shader, fresnelPower: clamp(v, 0, unlockParameters ? 999 : 3.5) },
                }))
              }
            />
            <SliderRow
              id="vfx-scroll"
              label="Pattern Flow Speed"
              value={state.shader.scrollSpeed}
              min={-5}
              max={5}
              step={0.1}
              unlockMax={unlockParameters}
              guide="Pattern Flow Speed | Controls noise scroll rate and direction across beams, flames, and shield energy."
              onChange={(v) =>
                onChangeState((p) => ({
                  ...p,
                  shader: {
                    ...p.shader,
                    scrollSpeed: clamp(v, unlockParameters ? -999 : -5, unlockParameters ? 999 : 5),
                  },
                }))
              }
            />
            <SliderRow
              id="vfx-cutout"
              label="Alpha Cutout Clip"
              value={state.shader.alphaCutout}
              min={0}
              max={0.8}
              step={0.02}
              unlockMax={unlockParameters}
              guide="Alpha Cutout Clip | Discards low-alpha fragments cleanly to carve sharp silhouettes without fuzzy edges."
              onChange={(v) =>
                onChangeState((p) => ({
                  ...p,
                  shader: { ...p.shader, alphaCutout: clamp(v, 0, unlockParameters ? 999 : 0.8) },
                }))
              }
            />
            <SliderRow
              id="vfx-dissolve-edge"
              label="Cel Dissolve Clip"
              value={state.shader.dissolveEdge}
              min={0}
              max={1.0}
              step={0.02}
              unlockMax={unlockParameters}
              guide="Cel Dissolve Clip | Erodes stylized fire and opaque smoke puffs with hard cel-shaded noise holes as they dissipate."
              onChange={(v) =>
                onChangeState((p) => ({
                  ...p,
                  shader: { ...p.shader, dissolveEdge: clamp(v, 0, unlockParameters ? 999 : 1.0) },
                }))
              }
            />
            <SliderRow
              id="vfx-distortion"
              label="Surface Distortion"
              value={state.shader.distortion}
              min={0}
              max={1.5}
              step={0.05}
              unlockMax={unlockParameters}
              guide="Surface Distortion | Warps shader UVs and vertex waves for heat-shimmer, lightning, and flame flicker."
              onChange={(v) =>
                onChangeState((p) => ({
                  ...p,
                  shader: { ...p.shader, distortion: clamp(v, 0, unlockParameters ? 999 : 1.5) },
                }))
              }
            />
            <SliderRow
              id="vfx-emissive"
              label="Emissive Glow Boost"
              value={state.shader.emissiveBoost}
              min={0.5}
              max={3.5}
              step={0.1}
              unlockMax={unlockParameters}
              guide="Emissive Glow Boost | Multiplies shader luminance for high-energy blooms and HDR glow in Minecraft shaders."
              onChange={(v) =>
                onChangeState((p) => ({
                  ...p,
                  shader: {
                    ...p.shader,
                    emissiveBoost: clamp(v, 0.5, unlockParameters ? 999 : 3.5),
                  },
                }))
              }
            />

            <div className="bg-[#121418] border border-white/10 rounded-md px-3 space-y-2 pb-2">
              <YesNoSwitch
                id="vfx-bloom-enabled"
                label="HDR Bloom Glow"
                description="Enables GPU UnrealBloom post-processing for luminous cores and sparks."
                value={state.shader.bloomEnabled}
                guide="HDR Bloom Glow | Applies real-time GPU HDR bloom around bright emissive fire cores, lightning bolts, lasers, and sparks."
                onChange={(v) =>
                  onChangeState((p) => ({
                    ...p,
                    shader: { ...p.shader, bloomEnabled: v },
                  }))
                }
              />
              {state.shader.bloomEnabled && (
                <div className="pt-1">
                  <SliderRow
                    id="vfx-bloom-strength"
                    label="Bloom Intensity"
                    value={state.shader.bloomStrength}
                    min={0.2}
                    max={2.5}
                    step={0.05}
                    unlockMax={unlockParameters}
                    guide="Bloom Intensity | Controls the strength of the HDR glow halo on bright emissive fragments."
                    onChange={(v) =>
                      onChangeState((p) => ({
                        ...p,
                        shader: {
                          ...p.shader,
                          bloomStrength: clamp(v, 0.2, unlockParameters ? 999 : 2.5),
                        },
                      }))
                    }
                  />
                </div>
              )}
            </div>
          </section>
        )}

        {state.activeTab === 'directional' && (
          <section className="space-y-4">
            <div>
              <h2 className="text-xs font-semibold text-slate-100">Directional & Aiming</h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Aim beams, shield panels, bending arcs, and orbit trails in 3D space.
              </p>
            </div>

            {/* Aiming Mode -> Compact Grid */}
            <div
              className="space-y-1.5"
              data-guide="Aiming Mode | Vector follows manual Yaw/Pitch; Lock Mob aims directly at the active mob entity; Orbit Origin revolves around center; Ground Snap projects onto floor/blocks."
            >
              <span className="text-xs font-medium text-slate-200 block">Aiming Mode</span>
              <div className="grid grid-cols-2 gap-1.5">
                {AIM_MODES.map((am) => {
                  const active = state.directional.aimMode === am.id;
                  return (
                    <button
                      key={am.id}
                      type="button"
                      onClick={() =>
                        onChangeState((p) => ({
                          ...p,
                          directional: { ...p.directional, aimMode: am.id },
                        }))
                      }
                      className={`px-2 py-1.5 text-left rounded border transition-colors cursor-pointer ${
                        active
                          ? 'bg-violet-500/20 border-violet-400 text-violet-200 font-semibold'
                          : 'bg-[#121418] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="text-[11px] leading-tight truncate">{am.label}</div>
                      <div className="text-[9px] text-slate-400 truncate">{am.sub}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <SliderRow
              id="vfx-yaw"
              label="Aim Yaw"
              value={state.directional.yaw}
              min={-180}
              max={180}
              step={1}
              unit="°"
              unlockMax={unlockParameters}
              guide="Aim Yaw | Horizontal compass rotation around the Y axis in degrees."
              onChange={(v) =>
                onChangeState((p) => ({
                  ...p,
                  directional: {
                    ...p.directional,
                    yaw: clamp(v, unlockParameters ? -999 : -180, unlockParameters ? 999 : 180),
                  },
                }))
              }
            />
            <SliderRow
              id="vfx-pitch"
              label="Aim Pitch"
              value={state.directional.pitch}
              min={-90}
              max={90}
              step={1}
              unit="°"
              unlockMax={unlockParameters}
              guide="Aim Pitch | Vertical elevation angle (-90° straight down to +90° straight up)."
              onChange={(v) =>
                onChangeState((p) => ({
                  ...p,
                  directional: {
                    ...p.directional,
                    pitch: clamp(v, unlockParameters ? -999 : -90, unlockParameters ? 999 : 90),
                  },
                }))
              }
            />
            <SliderRow
              id="vfx-roll"
              label="Roll Tilt"
              value={state.directional.roll}
              min={-180}
              max={180}
              step={1}
              unit="°"
              unlockMax={unlockParameters}
              guide="Roll Tilt | Tilts slashes, cosmic rings, and bending ribbons around their forward axis."
              onChange={(v) =>
                onChangeState((p) => ({
                  ...p,
                  directional: {
                    ...p.directional,
                    roll: clamp(v, unlockParameters ? -999 : -180, unlockParameters ? 999 : 180),
                  },
                }))
              }
            />

            {state.directional.aimMode === 'orbit' && (
              <div className="bg-[#121418] border border-white/10 rounded-md p-3 space-y-3">
                <div
                  className="space-y-1.5"
                  data-guide="Orbit Directions | Choose orbital path geometry: Circular (Horizontal), Circular (Vertical), X Orbit, Cross Orbit (+), Square Orbit, or Triangular Orbit (4-Face Prism)."
                >
                  <span className="text-xs font-medium text-slate-200 block">
                    Orbit Directions
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {ORBIT_STYLE_OPTIONS.map((opt) => {
                      const active = state.directional.orbitStyle === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-guide={opt.guide}
                          onClick={() =>
                            onChangeState((p) => ({
                              ...p,
                              directional: { ...p.directional, orbitStyle: opt.id },
                            }))
                          }
                          className={`px-2 py-1.5 text-left rounded border transition-colors cursor-pointer ${
                            active
                              ? 'bg-violet-500/20 border-violet-400 text-violet-200 font-semibold'
                              : 'bg-[#181c23] border-white/10 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <div className="text-[11px] leading-tight truncate">{opt.label}</div>
                          <div className="text-[9px] text-slate-400 truncate">{opt.sub}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <YesNoSwitch
                  id="vfx-orbit-wave"
                  label="Wave Orbit"
                  description="Adds subtle unsteady harmonic waving along the orbit path."
                  value={state.directional.orbitWave}
                  guide="Wave Orbit | Adds subtle multi-frequency waving oscillation while orbiting around the origin."
                  onChange={(v) =>
                    onChangeState((p) => ({
                      ...p,
                      directional: { ...p.directional, orbitWave: v },
                    }))
                  }
                />
                <SliderRow
                  id="vfx-orbit-radius"
                  label="Orbit Radius"
                  value={state.directional.orbitRadius}
                  min={0.3}
                  max={5.0}
                  step={0.1}
                  unit="b"
                  unlockMax={unlockParameters}
                  guide="Orbit Radius | Distance in blocks from the center point when Orbit Origin aiming is active."
                  onChange={(v) =>
                    onChangeState((p) => ({
                      ...p,
                      directional: {
                        ...p.directional,
                        orbitRadius: clamp(v, 0.3, unlockParameters ? 999 : 5.0),
                      },
                    }))
                  }
                />
                <SliderRow
                  id="vfx-orbit-speed"
                  label="Orbit Speed"
                  value={state.directional.orbitSpeed}
                  min={-10}
                  max={10}
                  step={0.2}
                  unlockMax={unlockParameters}
                  guide="Orbit Speed | Angular velocity (rad/s) around origin; negative values reverse orbit direction."
                  onChange={(v) =>
                    onChangeState((p) => ({
                      ...p,
                      directional: {
                        ...p.directional,
                        orbitSpeed: clamp(
                          v,
                          unlockParameters ? -999 : -10,
                          unlockParameters ? 999 : 10
                        ),
                      },
                    }))
                  }
                />
              </div>
            )}

            <hr className="border-white/10" />

            <div
              className="space-y-2"
              data-guide="Origin Offset (Blocks) | Shifts the VFX anchor point in world X, Y, Z blocks before aiming or raycasting."
            >
              <h3 className="text-xs font-semibold text-slate-100">Origin Offset (Blocks)</h3>
              <div className="space-y-1.5">
                {(['offsetX', 'offsetY', 'offsetZ'] as const).map((k) => {
                  const axisLabel = k.replace('offset', '');
                  return (
                    <div key={k} className="flex items-center justify-between gap-2">
                      <label htmlFor={`vfx-origin-${k}`} className="text-[11px] font-mono text-slate-300">
                        {axisLabel} (Blocks)
                      </label>
                      <NumericInputWithSteppers
                        id={`vfx-origin-${k}`}
                        ariaLabel={`Origin Offset ${axisLabel}`}
                        value={state.directional[k]}
                        min={-999}
                        max={999}
                        step={0.1}
                        accent="violet"
                        onChange={(v) =>
                          onChangeState((p) => ({
                            ...p,
                            directional: { ...p.directional, [k]: v },
                          }))
                        }
                      />
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() =>
                  onChangeState((p) => ({
                    ...p,
                    directional: {
                      ...p.directional,
                      yaw: 0,
                      pitch: 0,
                      roll: 0,
                      orbitStyle: 'circular_horizontal',
                      orbitWave: false,
                      offsetX: 0,
                      offsetY: 1.5,
                      offsetZ: 0,
                    },
                  }))
                }
                className="w-full py-1.5 text-xs font-medium bg-[#121418] hover:bg-white/5 border border-white/10 rounded text-slate-300 cursor-pointer"
              >
                Reset Aim & Origin
              </button>
            </div>
          </section>
        )}

        {state.activeTab === 'collision' && (
          <section className="space-y-4">
            <div>
              <h2 className="text-xs font-semibold text-slate-100">Collision & Debris Physics</h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Configure hitbox raycasts, obstacle hollow shadows, bouncing beams, terrain snap, and 3D debris.
              </p>
            </div>

            {/* Yes/No Switches matching Vanilla Physics Controls */}
            <div className="bg-[#121418] border border-white/10 rounded-md px-3">
              <YesNoSwitch
                id="vfx-stop-hit"
                label="Hitbox Interaction"
                description="Enable raycast collision against blocks and mob hitboxes."
                value={state.collision.stopOnCollision}
                guide="Hitbox Interaction | Turns world block and entity raycasting on or off for beams, firebreath cones, and conduct trails."
                onChange={(v) =>
                  onChangeState((p) => ({
                    ...p,
                    collision: { ...p.collision, stopOnCollision: v },
                  }))
                }
              />
              <YesNoSwitch
                id="vfx-snap-ground"
                label="Snap Effect to Ground"
                description="Locks Y elevation flush to terrain or obstacle block tops."
                value={state.collision.snapToGround}
                guide="Snap Effect to Ground | Automatically grounds the VFX onto the floor slab or top of any obstacle beneath it."
                onChange={(v) =>
                  onChangeState((p) => ({
                    ...p,
                    collision: { ...p.collision, snapToGround: v },
                  }))
                }
              />
              <YesNoSwitch
                id="vfx-shield-ripple"
                label="Shield Impact Ripple Wave"
                description="Pulses a bright energy shockwave across shield hexagons near mobs."
                value={state.collision.shieldImpactRipple}
                guide="Shield Impact Ripple Wave | Emits animated radial shockwaves on Hexagon Shield and Panel Shield when entities approach."
                onChange={(v) =>
                  onChangeState((p) => ({
                    ...p,
                    collision: { ...p.collision, shieldImpactRipple: v },
                  }))
                }
              />
              <YesNoSwitch
                id="vfx-impact-flare"
                label="Render Impact Star Flare"
                description="Draws a star flare sprite at hit point (Events still work when No)."
                value={state.collision.spawnImpactFlare}
                guide="Render Impact Star Flare | Shows or hides the built-in star flare sprite at impact points. Keep Off when using custom At Collision particle bursts."
                onChange={(v) =>
                  onChangeState((p) => ({
                    ...p,
                    collision: { ...p.collision, spawnImpactFlare: v },
                  }))
                }
              />
            </div>

            {/* Hitbox Contact Mode -> Compact Grid */}
            <div
              className="space-y-1.5"
              data-guide="Hitbox Contact Behavior | Stop truncates at hit; Hollow Behind carves a safe shadow cone behind rocks/blocks (great for Dragon Firebreath!); Skip Through cuts a gap inside the hitbox; Bounce Back reflects beams up to 2 times."
            >
              <span className="text-xs font-medium text-slate-200 block">Hitbox Contact Behavior</span>
              <div className="grid grid-cols-2 gap-1.5">
                {HIT_BEHAVIORS.map((hb) => {
                  const active = state.collision.hitBehavior === hb.id;
                  return (
                    <button
                      key={hb.id}
                      type="button"
                      onClick={() =>
                        onChangeState((p) => ({
                          ...p,
                          collision: {
                            ...p.collision,
                            hitBehavior: hb.id,
                            stopOnCollision: hb.id !== 'pass',
                          },
                        }))
                      }
                      className={`px-2 py-1.5 text-left rounded border transition-colors cursor-pointer ${
                        active
                          ? 'bg-violet-500/20 border-violet-400 text-violet-200 font-semibold'
                          : 'bg-[#121418] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="text-[11px] leading-tight truncate">{hb.label}</div>
                      <div className="text-[9px] text-slate-400 truncate">{hb.sub}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Collision Targets -> Compact Grid */}
            <div
              className="space-y-1.5"
              data-guide="Collision Targets | Choose whether raycasts hit both blocks & mobs, only blocks, only mob entities, or pass cleanly through everything."
            >
              <span className="text-xs font-medium text-slate-200 block">Collision Targets</span>
              <div className="grid grid-cols-2 gap-1.5">
                {COLLIDE_TARGETS.map((ct) => {
                  const active = state.collision.collideWith === ct.id;
                  return (
                    <button
                      key={ct.id}
                      type="button"
                      onClick={() =>
                        onChangeState((p) => ({
                          ...p,
                          collision: { ...p.collision, collideWith: ct.id },
                        }))
                      }
                      className={`px-2.5 py-1.5 text-center text-[11px] rounded border transition-colors cursor-pointer ${
                        active
                          ? 'bg-violet-500/20 border-violet-400 text-violet-200 font-semibold'
                          : 'bg-[#121418] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {ct.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <SliderRow
              id="vfx-debris-grav"
              label="Debris Gravity"
              value={state.collision.debrisGravity}
              min={-20}
              max={10}
              step={0.5}
              unlockMax={unlockParameters}
              guide="Debris Gravity | Vertical acceleration applied to 3D voxel shards (negative pulls downward, positive floats upward)."
              onChange={(v) =>
                onChangeState((p) => ({
                  ...p,
                  collision: {
                    ...p.collision,
                    debrisGravity: clamp(
                      v,
                      unlockParameters ? -999 : -20,
                      unlockParameters ? 999 : 10
                    ),
                  },
                }))
              }
            />
            <SliderRow
              id="vfx-debris-bounce"
              label="Debris Bounce"
              value={state.collision.debrisBounce}
              min={0}
              max={1}
              step={0.05}
              unlockMax={unlockParameters}
              guide="Debris Bounce | Fraction of downward speed kept when 3D voxel shards bounce off the floor."
              onChange={(v) =>
                onChangeState((p) => ({
                  ...p,
                  collision: {
                    ...p.collision,
                    debrisBounce: clamp(v, 0, unlockParameters ? 999 : 1),
                  },
                }))
              }
            />
            <SliderRow
              id="vfx-debris-drag"
              label="Debris Air Drag"
              value={state.collision.debrisDrag}
              min={0}
              max={5}
              step={0.1}
              unlockMax={unlockParameters}
              guide="Debris Air Drag | Air friction slowing 3D voxel shards after ejection."
              onChange={(v) =>
                onChangeState((p) => ({
                  ...p,
                  collision: {
                    ...p.collision,
                    debrisDrag: clamp(v, 0, unlockParameters ? 999 : 5),
                  },
                }))
              }
            />
          </section>
        )}

        {state.activeTab === 'events' && (
          <section className="space-y-4">
            <div>
              <h2 className="text-xs font-semibold text-slate-100">VFX Events & Chained Particles</h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Create custom chain of events.
              </p>
            </div>

            {eventImportError && (
              <p
                role="alert"
                className="text-[11px] text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded px-2.5 py-1.5"
              >
                {eventImportError}
              </p>
            )}

            {(
              [
                { key: 'atStart', title: 'At Start / Cast', accent: 'text-emerald-300', guide: 'At Start / Cast | Fires once when the VFX begins or resets a loop cycle.' },
                { key: 'atImpact', title: 'At Collision / Impact', accent: 'text-rose-300', guide: 'At Collision / Impact | Fires when raycast beams, firebreath, or shield radii hit a block or mob hitbox.' },
                { key: 'atPeak', title: 'At Peak / Burst', accent: 'text-amber-300', guide: 'At Peak / Burst | Fires at the configured lifetime percentage, ideal for blast shockwaves and camera shake.' },
                { key: 'atEnd', title: 'At End / Expire', accent: 'text-sky-300', guide: 'At End / Expire | Fires when the effect reaches its duration end before fading out or looping.' },
              ] as const
            ).map(({ key, title, accent, guide }) => {
              const evt = state.events[key];
              const isImportedParticle = evt.spawnParticle.sourceType === 'imported' || Boolean(evt.spawnParticle.importedIdentifier);
              const spawnVfx = evt.spawnVfx ?? {
                enabled: false,
                presetName: 'Water Splash' as const,
                sourceType: 'builtin' as const,
              };
              const isImportedVfx = spawnVfx.sourceType === 'imported' || Boolean(spawnVfx.importedIdentifier);
              const hasNestedVfxChain = Boolean(
                spawnVfx.importedConfig &&
                  (['atStart', 'atImpact', 'atPeak', 'atEnd'] as const).some(
                    (ck) => spawnVfx.importedConfig?.events?.[ck]?.spawnVfx?.enabled
                  )
              );

              return (
                <div
                  key={key}
                  data-guide={guide}
                  className="bg-[#121418] border border-white/10 rounded-md p-3 space-y-2.5"
                >
                  <h3 className={`text-xs font-semibold ${accent}`}>{title}</h3>

                  {/* Play SFX + Import */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={evt.playSfx.enabled}
                          onChange={(e) =>
                            onChangeState((p) => ({
                              ...p,
                              events: {
                                ...p.events,
                                [key]: {
                                  ...p.events[key],
                                  playSfx: { ...p.events[key].playSfx, enabled: e.target.checked },
                                },
                              },
                            }))
                          }
                          className="accent-violet-400"
                        />
                        <span>Play SFX</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => triggerEventImport(key, 'audio')}
                        className="flex items-center gap-1 px-2 py-0.5 text-[11px] bg-[#1b2029] hover:bg-[#252c38] border border-white/10 rounded text-violet-300 cursor-pointer"
                      >
                        <Upload className="w-3 h-3" aria-hidden="true" />
                        <span>Import</span>
                      </button>
                    </div>
                    {evt.playSfx.enabled && (
                      <div className="flex items-center justify-between pl-5 gap-2">
                        {evt.playSfx.dataUrl ? (
                          <>
                            <span className="text-[11px] font-mono text-emerald-300 truncate">
                              SFX: {evt.playSfx.name}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onChangeState((p) => ({
                                  ...p,
                                  events: {
                                    ...p.events,
                                    [key]: {
                                      ...p.events[key],
                                      playSfx: {
                                        ...p.events[key].playSfx,
                                        presetId: 'whoosh',
                                        name: 'Energy Whoosh',
                                        dataUrl: null,
                                      },
                                    },
                                  },
                                }))
                              }
                              className="px-1.5 py-0.5 text-[10px] bg-[#181c23] hover:bg-white/10 border border-white/10 rounded text-slate-300 shrink-0 cursor-pointer"
                            >
                              Use Built-in
                            </button>
                          </>
                        ) : (
                          <select
                            aria-label={`${title} SFX preset`}
                            value={evt.playSfx.presetId}
                            onChange={(e) => {
                              const found = BUILTIN_SOUNDS.find((s) => s.id === e.target.value);
                              onChangeState((p) => ({
                                ...p,
                                events: {
                                  ...p.events,
                                  [key]: {
                                    ...p.events[key],
                                    playSfx: {
                                      ...p.events[key].playSfx,
                                      enabled: true,
                                      presetId: e.target.value,
                                      name: found?.label || e.target.value,
                                      dataUrl: null,
                                    },
                                  },
                                },
                              }));
                            }}
                            className="w-full px-1.5 py-0.5 text-[11px] bg-[#181c23] border border-white/10 rounded text-slate-200"
                          >
                            {BUILTIN_SOUNDS.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.label}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Spawn Particle + Import */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={evt.spawnParticle.enabled}
                          onChange={(e) =>
                            onChangeState((p) => ({
                              ...p,
                              events: {
                                ...p.events,
                                [key]: {
                                  ...p.events[key],
                                  spawnParticle: {
                                    ...p.events[key].spawnParticle,
                                    enabled: e.target.checked,
                                  },
                                },
                              },
                            }))
                          }
                          className="accent-violet-400"
                        />
                        <span>Spawn Particle</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => triggerEventImport(key, 'particle')}
                        className="flex items-center gap-1 px-2 py-0.5 text-[11px] bg-[#1b2029] hover:bg-[#252c38] border border-white/10 rounded text-violet-300 cursor-pointer"
                      >
                        <Upload className="w-3 h-3" aria-hidden="true" />
                        <span>Import</span>
                      </button>
                    </div>

                    {evt.spawnParticle.enabled && (
                      <div className="flex items-center justify-between pl-5 gap-2">
                        {isImportedParticle ? (
                          <>
                            <span
                              className="text-[11px] font-mono text-emerald-300 truncate"
                              title={evt.spawnParticle.importedIdentifier || evt.spawnParticle.presetName}
                            >
                              JSON: {evt.spawnParticle.importedIdentifier || evt.spawnParticle.presetName}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onChangeState((p) => ({
                                  ...p,
                                  events: {
                                    ...p.events,
                                    [key]: {
                                      ...p.events[key],
                                      spawnParticle: {
                                        enabled: true,
                                        presetName: 'Sparkle Burst',
                                        sourceType: 'builtin',
                                      },
                                    },
                                  },
                                }))
                              }
                              className="px-1.5 py-0.5 text-[10px] bg-[#181c23] hover:bg-white/10 border border-white/10 rounded text-slate-300 shrink-0 cursor-pointer"
                            >
                              Use Preset
                            </button>
                          </>
                        ) : (
                          <select
                            aria-label={`${title} particle preset`}
                            value={evt.spawnParticle.importedIdentifier || evt.spawnParticle.presetName}
                            onChange={(e) => {
                              const val = e.target.value;
                              const libCfg = particleLibrary[val];
                              onChangeState((p) => ({
                                ...p,
                                events: {
                                  ...p.events,
                                  [key]: {
                                    ...p.events[key],
                                    spawnParticle: libCfg
                                      ? {
                                          enabled: true,
                                          presetName: libCfg.flowPreset,
                                          sourceType: 'imported',
                                          importedIdentifier: libCfg.identifier,
                                          importedConfig: libCfg,
                                        }
                                      : {
                                          enabled: true,
                                          presetName: val,
                                          sourceType: 'builtin',
                                        },
                                  },
                                },
                              }));
                            }}
                            className="w-full px-1.5 py-0.5 text-[11px] bg-[#181c23] border border-white/10 rounded text-slate-200"
                          >
                            {importedParticleIds.length > 0 && (
                              <optgroup label="Imported / Saved Particles">
                                {importedParticleIds.map((id) => (
                                  <option key={id} value={id}>
                                    {id}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            <optgroup label="Vanilla / Blockstorm Presets">
                              {FLOW_PRESETS.filter((p) => p !== 'Custom').map((p) => (
                                <option key={p} value={p}>
                                  {p}
                                </option>
                              ))}
                            </optgroup>
                          </select>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Spawn Blockstorm Particle (.vfx.json) + Import */}
                  <div className="space-y-1.5 pt-1 border-t border-white/5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={spawnVfx.enabled}
                          onChange={(e) =>
                            onChangeState((p) => ({
                              ...p,
                              events: {
                                ...p.events,
                                [key]: {
                                  ...p.events[key],
                                  spawnVfx: {
                                    ...spawnVfx,
                                    enabled: e.target.checked,
                                  },
                                },
                              },
                            }))
                          }
                          className="accent-violet-400"
                        />
                        <span>Spawn Blockstorm Particle</span>
                      </label>
                      <button
                        type="button"
                        aria-label={`${title} import Blockstorm particle`}
                        onClick={() => triggerEventImport(key, 'vfx')}
                        className="flex items-center gap-1 px-2 py-0.5 text-[11px] bg-[#1b2029] hover:bg-[#252c38] border border-white/10 rounded text-cyan-300 cursor-pointer"
                      >
                        <Upload className="w-3 h-3" aria-hidden="true" />
                        <span>Import</span>
                      </button>
                    </div>

                    {spawnVfx.enabled && (
                      <div className="flex items-center justify-between pl-5 gap-2">
                        {isImportedVfx ? (
                          <>
                            <span
                              className="text-[11px] font-mono text-cyan-300 truncate"
                              title={spawnVfx.importedIdentifier || spawnVfx.presetName}
                            >
                              JSON: {spawnVfx.importedIdentifier || spawnVfx.presetName}
                              {hasNestedVfxChain ? ' (+Chain)' : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onChangeState((p) => ({
                                  ...p,
                                  events: {
                                    ...p.events,
                                    [key]: {
                                      ...p.events[key],
                                      spawnVfx: {
                                        enabled: true,
                                        presetName: 'Water Splash',
                                        sourceType: 'builtin',
                                      },
                                    },
                                  },
                                }))
                              }
                              className="px-1.5 py-0.5 text-[10px] bg-[#181c23] hover:bg-white/10 border border-white/10 rounded text-slate-300 shrink-0 cursor-pointer"
                            >
                              Use Preset
                            </button>
                          </>
                        ) : (
                          <select
                            aria-label={`${title} Blockstorm particle`}
                            value={spawnVfx.importedIdentifier || spawnVfx.presetName}
                            onChange={(e) => {
                              const val = e.target.value;
                              const libVfx = vfxLibrary[val];
                              onChangeState((p) => ({
                                ...p,
                                events: {
                                  ...p.events,
                                  [key]: {
                                    ...p.events[key],
                                    spawnVfx: libVfx
                                      ? {
                                          enabled: true,
                                          presetName: libVfx.preset,
                                          sourceType: 'imported',
                                          importedIdentifier: libVfx.identifier,
                                          importedConfig: libVfx,
                                        }
                                      : {
                                          enabled: true,
                                          presetName: val as VfxProjectState['preset'],
                                          sourceType: 'builtin',
                                        },
                                  },
                                },
                              }));
                            }}
                            className="w-full px-1.5 py-0.5 text-[11px] bg-[#181c23] border border-white/10 rounded text-slate-200"
                          >
                            {importedVfxIds.length > 0 && (
                              <optgroup label="Imported / Saved Blockstorm Particles">
                                {importedVfxIds.map((id) => (
                                  <option key={id} value={id}>
                                    {id}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            <optgroup label="Blockstorm VFX Presets">
                              {VFX_PRESETS.map((vp) => (
                                <option key={vp} value={vp}>
                                  {vp}
                                </option>
                              ))}
                            </optgroup>
                          </select>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Spawn Another (extra VFX or Particle spawns) */}
                  <div className="space-y-1.5 pt-1 border-t border-white/5">
                    {(evt.extraSpawns || []).map((extra, idx) => (
                      <div key={extra.id || `${key}-extra-${idx}`} className="space-y-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer min-w-0">
                            <input
                              type="checkbox"
                              checked={extra.enabled}
                              onChange={(e) =>
                                updateExtraSpawn(key, idx, { enabled: e.target.checked })
                              }
                              className="accent-violet-400"
                            />
                            <span className="truncate">
                              Extra{' '}
                              {extra.kind === 'particle'
                                ? 'Particle'
                                : extra.kind === 'sandstorm'
                                  ? 'Sandstorm'
                                  : 'VFX'}{' '}
                              #{idx + 1}
                            </span>
                          </label>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              aria-label={`${title} toggle extra spawn ${idx + 1} kind`}
                              onClick={() => {
                                const nextKind =
                                  extra.kind === 'vfx'
                                    ? 'particle'
                                    : extra.kind === 'particle'
                                      ? 'sandstorm'
                                      : 'vfx';
                                updateExtraSpawn(key, idx, {
                                  kind: nextKind,
                                  presetName:
                                    nextKind === 'particle'
                                      ? 'Sparkle Burst'
                                      : nextKind === 'sandstorm'
                                        ? 'Sparkle'
                                        : 'Water Splash',
                                  sourceType: 'builtin',
                                  importedIdentifier: undefined,
                                  importedConfig: undefined,
                                  hybridConfig: undefined,
                                });
                              }}
                              className="px-1.5 py-0.5 text-[9.5px] bg-[#1b2029] hover:bg-[#252c38] border border-white/10 rounded text-slate-300 cursor-pointer"
                            >
                              {extra.kind === 'particle'
                                ? 'Particle'
                                : extra.kind === 'sandstorm'
                                  ? 'Sandstorm'
                                  : 'VFX'}
                            </button>
                            <button
                              type="button"
                              aria-label={`${title} import extra spawn ${idx + 1}`}
                              onClick={() =>
                                triggerEventImport(
                                  key,
                                  extra.kind === 'particle' ? 'particle' : 'vfx',
                                  idx
                                )
                              }
                              className="flex items-center gap-1 px-1.5 py-0.5 text-[10px] bg-[#1b2029] hover:bg-[#252c38] border border-white/10 rounded text-cyan-300 cursor-pointer"
                            >
                              <Upload className="w-2.5 h-2.5" aria-hidden="true" />
                              <span>Import</span>
                            </button>
                            <button
                              type="button"
                              aria-label={`Remove ${title} extra spawn ${idx + 1}`}
                              onClick={() => removeExtraSpawn(key, idx)}
                              className="p-1 text-slate-400 hover:text-rose-300 bg-[#1b2029] hover:bg-rose-500/10 border border-white/10 rounded cursor-pointer"
                            >
                              <Trash2 className="w-2.5 h-2.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                        {extra.enabled && (
                          <div className="flex items-center justify-between pl-5 gap-2">
                            {extra.sourceType === 'imported' ? (
                              <>
                                <span
                                  className="text-[11px] font-mono text-cyan-300 truncate"
                                  title={extra.importedIdentifier || extra.presetName}
                                >
                                  JSON: {extra.importedIdentifier || extra.presetName}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateExtraSpawn(key, idx, {
                                      presetName:
                                        extra.kind === 'particle'
                                          ? 'Sparkle Burst'
                                          : extra.kind === 'sandstorm'
                                            ? 'Sparkle'
                                            : 'Water Splash',
                                      sourceType: 'builtin',
                                      importedIdentifier: undefined,
                                      importedConfig: undefined,
                                      hybridConfig: undefined,
                                    })
                                  }
                                  className="px-1.5 py-0.5 text-[10px] bg-[#181c23] hover:bg-white/10 border border-white/10 rounded text-slate-300 shrink-0 cursor-pointer"
                                >
                                  Use Preset
                                </button>
                              </>
                            ) : (
                              <select
                                aria-label={`${title} extra spawn ${idx + 1} preset`}
                                value={extra.importedIdentifier || extra.presetName}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (extra.kind === 'particle') {
                                    const libCfg = particleLibrary[val];
                                    updateExtraSpawn(
                                      key,
                                      idx,
                                      libCfg
                                        ? {
                                            presetName: libCfg.flowPreset,
                                            sourceType: 'imported',
                                            importedIdentifier: libCfg.identifier,
                                            importedConfig: libCfg,
                                          }
                                        : {
                                            presetName: val,
                                            sourceType: 'builtin',
                                          }
                                    );
                                  } else if (extra.kind === 'sandstorm') {
                                    const libSs = sandstormLibrary[val];
                                    updateExtraSpawn(
                                      key,
                                      idx,
                                      libSs
                                        ? {
                                            presetName: libSs.preset,
                                            sourceType: 'imported',
                                            importedIdentifier: libSs.identifier,
                                            hybridConfig: libSs,
                                          }
                                        : {
                                            presetName: val,
                                            sourceType: 'builtin',
                                            hybridConfig: undefined,
                                          }
                                    );
                                  } else {
                                    const libVfx = vfxLibrary[val];
                                    updateExtraSpawn(
                                      key,
                                      idx,
                                      libVfx
                                        ? {
                                            presetName: libVfx.preset,
                                            sourceType: 'imported',
                                            importedIdentifier: libVfx.identifier,
                                            importedConfig: libVfx,
                                          }
                                        : {
                                            presetName: val,
                                            sourceType: 'builtin',
                                          }
                                    );
                                  }
                                }}
                                className="w-full px-1.5 py-0.5 text-[11px] bg-[#181c23] border border-white/10 rounded text-slate-200"
                              >
                                {extra.kind === 'particle' ? (
                                  <>
                                    {importedParticleIds.length > 0 && (
                                      <optgroup label="Imported / Saved Particles">
                                        {importedParticleIds.map((id) => (
                                          <option key={id} value={id}>
                                            {id}
                                          </option>
                                        ))}
                                      </optgroup>
                                    )}
                                    <optgroup label="Vanilla / Blockstorm Presets">
                                      {FLOW_PRESETS.filter((p) => p !== 'Custom').map((p) => (
                                        <option key={p} value={p}>
                                          {p}
                                        </option>
                                      ))}
                                    </optgroup>
                                  </>
                                ) : extra.kind === 'sandstorm' ? (
                                  <>
                                    {importedSandstormIds.length > 0 && (
                                      <optgroup label="Imported / Saved Sandstorm FX">
                                        {importedSandstormIds.map((id) => (
                                          <option key={id} value={id}>
                                            {id}
                                          </option>
                                        ))}
                                      </optgroup>
                                    )}
                                    <optgroup label="Sandstorm Core Presets">
                                      {SANDSTORM_CORE_PRESETS.map((sp) => (
                                        <option key={sp} value={sp}>
                                          {sp}
                                        </option>
                                      ))}
                                    </optgroup>
                                  </>
                                ) : (
                                  <>
                                    {importedVfxIds.length > 0 && (
                                      <optgroup label="Imported / Saved Blockstorm Particles">
                                        {importedVfxIds.map((id) => (
                                          <option key={id} value={id}>
                                            {id}
                                          </option>
                                        ))}
                                      </optgroup>
                                    )}
                                    <optgroup label="Blockstorm VFX Presets">
                                      {VFX_PRESETS.map((vp) => (
                                        <option key={vp} value={vp}>
                                          {vp}
                                        </option>
                                      ))}
                                    </optgroup>
                                  </>
                                )}
                              </select>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      id={`vfx-spawn-another-${key}`}
                      onClick={() => addExtraSpawn(key)}
                      className="w-full flex items-center justify-center gap-1.5 py-1 text-[11px] font-medium bg-[#181c23] hover:bg-[#222833] border border-dashed border-violet-500/40 rounded text-violet-300 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3 h-3" aria-hidden="true" />
                      <span>Spawn Another</span>
                    </button>
                  </div>

                  {key === 'atPeak' && (
                    <div className="pt-1 space-y-2 border-t border-white/5">
                      <SliderRow
                        id="vfx-peak-progress"
                        label="Peak Trigger"
                        value={Math.round(state.events.atPeak.peakProgress * 100)}
                        min={20}
                        max={90}
                        step={5}
                        unit="%"
                        guide="Peak Trigger | Percentage of Effect Duration when the At Peak event and camera shake fire."
                        onChange={(v) =>
                          onChangeState((p) => ({
                            ...p,
                            events: {
                              ...p.events,
                              atPeak: { ...p.events.atPeak, peakProgress: clamp(v / 100, 0.2, 0.9) },
                            },
                          }))
                        }
                      />
                      <SliderRow
                        id="vfx-camera-shake"
                        label="Camera Shake (Mod Export)"
                        value={state.events.atPeak.cameraShake}
                        min={0}
                        max={1}
                        step={0.05}
                        guide="Camera Shake | Intensity exported to the NeoForge 1.21.1 runtime for screen shake when At Peak triggers."
                        onChange={(v) =>
                          onChangeState((p) => ({
                            ...p,
                            events: {
                              ...p.events,
                              atPeak: { ...p.events.atPeak, cameraShake: clamp(v, 0, 1) },
                            },
                          }))
                        }
                      />
                    </div>
                  )}
                </div>
              );
            })}

            {recentEvents.length > 0 && (
              <div className="bg-[#121418] border border-white/10 rounded p-2 space-y-1">
                <span className="text-[11px] font-medium text-slate-400 block">
                  Triggered VFX Events
                </span>
                {recentEvents.slice(0, 4).map((ev, idx) => (
                  <div key={idx} className="text-[11px] font-mono text-slate-300 truncate">
                    {ev}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </aside>
  );
});
