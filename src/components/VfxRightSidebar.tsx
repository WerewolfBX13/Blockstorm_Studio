import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  Upload,
  Volume2,
  VolumeX,
  Play,
  FileCode2,
  Sparkles,
} from 'lucide-react';
import { VfxProjectState } from '../types/vfx';
import { VFX_COLOR_PALETTES } from '../engine/vfxPresets';
import { generateVfxJson } from '../engine/vfxExport';
import { parseVfxJson } from '../engine/vfxImport';
import { soundSynth } from '../utils/soundSynth';
import { RenderPreviewSection } from './RenderPreviewSection';

interface VfxRightSidebarProps {
  state: VfxProjectState;
  vfxLibrary: Record<string, VfxProjectState>;
  onChangeState: (updater: (prev: VfxProjectState) => VfxProjectState) => void;
  onImportVfx: (loaded: VfxProjectState) => void;
  onImportAnyJson?: (rawText: string, filename?: string) => string | null;
  onSaveVfxJson: () => void;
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

export const VfxRightSidebar: React.FC<VfxRightSidebarProps> = React.memo(({
  state,
  vfxLibrary,
  onChangeState,
  onImportVfx,
  onImportAnyJson,
  onSaveVfxJson,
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
  const vfxJsonInputRef = useRef<HTMLInputElement | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const jsonSnippet = useMemo(() => {
    const obj = generateVfxJson(state);
    return JSON.stringify(obj, null, 2).slice(0, 700);
  }, [state]);

  const handleVfxUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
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
        const parsed = parseVfxJson(text, {
          library: vfxLibrary,
          fallbackFilename: file.name,
        });
        onImportVfx(parsed);
      } catch (err) {
        setImportError(err instanceof Error ? err.message : 'Failed to parse .vfx.json file.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <aside
      aria-label="VFX Shader Palette and Export"
      className="w-full flex-1 bg-[#171a20] flex flex-col min-h-0"
    >
      <input
        ref={vfxJsonInputRef}
        type="file"
        accept=".json,.particle.json,.vfx.json,.sandstorm.json,application/json"
        className="hidden"
        aria-hidden="true"
        onChange={handleVfxUpload}
      />

      <div className="px-4 py-2.5 border-b border-white/10 bg-[#121418] flex items-center justify-between shrink-0">
        <h2 className="text-xs font-semibold text-slate-100">Shader Palette & Export</h2>
        <span className="text-[11px] font-mono text-violet-300">
          {state.shader.pixelMode === 'smooth'
            ? 'Smooth'
            : `Pixelate ${state.shader.pixelResolution}px`}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Tri-Tone Shader Colors */}
        <section
          className="space-y-3"
          data-guide="Shader Color Ramp | Controls the 3-stop palette (Secondary base, Primary body, Rim/Core highlight) mapped onto quantized shader luminance."
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-100">Shader Color Ramp</h3>
            <span className="text-[11px] font-mono text-slate-400">
              {state.shader.pixelResolution}px · {state.shader.colorSteps} bands
            </span>
          </div>

          <div
            className="h-7 w-full rounded border border-white/15"
            style={{
              background: `linear-gradient(90deg, ${state.shader.secondaryColor} 0%, ${state.shader.primaryColor} 55%, ${state.shader.accentColor} 100%)`,
            }}
          />

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { key: 'primaryColor', label: 'Primary' },
                { key: 'secondaryColor', label: 'Secondary' },
                { key: 'accentColor', label: 'Rim / Core' },
              ] as const
            ).map(({ key, label }) => (
              <label
                key={key}
                className="flex flex-col items-center gap-1 p-2 rounded bg-[#121418] border border-white/10 cursor-pointer"
              >
                <input
                  type="color"
                  aria-label={label}
                  value={state.shader[key]}
                  onChange={(e) =>
                    onChangeState((p) => ({
                      ...p,
                      shader: { ...p.shader, [key]: e.target.value },
                    }))
                  }
                  className="w-8 h-6 bg-transparent border-0 cursor-pointer p-0"
                />
                <span className="text-[10px] text-slate-300">{label}</span>
              </label>
            ))}
          </div>

