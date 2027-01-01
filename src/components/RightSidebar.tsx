import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  Upload,
  FileCode2,
} from 'lucide-react';
import { MinecraftTarget, ParticleProjectState } from '../types/particle';
import { MINECRAFT_TARGETS, generateSnowstormJson } from '../engine/snowstormExport';
import { parseSnowstormJson } from '../engine/snowstormImport';
import { VFX_COLOR_PALETTES } from '../engine/vfxPresets';
import { RenderPreviewSection } from './RenderPreviewSection';
import { TextureSelectionTools } from './TextureSelectionTools';

interface RightSidebarProps {
  state: ParticleProjectState;
  particleLibrary: Record<string, ParticleProjectState>;
  onChangeState: (updater: (prev: ParticleProjectState) => ParticleProjectState) => void;
  onImportParticle: (loaded: ParticleProjectState) => void;
  onImportAnyJson?: (rawText: string, filename?: string) => string | null;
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
  onImportAnyJson,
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
  const particleJsonInputRef = useRef<HTMLInputElement | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const colorRamp = state.texture.colorRamp ?? {
    enabled: false,
    primary: state.texture.tintColor,
    secondary: '#0284c7',
    accent: '#e0f2fe',
    rainbow: false,
  };

  const jsonSnippet = useMemo(() => {
    const obj = generateSnowstormJson(state);
    return JSON.stringify(obj, null, 2).slice(0, 700);
  }, [state]);

  const handleParticleJsonUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = typeof reader.result === 'string' ? reader.result : '';
        if (onImportAnyJson) {
          const errMsg = onImportAnyJson(text, file.name);
          if (errMsg) setImportError(errMsg);
          return;
        }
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
      aria-label="Texture Selection Tools and Color Ramp"
      className="w-full flex-1 bg-[#171a20] flex flex-col min-h-0"
    >
      {/* Hidden File Input */}
      <input
        ref={particleJsonInputRef}
        type="file"
        accept=".json,.particle.json,.vfx.json,.sandstorm.json,application/json"
        className="hidden"
        aria-hidden="true"
        onChange={handleParticleJsonUpload}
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
        {/* Paginated Texture & Selection Tools */}
        <TextureSelectionTools
          texture={state.texture}
          accentColor="sky"
          idPrefix="vanilla"
          onChangeTexture={(updater) =>
            onChangeState((p) => ({
              ...p,
              texture: updater(p.texture),
            }))
          }
        />

        {/* Save / Import Particle JSON */}
        <section className="space-y-1.5">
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
        </section>

        <hr className="border-white/10" />

        {/* Color Ramp Mechanic (replaces Sound & Collision SFX) */}
        <section
          className="space-y-3"
          data-guide="Color Ramp | Varies particle tint colors across a 3-stop elemental gradient or full rainbow spectrum."
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-100">Color Ramp</h3>
            <div
              className="inline-flex rounded bg-[#121418] p-0.5 border border-white/10"
              role="group"
              aria-label="Enable Color Ramp"
            >
              <button
                type="button"
                aria-pressed={colorRamp.enabled}
                onClick={() =>
                  onChangeState((p) => ({
                    ...p,
                    texture: {
                      ...p.texture,
                      noTint: false,
                      colorRamp: { ...colorRamp, enabled: true },
                    },
                  }))
                }
                className={`px-2 py-0.5 text-[10px] font-semibold rounded cursor-pointer ${
                  colorRamp.enabled ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Yes
              </button>
              <button
                type="button"
                aria-pressed={!colorRamp.enabled}
                onClick={() =>
                  onChangeState((p) => ({
                    ...p,
                    texture: {
                      ...p.texture,
                      colorRamp: { ...colorRamp, enabled: false },
                    },
                  }))
                }
                className={`px-2 py-0.5 text-[10px] font-semibold rounded cursor-pointer ${
                  !colorRamp.enabled ? 'bg-slate-700 text-slate-100' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                No
              </button>
            </div>
          </div>

          <div
            className="h-6 w-full rounded border border-white/15"
            style={{
              background: colorRamp.rainbow
                ? 'linear-gradient(90deg, #ef4444, #f59e0b, #eab308, #22c55e, #06b6d4, #3b82f6, #a855f7, #ec4899)'
                : `linear-gradient(90deg, ${colorRamp.secondary} 0%, ${colorRamp.primary} 55%, ${colorRamp.accent} 100%)`,
            }}
          />

          <div className="flex items-center justify-between gap-2 bg-[#121418] border border-white/10 rounded px-2.5 py-2">
            <span className="text-[11px] font-medium text-slate-200">
              Vary Colors (Rainbow)
            </span>
            <div
              className="inline-flex rounded bg-[#171a20] p-0.5 border border-white/10"
              role="group"
              aria-label="Vary Particle Colors Rainbow"
            >
              <button
                type="button"
                aria-pressed={colorRamp.rainbow}
                onClick={() =>
                  onChangeState((p) => ({
                    ...p,
                    texture: {
                      ...p.texture,
                      noTint: false,
                      colorRamp: { ...colorRamp, enabled: true, rainbow: true },
                    },
                  }))
                }
                className={`px-2 py-0.5 text-[10px] font-semibold rounded cursor-pointer ${
                  colorRamp.rainbow ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Yes
              </button>
              <button
                type="button"
                aria-pressed={!colorRamp.rainbow}
                onClick={() =>
                  onChangeState((p) => ({
                    ...p,
                    texture: {
                      ...p.texture,
                      colorRamp: { ...colorRamp, rainbow: false },
                    },
                  }))
                }
                className={`px-2 py-0.5 text-[10px] font-semibold rounded cursor-pointer ${
                  !colorRamp.rainbow ? 'bg-slate-700 text-slate-100' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                No
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { key: 'primary', label: 'Primary' },
                { key: 'secondary', label: 'Secondary' },
                { key: 'accent', label: 'Rim / Core' },
              ] as const
            ).map(({ key, label }) => (
              <label
                key={key}
                className="flex flex-col items-center gap-1 p-1.5 rounded bg-[#121418] border border-white/10 cursor-pointer"
              >
                <input
                  type="color"
                  aria-label={`Color Ramp ${label}`}
                  value={colorRamp[key]}
                  onChange={(e) =>
                    onChangeState((p) => ({
                      ...p,
                      texture: {
                        ...p.texture,
                        noTint: false,
                        tintColor: key === 'primary' ? e.target.value : p.texture.tintColor,
                        colorRamp: {
                          ...colorRamp,
                          enabled: true,
                          rainbow: false,
                          [key]: e.target.value,
                        },
                      },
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
                  onClick={() =>
                    onChangeState((p) => ({
                      ...p,
                      texture: {
                        ...p.texture,
                        noTint: false,
                        tintColor: pal.primary,
                        colorRamp: {
                          enabled: true,
                          primary: pal.primary,
                          secondary: pal.secondary,
                          accent: pal.accent,
                          rainbow: false,
                        },
                      },
                    }))
                  }
                  className="flex items-center gap-2 px-2 py-1.5 text-[11px] bg-[#121418] hover:bg-white/5 border border-white/10 rounded text-slate-200 cursor-pointer"
                >
                  <span
                    className="w-3 h-3 rounded-sm shrink-0 border border-white/20"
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
