import React, { useRef, useState } from 'react';
import {
  Box,
  ChevronDown,
  ChevronRight,
  Droplets,
  GitBranch,
  Layers,
  Plus,
  ShieldAlert,
  Trash2,
  Upload,
  Wind,
} from 'lucide-react';
import { FLOW_PRESETS, ParticleProjectState } from '../types/particle';
import { VFX_PRESETS, VfxProjectState } from '../types/vfx';
import {
  SANDSTORM_CORE_PRESETS,
  SandstormCollideTarget,
  SandstormCorePresetName,
  SandstormCustomMeshDirection,
  SandstormEmitterShape,
  SandstormEventsConfig,
  SandstormFlowType,
  SandstormHitboxBehavior,
  SandstormLeftTab,
  SandstormProjectState,
  SandstormTriggerAction,
  SandstormTriggerKind,
  SandstormTriggerNode,
} from '../types/sandstorm';
import {
  CUSTOM_MESH_AUTO_SEGMENT_LEN,
  DEFAULT_SANDSTORM_ADVANCED_EVENTS,
  clampSandstormNumber,
  countSandstormTreeNodes,
  createDefaultCustomMesh,
  createEmptySandstormEvents,
  getCustomMeshDirectionVector,
  getSegmentDimensions,
} from '../engine/sandstormPresets';
import { parseSnowstormJson } from '../engine/snowstormImport';
import { parseVfxJson } from '../engine/vfxImport';
import { parseSandstormModJson } from '../engine/sandstormExport';
import { BUILTIN_SOUNDS } from '../utils/soundSynth';
import { NumericInputWithSteppers } from './NumericInputWithSteppers';

interface SandstormLeftSidebarProps {
  state: SandstormProjectState;
  particleLibrary?: Record<string, ParticleProjectState>;
  vfxLibrary?: Record<string, VfxProjectState>;
  onChangeState: (updater: (prev: SandstormProjectState) => SandstormProjectState) => void;
  onRegisterLibraryParticle?: (cfg: ParticleProjectState) => void;
  onRegisterLibraryVfx?: (cfg: VfxProjectState) => void;
  recentEvents: string[];
  unlockParameters?: boolean;
}

const TABS: { id: SandstormLeftTab; label: string; guide: string; icon: React.ReactNode }[] = [
  { id: 'emitter', label: 'Emitter', guide: 'Emitter Tab | Switch Particle Mesh, Emitter Shape, Custom Mesh segments, bounding cage, and emission lifecycle.', icon: <Box className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: 'fluid', label: 'Fluid', guide: 'Fluid Tab | Tune liquid metaball viscosity, surface tension, radius, opacity, rim glow, and stylized distortion.', icon: <Droplets className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: 'motion', label: 'Motion', guide: 'Motion Tab | Control static lock, cage flow direction, velocity, particle rotation lock, drag, truncate segments, and forces.', icon: <Wind className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: 'collision', label: 'Collide', guide: 'Collide Tab | Configure hitbox contact behavior, collider targets, bounce elasticity, pool spread, and origin location.', icon: <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: 'events', label: 'Events', guide: 'Events Tab | Chain SFX, .particle.json bursts, Blockstorm .vfx.json, or Sandstorm FX across At Spawn, At Lifetime, At Collision, and At Death.', icon: <GitBranch className="w-3.5 h-3.5" aria-hidden="true" /> },
];

const EMITTER_SHAPES: { id: SandstormEmitterShape; label: string; sub: string }[] = [
  { id: 'box', label: 'Box', sub: 'Volume' },
  { id: 'sphere', label: 'Sphere', sub: 'Orb' },
  { id: 'cone', label: 'Cone', sub: 'Stream' },
  { id: 'ring', label: 'Ring', sub: 'Wave' },
  { id: 'mesh', label: 'Mesh', sub: 'Custom' },
  { id: 'cylinder', label: 'Cylinder', sub: 'Tube' },
  { id: 'hemisphere', label: 'Hemisphere', sub: 'Dome' },
  { id: 'octahedron', label: 'Octahedron', sub: 'Diamond' },
  { id: 'hexagon_cylinder', label: 'Hexagon Cylinder', sub: 'Hex Prism' },
  { id: 'hexagram', label: 'Hexagram', sub: '6-Star' },
  { id: 'spiral', label: 'Spiral', sub: 'Helix' },
  { id: 'star', label: 'Star', sub: '5-Point' },
];

const FLOW_TYPES: { id: SandstormFlowType; label: string }[] = [
  { id: 'default', label: 'Default' },
  { id: 'root_to_tail', label: 'Root To Tail' },
  { id: 'tail_to_root', label: 'Tail To Root' },
];

const HITBOX_BEHAVIORS: { id: SandstormHitboxBehavior; label: string; sub: string }[] = [
  { id: 'splat_pool', label: 'Splat & Pool', sub: 'Liquid Ooze' },
  { id: 'bounce', label: 'Bounce', sub: 'Elastic' },
  { id: 'stop', label: 'Stop', sub: 'Stick' },
  { id: 'pass', label: 'Pass Through', sub: 'No Clip' },
];

const COLLIDE_TARGETS: { id: SandstormCollideTarget; label: string }[] = [
  { id: 'both', label: 'Blocks & Entities' },
  { id: 'blocks', label: 'Blocks Only' },
  { id: 'entities', label: 'Entities Only' },
  { id: 'none', label: 'None' },
];

const TRIGGER_KINDS: SandstormTriggerKind[] = ['atSpawn', 'atLifetime', 'atCollision', 'atDeath'];

const TRIGGER_META: Record<
  SandstormTriggerKind,
  {
    label: string;
    short: string;
    color: string;
    bg: string;
    actions: SandstormTriggerAction[];
  }
> = {
  atSpawn: {
    label: 'At Spawn',
    short: 'Spawn',
    color: 'text-emerald-300',
    bg: 'bg-emerald-500/15 border-emerald-400/30',
    actions: ['playSfx', 'spawnParticle'],
  },
  atLifetime: {
    label: 'At Lifetime',
    short: 'Lifetime',
    color: 'text-amber-300',
    bg: 'bg-amber-500/15 border-amber-400/30',
    actions: ['playSfx', 'spawnParticle', 'evolve'],
  },
  atCollision: {
    label: 'At Collision',
    short: 'Collide',
    color: 'text-rose-300',
    bg: 'bg-rose-500/15 border-rose-400/30',
    actions: ['playSfx', 'spawnParticle', 'evolve'],
  },
  atDeath: {
    label: 'At Death',
    short: 'Death',
    color: 'text-sky-300',
    bg: 'bg-sky-500/15 border-sky-400/30',
    actions: ['playSfx', 'spawnParticle', 'evolve'],
  },
};

const ACTION_LABELS: Record<SandstormTriggerAction, string> = {
  playSfx: 'Play SFX',
  spawnParticle: 'Spawn Particle',
  evolve: 'Evolve',
};

interface YesNoSwitchProps {
  id: string;
  label: string;
  description?: string;
  guide?: string;
  value: boolean;
  compact?: boolean;
  onChange: (next: boolean) => void;
}

