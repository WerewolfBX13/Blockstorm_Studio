import React, { useRef, useState, useMemo } from 'react';
import {
  ADVANCED_FLOW_MODES,
  CUSTOM_DIRECTION_FLAGS,
  CustomDirectionFlag,
  EventImportRef,
  FLOW_PRESETS,
  FlowPresetName,
  LeftSidebarTab,
  ParticleEventsConfig,
  ParticleProjectState,
  PresetCategory,
} from '../types/particle';
import { PRESET_DEFINITIONS } from '../engine/presets';
import { ORBIT_STYLE_OPTIONS } from '../engine/orbitMath';
import { parseSnowstormJson } from '../engine/snowstormImport';
import { parseVfxJson } from '../engine/vfxImport';
import { parseSandstormModJson } from '../engine/sandstormExport';
import { detectImportEditorMode } from '../utils/jsonImportDetect';
import { VfxProjectState } from '../types/vfx';
import { SandstormProjectState } from '../types/sandstorm';
import {
  CornerAxisDirection,
  FourAxisDirection,
  SixAxisDirection,
  applyAdvancedFlow,
  applyPreset,
  clamp,
  moveLocator4Axis,
  moveLocator6Axis,
  moveLocatorCornerAxis,
  setUseCustomDirections,
  toggleCustomDirection,
  toggleCustomNoRepeat,
  updateEmissionSetting,
  updatePhysicsRule,
  updateSpeedSetting,
} from '../engine/stateRules';
import {
  Upload,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUpLeft,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowDownRight,
  Search,
  Unlock,
  X,
  Layers,
  Compass,
  Plus,
  Trash2,
} from 'lucide-react';
import { NumericInputWithSteppers } from './NumericInputWithSteppers';

interface LeftSidebarProps {
  state: ParticleProjectState;
  particleLibrary: Record<string, ParticleProjectState>;
  vfxLibrary?: Record<string, VfxProjectState>;
  sandstormLibrary?: Record<string, SandstormProjectState>;
  onChangeState: (updater: (prev: ParticleProjectState) => ParticleProjectState) => void;
  onRegisterLibraryParticle?: (cfg: ParticleProjectState) => void;
  onRegisterLibraryVfx?: (cfg: VfxProjectState) => void;
  onRegisterLibrarySandstorm?: (cfg: SandstormProjectState) => void;
  recentEvents: string[];
  unlockParameters?: boolean;
  onToggleUnlockParameters?: (next: boolean) => void;
}

const TABS: { id: LeftSidebarTab; label: string }[] = [
  { id: 'flow', label: 'Flow' },
  { id: 'speed', label: 'Speed' },
  { id: 'physics', label: 'Physics' },
  { id: 'events', label: 'Events' },
  { id: 'location', label: 'Location' },
];

interface NumberSliderProps {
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
  integer?: boolean;
  onChange: (val: number) => void;
}

const NumberSlider: React.FC<NumberSliderProps> = ({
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
  integer = false,
  onChange,
}) => {
  const numMin = unlockMax && min < 0 ? -999 : min;
  const numMax = unlockMax ? (max >= 999 ? 10000 : 999) : max;
  const sliderVal = Math.min(max, Math.max(min, value));
  return (
    <div className="space-y-1" data-guide={guide}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-medium text-slate-200">
          {label}
        </label>
        <NumericInputWithSteppers
          id={`${id}-num`}
          ariaLabel={`${label} numeric value`}
          value={value}
          min={numMin}
          max={numMax}
          step={step}
          unit={unit}
          accent="sky"
          highlightUnlocked={Boolean(unlockMax && (value > max || value < min))}
          integer={integer || (Number.isInteger(step) && step >= 1)}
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
        className="w-full h-2 bg-transparent rounded-none cursor-pointer"
      />
      {hint && <p className="text-[11px] text-slate-400 leading-tight">{hint}</p>}
    </div>
  );
};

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
      <div className="inline-flex rounded-md bg-[#121418] p-0.5 border border-white/10 shrink-0" role="group" aria-label={label}>
        <button
          id={id}
          type="button"
          aria-pressed={value}
          onClick={() => onChange(true)}
          className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
            value
              ? 'bg-sky-500 text-slate-950'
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

const PRESET_CATEGORIES: PresetCategory[] = [
  'All',
  'Combat',
  'Elemental',
  'Cosmic',
  'Debris',
  'Classic',
];

