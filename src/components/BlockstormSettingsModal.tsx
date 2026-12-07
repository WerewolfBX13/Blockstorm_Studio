import React from 'react';
import { RotateCcw, Settings, Sparkles, Unlock, X } from 'lucide-react';
import { BlockstormGlobalSettings, GlobalOverrideMode } from '../types/vfx';
import { DEFAULT_GLOBAL_SETTINGS } from '../engine/vfxPresets';
import { clamp } from '../engine/stateRules';

interface BlockstormSettingsModalProps {
  isOpen: boolean;
  settings: BlockstormGlobalSettings;
  onChange: (next: BlockstormGlobalSettings) => void;
  onClose: () => void;
}

const OverrideSegmented: React.FC<{
  label: string;
  description: string;
  value: GlobalOverrideMode;
  options: { id: GlobalOverrideMode; label: string; activeClass: string }[];
  onChange: (next: GlobalOverrideMode) => void;
}> = ({ label, description, value, options, onChange }) => (
  <div className="bg-[#121418] border border-white/10 rounded-lg p-3.5 space-y-2.5">
    <div>
      <h3 className="text-xs font-semibold text-slate-100">{label}</h3>
      <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{description}</p>
    </div>
    <div className="grid grid-cols-3 gap-1.5" role="group" aria-label={label}>
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.id)}
            className={`px-2.5 py-1.5 text-[11px] font-semibold rounded border transition-colors cursor-pointer whitespace-nowrap ${
              active
                ? opt.activeClass
                : 'bg-[#171a20] border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  </div>
);

export const BlockstormSettingsModal: React.FC<BlockstormSettingsModalProps> = ({
  isOpen,
  settings,
  onChange,
  onClose,
}) => {
  if (!isOpen) return null;

  const isDefault =
    settings.bloomOverride === DEFAULT_GLOBAL_SETTINGS.bloomOverride &&
    settings.noGlowOverride === DEFAULT_GLOBAL_SETTINGS.noGlowOverride &&
    settings.glowBoostWeight === DEFAULT_GLOBAL_SETTINGS.glowBoostWeight &&
    settings.bloomIntensityWeight === DEFAULT_GLOBAL_SETTINGS.bloomIntensityWeight &&
    settings.unlockParameters === DEFAULT_GLOBAL_SETTINGS.unlockParameters;

  const updateWeight = (key: 'glowBoostWeight' | 'bloomIntensityWeight', raw: number) => {
    const num = Number.isFinite(raw) ? raw : 1.0;
    const maxVal = settings.unlockParameters ? 999 : 4.0;
    onChange({
      ...settings,
      [key]: Math.round(clamp(num, 0, maxVal) * 100) / 100,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="blockstorm-settings-title"
      data-testid="blockstorm-settings-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-xl bg-[#171a20] border border-white/15 shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 bg-[#14171d]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-md bg-violet-500/20 border border-violet-400/40 flex items-center justify-center text-violet-300">
              <Settings className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="blockstorm-settings-title"
                className="text-sm font-bold text-slate-100 leading-tight"
              >
                Blockstorm Particle Settings
              </h2>
              <p className="text-[11px] text-slate-400">
                Global viewport overrides across all VFX presets &middot; Press{' '}
                <kbd className="px-1 py-0.2 rounded bg-white/10 text-slate-200 font-mono text-[10px]">
                  ESC
                </kbd>{' '}
                to toggle
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close Blockstorm Particle Settings"
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-3.5 max-h-[75vh] overflow-y-auto">
          <OverrideSegmented
            label="Emissive HDR Bloom"
            description="Globally force GPU UnrealBloom post-processing on or off for every preset."
            value={settings.bloomOverride}
            options={[
              {
                id: 'force_off',
                label: 'Disable All',
                activeClass: 'bg-rose-500/25 border-rose-400 text-rose-200',
              },
              {
                id: 'default',
                label: 'Preset Default',
                activeClass: 'bg-slate-600/40 border-slate-400 text-slate-100',
              },
              {
                id: 'force_on',
                label: 'Enable All',
                activeClass: 'bg-violet-500/25 border-violet-400 text-violet-200',
              },
            ]}
            onChange={(bloomOverride) => onChange({ ...settings, bloomOverride })}
          />

          <div className="bg-[#121418] border border-white/10 rounded-lg p-3.5 space-y-3">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-violet-300" aria-hidden="true" />
              <h3 className="text-xs font-semibold text-slate-100">Emissive &amp; Bloom Weight</h3>
            </div>
            <p className="text-[11px] text-slate-400 -mt-1.5 leading-snug">
              Global multipliers applied on top of each preset&apos;s glow and bloom values (1.0 = neutral).
            </p>

            {/* Glow Boost Weight */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="global-glow-boost-weight" className="text-xs font-medium text-slate-200">
                  Glow Boost
                </label>
                <div className="flex items-center gap-1">
                  <input
                    id="global-glow-boost-weight-num"
                    aria-label="Glow Boost weight"
                    type="number"
                    min={0}
                    max={settings.unlockParameters ? 999 : 4}
                    step={0.05}
                    value={settings.glowBoostWeight}
                    onChange={(e) => updateWeight('glowBoostWeight', parseFloat(e.target.value))}
                    className="w-16 px-1.5 py-0.5 text-right text-xs font-mono tabular-nums bg-[#171a20] border border-white/10 rounded text-slate-100 focus:outline-none focus:border-violet-400"
                  />
                  <span className="text-[11px] text-slate-400 font-mono w-4">x</span>
                </div>
              </div>
              <input
                id="global-glow-boost-weight"
                type="range"
                min={0}
                max={4}
                step={0.05}
                value={clamp(settings.glowBoostWeight, 0, 4)}
                onChange={(e) => updateWeight('glowBoostWeight', parseFloat(e.target.value))}
                className="w-full h-1.5 bg-[#171a20] rounded-lg cursor-pointer accent-violet-400"
              />
            </div>

            {/* Bloom Intensity Weight */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="global-bloom-intensity-weight" className="text-xs font-medium text-slate-200">
                  Bloom Intensity
                </label>
                <div className="flex items-center gap-1">
                  <input
                    id="global-bloom-intensity-weight-num"
                    aria-label="Bloom Intensity weight"
                    type="number"
                    min={0}
                    max={settings.unlockParameters ? 999 : 4}
                    step={0.05}
                    value={settings.bloomIntensityWeight}
                    onChange={(e) => updateWeight('bloomIntensityWeight', parseFloat(e.target.value))}
                    className="w-16 px-1.5 py-0.5 text-right text-xs font-mono tabular-nums bg-[#171a20] border border-white/10 rounded text-slate-100 focus:outline-none focus:border-violet-400"
                  />
                  <span className="text-[11px] text-slate-400 font-mono w-4">x</span>
                </div>
              </div>
              <input
                id="global-bloom-intensity-weight"
                type="range"
                min={0}
                max={4}
                step={0.05}
                value={clamp(settings.bloomIntensityWeight, 0, 4)}
                onChange={(e) => updateWeight('bloomIntensityWeight', parseFloat(e.target.value))}
                className="w-full h-1.5 bg-[#171a20] rounded-lg cursor-pointer accent-violet-400"
              />
            </div>
          </div>

          <OverrideSegmented
            label="No Glow"
            description="Globally suppress or allow emissive shader glow and bloom halos across all presets."
            value={settings.noGlowOverride}
            options={[
              {
                id: 'force_on',
                label: 'Enable All',
                activeClass: 'bg-amber-500/25 border-amber-400 text-amber-200',
              },
              {
                id: 'default',
                label: 'Preset Default',
                activeClass: 'bg-slate-600/40 border-slate-400 text-slate-100',
              },
              {
                id: 'force_off',
                label: 'Disable All',
                activeClass: 'bg-emerald-500/25 border-emerald-400 text-emerald-200',
              },
            ]}
            onChange={(noGlowOverride) => onChange({ ...settings, noGlowOverride })}
          />

          <div className="bg-[#121418] border border-white/10 rounded-lg p-3.5 flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5">
                <Unlock className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                <h3 className="text-xs font-semibold text-slate-100">Unlock Parameters</h3>
              </div>
              <p className="text-[11px] text-slate-400 leading-snug">
                Allow typing up to <span className="font-mono text-slate-200">999</span> into manual numeric inputs while keeping slider ranges at their normal defaults.
              </p>
            </div>
            <div
              className="inline-flex rounded-md bg-[#171a20] p-0.5 border border-white/10 shrink-0"
              role="group"
              aria-label="Unlock Parameters"
            >
              <button
                type="button"
                data-testid="unlock-params-yes"
                aria-pressed={settings.unlockParameters}
                onClick={() => onChange({ ...settings, unlockParameters: true })}
                className={`px-3 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                  settings.unlockParameters
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Yes
              </button>
              <button
                type="button"
                data-testid="unlock-params-no"
                aria-pressed={!settings.unlockParameters}
                onClick={() => onChange({ ...settings, unlockParameters: false })}
                className={`px-3 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                  !settings.unlockParameters
                    ? 'bg-slate-700 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                No
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-white/10 bg-[#14171d] flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={isDefault}
            onClick={() => onChange({ ...DEFAULT_GLOBAL_SETTINGS })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-white/10 bg-[#121418] text-slate-300 hover:text-white hover:border-white/25 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset Defaults</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold rounded-md bg-violet-500 hover:bg-violet-400 text-white transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