const AmberYesNoSwitch: React.FC<YesNoSwitchProps> = ({
  id,
  label,
  description,
  guide,
  value,
  compact = false,
  onChange,
}) => {
  if (compact) {
    return (
      <div
        className="inline-flex rounded bg-[#121418] p-0.5 border border-white/10 shrink-0"
        role="group"
        aria-label={label}
        data-guide={guide}
      >
        <button
          id={id}
          type="button"
          aria-pressed={value}
          onClick={() => onChange(true)}
          className={`px-1.5 py-0.5 text-[9.5px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
            value ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Yes
        </button>
        <button
          type="button"
          aria-pressed={!value}
          onClick={() => onChange(false)}
          className={`px-1.5 py-0.5 text-[9.5px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
            !value ? 'bg-slate-700 text-slate-100' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          No
        </button>
      </div>
    );
  }

  return (
    <div className="py-2.5 border-b border-white/5 last:border-b-0" data-guide={guide}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <label htmlFor={id} className="text-xs font-semibold text-slate-100 block">
            {label}
          </label>
          {description && (
            <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{description}</p>
          )}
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
              value ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Yes
          </button>
          <button
            type="button"
            aria-pressed={!value}
            onClick={() => onChange(false)}
            className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
              !value ? 'bg-slate-700 text-slate-100' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            No
          </button>
        </div>
      </div>
    </div>
  );
};

interface SliderRowProps {
  id: string;
  label: string;
  guide?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  integer?: boolean;
  unlockMax?: boolean;
  disabled?: boolean;
  onChange: (next: number) => void;
}

const AmberSliderRow: React.FC<SliderRowProps> = ({
  id,
  label,
  guide,
  value,
  min,
  max,
  step,
  unit = '',
  integer = false,
  unlockMax = false,
  disabled = false,
  onChange,
}) => {
  const numMin = unlockMax && min < 0 ? -999 : min;
  const numMax = unlockMax ? (max >= 999 ? 10000 : 999) : max;
  const sliderVal = Math.min(max, Math.max(min, value));
  return (
    <div className={`space-y-1 ${disabled ? 'opacity-45 pointer-events-none' : ''}`} data-guide={guide}>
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
          accent="amber"
          highlightUnlocked={Boolean(unlockMax && (value > max || value < min))}
          integer={integer}
          onChange={(v) => onChange(clampSandstormNumber(v, min, max, unlockMax))}
        />
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={sliderVal}
        disabled={disabled}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full accent-amber-400 cursor-pointer"
      />
    </div>
  );
};

// Pure recursive helpers for updating trigger chain tree nodes
function updateNodeInEvents(
  events: SandstormEventsConfig,
  targetId: string,
  updater: (node: SandstormTriggerNode) => SandstormTriggerNode | null
): SandstormEventsConfig {
  const mapList = (list: SandstormTriggerNode[]) =>
    list
      .map((node) => {
        if (node.id === targetId) {
          return updater(node);
        }
        if (node.children) {
          return { ...node, children: updateNodeInEvents(node.children, targetId, updater) };
        }
        return node;
      })
      .filter((x): x is SandstormTriggerNode => x !== null);

  return {
    atSpawn: mapList(events.atSpawn),
    atLifetime: mapList(events.atLifetime),
    atCollision: mapList(events.atCollision),
    atDeath: mapList(events.atDeath),
    advanced: events.advanced ?? { ...DEFAULT_SANDSTORM_ADVANCED_EVENTS },
  };
}

function addChildInEvents(
  events: SandstormEventsConfig,
  parentId: string | null,
  kind: SandstormTriggerKind,
  newNode: SandstormTriggerNode
): SandstormEventsConfig {
  if (parentId === null) {
    return {
      ...events,
      [kind]: [...events[kind], newNode],
    };
  }
  return updateNodeInEvents(events, parentId, (node) => {
    const ch = node.children || createEmptySandstormEvents();
    return {
      ...node,
      children: {
        ...ch,
        [kind]: [...ch[kind], newNode],
      },
    };
  });
}

interface TriggerNodeCardProps {
  node: SandstormTriggerNode;
  kind: SandstormTriggerKind;
  depth: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onUpdate: (id: string, updater: (n: SandstormTriggerNode) => SandstormTriggerNode | null) => void;
  onAddChild: (parentId: string, kind: SandstormTriggerKind) => void;
}

const TriggerNodeCard: React.FC<TriggerNodeCardProps> = ({
  node,
  kind,
  depth,
  selectedId,
  onSelect,
  onUpdate,
  onAddChild,
}) => {
  const [expanded, setExpanded] = useState(true);
  const meta = TRIGGER_META[kind];
  const isSelected = selectedId === node.id;
  const childCount = node.children ? countSandstormTreeNodes(node.children) : 0;

  return (
    <div className="space-y-1.5">
      <div
        className={`rounded-md border p-2 transition-colors ${
          isSelected
            ? 'bg-[#1f242e] border-amber-400/75'
            : 'bg-[#121418] border-white/10 hover:border-white/25'
        }`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={() => {
              onSelect(node.id);
              setExpanded((prev) => !prev);
            }}
            className="flex items-center gap-1.5 min-w-0 overflow-hidden text-left flex-1 cursor-pointer"
          >
            {childCount > 0 || isSelected ? (
              expanded ? (
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              )
            ) : (
              <Layers className="w-3 h-3 text-amber-400/70 shrink-0" aria-hidden="true" />
            )}
            <span
              title={node.name}
              className="text-[11px] font-mono font-semibold text-slate-100 truncate min-w-0 leading-tight"
            >
              {node.name}
            </span>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <AmberYesNoSwitch
              id={`ss-node-enable-${node.id}`}
              label={`Enable ${node.name}`}
              value={node.enabled}
              compact
              onChange={(next) => onUpdate(node.id, (n) => ({ ...n, enabled: next }))}
            />
            <button
              type="button"
              aria-label={`Delete ${node.name}`}
              onClick={() => onUpdate(node.id, () => null)}
              className="p-0.5 text-slate-400 hover:text-rose-400 cursor-pointer"
              title="Remove trigger node"
            >
              <Trash2 className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400 font-mono tabular-nums">
          <span
            className={`text-[9.5px] font-medium px-1.5 py-0.5 rounded border leading-none ${meta.bg} ${meta.color}`}
          >
            {meta.short}
          </span>
          <span className="text-amber-200/90">{ACTION_LABELS[node.action]}</span>
          <span aria-hidden="true">·</span>
          <span>
            {node.action === 'playSfx'
              ? node.sfxPreset || 'pop'
              : `${node.preset} · ${node.particleCount} pts`}
          </span>
          {kind === 'atLifetime' && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                {node.triggerPoint !== undefined
                  ? `${Math.round(node.triggerPoint * 100)}%`
                  : `${node.delaySec.toFixed(2)}s`}
              </span>
            </>
          )}
          {node.snapToGround && node.action !== 'playSfx' && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-amber-300">Ground Snap</span>
            </>
          )}
        </div>

        {isSelected && (
          <div className="mt-2.5 pt-2.5 border-t border-white/10 space-y-2 text-[11px]">
            <div className="grid grid-cols-2 gap-1.5">
              <label className="space-y-0.5">
                <span className="text-slate-400">Name</span>
                <input
                  type="text"
                  value={node.name}
                  onChange={(e) => onUpdate(node.id, (n) => ({ ...n, name: e.target.value }))}
                  className="w-full px-1.5 py-1 bg-[#171a20] border border-white/15 rounded text-slate-100 font-mono text-[11px] focus:outline-none focus:border-amber-400"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-slate-400">Action</span>
                <select
                  aria-label={`${node.name} action`}
                  value={node.action}
                  onChange={(e) =>
                    onUpdate(node.id, (n) => ({
                      ...n,
                      action: e.target.value as SandstormTriggerAction,
                      sfxPreset: n.sfxPreset || 'sparkle',
                    }))
                  }
                  className="w-full px-1.5 py-1 bg-[#171a20] border border-white/15 rounded text-slate-100 text-[11px] focus:outline-none focus:border-amber-400"
                >
                  {meta.actions.map((act) => (
                    <option key={act} value={act}>
                      {ACTION_LABELS[act]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {node.action === 'playSfx' ? (
              <label className="space-y-0.5 block">
                <span className="text-slate-400">Sound Preset</span>
                <select
                  aria-label={`${node.name} sound preset`}
                  value={node.sfxPreset || BUILTIN_SOUNDS[0]?.id || 'pop'}
                  onChange={(e) =>
                    onUpdate(node.id, (n) => ({ ...n, sfxPreset: e.target.value }))
                  }
                  className="w-full px-1.5 py-1 bg-[#171a20] border border-white/15 rounded text-slate-100 text-[11px] focus:outline-none focus:border-amber-400"
                >
                  {BUILTIN_SOUNDS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <>
                <label className="space-y-0.5 block">
                  <span className="text-slate-400">Preset</span>
                  <select
                    aria-label={`${node.name} preset`}
                    value={node.preset}
                    onChange={(e) => onUpdate(node.id, (n) => ({ ...n, preset: e.target.value }))}
                    className="w-full px-1.5 py-1 bg-[#171a20] border border-white/15 rounded text-slate-100 text-[11px] focus:outline-none focus:border-amber-400"
                  >
                    {SANDSTORM_CORE_PRESETS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-3 gap-1.5">
                  <label className="space-y-0.5">
                    <span className="text-slate-400">Count</span>
                    <input
                      type="number"
                      min={1}
                      max={80}
                      value={node.particleCount}
                      onChange={(e) =>
                        onUpdate(node.id, (n) => ({
                          ...n,
                          particleCount: Math.max(
                            1,
                            Math.min(80, Math.round(Number(e.target.value) || 1))
                          ),
                        }))
                      }
                      className="w-full px-1.5 py-1 bg-[#171a20] border border-white/15 rounded text-slate-100 font-mono text-[11px] tabular-nums"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-slate-400">Scale ×</span>
                    <input
                      type="number"
                      min={0.2}
                      max={3}
                      step={0.1}
                      value={node.scaleMultiplier}
                      onChange={(e) =>
                        onUpdate(node.id, (n) => ({
                          ...n,
                          scaleMultiplier: Math.max(0.2, Math.min(3, Number(e.target.value) || 1)),
                        }))
                      }
                      className="w-full px-1.5 py-1 bg-[#171a20] border border-white/15 rounded text-slate-100 font-mono text-[11px] tabular-nums"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-slate-400">Delay s</span>
                    <input
                      type="number"
                      min={0}
                      max={5}
                      step={0.05}
                      value={node.delaySec}
                      onChange={(e) =>
                        onUpdate(node.id, (n) => ({
                          ...n,
                          delaySec: Math.max(0, Math.min(5, Number(e.target.value) || 0)),
                          triggerPoint: undefined,
                        }))
                      }
                      className="w-full px-1.5 py-1 bg-[#171a20] border border-white/15 rounded text-slate-100 font-mono text-[11px] tabular-nums"
                    />
                  </label>
                </div>
              </>
            )}

            {kind === 'atLifetime' && (
              <div className="space-y-1 pt-0.5">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-slate-300 font-medium">Trigger Point</span>
                  <span className="font-mono text-amber-300 tabular-nums">
                    {((node.triggerPoint ?? 0.5) * 100).toFixed(0)}%
                  </span>
                </div>
                <input
                  type="range"
                  aria-label={`${node.name} trigger point`}
                  min={0}
                  max={1}
                  step={0.02}
                  value={node.triggerPoint ?? 0.5}
                  onChange={(e) =>
                    onUpdate(node.id, (n) => ({
                      ...n,
                      triggerPoint: parseFloat(e.target.value),
                    }))
                  }
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>
            )}

            {node.action !== 'playSfx' && (
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-slate-300">Snap to Ground</span>
                  <AmberYesNoSwitch
                    id={`ss-node-snap-${node.id}`}
                    label={`${node.name} snap to ground`}
                    value={Boolean(node.snapToGround)}
                    compact
                    onChange={(next) =>
                      onUpdate(node.id, (n) => ({ ...n, snapToGround: next }))
                    }
                  />
                </div>
                <input
                  type="color"
                  aria-label={`${node.name} tint color`}
                  value={node.primaryColor || '#f59e0b'}
                  onChange={(e) =>
                    onUpdate(node.id, (n) => ({ ...n, primaryColor: e.target.value }))
                  }
                  className="w-7 h-5 bg-transparent border border-white/15 rounded cursor-pointer p-0"
                />
              </div>
            )}

            {depth < 4 && node.action !== 'playSfx' && (
              <div className="flex flex-wrap gap-1 pt-1">
                {TRIGGER_KINDS.map((ck) => (
                  <button
                    key={ck}
                    type="button"
                    onClick={() => onAddChild(node.id, ck)}
                    className="inline-flex items-center gap-1 px-1.5 py-1 rounded bg-[#171a20] hover:bg-amber-500/20 border border-white/10 hover:border-amber-400/50 text-[10px] font-medium text-slate-200 cursor-pointer"
                  >
                    <Plus className="w-2.5 h-2.5 text-amber-400" aria-hidden="true" />
                    <span>{TRIGGER_META[ck].short}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Recursive child tree */}
      {expanded && node.children && childCount > 0 && (
        <div className="pl-2 ml-1.5 border-l border-amber-500/25 space-y-1.5">
          {TRIGGER_KINDS.map((ck) =>
            node.children![ck].map((child) => (
              <TriggerNodeCard
                key={child.id}
                node={child}
                kind={ck}
                depth={depth + 1}
                selectedId={selectedId}
                onSelect={onSelect}
                onUpdate={onUpdate}
                onAddChild={onAddChild}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
};

export const SandstormLeftSidebar: React.FC<SandstormLeftSidebarProps> = React.memo(
  ({
    state,
    particleLibrary = {},
    vfxLibrary = {},
    onChangeState,
    onRegisterLibraryParticle,
    onRegisterLibraryVfx,
    recentEvents,
    unlockParameters = false,
  }) => {
    const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
    const [chainTreeOpen, setChainTreeOpen] = useState(false);
    const [eventImportError, setEventImportError] = useState<string | null>(null);
    const eventFileInputRef = useRef<HTMLInputElement | null>(null);
    const pendingEventImport = useRef<{
      kind: SandstormTriggerKind;
      target: 'audio' | 'particle' | 'vfx' | 'sandstorm';
    } | null>(null);

    const totalTreeNodes = countSandstormTreeNodes(state.events);
    const advanced = state.events.advanced ?? DEFAULT_SANDSTORM_ADVANCED_EVENTS;
    const importedParticleIds = Object.keys(particleLibrary);
    const importedVfxIds = Object.keys(vfxLibrary);

    const setEmitter = (patch: Partial<SandstormProjectState['emitter']>) =>
      onChangeState((p) => ({ ...p, emitter: { ...p.emitter, ...patch } }));
    const setFluid = (patch: Partial<SandstormProjectState['fluid']>) =>
      onChangeState((p) => ({ ...p, fluid: { ...p.fluid, ...patch } }));
    const setCollision = (patch: Partial<SandstormProjectState['collision']>) =>
      onChangeState((p) => ({ ...p, collision: { ...p.collision, ...patch } }));

    type SlotKey = 'sfx' | 'particle' | 'vfx' | 'sandstorm';
    const getSlotNodeId = (kind: SandstormTriggerKind, slot: SlotKey) => `ss-slot-${kind}-${slot}`;

    const findSlotNode = (
      events: SandstormEventsConfig,
      kind: SandstormTriggerKind,
      slot: SlotKey
    ): SandstormTriggerNode | undefined => {
      const slotId = getSlotNodeId(kind, slot);
      const list = events[kind];
      const byId = list.find((n) => n.id === slotId);
      if (byId) return byId;
      if (slot === 'sfx') return list.find((n) => n.action === 'playSfx');
      if (slot === 'particle') return list.find((n) => n.action === 'spawnParticle' && n.sourceType === 'particle');
      if (slot === 'vfx') return list.find((n) => n.action === 'spawnParticle' && n.sourceType === 'vfx');
      return list.find((n) => n.action === 'evolve');
    };

    const upsertSlotNode = (
      kind: SandstormTriggerKind,
      slot: SlotKey,
      patch: Partial<SandstormTriggerNode>
    ) => {
      const slotId = getSlotNodeId(kind, slot);
      onChangeState((p) => {
        const list = p.events[kind];
        const existing = findSlotNode(p.events, kind, slot);
        if (existing) {
          return {
            ...p,
            events: {
              ...p.events,
              [kind]: list.map((n) => (n.id === existing.id ? { ...n, ...patch } : n)),
            },
          };
        }
        const defaultAction: SandstormTriggerAction =
          slot === 'sfx' ? 'playSfx' : slot === 'sandstorm' ? 'evolve' : 'spawnParticle';
        const defaultSourceType =
          slot === 'particle' ? 'particle' : slot === 'vfx' ? 'vfx' : 'builtin';
        const newNode: SandstormTriggerNode = {
          id: slotId,
          name:
            slot === 'sfx'
              ? `${TRIGGER_META[kind].short}_SFX`
              : slot === 'particle'
                ? `${TRIGGER_META[kind].short}_Particle`
                : slot === 'vfx'
                  ? `${TRIGGER_META[kind].short}_VFX`
                  : `${TRIGGER_META[kind].short}_Sandstorm`,
          action: defaultAction,
          preset: slot === 'sandstorm' ? 'Sparkle' : 'Explosion',
          sfxPreset: 'whoosh',
          sourceType: defaultSourceType,
          enabled: true,
          delaySec: kind === 'atLifetime' ? 0.4 : 0,
          triggerPoint: kind === 'atLifetime' ? 0.5 : undefined,
          offsetPos: [0, 0, 0],
          inheritedVelocity: 0.2,
          scaleMultiplier: 1.0,
          particleCount: 18,
          primaryColor: p.fluid.primaryColor,
          secondaryColor: p.fluid.secondaryColor,
          accentColor: p.fluid.accentColor,
          ...patch,
        };
        return {
          ...p,
          events: {
            ...p.events,
            [kind]: [...list, newNode],
          },
        };
      });
    };

    const triggerEventImport = (
      kind: SandstormTriggerKind,
      target: 'audio' | 'particle' | 'vfx' | 'sandstorm'
    ) => {
      setEventImportError(null);
      pendingEventImport.current = { kind, target };
      if (eventFileInputRef.current) {
        eventFileInputRef.current.accept =
          target === 'audio'
            ? 'audio/*,.wav,.ogg,.mp3'
            : '.json,.particle.json,.vfx.json,.sandstorm.json,application/json';
        eventFileInputRef.current.value = '';
        eventFileInputRef.current.click();
      }
    };

    const handleEventFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      const pending = pendingEventImport.current;
      if (!file || !pending) return;
      setEventImportError(null);

      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        if (!text) return;

        if (pending.target === 'audio') {
          const cleanName = file.name.replace(/\.(wav|ogg|mp3)$/i, '');
          upsertSlotNode(pending.kind, 'sfx', {
            enabled: true,
            action: 'playSfx',
            sourceType: 'imported',
            sfxPreset: 'custom_audio',
            importedIdentifier: cleanName,
            audioDataUrl: text,
            name: cleanName,
          });
          return;
        }

        try {
          const rawObj = JSON.parse(text) as Record<string, unknown>;
          const isVfx = Boolean(rawObj?.blockstorm_vfx);
          const isSandstorm = rawObj?.type === 'blockstorm:sandstorm_particle';
          const isParticle = Boolean(rawObj?.particle_effect);

          if (pending.target === 'sandstorm' || isSandstorm) {
            const parsedSs = parseSandstormModJson(text);
            upsertSlotNode(pending.kind, 'sandstorm', {
              enabled: true,
              action: 'evolve',
              sourceType: 'imported',
              preset: parsedSs.preset,
              importedIdentifier: parsedSs.identifier,
              importedConfig: parsedSs,
              name: parsedSs.identifier.split(':').pop() || parsedSs.preset,
            });
          } else if (pending.target === 'vfx' || (isVfx && !isParticle)) {
            const parsedVfx = parseVfxJson(rawObj, {
              fallbackFilename: file.name,
              library: vfxLibrary,
            });
            onRegisterLibraryVfx?.(parsedVfx);
            upsertSlotNode(pending.kind, 'vfx', {
              enabled: true,
              action: 'spawnParticle',
              sourceType: 'vfx',
              importedIdentifier: parsedVfx.identifier,
              importedConfig: parsedVfx,
              name: parsedVfx.identifier.split(':').pop() || parsedVfx.preset,
            });
          } else {
            const parsedParticle = parseSnowstormJson(rawObj, {
              fallbackFilename: file.name,
              library: particleLibrary,
            });
            onRegisterLibraryParticle?.(parsedParticle);
            upsertSlotNode(pending.kind, 'particle', {
              enabled: true,
              action: 'spawnParticle',
              sourceType: 'particle',
              importedIdentifier: parsedParticle.identifier,
              importedConfig: parsedParticle,
              name: parsedParticle.identifier.split(':').pop() || parsedParticle.flowPreset,
            });
          }
        } catch (err) {
          setEventImportError(
            err instanceof Error ? `Import failed: ${err.message}` : 'Invalid JSON file.'
          );
        }
      };
      if (pending.target === 'audio') {
        reader.readAsDataURL(file);
      } else {
        reader.readAsText(file);
      }
    };

    const handleUpdateNode = (
      id: string,
      updater: (n: SandstormTriggerNode) => SandstormTriggerNode | null
    ) => {
      onChangeState((p) => ({
        ...p,
        events: updateNodeInEvents(p.events, id, updater),
      }));
    };

    const handleAddNode = (parentId: string | null, kind: SandstormTriggerKind) => {
      const uid = `ss-${Date.now()}-${Math.floor(Math.random() * 999)}`;
      const action: SandstormTriggerAction =
        kind === 'atSpawn'
          ? 'spawnParticle'
          : kind === 'atLifetime'
            ? 'evolve'
            : kind === 'atCollision'
              ? 'spawnParticle'
              : 'spawnParticle';
      const preset =
        kind === 'atSpawn'
          ? 'Sparkle'
          : kind === 'atLifetime'
            ? 'Circle'
            : kind === 'atCollision'
              ? 'Splat'
              : 'Explosion';
      const newNode: SandstormTriggerNode = {
        id: uid,
        name: `${preset}_Child`,
        action,
        preset,
        sfxPreset: 'sparkle',
        enabled: true,
        delaySec: kind === 'atSpawn' ? 0 : kind === 'atLifetime' ? 0.35 : 0.7,
        triggerPoint: kind === 'atLifetime' ? 0.5 : undefined,
        offsetPos: [0, 0, 0],
        inheritedVelocity: 0.2,
        scaleMultiplier: 1.0,
        particleCount: 20,
        primaryColor: state.fluid.primaryColor,
        secondaryColor: state.fluid.secondaryColor,
        accentColor: state.fluid.accentColor,
      };
      onChangeState((p) => ({
        ...p,
        events: addChildInEvents(p.events, parentId, kind, newNode),
      }));
      setSelectedNodeId(uid);
    };

    const applyCollideTarget = (target: SandstormCollideTarget) => {
      setCollision({
        collideWith: target,
        collideWithBlocks: target === 'both' || target === 'blocks',
        collideWithEntities: target === 'both' || target === 'entities',
        stopOnCollision: target !== 'none',
      });
    };

    return (
      <aside
        aria-label="Sandstorm Particle Controls"
        className="w-full flex-1 bg-[#171a20] flex flex-col min-h-0"
      >
        <div className="px-4 py-2.5 border-b border-white/10 bg-[#121418] flex items-center justify-between shrink-0">
          <h2 className="text-xs font-semibold text-slate-100">Sandstorm Controls</h2>
          <span className="text-[11px] font-mono text-amber-300">{state.preset}</span>
        </div>

        {/* 5 Tabs */}
        <div
          role="tablist"
          aria-label="Sandstorm Control Tabs"
          className="grid grid-cols-5 border-b border-white/10 bg-[#121418] shrink-0"
        >
          {TABS.map((t) => {
            const active = state.activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-guide={t.guide}
                onClick={() => onChangeState((p) => ({ ...p, activeTab: t.id }))}
                className={`py-2 px-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap border-b-2 ${
                  active
                    ? 'text-amber-300 border-amber-400 bg-amber-500/10'
                    : 'text-slate-400 border-transparent hover:text-slate-200 hover:bg-white/5'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {state.activeTab === 'emitter' && (
            <>
              {/* Particle Mesh Toggle ABOVE Emitter Shape */}
              <section
                className="space-y-2"
                data-guide="Particle Mesh | Choose Metaball for screen-space liquid goo blending or Sprite to render textured/flipbook sprites with Color Ramp & Rainbow support."
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-100">Particle Mesh</h3>
                  <span className="text-[10px] text-slate-400">
                    {state.particleMesh === 'metaball' ? 'Liquid Goo' : 'Textured Sprite'}
                  </span>
                </div>
                <div
                  role="group"
                  aria-label="Particle Mesh"
                  className="grid grid-cols-2 gap-1 bg-[#121418] p-0.5 rounded border border-white/10"
                >
                  <button
                    type="button"
                    aria-pressed={state.particleMesh === 'metaball'}
                    onClick={() => onChangeState((p) => ({ ...p, particleMesh: 'metaball' }))}
                    className={`py-1.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                      state.particleMesh === 'metaball'
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Metaball
                  </button>
                  <button
                    type="button"
                    aria-pressed={state.particleMesh === 'sprite'}
                    onClick={() => onChangeState((p) => ({ ...p, particleMesh: 'sprite' }))}
                    className={`py-1.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                      state.particleMesh === 'sprite'
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Sprite
                  </button>
                </div>
              </section>

              {/* 12 Emitter Shapes */}
              <section
                className="space-y-2.5 pt-3 border-t border-white/10"
                data-guide="Emitter Shape | Selects the 3D spawning volume or curve. Choose Mesh Custom to draw a segmented cylinder with blue root and red tail spheres."
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-100">Emitter Shape</h3>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-300">Cage</span>
                    <AmberYesNoSwitch
                      id="ss-show-cage"
                      label="Show Emitter Cage"
                      guide="Show Emitter Cage | Toggles the amber wireframe cage guide in the 3D viewport."
                      value={state.showEmitterWireframe}
                      compact
                      onChange={(next) =>
                        onChangeState((p) => ({ ...p, showEmitterWireframe: next }))
                      }
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {EMITTER_SHAPES.map((sh) => {
                    const active = state.emitter.shape === sh.id;
                    return (
                      <button
                        key={sh.id}
                        type="button"
                        onClick={() => setEmitter({ shape: sh.id })}
                        className={`py-1.5 px-1 rounded border text-center transition-colors cursor-pointer ${
                          active
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-semibold'
                            : 'bg-[#121418] border-white/10 text-slate-300 hover:text-white'
                        }`}
                      >
                        <div className="text-[10.5px] leading-tight truncate">{sh.label}</div>
                        <div className="text-[9px] opacity-65">{sh.sub}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Mesh Custom Segmented Cylinder Editor */}
                {state.emitter.shape === 'mesh' && (() => {
                  const cm = state.emitter.customMesh ?? createDefaultCustomMesh('right', 0.28);
                  const dirVec = getCustomMeshDirectionVector(cm.direction);
                  const activeIdx = Math.max(
                    0,
                    Math.min(cm.segments.length - 1, cm.activeSegmentIndex ?? cm.segments.length - 1)
                  );
                  const activeSeg = cm.segments[activeIdx];
                  const activeDims = getSegmentDimensions(activeSeg, cm.radius);
                  const updateActiveSegDim = (axis: 0 | 1 | 2, val: number) => {
                    const nextDims: [number, number, number] = [...activeDims];
                    nextDims[axis] = Math.max(0.08, val);
                    const nextRad = Math.max(nextDims[0], nextDims[2]) * 0.5;
                    const segments = cm.segments.map((s, i) =>
                      i === activeIdx
                        ? { ...s, dimensions: nextDims, radius: Number(nextRad.toFixed(3)) }
                        : s
                    );
                    setEmitter({
                      customMesh: {
                        ...cm,
                        activeSegmentIndex: activeIdx,
                        segments,
                      },
                    });
                  };
                  return (
                    <div
                      className="mt-2 p-2.5 rounded-md bg-[#121418] border border-amber-400/35 space-y-2.5"
                      data-testid="sandstorm-custom-mesh-panel"
                      data-guide="Custom Mesh | Free 3D camera-tilt segmenting. Pulling the tip auto-creates and pins a new segment every 0.5 blocks. Drag any red sphere individually and adjust each segment's Bounding Dimensions."
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-amber-200">
                          Custom Mesh (Free 3D)
                        </span>
                        <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                          {cm.segments.length} segs · 0.5m step
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-snug">
                        <span className="text-sky-400 font-semibold">Blue</span> root ·{' '}
                        <span className="text-rose-400 font-semibold">Red</span> pinned joints (drag any in 3D). Pull past 0.5m to auto-segment.
                      </p>

                      <div className="bg-[#171a20] border border-white/10 rounded px-2.5 py-0.5">
                        <AmberYesNoSwitch
                          id="ss-cm-dir-lock"
                          label="Lock X-View Axis"
                          description="Off uses camera-tilt free 3D segmenting."
                          value={Boolean(cm.directionLocked)}
                          onChange={(locked) =>
                            setEmitter({
                              customMesh: { ...cm, directionLocked: locked },
                            })
                          }
                        />
                      </div>

                      {cm.directionLocked && (
                        <div className="space-y-1">
                          <span className="text-[10px] text-slate-300 font-medium block">
                            Axis Direction
                          </span>
                          <div className="grid grid-cols-4 gap-1" role="group" aria-label="Custom Mesh Direction Lock">
                            {(['right', 'left', 'front', 'back'] as SandstormCustomMeshDirection[]).map((dir) => (
                              <button
                                key={dir}
                                type="button"
                                aria-pressed={cm.direction === dir}
                                onClick={() => {
                                  const [dx, dy, dz] = getCustomMeshDirectionVector(dir);
                                  const rebuilt = cm.segments.map((seg, idx) => {
                                    const len = Math.max(
                                      CUSTOM_MESH_AUTO_SEGMENT_LEN,
                                      Math.hypot(
                                        seg.end[0] - seg.start[0],
                                        seg.end[1] - seg.start[1],
                                        seg.end[2] - seg.start[2]
                                      )
                                    );
                                    const distSoFar = cm.segments
                                      .slice(0, idx)
                                      .reduce(
                                        (acc, s) =>
                                          acc +
                                          Math.max(
                                            CUSTOM_MESH_AUTO_SEGMENT_LEN,
                                            Math.hypot(
                                              s.end[0] - s.start[0],
                                              s.end[1] - s.start[1],
                                              s.end[2] - s.start[2]
                                            )
                                          ),
                                        0
                                      );
                                    return {
                                      ...seg,
                                      start: [dx * distSoFar, dy * distSoFar, dz * distSoFar] as [number, number, number],
                                      end: [
                                        dx * (distSoFar + len),
                                        dy * (distSoFar + len),
                                        dz * (distSoFar + len),
                                      ] as [number, number, number],
                                    };
                                  });
                                  setEmitter({
                                    customMesh: { ...cm, direction: dir, segments: rebuilt },
                                  });
                                }}
                                className={`py-1 text-[10px] font-semibold capitalize rounded border cursor-pointer ${
                                  cm.direction === dir
                                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                                    : 'bg-[#171a20] text-slate-300 border-white/10 hover:text-white'
                                }`}
                              >
                                {dir}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Segment Selector */}
                      <div className="space-y-1">
                        <span className="text-[10px] text-slate-300 font-medium block">
                          Pinned Segments (Select to Edit Box)
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {cm.segments.map((_, idx) => {
                            const selected = idx === activeIdx;
                            return (
                              <button
                                key={idx}
                                type="button"
                                aria-pressed={selected}
                                onClick={() =>
                                  setEmitter({
                                    customMesh: { ...cm, activeSegmentIndex: idx },
                                  })
                                }
                                className={`px-2 py-0.5 text-[10px] font-mono rounded border cursor-pointer ${
                                  selected
                                    ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                                    : 'bg-[#171a20] text-slate-300 border-white/10 hover:text-white'
                                }`}
                              >
                                Seg {idx + 1}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Per-Segment Bounding Dimensions */}
                      <div
                        className="space-y-2 pt-2 border-t border-white/10"
                        data-testid="sandstorm-segment-dims"
                      >
                        <span className="text-[10px] font-semibold text-amber-200 block">
                          Segment {activeIdx + 1} Bounding Dimensions
                        </span>
                        <AmberSliderRow
                          id="ss-cm-seg-w"
                          label="Width (X)"
                          value={activeDims[0]}
                          min={0.1}
                          max={4.0}
                          step={0.04}
                          unit="m"
                          unlockMax={unlockParameters}
                          onChange={(v) => updateActiveSegDim(0, v)}
                        />
                        <AmberSliderRow
                          id="ss-cm-seg-h"
                          label="Height (Y)"
                          value={activeDims[1]}
                          min={0.1}
                          max={4.0}
                          step={0.04}
                          unit="m"
                          unlockMax={unlockParameters}
                          onChange={(v) => updateActiveSegDim(1, v)}
                        />
                        <AmberSliderRow
                          id="ss-cm-seg-d"
                          label="Depth (Z)"
                          value={activeDims[2]}
                          min={0.1}
                          max={4.0}
                          step={0.04}
                          unit="m"
                          unlockMax={unlockParameters}
                          onChange={(v) => updateActiveSegDim(2, v)}
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const last = cm.segments[cm.segments.length - 1];
                            const start: [number, number, number] = last ? [...last.end] : [0, 0, 0];
                            let udx = dirVec[0];
                            let udy = dirVec[1];
                            let udz = dirVec[2];
                            if (last && !cm.directionLocked) {
                              const vx = last.end[0] - last.start[0];
                              const vy = last.end[1] - last.start[1];
                              const vz = last.end[2] - last.start[2];
                              const vlen = Math.hypot(vx, vy, vz);
                              if (vlen > 0.01) {
                                udx = vx / vlen;
                                udy = vy / vlen;
                                udz = vz / vlen;
                              }
                            }
                            const end: [number, number, number] = [
                              Number((start[0] + udx * CUSTOM_MESH_AUTO_SEGMENT_LEN).toFixed(3)),
                              Number((start[1] + udy * CUSTOM_MESH_AUTO_SEGMENT_LEN).toFixed(3)),
                              Number((start[2] + udz * CUSTOM_MESH_AUTO_SEGMENT_LEN).toFixed(3)),
                            ];
                            const dims = getSegmentDimensions(last, cm.radius);
                            const nextIdx = cm.segments.length;
                            setEmitter({
                              customMesh: {
                                ...cm,
                                activeSegmentIndex: nextIdx,
                                segments: [
                                  ...cm.segments,
                                  {
                                    start,
                                    end,
                                    radius: last?.radius ?? cm.radius,
                                    dimensions: [...dims],
                                    pinned: true,
                                  },
                                ],
                              },
                            });
                          }}
                          className="py-1 text-[10px] font-semibold rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 cursor-pointer"
                        >
                          + Segment
                        </button>
                        <button
                          type="button"
                          disabled={cm.segments.length <= 1}
                          onClick={() => {
                            const nextSegs = cm.segments.slice(0, -1);
                            setEmitter({
                              customMesh: {
                                ...cm,
                                activeSegmentIndex: Math.min(activeIdx, nextSegs.length - 1),
                                segments: nextSegs,
                              },
                            });
                          }}
                          className="py-1 text-[10px] font-semibold rounded bg-[#171a20] border border-white/10 text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
                        >
                          Undo
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setEmitter({
                              customMesh: createDefaultCustomMesh(cm.direction, cm.radius),
                            })
                          }
                          className="py-1 text-[10px] font-semibold rounded bg-[#171a20] border border-white/10 text-slate-300 hover:text-white cursor-pointer"
                        >
                          Reset
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </section>

              {/* Bounding Dimensions + Bound To Cage + Cage Rotation */}
              <section
                className="space-y-3 pt-3 border-t border-white/10"
                data-guide="Bounding Dimensions | Sets Width (X), Height (Y), and Depth (Z) of the emitter volume cage."
              >
                <h3 className="text-xs font-semibold text-slate-100">Bounding Dimensions</h3>
                <AmberSliderRow
                  id="ss-dim-x"
                  label="Width (X)"
                  value={state.emitter.dimensions[0]}
                  min={0.1}
                  max={8}
                  step={0.1}
                  unit="m"
                  unlockMax={unlockParameters}
                  onChange={(v) =>
                    setEmitter({
                      dimensions: [v, state.emitter.dimensions[1], state.emitter.dimensions[2]],
                    })
                  }
                />
                <AmberSliderRow
                  id="ss-dim-y"
                  label="Height (Y)"
                  value={state.emitter.dimensions[1]}
                  min={0.1}
                  max={8}
                  step={0.1}
                  unit="m"
                  unlockMax={unlockParameters}
                  onChange={(v) =>
                    setEmitter({
                      dimensions: [state.emitter.dimensions[0], v, state.emitter.dimensions[2]],
                    })
                  }
                />
                <AmberSliderRow
                  id="ss-dim-z"
                  label="Depth (Z)"
                  value={state.emitter.dimensions[2]}
                  min={0.1}
                  max={8}
                  step={0.1}
                  unit="m"
                  unlockMax={unlockParameters}
                  onChange={(v) =>
                    setEmitter({
                      dimensions: [state.emitter.dimensions[0], state.emitter.dimensions[1], v],
                    })
                  }
                />

                <div className="bg-[#121418] border border-white/10 rounded-md px-3">
                  <AmberYesNoSwitch
                    id="ss-bound-to-cage"
                    label="Bound To Cage"
                    description="Keeps particles clamped inside the cage's bounding box."
                    value={state.emitter.boundToCage}
                    onChange={(next) => setEmitter({ boundToCage: next })}
                  />
                </div>

                <div
                  className="space-y-2.5 pt-1"
                  data-guide="Cage Rotation | Rotates the emitter cage and Custom Mesh cylinder along X, Y, and Z angles."
                >
                  <h4 className="text-[11px] font-semibold text-slate-200">Cage Rotation</h4>
                  <AmberSliderRow
                    id="ss-cage-rot-x"
                    label="Cage Rot X"
                    value={state.emitter.cageRotation[0]}
                    min={-180}
                    max={180}
                    step={5}
                    unit="°"
                    integer
                    unlockMax={unlockParameters}
                    onChange={(v) =>
                      setEmitter({
                        cageRotation: [
                          v,
                          state.emitter.cageRotation[1],
                          state.emitter.cageRotation[2],
                        ],
                      })
                    }
                  />
                  <AmberSliderRow
                    id="ss-cage-rot-y"
                    label="Cage Rot Y"
                    value={state.emitter.cageRotation[1]}
                    min={-180}
                    max={180}
                    step={5}
                    unit="°"
                    integer
                    unlockMax={unlockParameters}
                    onChange={(v) =>
                      setEmitter({
                        cageRotation: [
                          state.emitter.cageRotation[0],
                          v,
                          state.emitter.cageRotation[2],
                        ],
                      })
                    }
                  />
                  <AmberSliderRow
                    id="ss-cage-rot-z"
                    label="Cage Rot Z"
                    value={state.emitter.cageRotation[2]}
                    min={-180}
                    max={180}
                    step={5}
                    unit="°"
                    integer
                    unlockMax={unlockParameters}
                    onChange={(v) =>
                      setEmitter({
                        cageRotation: [
                          state.emitter.cageRotation[0],
                          state.emitter.cageRotation[1],
                          v,
                        ],
                      })
                    }
                  />
                </div>
              </section>

              {/* Emission & Evolution */}
              <section
                className="space-y-3 pt-3 border-t border-white/10"
                data-guide="Emission & Evolution | Controls particle cap, rate, bursts, pulse interval, lifetime, size/rotation interpolation, jitter, and fade."
              >
                <h3 className="text-xs font-semibold text-slate-100">Emission & Evolution</h3>
                <AmberSliderRow
                  id="ss-amount"
                  label="Particle Cap"
                  value={state.emitter.particleAmount}
                  min={10}
                  max={1000}
                  step={10}
                  integer
                  unlockMax={unlockParameters}
                  onChange={(v) => setEmitter({ particleAmount: v })}
                />
                <AmberSliderRow
                  id="ss-rate"
                  label="Emission Rate"
                  value={state.emitter.emissionRate}
                  min={0}
                  max={200}
                  step={5}
                  unit="/s"
                  integer
                  unlockMax={unlockParameters}
                  onChange={(v) => setEmitter({ emissionRate: v })}
                />

                <div className="bg-[#121418] border border-white/10 rounded-md p-2.5 space-y-2.5">
                  <AmberYesNoSwitch
                    id="ss-burst-enabled"
                    label="Burst"
                    description="Emit synchronized particle bursts with optional repeat loop."
                    value={state.emitter.burstEnabled}
                    onChange={(next) => setEmitter({ burstEnabled: next })}
                  />
                  <AmberSliderRow
                    id="ss-burst-loop"
                    label="Burst Loop"
                    value={state.emitter.burstLoop}
                    min={1}
                    max={999}
                    step={1}
                    integer
                    unlockMax={unlockParameters}
                    onChange={(v) => setEmitter({ burstLoop: Math.max(1, Math.round(v)) })}
                  />
                  <AmberSliderRow
                    id="ss-burst"
                    label="Burst Count"
                    value={state.emitter.burstCount}
                    min={0}
                    max={160}
                    step={2}
                    integer
                    unlockMax={unlockParameters}
                    onChange={(v) => setEmitter({ burstCount: v })}
                  />
                </div>

                <AmberSliderRow
                  id="ss-pulse"
                  label="Pulse Interval"
                  value={state.emitter.pulseInterval}
                  min={0}
                  max={5}
                  step={0.05}
                  unit="s"
                  unlockMax={unlockParameters}
                  onChange={(v) => setEmitter({ pulseInterval: v })}
                />
                <AmberSliderRow
                  id="ss-lifetime"
                  label="Lifetime"
                  value={state.emitter.lifetime}
                  min={0.2}
                  max={6}
                  step={0.05}
                  unit="s"
                  unlockMax={unlockParameters}
                  onChange={(v) => setEmitter({ lifetime: v })}
                />
                <AmberSliderRow
                  id="ss-init-size"
                  label="Initial Size"
                  value={state.emitter.initialSize}
                  min={0.08}
                  max={2.0}
                  step={0.02}
                  unit="m"
                  unlockMax={unlockParameters}
                  onChange={(v) => setEmitter({ initialSize: v })}
                />
                <AmberSliderRow
                  id="ss-end-size"
                  label="End Size"
                  value={state.emitter.endSize}
                  min={0.04}
                  max={2.0}
                  step={0.02}
                  unit="m"
                  unlockMax={unlockParameters}
                  onChange={(v) => setEmitter({ endSize: v })}
                />
                <AmberSliderRow
                  id="ss-init-rot"
                  label="Initial Rotation"
                  value={state.emitter.initialRotation}
                  min={-360}
                  max={360}
                  step={5}
                  unit="°"
                  integer
                  unlockMax={unlockParameters}
                  onChange={(v) => setEmitter({ initialRotation: v })}
                />
                <AmberSliderRow
                  id="ss-end-rot"
                  label="End Rotation"
                  value={state.emitter.endRotation}
                  min={-360}
                  max={360}
                  step={5}
                  unit="°"
                  integer
                  unlockMax={unlockParameters}
                  onChange={(v) => setEmitter({ endRotation: v })}
                />
                <AmberSliderRow
                  id="ss-jitter"
                  label="Jitter"
                  value={state.emitter.jitter}
                  min={0}
                  max={5}
                  step={0.1}
                  unlockMax={unlockParameters}
                  onChange={(v) => setEmitter({ jitter: v })}
                />
                <AmberSliderRow
                  id="ss-fade-in"
                  label="Fade In"
                  value={state.emitter.fadeIn}
                  min={0}
                  max={1}
                  step={0.02}
                  onChange={(v) => setEmitter({ fadeIn: v })}
                />
                <AmberSliderRow
                  id="ss-fade-out"
                  label="Fade Out"
                  value={state.emitter.fadeOut}
                  min={0}
                  max={1}
                  step={0.02}
                  onChange={(v) => setEmitter({ fadeOut: v })}
                />
              </section>
            </>
          )}

          {state.activeTab === 'fluid' && (
            <>
              <section
                className="space-y-3"
                data-guide="Liquid Metaball & Goo | Adjusts surface viscosity, tension blending, metaball radius, opacity, Fresnel rim glow, and core emissive intensity."
              >
                <h3 className="text-xs font-semibold text-slate-100">Liquid Metaball & Goo</h3>
                <AmberSliderRow
                  id="ss-viscosity"
                  label="Viscosity (Goo)"
                  value={state.fluid.viscosity}
                  min={0.1}
                  max={5.0}
                  step={0.05}
                  unlockMax={unlockParameters}
                  onChange={(v) => setFluid({ viscosity: v })}
                />
                <AmberSliderRow
                  id="ss-tension"
                  label="Surface Tension"
                  value={state.fluid.surfaceTension}
                  min={0.1}
                  max={1.5}
                  step={0.02}
                  unlockMax={unlockParameters}
                  onChange={(v) => setFluid({ surfaceTension: v })}
                />
                <AmberSliderRow
                  id="ss-radius"
                  label="Metaball Radius"
                  value={state.fluid.metaballRadius}
                  min={0.2}
                  max={1.8}
                  step={0.02}
                  unlockMax={unlockParameters}
                  onChange={(v) => setFluid({ metaballRadius: v })}
                />
                <AmberSliderRow
                  id="ss-opacity"
                  label="Goo Opacity"
                  value={state.fluid.gooOpacity}
                  min={0.15}
                  max={1.0}
                  step={0.02}
                  onChange={(v) => setFluid({ gooOpacity: v })}
                />
                <AmberSliderRow
                  id="ss-rim"
                  label="Fresnel Rim Glow"
                  value={state.fluid.rimGlow}
                  min={0}
                  max={3.0}
                  step={0.05}
                  unlockMax={unlockParameters}
                  onChange={(v) => setFluid({ rimGlow: v })}
                />
                <AmberSliderRow
                  id="ss-emissive"
                  label="Emissive Core"
                  value={state.fluid.emissive}
                  min={0}
                  max={2.5}
                  step={0.05}
                  unlockMax={unlockParameters}
                  onChange={(v) => setFluid({ emissive: v })}
                />
              </section>

              <section
                className="space-y-3 pt-3 border-t border-white/10"
                data-guide="Stylized Distortion | Adds chromatic glitch shifts or voxelized pixelation to the liquid goo pass."
              >
                <h3 className="text-xs font-semibold text-slate-100">Stylized Distortion</h3>
                <AmberSliderRow
                  id="ss-glitch"
                  label="Glitch Shift"
                  value={state.fluid.glitchAmount}
                  min={0}
                  max={1.0}
                  step={0.02}
                  onChange={(v) => setFluid({ glitchAmount: v })}
                />
                <AmberSliderRow
                  id="ss-pixelate"
                  label="Pixelate Goo"
                  value={state.fluid.pixelate}
                  min={0}
                  max={4.0}
                  step={0.1}
                  onChange={(v) => setFluid({ pixelate: v })}
                />
              </section>
            </>
          )}

          {state.activeTab === 'motion' && (
            <>
              {/* Disable All Motion ABOVE Flow Type [cage] */}
              <section className="bg-[#121418] border border-white/10 rounded-md px-3">
                <AmberYesNoSwitch
                  id="ss-disable-all-motion"
                  label="Disable All Motion"
                  description="Zeros out all motion parameters for static particle locations."
                  guide="Disable All Motion | Zeros out velocity, radial pull, spread, gravity, drag, swirl, turbulence, and jitter so particles remain static."
                  value={Boolean(state.emitter.disableAllMotion)}
                  onChange={(next) =>
                    setEmitter(
                      next
                        ? {
                            disableAllMotion: true,
                            flowVelocity: [0, 0, 0],
                            radialVelocity: 0,
                            spread: 0,
                            gravity: 0,
                            drag: 0,
                            swirl: 0,
                            turbulence: 0,
                            jitter: 0,
                          }
                        : { disableAllMotion: false }
                    )
                  }
                />
              </section>

              {/* Flow Type [cage] ABOVE Flow Velocity */}
              <section
                className="space-y-2 pt-3 border-t border-white/10"
                data-guide="Flow Type [cage] | Root To Tail emits from bottom of mesh to top; Tail To Root emits from top of mesh to bottom."
              >
                <h3 className="text-xs font-semibold text-slate-100">Flow Type [cage]</h3>
                <div
                  role="group"
                  aria-label="Flow Type [cage]"
                  className="grid grid-cols-3 gap-1 bg-[#121418] p-0.5 rounded border border-white/10"
                >
                  {FLOW_TYPES.map((ft) => {
                    const active = state.emitter.flowType === ft.id;
                    return (
                      <button
                        key={ft.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setEmitter({ flowType: ft.id })}
                        className={`py-1.5 px-1 text-[10.5px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-amber-500 text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {ft.label}
                      </button>
                    );
                  })}
                </div>
              </section>

              <section
                className="space-y-3 pt-3 border-t border-white/10"
                data-guide="Flow Velocity | Controls directional particle launch speed along the cage X, Y, and Z axes."
              >
                <h3 className="text-xs font-semibold text-slate-100">Flow Velocity</h3>
                <AmberSliderRow
                  id="ss-vel-x"
                  label="Flow X"
                  value={state.emitter.flowVelocity[0]}
                  min={-15}
                  max={15}
                  step={0.2}
                  unit="m/s"
                  disabled={state.emitter.disableAllMotion}
                  unlockMax={unlockParameters}
                  onChange={(v) =>
                    setEmitter({
                      flowVelocity: [v, state.emitter.flowVelocity[1], state.emitter.flowVelocity[2]],
                    })
                  }
                />
                <AmberSliderRow
                  id="ss-vel-y"
                  label="Flow Y"
                  value={state.emitter.flowVelocity[1]}
                  min={-15}
                  max={15}
                  step={0.2}
                  unit="m/s"
                  disabled={state.emitter.disableAllMotion}
                  unlockMax={unlockParameters}
                  onChange={(v) =>
                    setEmitter({
                      flowVelocity: [state.emitter.flowVelocity[0], v, state.emitter.flowVelocity[2]],
                    })
                  }
                />
                <AmberSliderRow
                  id="ss-vel-z"
                  label="Flow Z"
                  value={state.emitter.flowVelocity[2]}
                  min={-15}
                  max={20}
                  step={0.2}
                  unit="m/s"
                  disabled={state.emitter.disableAllMotion}
                  unlockMax={unlockParameters}
                  onChange={(v) =>
                    setEmitter({
                      flowVelocity: [state.emitter.flowVelocity[0], state.emitter.flowVelocity[1], v],
                    })
                  }
                />

                {/* Disable Particle Rotation BENEATH Flow Velocity (Yes by default) */}
                <div className="bg-[#121418] border border-white/10 rounded-md px-3 mt-2">
                  <AmberYesNoSwitch
                    id="ss-disable-particle-rotation"
                    label="Disable Particle Rotation"
                    description="Locks individual particle sprite spin to 0°."
                    guide="Disable Particle Rotation | Yes by default. Prevents individual particles from spinning on their own axis."
                    value={state.emitter.disableParticleRotation !== false}
                    onChange={(next) => setEmitter({ disableParticleRotation: next })}
                  />
                </div>
              </section>

              <section
                className="space-y-3 pt-3 border-t border-white/10"
                data-guide="Field Forces | Fine-tune radial pull/burst, scatter, gravity, drag, segmented truncate, swirl vortex, and curl turbulence."
              >
                <h3 className="text-xs font-semibold text-slate-100">Field Forces</h3>
                <AmberSliderRow
                  id="ss-radial"
                  label="Radial Pull / Burst"
                  value={state.emitter.radialVelocity}
                  min={-10}
                  max={10}
                  step={0.2}
                  disabled={state.emitter.disableAllMotion}
                  unlockMax={unlockParameters}
                  onChange={(v) => setEmitter({ radialVelocity: v })}
                />
                <AmberSliderRow
                  id="ss-spread"
                  label="Scatter Spread"
                  value={state.emitter.spread}
                  min={0}
                  max={8}
                  step={0.1}
                  disabled={state.emitter.disableAllMotion}
                  unlockMax={unlockParameters}
                  onChange={(v) => setEmitter({ spread: v })}
                />
                <AmberSliderRow
                  id="ss-gravity"
                  label="Gravity"
                  value={state.emitter.gravity}
                  min={-20}
                  max={10}
                  step={0.2}
                  disabled={state.emitter.disableAllMotion}
                  unlockMax={unlockParameters}
                  onChange={(v) => setEmitter({ gravity: v })}
                />
                <AmberSliderRow
                  id="ss-drag"
                  label="Fluid Drag"
                  value={state.emitter.drag}
                  min={0}
                  max={6}
                  step={0.05}
                  disabled={state.emitter.disableAllMotion}
                  unlockMax={unlockParameters}
                  onChange={(v) => setEmitter({ drag: v })}
                />

                {/* Truncate + Truncate Segments BENEATH Fluid Drag */}
                <div className="bg-[#121418] border border-white/10 rounded-md p-2.5 space-y-2.5">
                  <AmberYesNoSwitch
                    id="ss-truncate-enabled"
                    label="Truncate"
                    description="Breaks particle flows into alternating yes/no/yes/no segments."
                    guide="Truncate | Splits continuous particle flows into alternating active and empty segments."
                    value={Boolean(state.emitter.truncateEnabled)}
                    onChange={(next) => setEmitter({ truncateEnabled: next })}
                  />
                  <AmberSliderRow
                    id="ss-truncate-segments"
                    label="Truncate Segments"
                    guide="Truncate Segments | Number of alternating yes/no flow bands along the cycle (1-99)."
                    value={state.emitter.truncateSegments ?? 4}
                    min={1}
                    max={99}
                    step={1}
                    integer
                    disabled={!state.emitter.truncateEnabled}
                    onChange={(v) =>
                      setEmitter({ truncateSegments: Math.max(1, Math.min(99, Math.round(v))) })
                    }
                  />
                </div>

                <AmberSliderRow
                  id="ss-swirl"
                  label="Swirl Vortex"
                  value={state.emitter.swirl}
                  min={-12}
                  max={12}
                  step={0.2}
                  disabled={state.emitter.disableAllMotion}
                  unlockMax={unlockParameters}
                  onChange={(v) => setEmitter({ swirl: v })}
                />
                <AmberSliderRow
                  id="ss-turbulence"
                  label="Turbulence"
                  value={state.emitter.turbulence}
                  min={0}
                  max={5}
                  step={0.1}
                  disabled={state.emitter.disableAllMotion}
                  unlockMax={unlockParameters}
                  onChange={(v) => setEmitter({ turbulence: v })}
                />
              </section>
            </>
          )}

          {state.activeTab === 'collision' && (
            <section
              className="space-y-4"
              data-guide="Collision Physics | Controls block and entity hitbox collisions, splat pooling, bounce elasticity, and emitter origin location."
            >
              <div>
                <h3 className="text-xs font-semibold text-slate-100">Collision Physics</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Configure hitbox contact behavior, target colliders, and origin location.
                </p>
              </div>

              {/* Yes/No Switches */}
              <div className="bg-[#121418] border border-white/10 rounded-md px-3">
                <AmberYesNoSwitch
                  id="ss-stop-hit"
                  label="Hitbox Interaction"
                  description="Enable collision detection against blocks and entity hitboxes."
                  value={state.collision.stopOnCollision}
                  onChange={(v) =>
                    setCollision({
                      stopOnCollision: v,
                      collideWith:
                        !v
                          ? 'none'
                          : state.collision.collideWith === 'none'
                            ? 'both'
                            : state.collision.collideWith,
                    })
                  }
                />
                <AmberYesNoSwitch
                  id="ss-snap-ground"
                  label="Snap Emitter to Ground"
                  description="Locks emitter elevation flush to the floor plane."
                  value={state.collision.snapToGround}
                  onChange={(v) => setCollision({ snapToGround: v })}
                />
                <AmberYesNoSwitch
                  id="ss-collide-blocks"
                  label="Collide with Blocks"
                  description="Resolve impacts against world slabs and obstacle blocks."
                  value={state.collision.collideWithBlocks}
                  onChange={(v) => {
                    const ent = state.collision.collideWithEntities;
                    setCollision({
                      collideWithBlocks: v,
                      collideWith: v && ent ? 'both' : v ? 'blocks' : ent ? 'entities' : 'none',
                      stopOnCollision: v || ent,
                    });
                  }}
                />
                <AmberYesNoSwitch
                  id="ss-collide-entities"
                  label="Collide with Entities"
                  description="Resolve impacts against active mob hitboxes."
                  value={state.collision.collideWithEntities}
                  onChange={(v) => {
                    const blk = state.collision.collideWithBlocks;
                    setCollision({
                      collideWithEntities: v,
                      collideWith: blk && v ? 'both' : blk ? 'blocks' : v ? 'entities' : 'none',
                      stopOnCollision: blk || v,
                    });
                  }}
                />
              </div>

              {/* Hitbox Contact Behavior */}
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-slate-200 block">
                  Hitbox Contact Behavior
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {HITBOX_BEHAVIORS.map((hb) => {
                    const active = state.collision.hitboxBehavior === hb.id;
                    return (
                      <button
                        key={hb.id}
                        type="button"
                        onClick={() =>
                          setCollision({
                            hitboxBehavior: hb.id,
                            stopOnCollision: hb.id !== 'pass',
                          })
                        }
                        className={`px-2 py-1.5 rounded border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-semibold'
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

              {/* Collision Targets */}
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-slate-200 block">Collision Targets</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {COLLIDE_TARGETS.map((ct) => {
                    const active = state.collision.collideWith === ct.id;
                    return (
                      <button
                        key={ct.id}
                        type="button"
                        onClick={() => applyCollideTarget(ct.id)}
                        className={`px-2.5 py-1.5 text-center text-[11px] rounded border transition-colors cursor-pointer ${
                          active
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-semibold'
                            : 'bg-[#121418] border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {ct.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bounce & Pool Spread Multiplier */}
              <div className="space-y-3 pt-3 border-t border-white/10">
                <AmberSliderRow
                  id="ss-bounce"
                  label="Bounce Elasticity"
                  value={state.collision.bounceFactor}
                  min={0}
                  max={1}
                  step={0.05}
                  onChange={(v) => setCollision({ bounceFactor: v })}
                />
                <AmberSliderRow
                  id="ss-pool-spread"
                  label="Pool Spread Multiplier"
                  value={state.collision.poolSpread}
                  min={1}
                  max={3}
                  step={0.05}
                  unlockMax={unlockParameters}
                  onChange={(v) => setCollision({ poolSpread: v })}
                />
              </div>

              {/* Location parameters directly under Pool Spread Multiplier */}
              <div
                className="space-y-2.5 pt-3 border-t border-white/10"
                data-guide="Location | Offsets the emitter origin coordinates (X, Y, Z) inside the 3D scene."
              >
                <h4 className="text-xs font-semibold text-slate-100">Location</h4>
                <div className="space-y-2">
                  {(
                    [
                      { idx: 0, label: 'Location X', id: 'ss-loc-x' },
                      { idx: 1, label: 'Location Y', id: 'ss-loc-y' },
                      { idx: 2, label: 'Location Z', id: 'ss-loc-z' },
                    ] as const
                  ).map(({ idx, label, id }) => (
                    <div key={id} className="flex items-center justify-between gap-2">
                      <label htmlFor={id} className="text-xs font-medium text-slate-200">
                        {label}
                      </label>
                      <NumericInputWithSteppers
                        id={id}
                        ariaLabel={label}
                        value={state.origin[idx]}
                        min={-32}
                        max={32}
                        step={0.25}
                        unit="m"
                        accent="amber"
                        onChange={(v) =>
                          onChangeState((p) => {
                            const next: [number, number, number] = [...p.origin];
                            next[idx] = clampSandstormNumber(v, -32, 32, unlockParameters);
                            return { ...p, origin: next };
                          })
                        }
                      />
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onChangeState((p) => ({ ...p, origin: [0, 1.5, 0] }))}
                  className="w-full py-1.5 text-xs font-medium bg-[#121418] hover:bg-white/5 border border-white/10 rounded text-slate-300 cursor-pointer"
                >
                  Reset Origin (0, 1.5, 0)
                </button>
              </div>
            </section>
          )}

          {state.activeTab === 'events' && (
            <section
              className="space-y-4"
              data-testid="sandstorm-chain-tree"
              data-guide="Custom Events | Chain SFX, .particle.json bursts, Blockstorm .vfx.json, or Sandstorm FX across At Spawn, At Lifetime, At Collision, and At Death using Yes/No toggles."
            >
              <input
                ref={eventFileInputRef}
                type="file"
                className="hidden"
                onChange={handleEventFileSelected}
              />

              <div>
                <h3 className="text-xs font-semibold text-slate-100">
                  Custom Events & Chained Particles
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Chain from other VFX, Particle, or Sandstorm JSONs without replacing nested trees.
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

              {TRIGGER_KINDS.map((kind) => {
                const meta = TRIGGER_META[kind];
                const sfxNode = findSlotNode(state.events, kind, 'sfx');
                const partNode = findSlotNode(state.events, kind, 'particle');
                const vfxNode = findSlotNode(state.events, kind, 'vfx');
                const ssNode = findSlotNode(state.events, kind, 'sandstorm');
                const lifeTriggerPoint = ssNode?.triggerPoint ?? partNode?.triggerPoint ?? vfxNode?.triggerPoint ?? sfxNode?.triggerPoint ?? 0.5;

                return (
                  <div
                    key={kind}
                    data-testid={`ss-event-card-${kind}`}
                    className="bg-[#121418] border border-white/10 rounded-md p-3 space-y-2.5"
                  >
                    <h4 className={`text-xs font-semibold ${meta.color}`}>{meta.label}</h4>

                    {/* Play SFX */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <AmberYesNoSwitch
                            id={`ss-ev-${kind}-sfx`}
                            label={`${meta.label} Play SFX`}
                            value={Boolean(sfxNode?.enabled)}
                            compact
                            onChange={(v) =>
                              upsertSlotNode(kind, 'sfx', { enabled: v, action: 'playSfx' })
                            }
                          />
                          <span className="text-xs text-slate-200 truncate">Play SFX</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => triggerEventImport(kind, 'audio')}
                          className="flex items-center gap-1 px-2 py-0.5 text-[11px] bg-[#1b2029] hover:bg-[#252c38] border border-white/10 rounded text-amber-300 cursor-pointer shrink-0"
                        >
                          <Upload className="w-3 h-3" aria-hidden="true" />
                          <span>Import</span>
                        </button>
                      </div>
                      {sfxNode?.enabled && (
                        <div className="pl-2 flex items-center justify-between gap-2">
                          {sfxNode.audioDataUrl ? (
                            <>
                              <span className="text-[11px] font-mono text-emerald-300 truncate">
                                SFX: {sfxNode.importedIdentifier || sfxNode.name}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  upsertSlotNode(kind, 'sfx', {
                                    sourceType: 'builtin',
                                    sfxPreset: 'whoosh',
                                    audioDataUrl: null,
                                    importedIdentifier: undefined,
                                  })
                                }
                                className="px-1.5 py-0.5 text-[10px] bg-[#181c23] hover:bg-white/10 border border-white/10 rounded text-slate-300 shrink-0 cursor-pointer"
                              >
                                Use Built-in
                              </button>
                            </>
                          ) : (
                            <select
                              aria-label={`${meta.label} SFX preset`}
                              value={sfxNode.sfxPreset || 'whoosh'}
                              onChange={(e) =>
                                upsertSlotNode(kind, 'sfx', {
                                  enabled: true,
                                  sourceType: 'builtin',
                                  sfxPreset: e.target.value,
                                  audioDataUrl: null,
                                })
                              }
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

                    {/* Spawn Particle (.particle.json) */}
                    <div className="space-y-1.5 pt-1 border-t border-white/5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <AmberYesNoSwitch
                            id={`ss-ev-${kind}-particle`}
                            label={`${meta.label} Spawn Particle`}
                            value={Boolean(partNode?.enabled)}
                            compact
                            onChange={(v) =>
                              upsertSlotNode(kind, 'particle', {
                                enabled: v,
                                action: 'spawnParticle',
                                sourceType: 'particle',
                              })
                            }
                          />
                          <span className="text-xs text-slate-200 truncate">Spawn Particle</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => triggerEventImport(kind, 'particle')}
                          className="flex items-center gap-1 px-2 py-0.5 text-[11px] bg-[#1b2029] hover:bg-[#252c38] border border-white/10 rounded text-amber-300 cursor-pointer shrink-0"
                        >
                          <Upload className="w-3 h-3" aria-hidden="true" />
                          <span>Import</span>
                        </button>
                      </div>
                      {partNode?.enabled && (
                        <div className="pl-2 flex items-center justify-between gap-2">
                          <select
                            aria-label={`${meta.label} particle preset`}
                            value={partNode.importedIdentifier || partNode.name}
                            onChange={(e) => {
                              const val = e.target.value;
                              const libCfg = particleLibrary[val];
                              upsertSlotNode(kind, 'particle', {
                                enabled: true,
                                sourceType: 'particle',
                                importedIdentifier: libCfg ? libCfg.identifier : val,
                                importedConfig: libCfg ?? undefined,
                                name: val,
                              });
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
                            <optgroup label="Vanilla Presets">
                              {FLOW_PRESETS.filter((fp) => fp !== 'Custom').map((fp) => (
                                <option key={fp} value={fp}>
                                  {fp}
                                </option>
                              ))}
                            </optgroup>
                          </select>
                        </div>
                      )}
                    </div>

                    {/* Spawn Blockstorm Particle (.vfx.json) */}
                    <div className="space-y-1.5 pt-1 border-t border-white/5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <AmberYesNoSwitch
                            id={`ss-ev-${kind}-vfx`}
                            label={`${meta.label} Spawn Blockstorm VFX`}
                            value={Boolean(vfxNode?.enabled)}
                            compact
                            onChange={(v) =>
                              upsertSlotNode(kind, 'vfx', {
                                enabled: v,
                                action: 'spawnParticle',
                                sourceType: 'vfx',
                              })
                            }
                          />
                          <span className="text-xs text-slate-200 truncate">
                            Spawn Blockstorm VFX
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => triggerEventImport(kind, 'vfx')}
                          className="flex items-center gap-1 px-2 py-0.5 text-[11px] bg-[#1b2029] hover:bg-[#252c38] border border-white/10 rounded text-cyan-300 cursor-pointer shrink-0"
                        >
                          <Upload className="w-3 h-3" aria-hidden="true" />
                          <span>Import</span>
                        </button>
                      </div>
                      {vfxNode?.enabled && (
                        <div className="pl-2 flex items-center justify-between gap-2">
                          <select
                            aria-label={`${meta.label} Blockstorm VFX`}
                            value={vfxNode.importedIdentifier || vfxNode.name}
                            onChange={(e) => {
                              const val = e.target.value;
                              const libVfx = vfxLibrary[val];
                              upsertSlotNode(kind, 'vfx', {
                                enabled: true,
                                sourceType: 'vfx',
                                importedIdentifier: libVfx ? libVfx.identifier : val,
                                importedConfig: libVfx ?? undefined,
                                name: val,
                              });
                            }}
                            className="w-full px-1.5 py-0.5 text-[11px] bg-[#181c23] border border-white/10 rounded text-slate-200"
                          >
                            {importedVfxIds.length > 0 && (
                              <optgroup label="Imported / Saved VFX">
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
                        </div>
                      )}
                    </div>

                    {/* Chain Sandstorm FX (.sandstorm.json) */}
                    <div className="space-y-1.5 pt-1 border-t border-white/5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <AmberYesNoSwitch
                            id={`ss-ev-${kind}-sandstorm`}
                            label={`${meta.label} Chain Sandstorm FX`}
                            value={Boolean(ssNode?.enabled)}
                            compact
                            onChange={(v) =>
                              upsertSlotNode(kind, 'sandstorm', {
                                enabled: v,
                                action: 'evolve',
                              })
                            }
                          />
                          <span className="text-xs text-slate-200 truncate">
                            Chain Sandstorm FX
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => triggerEventImport(kind, 'sandstorm')}
                          className="flex items-center gap-1 px-2 py-0.5 text-[11px] bg-[#1b2029] hover:bg-[#252c38] border border-white/10 rounded text-amber-300 cursor-pointer shrink-0"
                        >
                          <Upload className="w-3 h-3" aria-hidden="true" />
                          <span>Import</span>
                        </button>
                      </div>
                      {ssNode?.enabled && (
                        <div className="pl-2 flex items-center justify-between gap-2">
                          {ssNode.sourceType === 'imported' && ssNode.importedIdentifier ? (
                            <>
                              <span className="text-[11px] font-mono text-amber-300 truncate">
                                JSON: {ssNode.importedIdentifier}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  upsertSlotNode(kind, 'sandstorm', {
                                    sourceType: 'builtin',
                                    preset: 'Sparkle',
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
                              aria-label={`${meta.label} Sandstorm preset`}
                              value={ssNode.preset}
                              onChange={(e) =>
                                upsertSlotNode(kind, 'sandstorm', {
                                  enabled: true,
                                  sourceType: 'builtin',
                                  preset: e.target.value as SandstormCorePresetName,
                                })
                              }
                              className="w-full px-1.5 py-0.5 text-[11px] bg-[#181c23] border border-white/10 rounded text-slate-200"
                            >
                              {SANDSTORM_CORE_PRESETS.map((cp) => (
                                <option key={cp} value={cp}>
                                  {cp}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      )}
                    </div>

                    {kind === 'atLifetime' && (
                      <div className="pt-1.5 border-t border-white/5">
                        <AmberSliderRow
                          id="ss-lifetime-trigger-pt"
                          label="Trigger Point"
                          value={Math.round(lifeTriggerPoint * 100)}
                          min={5}
                          max={95}
                          step={5}
                          unit="%"
                          integer
                          onChange={(pct) => {
                            const tp = Math.max(0.05, Math.min(0.95, pct / 100));
                            onChangeState((p) => ({
                              ...p,
                              events: {
                                ...p.events,
                                atLifetime: p.events.atLifetime.map((n) => ({
                                  ...n,
                                  triggerPoint: tp,
                                })),
                              },
                            }));
                          }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Collapsible Nested Chain Tree (preserves multi-stage chains like Nuke Star Chain) */}
              <div className="rounded-md bg-[#121418] border border-white/10">
                <button
                  type="button"
                  onClick={() => setChainTreeOpen((prev) => !prev)}
                  className="w-full flex items-center justify-between px-3 py-2 text-[11px] font-semibold text-slate-200 hover:text-white cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    {chainTreeOpen ? (
                      <ChevronDown className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                    )}
                    <span>Nested Chain Nodes</span>
                  </span>
                  <span className="font-mono text-amber-300 tabular-nums">
                    {totalTreeNodes} nodes
                  </span>
                </button>
                {chainTreeOpen && (
                  <div className="px-2.5 pb-2.5 space-y-2 border-t border-white/10 pt-2">
                    <div className="grid grid-cols-2 gap-1.5">
                      {TRIGGER_KINDS.map((kind) => (
                        <button
                          key={kind}
                          type="button"
                          onClick={() => handleAddNode(null, kind)}
                          className="inline-flex items-center justify-center gap-1 py-1 px-2 rounded bg-[#171a20] hover:bg-amber-500/20 border border-white/10 hover:border-amber-400/50 text-[10px] font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-3 h-3 text-amber-400" aria-hidden="true" />
                          <span>{TRIGGER_META[kind].short}</span>
                        </button>
                      ))}
                    </div>
                    {totalTreeNodes === 0 ? (
                      <p className="text-[10.5px] text-slate-400 text-center py-2">
                        No chained nodes yet.
                      </p>
                    ) : (
                      <div className="pl-2 ml-1 border-l border-amber-500/30 space-y-2">
                        {TRIGGER_KINDS.map((kind) =>
                          state.events[kind].map((node) => (
                            <TriggerNodeCard
                              key={node.id}
                              node={node}
                              kind={kind}
                              depth={1}
                              selectedId={selectedNodeId}
                              onSelect={setSelectedNodeId}
                              onUpdate={handleUpdateNode}
                              onAddChild={handleAddNode}
                            />
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Advanced Events */}
              <div
                className="space-y-3 pt-3 border-t border-white/10"
                data-guide="Advanced Events | Expire particles on first contact or fire collision events after a specific bounce count."
              >
                <h3 className="text-xs font-semibold text-slate-100">Advanced Events</h3>
                <div className="bg-[#121418] border border-white/10 rounded-md px-3">
                  <AmberYesNoSwitch
                    id="ss-expire-on-contact"
                    label="Expire On Contact"
                    description="Immediately kill particles upon first block or entity collision."
                    value={advanced.expireOnContact}
                    onChange={(v) =>
                      onChangeState((p) => ({
                        ...p,
                        events: {
                          ...p.events,
                          advanced: {
                            ...(p.events.advanced ?? DEFAULT_SANDSTORM_ADVANCED_EVENTS),
                            expireOnContact: v,
                          },
                        },
                      }))
                    }
                  />
                </div>
                <AmberSliderRow
                  id="ss-trigger-bounce-count"
                  label="Trigger On Bounce Count"
                  value={advanced.triggerOnBounceCount}
                  min={0}
                  max={10}
                  step={1}
                  integer
                  unlockMax={unlockParameters}
                  onChange={(v) =>
                    onChangeState((p) => ({
                      ...p,
                      events: {
                        ...p.events,
                        advanced: {
                          ...(p.events.advanced ?? DEFAULT_SANDSTORM_ADVANCED_EVENTS),
                          triggerOnBounceCount: Math.max(0, Math.round(v)),
                        },
                      },
                    }))
                  }
                />
              </div>

              {recentEvents.length > 0 && (
                <div className="pt-3 border-t border-white/10 space-y-1">
                  <span className="text-[10px] font-semibold text-slate-400 block">
                    Live Chain Log
                  </span>
                  <div className="space-y-1 max-h-28 overflow-y-auto">
                    {recentEvents.map((ev, idx) => (
                      <div
                        key={`${ev}-${idx}`}
                        className="px-2 py-1 rounded bg-[#121418] text-[10px] font-mono text-amber-200/90 truncate"
                      >
                        {ev}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      </aside>
    );
  }
);