const CATEGORY_COLORS: Record<PresetCategory, { text: string; bg: string; dot: string }> = {
  All: { text: 'text-slate-300', bg: 'bg-white/10', dot: 'bg-slate-400' },
  Combat: { text: 'text-rose-400', bg: 'bg-rose-500/15 border-rose-500/30', dot: 'bg-rose-400' },
  Elemental: { text: 'text-sky-400', bg: 'bg-sky-500/15 border-sky-500/30', dot: 'bg-sky-400' },
  Cosmic: { text: 'text-purple-400', bg: 'bg-purple-500/15 border-purple-500/30', dot: 'bg-purple-400' },
  Debris: { text: 'text-amber-400', bg: 'bg-amber-500/15 border-amber-500/30', dot: 'bg-amber-400' },
  Classic: { text: 'text-emerald-400', bg: 'bg-emerald-500/15 border-emerald-500/30', dot: 'bg-emerald-400' },
};

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  state,
  particleLibrary,
  vfxLibrary = {},
  sandstormLibrary: _sandstormLibrary = {},
  onChangeState,
  onRegisterLibraryParticle,
  onRegisterLibraryVfx,
  onRegisterLibrarySandstorm,
  recentEvents,
  unlockParameters = false,
  onToggleUnlockParameters,
}) => {
  const [presetSearch, setPresetSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<PresetCategory>('All');

  const filteredPresets = useMemo(() => {
    return FLOW_PRESETS.filter((name) => {
      if (name === 'Custom') return true;
      const def = PRESET_DEFINITIONS[name];
      const matchesCategory =
        selectedCategory === 'All' || def.category === selectedCategory;
      const matchesSearch =
        !presetSearch.trim() ||
        name.toLowerCase().includes(presetSearch.trim().toLowerCase()) ||
        def.description.toLowerCase().includes(presetSearch.trim().toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [presetSearch, selectedCategory]);

  const eventFileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingEventImport = useRef<{
    section: 'atDeath' | 'atSpawn' | 'atLifetime' | 'atCollision';
    action: 'playSfx' | 'spawnParticle' | 'evolve';
    kind: 'audio' | 'particle';
    extraIndex?: number;
  } | null>(null);

  const triggerEventImport = (
    section: 'atDeath' | 'atSpawn' | 'atLifetime' | 'atCollision',
    action: 'playSfx' | 'spawnParticle' | 'evolve',
    kind: 'audio' | 'particle',
    extraIndex?: number
  ) => {
    pendingEventImport.current = { section, action, kind, extraIndex };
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

    const reader = new FileReader();
    reader.onload = () => {
      const resultText = typeof reader.result === 'string' ? reader.result : undefined;
      const cleanFileName = file.name.replace(
        /\.(particle|vfx|sandstorm)\.json$|\.json$|\.wav$|\.ogg$|\.mp3$/i,
        ''
      );

      let ref: EventImportRef = {
        enabled: true,
        name: cleanFileName,
        sourceType: 'imported',
        dataUrl: resultText,
      };

      if (target.kind === 'particle' && resultText) {
        const mode = detectImportEditorMode(resultText, file.name);
        if (mode === 'sandstorm') {
          try {
            const parsedSs = parseSandstormModJson(resultText);
            onRegisterLibrarySandstorm?.(parsedSs);
            ref = {
              enabled: true,
              name: parsedSs.identifier,
              sourceType: 'imported',
              targetKind: 'sandstorm',
              importedIdentifier: parsedSs.identifier,
              hybridConfig: parsedSs,
            };
          } catch {
            // Leave fallback ref
          }
        } else if (mode === 'blockstorm_vfx') {
          try {
            const parsedVfx = parseVfxJson(resultText, {
              fallbackFilename: file.name,
              library: vfxLibrary,
            });
            onRegisterLibraryVfx?.(parsedVfx);
            ref = {
              enabled: true,
              name: parsedVfx.identifier,
              sourceType: 'imported',
              targetKind: 'vfx',
              importedIdentifier: parsedVfx.identifier,
              hybridConfig: parsedVfx,
            };
          } catch {
            // Leave fallback ref
          }
        } else {
          try {
            const parsedConfig = parseSnowstormJson(resultText, {
              fallbackFilename: file.name,
              library: particleLibrary,
            });
            onRegisterLibraryParticle?.(parsedConfig);
            ref = {
              enabled: true,
              name: parsedConfig.identifier || cleanFileName,
              sourceType: 'imported',
              targetKind: 'particle',
              dataUrl: resultText,
              importedIdentifier: parsedConfig.identifier,
              importedConfig: parsedConfig,
            };
          } catch {
            // Non-Snowstorm or malformed JSON; leave fallback ref
          }
        }
      }

      onChangeState((prev) => {
        const events = { ...prev.events };
        const sec = { ...(events[target.section] as Record<string, any>) };
        if (typeof target.extraIndex === 'number') {
          const extras = Array.isArray(sec.extraSpawns) ? [...sec.extraSpawns] : [];
          extras[target.extraIndex] = ref;
          sec.extraSpawns = extras;
        } else {
          sec[target.action] = ref;
        }
        return {
          ...prev,
          events: {
            ...events,
            [target.section]: sec,
          } as ParticleEventsConfig,
        };
      });
    };
    if (target.kind === 'audio') {
      reader.readAsDataURL(file);
    } else {
      reader.readAsText(file);
    }
  };

  const toggleEventAction = (
    section: 'atDeath' | 'atSpawn' | 'atLifetime' | 'atCollision',
    action: 'playSfx' | 'spawnParticle' | 'evolve',
    enabled: boolean
  ) => {
    onChangeState((prev) => {
      const events = { ...prev.events };
      const sec = { ...(events[section] as Record<string, any>) };
      sec[action] = {
        ...sec[action],
        enabled,
      };
      return {
        ...prev,
        events: {
          ...events,
          [section]: sec,
        } as ParticleEventsConfig,
      };
    });
  };

  const updateEventName = (
    section: 'atDeath' | 'atSpawn' | 'atLifetime' | 'atCollision',
    action: 'playSfx' | 'spawnParticle' | 'evolve',
    name: string
  ) => {
    onChangeState((prev) => {
      const events = { ...prev.events };
      const sec = { ...(events[section] as Record<string, any>) };
      sec[action] = {
        enabled: true,
        name,
        presetRef: name as FlowPresetName,
        sourceType: 'builtin',
        targetKind: undefined,
        hybridConfig: undefined,
      };
      return {
        ...prev,
        events: {
          ...events,
          [section]: sec,
        } as ParticleEventsConfig,
      };
    });
  };

  const addExtraSpawn = (section: 'atDeath' | 'atSpawn' | 'atLifetime' | 'atCollision') => {
    onChangeState((prev) => {
      const events = { ...prev.events };
      const sec = { ...(events[section] as Record<string, any>) };
      const extras = Array.isArray(sec.extraSpawns) ? [...sec.extraSpawns] : [];
      extras.push({
        enabled: true,
        name: 'Sparkle Burst',
        presetRef: 'Sparkle Burst' as FlowPresetName,
        sourceType: 'builtin',
      });
      sec.extraSpawns = extras;
      return {
        ...prev,
        events: {
          ...events,
          [section]: sec,
        } as ParticleEventsConfig,
      };
    });
  };

  const updateExtraSpawn = (
    section: 'atDeath' | 'atSpawn' | 'atLifetime' | 'atCollision',
    idx: number,
    patch: Partial<EventImportRef>
  ) => {
    onChangeState((prev) => {
      const events = { ...prev.events };
      const sec = { ...(events[section] as Record<string, any>) };
      const extras = Array.isArray(sec.extraSpawns) ? [...sec.extraSpawns] : [];
      if (!extras[idx]) return prev;
      extras[idx] = { ...extras[idx], ...patch };
      sec.extraSpawns = extras;
      return {
        ...prev,
        events: {
          ...events,
          [section]: sec,
        } as ParticleEventsConfig,
      };
    });
  };

  const removeExtraSpawn = (
    section: 'atDeath' | 'atSpawn' | 'atLifetime' | 'atCollision',
    idx: number
  ) => {
    onChangeState((prev) => {
      const events = { ...prev.events };
      const sec = { ...(events[section] as Record<string, any>) };
      const extras = Array.isArray(sec.extraSpawns) ? [...sec.extraSpawns] : [];
      extras.splice(idx, 1);
      sec.extraSpawns = extras;
      return {
        ...prev,
        events: {
          ...events,
          [section]: sec,
        } as ParticleEventsConfig,
      };
    });
  };

  const renderExtraSpawns = (
    section: 'atDeath' | 'atSpawn' | 'atLifetime' | 'atCollision',
    sectionLabel: string
  ) => {
    const extras: EventImportRef[] = state.events[section].extraSpawns || [];
    return (
      <div className="space-y-1.5 pt-1 border-t border-white/5">
        {extras.map((item, idx) => (
          <div key={`${section}-extra-${idx}`} className="space-y-1">
            <div className="flex items-center justify-between gap-1.5">
              <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer min-w-0">
                <input
                  type="checkbox"
                  checked={item.enabled}
                  onChange={(e) => updateExtraSpawn(section, idx, { enabled: e.target.checked })}
                  className="accent-sky-500"
                />
                <span className="truncate">Spawn Particle #{idx + 2}</span>
              </label>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-label={`${sectionLabel} import extra spawn ${idx + 2}`}
                  onClick={() => triggerEventImport(section, 'spawnParticle', 'particle', idx)}
                  className="flex items-center gap-1 px-1.5 py-0.5 text-[10px] bg-[#1b2029] hover:bg-[#252c38] border border-white/10 rounded text-sky-300 cursor-pointer"
                >
                  <Upload className="w-2.5 h-2.5" aria-hidden="true" />
                  <span>Import</span>
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${sectionLabel} extra spawn ${idx + 2}`}
                  onClick={() => removeExtraSpawn(section, idx)}
                  className="p-1 text-slate-400 hover:text-rose-300 bg-[#1b2029] hover:bg-rose-500/10 border border-white/10 rounded cursor-pointer"
                >
                  <Trash2 className="w-2.5 h-2.5" aria-hidden="true" />
                </button>
              </div>
            </div>
            {item.enabled && (
              <div className="flex items-center justify-between pl-5 gap-2">
                {item.sourceType === 'imported' ? (
                  <>
                    <span
                      className="text-[11px] font-mono text-emerald-300 truncate"
                      title={item.importedIdentifier || item.name}
                    >
                      JSON: {item.importedIdentifier || item.name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateExtraSpawn(section, idx, {
                          enabled: true,
                          name: 'Sparkle Burst',
                          presetRef: 'Sparkle Burst',
                          sourceType: 'builtin',
                          targetKind: undefined,
                          hybridConfig: undefined,
                          importedIdentifier: undefined,
                          importedConfig: undefined,
                        })
                      }
                      className="px-1.5 py-0.5 text-[10px] bg-[#181c23] hover:bg-white/10 border border-white/10 rounded text-slate-300 shrink-0 cursor-pointer"
                    >
                      Use Preset
                    </button>
                  </>
                ) : (
                  <select
                    aria-label={`${sectionLabel} extra spawn ${idx + 2} preset`}
                    value={item.presetRef || item.name}
                    onChange={(e) =>
                      updateExtraSpawn(section, idx, {
                        name: e.target.value,
                        presetRef: e.target.value as FlowPresetName,
                        sourceType: 'builtin',
                      })
                    }
                    className="w-full px-1.5 py-0.5 text-[11px] bg-[#181c23] border border-white/10 rounded text-slate-200"
                  >
                    {FLOW_PRESETS.filter((p) => p !== 'Custom').map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>
        ))}
        <button
          type="button"
          id={`vanilla-spawn-another-${section}`}
          onClick={() => addExtraSpawn(section)}
          className="w-full flex items-center justify-center gap-1.5 py-1 text-[11px] font-medium bg-[#181c23] hover:bg-[#222833] border border-dashed border-sky-500/40 rounded text-sky-300 cursor-pointer transition-colors"
        >
          <Plus className="w-3 h-3" aria-hidden="true" />
          <span>Spawn Another</span>
        </button>
      </div>
    );
  };

  return (
    <aside
      aria-label="Particle Simulation Controls"
      className="w-full flex-1 bg-[#171a20] flex flex-col min-h-0"
    >
      {/* Hidden file input for Event SFX / Particle Imports */}
      <input
        ref={eventFileInputRef}
        type="file"
        className="hidden"
        aria-hidden="true"
        onChange={handleEventFileSelected}
      />

      {/* Tab Strip */}
      <div
        role="tablist"
        aria-label="Control categories"
        className="grid grid-cols-5 bg-[#121418] border-b border-white/10 p-1 gap-1 shrink-0"
      >
        {TABS.map((tab) => {
          const active = state.activeLeftTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-guide={`${tab.label} Tab | Switch to ${tab.label.toLowerCase()} parameters for your active particle emitter.`}
              onClick={() => onChangeState((p) => ({ ...p, activeLeftTab: tab.id }))}
              className={`py-1.5 text-[11px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#232832] text-sky-400'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Scrollable Tab Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {state.activeLeftTab === 'flow' && (
          <>
            {/* Flow Presets - Categorized Inventory Grid */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-xs font-semibold text-slate-100">Flow Presets</h2>
                  <span className="text-[10px] px-1.5 py-0.5 bg-white/10 rounded font-mono text-slate-300">
                    {FLOW_PRESETS.length} Total
                  </span>
                </div>
                <span className="text-[11px] font-mono text-sky-400 truncate max-w-[140px] text-right">
                  {state.flowPreset}
                </span>
              </div>

              {/* Search Bar */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder={`Search ${FLOW_PRESETS.length} presets (e.g. beam, explosion)...`}
                  value={presetSearch}
                  onChange={(e) => setPresetSearch(e.target.value)}
                  className="w-full pl-8 pr-7 py-1.5 text-xs bg-[#121418] border border-white/15 rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                />
                {presetSearch && (
                  <button
                    type="button"
                    onClick={() => setPresetSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Category Filter Chips */}
              <div className="flex flex-wrap items-center gap-1 pb-1">
                {PRESET_CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-2 py-0.5 text-[10px] font-medium rounded border transition-colors cursor-pointer shrink-0 ${
                        active
                          ? 'bg-sky-500 text-slate-950 font-semibold border-sky-400'
                          : 'bg-[#121418] border-white/10 text-slate-400 hover:text-slate-200 hover:border-white/20'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>

              {/* Compact Inventory Grid */}
              <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto p-1 bg-[#121418] rounded-md border border-white/10">
                {filteredPresets.map((preset) => {
                  const selected = state.flowPreset === preset;
                  const def = PRESET_DEFINITIONS[preset];
                  const cat = def?.category || 'Classic';
                  const catColor = CATEGORY_COLORS[cat];
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onChangeState((p) => applyPreset(p, preset))}
                      className={`group relative flex items-center gap-1.5 px-2 py-1.5 text-left rounded border transition-all cursor-pointer ${
                        selected
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200 shadow-sm shadow-sky-500/10'
                          : 'bg-[#181c23] border-white/5 text-slate-300 hover:border-white/25 hover:bg-[#1e232d]'
                      }`}
                      title={`${preset} (${cat}) - ${def?.description || ''}`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${catColor.dot} ${
                          selected ? 'ring-2 ring-sky-400/50' : 'opacity-70 group-hover:opacity-100'
                        }`}
                      />
                      <span className="text-[11px] font-medium truncate flex-1">
                        {preset}
                      </span>
                    </button>
                  );
                })}
                {filteredPresets.length === 0 && (
                  <div className="col-span-2 py-4 text-center text-xs text-slate-400">
                    No presets match &quot;{presetSearch}&quot;
                  </div>
                )}
              </div>

              {/* Active Preset Summary Card */}
              <div className="p-2.5 rounded-md bg-[#121418] border border-white/10 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-100">{state.flowPreset}</span>
                    <span
                      className={`text-[9px] px-1.5 py-0.5 rounded border uppercase font-mono ${
                        CATEGORY_COLORS[PRESET_DEFINITIONS[state.flowPreset]?.category || 'Classic'].bg
                      } ${
                        CATEGORY_COLORS[PRESET_DEFINITIONS[state.flowPreset]?.category || 'Classic'].text
                      }`}
                    >
                      {PRESET_DEFINITIONS[state.flowPreset]?.category || 'Classic'}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">
                    Shape: {PRESET_DEFINITIONS[state.flowPreset]?.emitterShape}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-snug">
                  {PRESET_DEFINITIONS[state.flowPreset]?.description}
                </p>
                <div className="flex items-center gap-2 pt-0.5 text-[10px] font-mono text-slate-400">
                  <span>Count: {PRESET_DEFINITIONS[state.flowPreset]?.particleAmount}</span>
                  <span>•</span>
                  <span>Speed: {PRESET_DEFINITIONS[state.flowPreset]?.initialSpeed}b/s</span>
                  <span>•</span>
                  <span>Life: {PRESET_DEFINITIONS[state.flowPreset]?.particleLifetime}s</span>
                </div>
              </div>
            </section>

            <hr className="border-white/10" />

            {/* Advanced Particle Flow (Overrides chosen preset -> Custom) */}
            <section
              className="space-y-2.5"
              data-guide="Advanced Particle Flow | Overrides your Flow Preset to Custom and chooses a deterministic multi-axis directional emission pattern."
            >
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-100">
                  Advanced Particle Flow
                </h2>
                <span className="text-[11px] text-slate-400">Sets Custom</span>
              </div>
              <div className="space-y-1">
                {ADVANCED_FLOW_MODES.map((mode) => {
                  const active =
                    state.flowPreset === 'Custom' &&
                    !state.useCustomDirections &&
                    state.advancedFlowMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onChangeState((p) => applyAdvancedFlow(p, mode))}
                      className={`w-full px-2.5 py-1.5 text-left text-xs rounded border flex items-center justify-between transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-500/15 border-sky-400 text-sky-300 font-semibold'
                          : 'bg-[#121418] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <span className="truncate">{mode}</span>
                      <span className="text-[10px] text-slate-400 ml-2 shrink-0">
                        {mode.includes('Absolute')
                          ? '26 Dirs'
                          : mode.includes('Cardinal')
                            ? '12 Dirs'
                            : mode === 'Reverse 4-Axis (XYZ)'
                              ? '4 Diag'
                              : mode === 'Forwards & Backwards'
                                ? 'Z-Axis'
                                : mode === 'Forwards'
                                  ? '+Z'
                                  : mode === 'Backwards'
                                    ? '-Z'
                                    : mode === 'Scatter'
                                      ? 'Scatter'
                                      : 'Dynamic'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <hr className="border-white/10" />

            {/* Custom Directions (Ignores Advanced Particle Flow) */}
            <section
              className="space-y-2.5"
              data-guide="Custom Directions | Pick exact individual emission axes or enable No Repeat to cycle through every checked direction before repeating."
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-xs font-semibold text-slate-100">Custom Directions</h2>
                  <p className="text-[11px] text-slate-400">
                    Ignores Advanced Particle Flow when active
                  </p>
                </div>
                <input
                  id="use-custom-directions"
                  type="checkbox"
                  checked={state.useCustomDirections}
                  onChange={(e) =>
                    onChangeState((p) => setUseCustomDirections(p, e.target.checked))
                  }
                  aria-label="Enable Custom Directions"
                  className="w-4 h-4 accent-sky-500 cursor-pointer"
                />
              </div>

              {/* No Repeat Option */}
              <label className="flex items-center justify-between px-2.5 py-1.5 rounded border border-white/10 bg-[#121418] text-xs text-slate-200 cursor-pointer hover:border-white/20">
                <div className="flex flex-col">
                  <span className="font-semibold text-amber-300 text-xs">No Repeat</span>
                  <span className="text-[10px] text-slate-400">Cycles directions without repeating</span>
                </div>
                <input
                  type="checkbox"
                  checked={state.customNoRepeat}
                  onChange={() => onChangeState(toggleCustomNoRepeat)}
                  className="w-4 h-4 accent-amber-400 cursor-pointer shrink-0"
                />
              </label>

              <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto p-1 bg-[#121418] rounded-md border border-white/10">
                {CUSTOM_DIRECTION_FLAGS.map((flag: CustomDirectionFlag) => {
                  const checked = state.customDirections.includes(flag);
                  return (
                    <label
                      key={flag}
                      className={`flex items-center gap-2 px-2 py-1.5 rounded border text-[11px] cursor-pointer transition-colors ${
                        checked && state.useCustomDirections
                          ? 'bg-sky-500/15 border-sky-400/70 text-sky-200'
                          : 'bg-[#181c23] border-white/5 text-slate-300 hover:border-white/20'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          onChangeState((p) => toggleCustomDirection(p, flag))
                        }
                        className="accent-sky-500 cursor-pointer shrink-0"
                      />
                      <span className="truncate" title={flag}>
                        {flag}
                      </span>
                    </label>
                  );
                })}
              </div>
            </section>

            <hr className="border-white/10" />

            {/* Emission & Lifetime Controls */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold text-slate-100">
                  Emission & Lifetime
                </h2>
                {onToggleUnlockParameters && (
                  <button
                    type="button"
                    data-testid="vanilla-unlock-params-toggle"
                    aria-pressed={unlockParameters}
                    onClick={() => onToggleUnlockParameters(!unlockParameters)}
                    title="Unlock manual numeric inputs up to 999 while keeping default slider tracks"
                    className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold border transition-colors cursor-pointer ${
                      unlockParameters
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-[#121418] border-white/10 text-slate-400 hover:text-slate-200 hover:border-white/25'
                    }`}
                  >
                    <Unlock className="w-3 h-3" aria-hidden="true" />
                    <span>Unlock Parameters</span>
                  </button>
                )}
              </div>

              <div className="bg-[#121418] border border-white/10 rounded-md px-3">
                <YesNoSwitch
                  id="emission-burst"
                  label="Burst"
                  description="Fires a simultaneous multi-particle batch instead of a steady stream."
                  value={state.emission.burst}
                  guide="Burst | Emits Burst Count particles together per interval (or a single simultaneous batch in Once mode)."
                  onChange={(v) =>
                    onChangeState((p) => ({
                      ...p,
                      emission: { ...p.emission, burst: v },
                    }))
                  }
                />
              </div>

              <NumberSlider
                id="burst-count"
                label="Burst (+Count)"
                value={state.emission.burstCount}
                min={1}
                max={200}
                step={1}
                integer
                unlockMax={unlockParameters}
                hint="Particles emitted per burst batch (up to Particle Amount)"
                guide="Burst (+Count) | Number of particles spawned simultaneously per burst cycle."
                onChange={(v) =>
                  onChangeState((p) => updateEmissionSetting(p, 'burstCount', v, unlockParameters))
                }
              />

              <NumberSlider
                id="emission-scatter"
                label="Scatter"
                value={state.emission.scatter}
                min={0}
                max={10}
                step={0.05}
                unit="b"
                unlockMax={unlockParameters}
                hint="Spherical spatial + velocity dispersion around emitter"
                guide="Scatter | Randomizes spawn position and initial direction radius around the emitter origin."
                onChange={(v) =>
                  onChangeState((p) => updateEmissionSetting(p, 'scatter', v, unlockParameters))
                }
              />

              <NumberSlider
                id="emission-jitter"
                label="Jitter"
                value={state.speed.jitter}
                min={0}
                max={10}
                step={0.05}
                unlockMax={unlockParameters}
                hint="Continuous chaotic motion turbulence per frame"
                guide="Jitter | Adds random chaotic velocity perturbation to active particles every simulation step."
                onChange={(v) =>
                  onChangeState((p) => updateSpeedSetting(p, 'jitter', v, unlockParameters))
                }
              />

              <NumberSlider
                id="spawn-speed"
                label="Spawn Speed"
                value={state.emission.spawnSpeed}
                min={0.1}
                max={60}
                step={0.1}
                unit="s"
                unlockMax={unlockParameters}
                guide="Spawn Speed | Active emission window duration per cycle before Spawn Delay pauses or restarts."
                onChange={(v) =>
                  onChangeState((p) => updateEmissionSetting(p, 'spawnSpeed', v, unlockParameters))
                }
              />
              <NumberSlider
                id="spawn-delay"
                label="Spawn Delay"
                value={state.emission.spawnDelay}
                min={0}
                max={60}
                step={0.1}
                unit="s"
                unlockMax={unlockParameters}
                hint="Delay between each particle spawn"
                guide="Spawn Delay | Pause interval in seconds between consecutive particle spawns."
                onChange={(v) =>
                  onChangeState((p) => updateEmissionSetting(p, 'spawnDelay', v, unlockParameters))
                }
              />
              <NumberSlider
                id="particle-lifetime"
                label="Particle Lifetime"
                value={state.emission.particleLifetime}
                min={0.1}
                max={1000}
                step={0.1}
                unit="s"
                unlockMax={unlockParameters}
                guide="Particle Lifetime | How long each individual particle remains visible in the world before expiring."
                onChange={(v) =>
                  onChangeState((p) => updateEmissionSetting(p, 'particleLifetime', v, unlockParameters))
                }
              />
              <NumberSlider
                id="particle-amount"
                label="Particle Amount"
                value={state.emission.particleAmount}
                min={1}
                max={1000}
                step={1}
                integer
                unlockMax={unlockParameters}
                guide="Particle Amount | Maximum active simultaneous particles allowed from this emitter."
                onChange={(v) =>
                  onChangeState((p) => updateEmissionSetting(p, 'particleAmount', v, unlockParameters))
                }
              />
              <NumberSlider
                id="particle-size"
                label="Particle Size"
                value={state.emission.particleSize}
                min={0.1}
                max={1}
                step={0.05}
                unlockMax={unlockParameters}
                guide="Particle Size | Base billboard quad scale multiplier for rendered particles."
                onChange={(v) =>
                  onChangeState((p) => updateEmissionSetting(p, 'particleSize', v, unlockParameters))
                }
              />
              <NumberSlider
                id="initial-size"
                label="Initial Size"
                value={state.emission.initialSize}
                min={0}
                max={3}
                step={0.05}
                unit="x"
                unlockMax={unlockParameters}
                guide="Initial Size | Starting size multiplier applied when a particle spawns."
                onChange={(v) =>
                  onChangeState((p) => updateEmissionSetting(p, 'initialSize', v, unlockParameters))
                }
              />
              <NumberSlider
                id="end-size"
                label="End Size"
                value={state.emission.endSize}
                min={0}
                max={3}
                step={0.05}
                unit="x"
                unlockMax={unlockParameters}
                guide="End Size | Ending size multiplier interpolated smoothly toward particle death."
                onChange={(v) =>
                  onChangeState((p) => updateEmissionSetting(p, 'endSize', v, unlockParameters))
                }
              />
              <NumberSlider
                id="fade-in"
                label="Fade In"
                value={state.emission.fadeIn}
                min={0.1}
                max={5}
                step={0.1}
                unit="s"
                unlockMax={unlockParameters}
                guide="Fade In | Time in seconds for a freshly spawned particle to ramp from 0% to 100% opacity."
                onChange={(v) =>
                  onChangeState((p) => updateEmissionSetting(p, 'fadeIn', v, unlockParameters))
                }
              />
              <NumberSlider
                id="fade-out"
                label="Fade Out"
                value={state.emission.fadeOut}
                min={0.1}
                max={5}
                step={0.1}
                unit="s"
                unlockMax={unlockParameters}
                guide="Fade Out | Time before death during which a particle smoothly dissolves to transparent."
                onChange={(v) =>
                  onChangeState((p) => updateEmissionSetting(p, 'fadeOut', v, unlockParameters))
                }
              />
            </section>
          </>
        )}

        {state.activeLeftTab === 'speed' && (
          <section className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-xs font-semibold text-slate-100">Speed Controls</h2>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Tune initial velocity, jitter, scatter, gravity, drag, swirl torque, and facing vectors.
                </p>
              </div>
              {onToggleUnlockParameters && (
                <button
                  type="button"
                  data-testid="vanilla-speed-unlock-toggle"
                  aria-pressed={unlockParameters}
                  onClick={() => onToggleUnlockParameters(!unlockParameters)}
                  title="Unlock manual numeric inputs up to 999 while keeping default slider tracks"
                  className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold border transition-colors cursor-pointer shrink-0 ${
                    unlockParameters
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-[#121418] border-white/10 text-slate-400 hover:text-slate-200 hover:border-white/25'
                  }`}
                >
                  <Unlock className="w-3 h-3" aria-hidden="true" />
                  <span>Unlock</span>
                </button>
              )}
            </div>

            <NumberSlider
              id="initial-speed"
              label="Initial Velocity"
              value={state.speed.initialSpeed}
              min={0}
              max={25}
              step={0.1}
              unit="b/s"
              unlockMax={unlockParameters}
              guide="Initial Velocity | Launch speed in blocks per second along the emitter's chosen directions."
              onChange={(v) =>
                onChangeState((p) => updateSpeedSetting(p, 'initialSpeed', v, unlockParameters))
              }
            />
            <NumberSlider
              id="speed-variance"
              label="Speed Variance"
              value={state.speed.speedVariance}
              min={0}
              max={10}
              step={0.05}
              unlockMax={unlockParameters}
              guide="Speed Variance | Random +/- spread applied to each particle's starting speed."
              onChange={(v) =>
                onChangeState((p) => updateSpeedSetting(p, 'speedVariance', v, unlockParameters))
              }
            />
            <NumberSlider
              id="speed-tab-jitter"
              label="Jitter"
              value={state.speed.jitter}
              min={0}
              max={10}
              step={0.05}
              unlockMax={unlockParameters}
              guide="Jitter | Continuous chaotic turbulence perturbing particle trajectories each frame."
              onChange={(v) =>
                onChangeState((p) => updateSpeedSetting(p, 'jitter', v, unlockParameters))
              }
            />
            <NumberSlider
              id="speed-tab-scatter"
              label="Scatter"
              value={state.emission.scatter}
              min={0}
              max={10}
              step={0.05}
              unit="b"
              unlockMax={unlockParameters}
              guide="Scatter | Spherical dispersion radius & spread applied at particle spawn."
              onChange={(v) =>
                onChangeState((p) => updateEmissionSetting(p, 'scatter', v, unlockParameters))
              }
            />
            <NumberSlider
              id="gravity-accel"
              label="Gravity Acceleration"
              value={state.speed.gravity}
              min={-20}
              max={20}
              step={0.1}
              unlockMax={unlockParameters}
              hint="Negative pulls down toward ground; positive rises like smoke"
              guide="Gravity Acceleration | Vertical acceleration (blocks/s²). Negative values fall down; positive values float upward."
              onChange={(v) =>
                onChangeState((p) => updateSpeedSetting(p, 'gravity', v, unlockParameters))
              }
            />
            <NumberSlider
              id="air-drag"
              label="Air Drag / Friction"
              value={state.speed.drag}
              min={0}
              max={10}
              step={0.05}
              unlockMax={unlockParameters}
              guide="Air Drag / Friction | Exponential air resistance decelerating particles over their lifetime."
              onChange={(v) =>
                onChangeState((p) => updateSpeedSetting(p, 'drag', v, unlockParameters))
              }
            />
            <NumberSlider
              id="swirl-speed"
              label="Spiral / Swirl Speed"
              value={state.speed.swirlSpeed}
              min={0}
              max={15}
              step={0.1}
              unlockMax={unlockParameters}
              guide="Spiral / Swirl Speed | Angular vortex spin pulling particles into orbital or tornado trajectories."
              onChange={(v) =>
                onChangeState((p) => updateSpeedSetting(p, 'swirlSpeed', v, unlockParameters))
              }
            />

            <hr className="border-white/10" />

            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-100">
                Emitter Spawn Timing
              </h3>
              <NumberSlider
                id="speed-tab-spawn-speed"
                label="Spawn Speed"
                value={state.emission.spawnSpeed}
                min={0.1}
                max={60}
                step={0.1}
                unit="s"
                unlockMax={unlockParameters}
                guide="Spawn Speed | Emission cycle burst duration in seconds."
                onChange={(v) =>
                  onChangeState((p) => updateEmissionSetting(p, 'spawnSpeed', v, unlockParameters))
                }
              />
              <NumberSlider
                id="speed-tab-spawn-delay"
                label="Spawn Delay"
                value={state.emission.spawnDelay}
                min={0}
                max={60}
                step={0.1}
                unit="s"
                unlockMax={unlockParameters}
                guide="Spawn Delay | Delay interval between particle spawns."
                onChange={(v) =>
                  onChangeState((p) => updateEmissionSetting(p, 'spawnDelay', v, unlockParameters))
                }
              />
            </div>

            <hr className="border-white/10" />

            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-100">
                Player Facing Direction Vector
              </h3>
              <NumberSlider
                id="facing-yaw"
                label="Facing Yaw"
                value={state.speed.facingYaw}
                min={-180}
                max={180}
                step={1}
                unit="°"
                integer
                unlockMax={unlockParameters}
                guide="Facing Yaw | Horizontal aim direction used when Custom Directions -> Facing Direction is checked."
                onChange={(v) =>
                  onChangeState((p) => updateSpeedSetting(p, 'facingYaw', v, unlockParameters))
                }
              />
              <NumberSlider
                id="facing-pitch"
                label="Facing Pitch"
                value={state.speed.facingPitch}
                min={-90}
                max={90}
                step={1}
                unit="°"
                integer
                unlockMax={unlockParameters}
                guide="Facing Pitch | Vertical aim angle used when Facing Direction is active."
                onChange={(v) =>
                  onChangeState((p) => updateSpeedSetting(p, 'facingPitch', v, unlockParameters))
                }
              />
            </div>
          </section>
        )}

        {state.activeLeftTab === 'physics' && (
          <section className="space-y-4">
            <div>
              <h2 className="text-xs font-semibold text-slate-100">Physics Controls</h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Configure block collisions, bounce physics, ghost phase-through, and mob entity targeting.
              </p>
            </div>

            <div className="bg-[#121418] border border-white/10 rounded-md px-3">
              <YesNoSwitch
                id="phys-collide"
                label="Particles Collide"
                description="Particles collide with Minecraft blocks in the world."
                value={state.physics.particlesCollide}
                guide="Particles Collide | Enables physical hit checks against solid blocks and ground."
                onChange={(v) =>
                  onChangeState((p) => updatePhysicsRule(p, 'particlesCollide', v))
                }
              />
              <YesNoSwitch
                id="phys-bounding-box"
                label="Bounding Box"
                description="Particles bounce back from collided blocks. Auto-checks Particles Collide."
                value={state.physics.boundingBox}
                guide="Bounding Box | Reflects particles off collided block faces and entity cages using Bounce Restitution."
                onChange={(v) =>
                  onChangeState((p) => updatePhysicsRule(p, 'boundingBox', v))
                }
              />
              <YesNoSwitch
                id="phys-ghost"
                label="Ghost Particles"
                description="Passes through all blocks. Auto-disables Particles Collide & Bounding Box."
                value={state.physics.ghostParticles}
                guide="Ghost Particles | Disables all physical collisions so particles glide straight through walls and floors."
                onChange={(v) =>
                  onChangeState((p) => updatePhysicsRule(p, 'ghostParticles', v))
                }
              />
              <YesNoSwitch
                id="phys-entity-based"
                label="Entity Based"
                description="Only collide with Mob Entities. Auto-enables Particles Collide & disables Ghost Particles."
                value={state.physics.entityBased}
                guide="Entity Based | Restricts collision detection exclusively to mob entity hitboxes (Steve, Warden, Enderman)."
                onChange={(v) =>
                  onChangeState((p) => updatePhysicsRule(p, 'entityBased', v))
                }
              />
              <YesNoSwitch
                id="phys-skip-through"
                label="Skip Through"
                description="Cuts out particles inside hit blocks/entities so they skip cleanly out the other side."
                value={Boolean(state.physics.skipThrough)}
                guide="Skip Through | Hides particles while inside a collider volume without stopping or bouncing them."
                onChange={(v) =>
                  onChangeState((p) => updatePhysicsRule(p, 'skipThrough', v))
                }
              />
            </div>

            <div className="space-y-3 pt-1">
              <NumberSlider
                id="phys-bounciness"
                label="Bounce Restitution"
                value={state.physics.bounciness}
                min={0}
                max={1}
                step={0.05}
                guide="Bounce Restitution | How much rebound velocity is preserved after hitting a wall or floor."
                onChange={(v) =>
                  onChangeState((p) => ({
                    ...p,
                    physics: { ...p.physics, bounciness: clamp(v, 0, 1) },
                  }))
                }
              />
              <NumberSlider
                id="phys-friction"
                label="Surface Friction"
                value={state.physics.friction}
                min={0}
                max={1}
                step={0.05}
                guide="Surface Friction | Tangential velocity damping applied on contact with surfaces."
                onChange={(v) =>
                  onChangeState((p) => ({
                    ...p,
                    physics: { ...p.physics, friction: clamp(v, 0, 1) },
                  }))
                }
              />
            </div>
          </section>
        )}

        {state.activeLeftTab === 'events' && (
          <section className="space-y-4">
            <div>
              <h2 className="text-xs font-semibold text-slate-100">Custom Events</h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Trigger SFX, child particle spawns, or parameter evolution without writing Molang.
              </p>
            </div>

            {state.sound.muted && (
              <div className="flex items-center justify-between px-3 py-2 rounded bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-200">
                <span>Audio SFX is currently muted</span>
                <button
                  type="button"
                  onClick={() => onChangeState((p) => ({ ...p, sound: { ...p.sound, muted: false } }))}
                  className="px-2 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold cursor-pointer whitespace-nowrap ml-2"
                >
                  Unmute SFX
                </button>
              </div>
            )}

            {/* At Death */}
            <div className="bg-[#121418] border border-white/10 rounded-md p-3 space-y-2.5">
              <h3 className="text-xs font-semibold text-amber-300">At Death</h3>
              {(['playSfx', 'spawnParticle', 'evolve'] as const).map((act) => {
                const item = state.events.atDeath[act];
                const label =
                  act === 'playSfx'
                    ? 'Play SFX'
                    : act === 'spawnParticle'
                      ? 'Spawn Particle'
                      : 'Evolve (Use Other Params)';
                const hasNestedChain = Boolean(
                  item.importedConfig &&
                    (item.importedConfig.events.atSpawn.spawnParticle.enabled ||
                      item.importedConfig.events.atLifetime.spawnParticle.enabled ||
                      item.importedConfig.events.atLifetime.evolve.enabled ||
                      item.importedConfig.events.atDeath.spawnParticle.enabled ||
                      item.importedConfig.events.atDeath.evolve.enabled ||
                      item.importedConfig.events.atCollision.spawnParticle.enabled ||
                      item.importedConfig.events.atCollision.evolve.enabled)
                );
                return (
                  <div key={act} className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.enabled}
                          onChange={(e) => toggleEventAction('atDeath', act, e.target.checked)}
                          className="accent-sky-500"
                        />
                        <span>{label}</span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          triggerEventImport('atDeath', act, act === 'playSfx' ? 'audio' : 'particle')
                        }
                        className="flex items-center gap-1 px-2 py-0.5 text-[11px] bg-[#1b2029] hover:bg-[#252c38] border border-white/10 rounded text-sky-300 cursor-pointer"
                      >
                        <Upload className="w-3 h-3" aria-hidden="true" />
                        <span>Import</span>
                      </button>
                    </div>
                    {item.enabled && (
                      <div className="flex items-center justify-between pl-5 gap-2">
                        {act !== 'playSfx' && item.sourceType === 'imported' ? (
                          <>
                            <span
                              className="text-[11px] font-mono text-emerald-300 truncate"
                              title={item.importedIdentifier || item.name}
                            >
                              JSON: {item.importedIdentifier || item.name}
                              {hasNestedChain ? ' (+Chain)' : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateEventName('atDeath', act, 'Sparkle Burst')}
                              className="px-1.5 py-0.5 text-[10px] bg-[#181c23] hover:bg-white/10 border border-white/10 rounded text-slate-300 shrink-0 cursor-pointer"
                              title="Switch back to a built-in preset"
                            >
                              Use Preset
                            </button>
                          </>
                        ) : (
                          <>
                            <span className="text-[11px] text-slate-400 truncate">
                              {item.sourceType === 'imported' ? `SFX: ${item.name}` : item.name}
                            </span>
                            {act !== 'playSfx' && (
                              <select
                                aria-label={`At Death ${label} preset`}
                                value={item.presetRef || item.name}
                                onChange={(e) => updateEventName('atDeath', act, e.target.value)}
                                className="px-1.5 py-0.5 text-[11px] bg-[#181c23] border border-white/10 rounded text-slate-200"
                              >
                                {FLOW_PRESETS.filter((p) => p !== 'Custom').map((p) => (
                                  <option key={p} value={p}>
                                    {p}
                                  </option>
                                ))}
                              </select>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              {renderExtraSpawns('atDeath', 'At Death')}
            </div>

            {/* At Spawn */}
            <div className="bg-[#121418] border border-white/10 rounded-md p-3 space-y-2.5">
              <h3 className="text-xs font-semibold text-emerald-300">At Spawn</h3>
              {(['playSfx', 'spawnParticle'] as const).map((act) => {
                const item = state.events.atSpawn[act];
                const label = act === 'playSfx' ? 'Play SFX' : 'Spawn Particle';
                const hasNestedChain = Boolean(
                  item.importedConfig &&
                    (item.importedConfig.events.atSpawn.spawnParticle.enabled ||
                      item.importedConfig.events.atLifetime.spawnParticle.enabled ||
                      item.importedConfig.events.atLifetime.evolve.enabled ||
                      item.importedConfig.events.atDeath.spawnParticle.enabled ||
                      item.importedConfig.events.atDeath.evolve.enabled ||
                      item.importedConfig.events.atCollision.spawnParticle.enabled ||
                      item.importedConfig.events.atCollision.evolve.enabled)
                );
                return (
                  <div key={act} className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.enabled}
                          onChange={(e) => toggleEventAction('atSpawn', act, e.target.checked)}
                          className="accent-sky-500"
                        />
                        <span>{label}</span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          triggerEventImport('atSpawn', act, act === 'playSfx' ? 'audio' : 'particle')
                        }
                        className="flex items-center gap-1 px-2 py-0.5 text-[11px] bg-[#1b2029] hover:bg-[#252c38] border border-white/10 rounded text-sky-300 cursor-pointer"
                      >
                        <Upload className="w-3 h-3" aria-hidden="true" />
                        <span>Import</span>
                      </button>
                    </div>
                    {item.enabled && (
                      <div className="flex items-center justify-between pl-5 gap-2">
                        {act !== 'playSfx' && item.sourceType === 'imported' ? (
                          <>
                            <span
                              className="text-[11px] font-mono text-emerald-300 truncate"
                              title={item.importedIdentifier || item.name}
                            >
                              JSON: {item.importedIdentifier || item.name}
                              {hasNestedChain ? ' (+Chain)' : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateEventName('atSpawn', act, 'Sparkles')}
                              className="px-1.5 py-0.5 text-[10px] bg-[#181c23] hover:bg-white/10 border border-white/10 rounded text-slate-300 shrink-0 cursor-pointer"
                              title="Switch back to a built-in preset"
                            >
                              Use Preset
                            </button>
                          </>
                        ) : (
                          <>
                            <span className="text-[11px] text-slate-400 truncate">
                              {item.sourceType === 'imported' ? `SFX: ${item.name}` : item.name}
                            </span>
                            {act !== 'playSfx' && (
                              <select
                                aria-label={`At Spawn ${label} preset`}
                                value={item.presetRef || item.name}
                                onChange={(e) => updateEventName('atSpawn', act, e.target.value)}
                                className="px-1.5 py-0.5 text-[11px] bg-[#181c23] border border-white/10 rounded text-slate-200"
                              >
                                {FLOW_PRESETS.filter((p) => p !== 'Custom').map((p) => (
                                  <option key={p} value={p}>
                                    {p}
                                  </option>
                                ))}
                              </select>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              {renderExtraSpawns('atSpawn', 'At Spawn')}
            </div>

            {/* At Lifetime */}
            <div className="bg-[#121418] border border-white/10 rounded-md p-3 space-y-2.5">
              <h3 className="text-xs font-semibold text-sky-300">At Lifetime</h3>
              {(['playSfx', 'spawnParticle', 'evolve'] as const).map((act) => {
                const item = state.events.atLifetime[act];
                const label =
                  act === 'playSfx'
                    ? 'Play SFX'
                    : act === 'spawnParticle'
                      ? 'Spawn Particle'
                      : 'Evolve (Use Other Params)';
                const hasNestedChain = Boolean(
                  item.importedConfig &&
                    (item.importedConfig.events.atSpawn.spawnParticle.enabled ||
                      item.importedConfig.events.atLifetime.spawnParticle.enabled ||
                      item.importedConfig.events.atLifetime.evolve.enabled ||
                      item.importedConfig.events.atDeath.spawnParticle.enabled ||
                      item.importedConfig.events.atDeath.evolve.enabled ||
                      item.importedConfig.events.atCollision.spawnParticle.enabled ||
                      item.importedConfig.events.atCollision.evolve.enabled)
                );
                return (
                  <div key={act} className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.enabled}
                          onChange={(e) => toggleEventAction('atLifetime', act, e.target.checked)}
                          className="accent-sky-500"
                        />
                        <span>{label}</span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          triggerEventImport('atLifetime', act, act === 'playSfx' ? 'audio' : 'particle')
                        }
                        className="flex items-center gap-1 px-2 py-0.5 text-[11px] bg-[#1b2029] hover:bg-[#252c38] border border-white/10 rounded text-sky-300 cursor-pointer"
                      >
                        <Upload className="w-3 h-3" aria-hidden="true" />
                        <span>Import</span>
                      </button>
                    </div>
                    {item.enabled && (
                      <div className="flex items-center justify-between pl-5 gap-2">
                        {act !== 'playSfx' && item.sourceType === 'imported' ? (
                          <>
                            <span
                              className="text-[11px] font-mono text-emerald-300 truncate"
                              title={item.importedIdentifier || item.name}
                            >
                              JSON: {item.importedIdentifier || item.name}
                              {hasNestedChain ? ' (+Chain)' : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateEventName('atLifetime', act, 'Sparkles')}
                              className="px-1.5 py-0.5 text-[10px] bg-[#181c23] hover:bg-white/10 border border-white/10 rounded text-slate-300 shrink-0 cursor-pointer"
                              title="Switch back to a built-in preset"
                            >
                              Use Preset
                            </button>
                          </>
                        ) : (
                          <>
                            <span className="text-[11px] text-slate-400 truncate">
                              {item.sourceType === 'imported' ? `SFX: ${item.name}` : item.name}
                            </span>
                            {act !== 'playSfx' && (
                              <select
                                aria-label={`At Lifetime ${label} preset`}
                                value={item.presetRef || item.name}
                                onChange={(e) => updateEventName('atLifetime', act, e.target.value)}
                                className="px-1.5 py-0.5 text-[11px] bg-[#181c23] border border-white/10 rounded text-slate-200"
                              >
                                {FLOW_PRESETS.filter((p) => p !== 'Custom').map((p) => (
                                  <option key={p} value={p}>
                                    {p}
                                  </option>
                                ))}
                              </select>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              <NumberSlider
                id="lifetime-trigger"
                label="Trigger Point"
                value={Math.round(state.events.atLifetime.triggerProgress * 100)}
                min={10}
                max={95}
                step={5}
                unit="%"
                onChange={(v) =>
                  onChangeState((p) => ({
                    ...p,
                    events: {
                      ...p.events,
                      atLifetime: {
                        ...p.events.atLifetime,
                        triggerProgress: clamp(v / 100, 0.1, 0.95),
                      },
                    },
                  }))
                }
              />
              {renderExtraSpawns('atLifetime', 'At Lifetime')}
            </div>

            {/* At Collision */}
            <div className="bg-[#121418] border border-white/10 rounded-md p-3 space-y-2.5">
              <h3 className="text-xs font-semibold text-rose-300">At Collision</h3>
              {(['playSfx', 'spawnParticle', 'evolve'] as const).map((act) => {
                const item = state.events.atCollision[act];
                const label =
                  act === 'playSfx'
                    ? 'Play SFX'
                    : act === 'spawnParticle'
                      ? 'Spawn Particle'
                      : 'Evolve (Use Other Params)';
                const hasNestedChain = Boolean(
                  item.importedConfig &&
                    (item.importedConfig.events.atSpawn.spawnParticle.enabled ||
                      item.importedConfig.events.atLifetime.spawnParticle.enabled ||
                      item.importedConfig.events.atLifetime.evolve.enabled ||
                      item.importedConfig.events.atDeath.spawnParticle.enabled ||
                      item.importedConfig.events.atDeath.evolve.enabled ||
                      item.importedConfig.events.atCollision.spawnParticle.enabled ||
                      item.importedConfig.events.atCollision.evolve.enabled)
                );
                return (
                  <div key={act} className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.enabled}
                          onChange={(e) => toggleEventAction('atCollision', act, e.target.checked)}
                          className="accent-sky-500"
                        />
                        <span>{label}</span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          triggerEventImport('atCollision', act, act === 'playSfx' ? 'audio' : 'particle')
                        }
                        className="flex items-center gap-1 px-2 py-0.5 text-[11px] bg-[#1b2029] hover:bg-[#252c38] border border-white/10 rounded text-sky-300 cursor-pointer"
                      >
                        <Upload className="w-3 h-3" aria-hidden="true" />
                        <span>Import</span>
                      </button>
                    </div>
                    {item.enabled && (
                      <div className="flex items-center justify-between pl-5 gap-2">
                        {act !== 'playSfx' && item.sourceType === 'imported' ? (
                          <>
                            <span
                              className="text-[11px] font-mono text-emerald-300 truncate"
                              title={item.importedIdentifier || item.name}
                            >
                              JSON: {item.importedIdentifier || item.name}
                              {hasNestedChain ? ' (+Chain)' : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateEventName('atCollision', act, 'Grind Sparkle')}
                              className="px-1.5 py-0.5 text-[10px] bg-[#181c23] hover:bg-white/10 border border-white/10 rounded text-slate-300 shrink-0 cursor-pointer"
                              title="Switch back to a built-in preset"
                            >
                              Use Preset
                            </button>
                          </>
                        ) : (
                          <>
                            <span className="text-[11px] text-slate-400 truncate">
                              {item.sourceType === 'imported' ? `SFX: ${item.name}` : item.name}
                            </span>
                            {act !== 'playSfx' && (
                              <select
                                aria-label={`At Collision ${label} preset`}
                                value={item.presetRef || item.name}
                                onChange={(e) => updateEventName('atCollision', act, e.target.value)}
                                className="px-1.5 py-0.5 text-[11px] bg-[#181c23] border border-white/10 rounded text-slate-200"
                              >
                                {FLOW_PRESETS.filter((p) => p !== 'Custom').map((p) => (
                                  <option key={p} value={p}>
                                    {p}
                                  </option>
                                ))}
                              </select>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              {(state.events.atCollision.playSfx.enabled ||
                state.events.atCollision.spawnParticle.enabled ||
                state.events.atCollision.evolve.enabled) &&
                (!state.physics.particlesCollide || state.physics.ghostParticles) && (
                  <div className="flex items-center justify-between pt-1.5 border-t border-white/5 text-[11px] text-rose-200">
                    <span>Collision physics is off</span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeState((p) => updatePhysicsRule(p, 'particlesCollide', true))
                      }
                      className="px-2 py-0.5 rounded bg-rose-500 hover:bg-rose-400 text-slate-950 font-semibold cursor-pointer whitespace-nowrap ml-2"
                    >
                      Enable Collide
                    </button>
                  </div>
                )}
              {renderExtraSpawns('atCollision', 'At Collision')}
            </div>

            <hr className="border-white/10" />

            {/* Advanced Events */}
            <div className="space-y-3">
              <h2 className="text-xs font-semibold text-slate-100">Advanced Events</h2>
              <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                <span>Expire Particle on Contact</span>
                <input
                  type="checkbox"
                  checked={state.events.advanced.killOnCollision}
                  onChange={(e) =>
                    onChangeState((p) => ({
                      ...p,
                      events: {
                        ...p.events,
                        advanced: {
                          ...p.events.advanced,
                          killOnCollision: e.target.checked,
                        },
                      },
                    }))
                  }
                  className="accent-sky-500"
                />
              </label>
              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] font-medium text-slate-200 block">
                  Chain Spawn Origin
                </span>
                <div
                  role="group"
                  aria-label="Vanilla Chain Spawn Origin"
                  className="grid grid-cols-2 gap-1 p-0.5 rounded bg-[#0c0e12] border border-white/10"
                >
                  <button
                    type="button"
                    id="vanilla-spawn-source-emitter"
                    aria-pressed={(state.events.advanced.spawnSource ?? 'emitter') === 'emitter'}
                    onClick={() =>
                      onChangeState((p) => ({
                        ...p,
                        events: {
                          ...p.events,
                          advanced: {
                            ...p.events.advanced,
                            spawnSource: 'emitter',
                          },
                        },
                      }))
                    }
                    className={`py-1 px-2 text-[10.5px] font-semibold rounded cursor-pointer transition-colors ${
                      (state.events.advanced.spawnSource ?? 'emitter') === 'emitter'
                        ? 'bg-sky-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    From Emitter
                  </button>
                  <button
                    type="button"
                    id="vanilla-spawn-source-particles"
                    aria-pressed={state.events.advanced.spawnSource === 'particles'}
                    onClick={() =>
                      onChangeState((p) => ({
                        ...p,
                        events: {
                          ...p.events,
                          advanced: {
                            ...p.events.advanced,
                            spawnSource: 'particles',
                          },
                        },
                      }))
                    }
                    className={`py-1 px-2 text-[10.5px] font-semibold rounded cursor-pointer transition-colors ${
                      state.events.advanced.spawnSource === 'particles'
                        ? 'bg-sky-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    From Particles
                  </button>
                </div>
              </div>
              <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                <span>Inherit Velocity on Evolve</span>
                <input
                  type="checkbox"
                  checked={state.events.advanced.chainChildOnEvolve}
                  onChange={(e) =>
                    onChangeState((p) => ({
                      ...p,
                      events: {
                        ...p.events,
                        advanced: {
                          ...p.events.advanced,
                          chainChildOnEvolve: e.target.checked,
                        },
                      },
                    }))
                  }
                  className="accent-sky-500"
                />
              </label>
              <NumberSlider
                id="adv-bounce-count"
                label="Trigger on Bounce Count"
                value={state.events.advanced.triggerOnBounceCount}
                min={0}
                max={10}
                step={1}
                integer
                unlockMax={unlockParameters}
                hint="0 disables bounce-count filtering"
                onChange={(v) =>
                  onChangeState((p) => ({
                    ...p,
                    events: {
                      ...p.events,
                      advanced: {
                        ...p.events.advanced,
                        triggerOnBounceCount: Math.round(clamp(v, 0, unlockParameters ? 999 : 10)),
                      },
                    },
                  }))
                }
              />

              {recentEvents.length > 0 && (
                <div className="bg-[#121418] border border-white/10 rounded p-2 space-y-1">
                  <span className="text-[11px] font-medium text-slate-400 block">
                    Triggered Events
                  </span>
                  {recentEvents.slice(0, 4).map((ev, idx) => (
                    <div key={idx} className="text-[11px] font-mono text-slate-300 truncate">
                      {ev}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {state.activeLeftTab === 'location' && (
          <section className="space-y-4">
            <div data-guide="World Direction (XYZ) | Moves the Locator Spawner in world blocks or orbits it continuously around the origin.">
              <h2 className="text-xs font-semibold text-slate-100">
                World Direction (XYZ)
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Moves the Locator Spawner directly in world coordinates.
              </p>
            </div>

            <div
              className="space-y-2"
              data-guide="World Position (XYZ) | Sets exact emitter origin coordinates in Minecraft blocks."
            >
              {(['x', 'y', 'z'] as const).map((axis) => (
                <div key={axis} className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={`locator-${axis}`}
                    className="text-[11px] font-mono text-slate-300 uppercase"
                  >
                    {axis} (Blocks)
                  </label>
                  <NumericInputWithSteppers
                    id={`locator-${axis}`}
                    ariaLabel={`Locator ${axis.toUpperCase()} blocks`}
                    value={state.location[axis]}
                    min={-999}
                    max={999}
                    step={0.1}
                    accent="sky"
                    onChange={(val) =>
                      onChangeState((p) => ({
                        ...p,
                        location: { ...p.location, [axis]: val },
                      }))
                    }
                  />
                </div>
              ))}
            </div>

            <div className="bg-[#121418] border border-white/10 rounded-md px-3 space-y-2 pb-2">
              <YesNoSwitch
                id="orbit-around-origin"
                label="Orbit Around Origin"
                description="Revolves the particle emitter circularly around world X=0, Z=0."
                value={state.location.orbitAroundOrigin}
                guide="Orbit Around Origin | Continuously orbits the emitter spawner around the world origin (0, Y, 0) at your chosen radius and angular speed."
                onChange={(v) =>
                  onChangeState((p) => ({
                    ...p,
                    location: { ...p.location, orbitAroundOrigin: v },
                  }))
                }
              />
              {state.location.orbitAroundOrigin && (
                <div className="space-y-2.5 pt-1">
                  <div
                    className="space-y-1.5"
                    data-guide="Orbit Directions | Choose the orbital path geometry: Circular (Horizontal), Circular (Vertical), X Orbit, Cross Orbit (+), Square Orbit, or Triangular Orbit (4-Face Prism)."
                  >
                    <span className="text-xs font-medium text-slate-200 block">
                      Orbit Directions
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {ORBIT_STYLE_OPTIONS.map((opt) => {
                        const active = state.location.orbitStyle === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            data-guide={opt.guide}
                            onClick={() =>
                              onChangeState((p) => ({
                                ...p,
                                location: { ...p.location, orbitStyle: opt.id },
                              }))
                            }
                            className={`px-2 py-1.5 text-left rounded border transition-colors cursor-pointer ${
                              active
                                ? 'bg-sky-500/20 border-sky-400 text-sky-200 font-semibold'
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
                    id="vanilla-orbit-wave"
                    label="Wave Orbit"
                    description="Adds subtle unsteady harmonic waving along the orbit path."
                    value={state.location.orbitWave}
                    guide="Wave Orbit | Adds subtle multi-frequency waving oscillation perpendicular and vertical to the chosen orbit direction."
                    onChange={(v) =>
                      onChangeState((p) => ({
                        ...p,
                        location: { ...p.location, orbitWave: v },
                      }))
                    }
                  />
                  <NumberSlider
                    id="vanilla-orbit-radius"
                    label="Orbit Radius"
                    value={state.location.orbitRadius}
                    min={0.2}
                    max={8.0}
                    step={0.1}
                    unit="b"
                    unlockMax={unlockParameters}
                    guide="Orbit Radius | Distance in blocks from world center (0, 0) while orbiting."
                    onChange={(v) =>
                      onChangeState((p) => ({
                        ...p,
                        location: {
                          ...p.location,
                          orbitRadius: clamp(v, 0.2, unlockParameters ? 999 : 8.0),
                        },
                      }))
                    }
                  />
                  <NumberSlider
                    id="vanilla-orbit-speed"
                    label="Orbit Speed"
                    value={state.location.orbitSpeed}
                    min={-12}
                    max={12}
                    step={0.2}
                    unlockMax={unlockParameters}
                    guide="Orbit Speed | Angular speed in radians/second; negative reverses clockwise/counter-clockwise orbit."
                    onChange={(v) =>
                      onChangeState((p) => ({
                        ...p,
                        location: {
                          ...p.location,
                          orbitSpeed: clamp(
                            v,
                            unlockParameters ? -999 : -12,
                            unlockParameters ? 999 : 12
                          ),
                        },
                      }))
                    }
                  />
                </div>
              )}
            </div>

            <button
              type="button"
              data-guide="Reset Locator | Returns the emitter back to (0, 1.5, 0) with zero rotation and disables orbit."
              onClick={() =>
                onChangeState((p) => ({
                  ...p,
                  location: {
                    ...p.location,
                    x: 0,
                    y: 1.5,
                    z: 0,
                    rotX: 0,
                    rotY: 0,
                    rotZ: 0,
                    orbitAroundOrigin: false,
                    orbitStyle: 'circular_horizontal',
                    orbitWave: false,
                  },
                }))
              }
              className="w-full py-1.5 text-xs font-medium bg-[#121418] hover:bg-white/5 border border-white/10 rounded text-slate-300 cursor-pointer"
            >
              Reset Locator to Origin (0, 1.5, 0)
            </button>

            <hr className="border-white/10" />

            {/* World Direction 6-Axis */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-slate-100">
                    World Direction 6-Axis
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Moves locator spawner along cardinal 3D axes
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <label htmlFor="step-4-axis" className="text-[11px] text-slate-400">
                    Blocks
                  </label>
                  <NumericInputWithSteppers
                    id="step-4-axis"
                    ariaLabel="6-axis step size in blocks"
                    value={state.location.step4Axis}
                    min={0.1}
                    max={unlockParameters ? 999 : 100}
                    step={0.1}
                    accent="sky"
                    highlightUnlocked={Boolean(unlockParameters && state.location.step4Axis > 100)}
                    onChange={(v) =>
                      onChangeState((p) => ({
                        ...p,
                        location: {
                          ...p.location,
                          step4Axis: clamp(v, 0.1, unlockParameters ? 999 : 100),
                        },
                      }))
                    }
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { dir: 'Left', label: 'Left (-X)', icon: ArrowLeft },
                    { dir: 'Right', label: 'Right (+X)', icon: ArrowRight },
                    { dir: 'Up', label: 'Up (+Y)', icon: ArrowUp },
                    { dir: 'Down', label: 'Down (-Y)', icon: ArrowDown },
                    { dir: 'Forward', label: 'Forward (+Z)', icon: ArrowUp },
                    { dir: 'Backward', label: 'Backward (-Z)', icon: ArrowDown },
                  ] as { dir: SixAxisDirection; label: string; icon: React.ComponentType<{ className?: string }> }[]
                ).map(({ dir, label, icon: Icon }) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => onChangeState((p) => moveLocator6Axis(p, dir))}
                    className="flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-medium bg-[#121418] hover:bg-sky-500/15 hover:border-sky-400 border border-white/10 rounded text-slate-200 transition-colors cursor-pointer"
                    title={label}
                  >
                    <Icon className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                    <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>
            </div>

            <hr className="border-white/10" />

            {/* World Direction Corner Axis */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-100">
                  World Direction (Corner Axis)
                </h3>
                <div className="flex items-center gap-1.5 shrink-0">
                  <label htmlFor="step-corner-axis" className="text-[11px] text-slate-400">
                    Blocks
                  </label>
                  <NumericInputWithSteppers
                    id="step-corner-axis"
                    ariaLabel="Corner-axis step size in blocks"
                    value={state.location.stepCornerAxis}
                    min={0.1}
                    max={unlockParameters ? 999 : 100}
                    step={0.1}
                    accent="sky"
                    highlightUnlocked={Boolean(unlockParameters && state.location.stepCornerAxis > 100)}
                    onChange={(v) =>
                      onChangeState((p) => ({
                        ...p,
                        location: {
                          ...p.location,
                          stepCornerAxis: clamp(v, 0.1, unlockParameters ? 999 : 100),
                        },
                      }))
                    }
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { dir: 'Left Up', icon: ArrowUpLeft },
                    { dir: 'Right Up', icon: ArrowUpRight },
                    { dir: 'Left Down', icon: ArrowDownLeft },
                    { dir: 'Right Down', icon: ArrowDownRight },
                  ] as { dir: CornerAxisDirection; icon: React.ComponentType<{ className?: string }> }[]
                ).map(({ dir, icon: Icon }) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => onChangeState((p) => moveLocatorCornerAxis(p, dir))}
                    className="flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-medium bg-[#121418] hover:bg-sky-500/15 hover:border-sky-400 border border-white/10 rounded text-slate-200 transition-colors cursor-pointer"
                  >
                    <Icon className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                    <span>Move {dir}</span>
                  </button>
                ))}
              </div>
            </div>

            <hr className="border-white/10" />

            {/* Emitter XYZ Gizmo Rotation */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-100">
                Emitter Axis Rotation (Gizmo)
              </h3>
              {(['rotX', 'rotY', 'rotZ'] as const).map((rotKey) => (
                <NumberSlider
                  key={rotKey}
                  id={`locator-${rotKey}`}
                  label={rotKey.replace('rot', 'Axis ')}
                  value={Math.round(state.location[rotKey])}
                  min={-180}
                  max={180}
                  step={1}
                  unit="°"
                  integer
                  unlockMax={unlockParameters}
                  onChange={(v) =>
                    onChangeState((p) => ({
                      ...p,
                      location: {
                        ...p.location,
                        [rotKey]: clamp(
                          v,
                          unlockParameters ? -999 : -180,
                          unlockParameters ? 999 : 180
                        ),
                      },
                    }))
                  }
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </aside>
  );
};