          <div
            className="space-y-1.5"
            data-guide="Quick Elemental Palettes | Applies coordinated 3-color elemental ramps (Arcane, Cryo, Magma, Toxic, Cosmic) without resetting your VFX shape."
          >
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
                      shader: {
                        ...p.shader,
                        primaryColor: pal.primary,
                        secondaryColor: pal.secondary,
                        accentColor: pal.accent,
                      },
                    }))
                  }
                  className="flex items-center gap-2 px-2 py-1.5 text-[11px] bg-[#121418] hover:bg-white/5 border border-white/10 rounded text-slate-200 cursor-pointer"
                >
                  <span
                    className="w-3 h-3 rounded-sm shrink-0 border border-white/20"
                    style={{ backgroundColor: pal.primary }}
                  />
                  <span className="truncate">{pal.label}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        <hr className="border-white/10" />

        {/* Export / Import .vfx.json */}
        <section className="space-y-2">
          <button
            type="button"
            onClick={onSaveVfxJson}
            data-guide="Save Blockstorm VFX JSON | Downloads a .vfx.json definition ready for NeoForge 1.21.1 or re-editing."
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold bg-violet-500 hover:bg-violet-400 text-slate-950 rounded-md transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Save Blockstorm VFX JSON</span>
          </button>

          <button
            type="button"
            data-guide="Import VFX JSON | Loads a previously saved .vfx.json file back into the studio with all shader, aim, collision, and event settings intact."
            onClick={() => {
              if (vfxJsonInputRef.current) {
                vfxJsonInputRef.current.value = '';
                vfxJsonInputRef.current.click();
              }
            }}
            className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium bg-[#121418] hover:bg-violet-500/15 hover:border-violet-400 border border-white/10 rounded-md text-slate-100 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Upload className="w-3.5 h-3.5 text-violet-300" aria-hidden="true" />
              <span>Import VFX JSON</span>
            </span>
            <span className="text-[10px] text-slate-400">.vfx.json</span>
          </button>

          {importError && (
            <p
              role="alert"
              className="text-[11px] text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded px-2.5 py-1.5"
            >
              {importError}
            </p>
          )}
        </section>

        <hr className="border-white/10" />

        {/* Audio SFX Preview */}
        <section
          className="space-y-2.5"
          data-guide="VFX Audio Preview | Audition Cast, Impact, and Peak sound effects or mute/unmute preview playback."
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-100">VFX Audio Preview</h3>
            <button
              type="button"
              onClick={() => onChangeState((p) => ({ ...p, muted: !p.muted }))}
              className="flex items-center gap-1 px-2 py-0.5 text-[11px] bg-[#121418] border border-white/10 rounded text-slate-300 hover:text-white cursor-pointer"
            >
              {state.muted ? (
                <>
                  <VolumeX className="w-3 h-3 text-slate-400" aria-hidden="true" />
                  <span>Muted</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3 h-3 text-violet-300" aria-hidden="true" />
                  <span>Audio On</span>
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { key: 'atStart', label: 'Cast' },
                { key: 'atImpact', label: 'Impact' },
                { key: 'atPeak', label: 'Peak' },
              ] as const
            ).map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  const sfx = state.events[key].playSfx;
                  if (sfx.dataUrl) {
                    soundSynth.playDataUrl(sfx.dataUrl);
                  } else {
                    soundSynth.playBuiltin(sfx.presetId, 0);
                  }
                }}
                className="flex items-center justify-center gap-1 py-1.5 px-2 text-[11px] bg-[#121418] hover:bg-white/5 border border-white/10 rounded text-slate-200 cursor-pointer"
              >
                <Play className="w-3 h-3 text-violet-300" aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </section>

        <hr className="border-white/10" />

        {/* Render Preview beneath VFX Audio Preview */}
        <RenderPreviewSection
          accentColor="violet"
          isRecording={isRecordingPreview}
          progress={recordingProgress}
          includeJson={recordIncludeJson}
          cycleMode={recordCycleMode}
          jsonExtLabel=".vfx.json"
          onToggleIncludeJson={onToggleRecordIncludeJson}
          onChangeCycleMode={onChangeRecordCycleMode}
          onStartRecording={onStartRenderPreview}
          onStopRecording={onStopRenderPreview}
        />

        <hr className="border-white/10" />

        {/* NeoForge 1.21.1 Library Mod Target */}
        <section className="bg-[#121418] border border-white/10 rounded-md p-3 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-300">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Target: NeoForge 1.21.1 Library</span>
          </div>
          <p className="text-[11px] text-slate-400 leading-snug">
            Exports non-node pixelated shader VFX definitions (<code className="font-mono text-slate-300">.vfx.json</code>) and linked <code className="font-mono text-slate-300">.particle.json</code> triggers for the upcoming Blockstorm NeoForge 1.21.1 mod.
          </p>
        </section>

        {/* Live JSON Preview */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-100">Blockstorm VFX JSON</span>
            <button
              type="button"
              onClick={onOpenJsonModal}
              data-guide="Full View | Opens the complete formatted JSON inspector modal with copy and download buttons."
              className="flex items-center gap-1 text-[11px] text-violet-300 hover:text-violet-200 cursor-pointer"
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
});
