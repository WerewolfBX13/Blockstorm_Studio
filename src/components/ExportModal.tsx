import React, { useMemo, useState } from 'react';
import { X, Copy, Check, Download, Archive, Code } from 'lucide-react';
import { ParticleProjectState } from '../types/particle';
import { EditorMode, VfxProjectState } from '../types/vfx';
import { SandstormExportFormat, SandstormProjectState } from '../types/sandstorm';
import { MINECRAFT_TARGETS, generateSnowstormJson } from '../engine/snowstormExport';
import { generateVfxJson } from '../engine/vfxExport';
import {
  generateSandstormModJson,
  generateSandstormSnowstormJson,
} from '../engine/sandstormExport';
import { buildNeoForgeZipBlob, generateNeoForgeModFiles } from '../engine/neoforgeExport';

interface ExportModalProps {
  isOpen: boolean;
  mode: 'json' | 'compatibility';
  editorMode: EditorMode;
  state: ParticleProjectState;
  vfxState: VfxProjectState;
  sandstormState?: SandstormProjectState;
  onClose: () => void;
  onDownload: () => void;
  onDownloadSandstorm?: (format: SandstormExportFormat) => void;
}

export const ExportModal: React.FC<ExportModalProps> = React.memo(({
  isOpen,
  mode,
  editorMode,
  state,
  vfxState,
  sandstormState,
  onClose,
  onDownload,
  onDownloadSandstorm,
}) => {
  const [copied, setCopied] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const [sandstormFormat, setSandstormFormat] = useState<SandstormExportFormat>('mod_json');
  const isVfx = editorMode === 'blockstorm_vfx';
  const isSandstorm = editorMode === 'sandstorm' && Boolean(sandstormState);

  const neoforgeFiles = useMemo(() => {
    if (!isOpen || (!isVfx && state.minecraftTarget !== 'neoforge_1_21_1')) return [];
    return generateNeoForgeModFiles(vfxState, state);
  }, [isOpen, isVfx, vfxState, state]);

  const formattedJson = useMemo(() => {
    if (!isOpen || mode !== 'json') return '';
    if (isSandstorm && sandstormState) {
      return JSON.stringify(
        sandstormFormat === 'snowstorm'
          ? generateSandstormSnowstormJson(sandstormState)
          : generateSandstormModJson(sandstormState),
        null,
        2
      );
    }
    return JSON.stringify(
      isVfx ? generateVfxJson(vfxState) : generateSnowstormJson(state),
      null,
      2
    );
  }, [isOpen, mode, isVfx, isSandstorm, sandstormFormat, sandstormState, state, vfxState]);

  if (!isOpen) return null;

  const compat = MINECRAFT_TARGETS[state.minecraftTarget];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formattedJson);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleDownloadNeoForgeZip = async () => {
    setIsZipping(true);
    try {
      const blob = await buildNeoForgeZipBlob(vfxState, state);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'blockstorm-neoforge-1.21.1.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to generate NeoForge mod zip', err);
    } finally {
      setIsZipping(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        mode === 'json'
          ? isVfx
            ? 'Blockstorm VFX JSON Inspector'
            : 'Snowstorm Particle JSON Inspector'
          : 'Minecraft Loader Compatibility Guide'
      }
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-2 sm:p-4"
    >
      <div className="bg-[#171a20] border border-white/15 rounded-xl w-full max-w-3xl max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-white/10 shrink-0">
          <div className="min-w-0 pr-2">
            <h2 className="text-xs sm:text-sm font-semibold text-slate-100 truncate">
              {mode === 'json'
                ? isVfx
                  ? 'Blockstorm Shader VFX JSON (1.0.0)'
                  : isSandstorm
                    ? sandstormFormat === 'snowstorm'
                      ? 'Sandstorm → Bedrock Snowstorm JSON (1.10.0)'
                      : 'Sandstorm Blockstorm Mod JSON (1.0.0)'
                    : 'Snowstorm Particle JSON (1.10.0)'
                : isVfx
                  ? 'Blockstorm Library Mod (NeoForge 1.21.1)'
                  : isSandstorm
                    ? 'Sandstorm Dual Export Compatibility'
                    : 'Minecraft Compatibility Guide'}
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5 truncate">
              {isVfx
                ? `${vfxState.identifier} · Target: NeoForge 1.21.1`
                : isSandstorm && sandstormState
                  ? `${sandstormState.identifier} · Target: Blockstorm Mod + Bedrock Snowstorm`
                  : `${state.identifier} · Target: ${compat.label}`}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-white rounded-md hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {mode === 'compatibility' ? (
            isVfx ? (
              <div className="space-y-4 text-xs text-slate-300 leading-relaxed">
                <div className="bg-[#121418] border border-violet-500/30 rounded-md p-4 space-y-2">
                  <h3 className="text-sm font-semibold text-violet-200">
                    Blockstorm Library Mod — NeoForge 1.21.1 Specification
                  </h3>
                  <p>
                    <code className="font-mono text-violet-300">.vfx.json</code> files define
                    non-vanilla 3D shader effects (hex shields, beams, bending arcs, earthcracks,
                    tornados, and magic circles) with pixelated UV quantization, raycast collision,
                    and linked particle bursts.
                  </p>
                  <p>
                    Your <strong>Blockstorm Library Mod</strong> for{' '}
                    <strong>NeoForge 1.21.1</strong> loads both standard{' '}
                    <code className="font-mono text-sky-300">.particle.json</code> emitters and{' '}
                    <code className="font-mono text-violet-300">.vfx.json</code> shader bundles from
                    the same resource namespace without any node-graph runtime overhead.
                  </p>
                </div>

                <div className="bg-[#121418] border border-white/10 rounded-md p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-slate-100 flex items-center gap-1.5">
                      <Archive className="w-3.5 h-3.5 text-violet-300 shrink-0" aria-hidden="true" />
                      <span>Generated NeoForge 1.21.1 Mod Files ({neoforgeFiles.length})</span>
                    </h4>
                    <span className="text-[11px] font-mono text-violet-300 shrink-0">
                      Java 21 · NeoForge 21.1.72
                    </span>
                  </div>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {neoforgeFiles.map((file) => (
                      <div
                        key={file.path}
                        className="p-2 rounded bg-[#171a20] border border-white/5 flex items-center justify-between text-[11px] gap-2"
                      >
                        <span className="font-mono text-violet-300 truncate max-w-[280px]">
                          {file.path}
                        </span>
                        <span className="text-slate-400 text-[10px] truncate max-w-[260px] text-right">
                          {file.description}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-[#121418] border border-white/10 rounded-md p-4 space-y-2">
                  <h4 className="text-xs font-semibold text-slate-100">
                    Exported VFX Shader & Physics Pipeline
                  </h4>
                  <ul className="list-disc pl-5 space-y-1 text-slate-200">
                    <li>Pixelated GLSL UV grid snapping (8px–64px) + tri-tone posterized bands</li>
                    <li>Client-side raycast truncation for beams & ground-snapping for Earthcrack / Geysers</li>
                    <li>Event hooks (<code className="font-mono">at_start</code>, <code className="font-mono">at_impact</code>, <code className="font-mono">at_peak</code>, <code className="font-mono">at_end</code>) spawning <code className="font-mono">.particle.json</code> emitters</li>
                  </ul>
                </div>
              </div>
            ) : (
              <div className="space-y-4 text-xs text-slate-300 leading-relaxed">
                <div className="bg-[#121418] border border-white/10 rounded-md p-4 space-y-2">
                  <h3 className="text-sm font-semibold text-slate-100">
                    Do you need a Library Mod to run these particles?
                  </h3>
                  <p>
                    <strong className="text-emerald-300">Minecraft Bedrock Edition:</strong>{' '}
                    <strong>No mod is needed.</strong> Bedrock natively supports Snowstorm{' '}
                    <code className="font-mono text-sky-300">.particle.json</code> files inside a standard Resource Pack (<code className="font-mono">particles/</code> + <code className="font-mono">textures/particle/</code>).
                  </p>
                  <p>
                    <strong className="text-amber-300">Minecraft Java Edition (NeoForge / Fabric / Forge 1.19.2 – 1.21.1):</strong>{' '}
                    <strong>Yes, a library mod or custom JSON loader is required.</strong> Vanilla Java Edition uses hardcoded Java <code className="font-mono">ParticleType</code> classes and cannot read Bedrock <code className="font-mono">.particle.json</code> files on its own.
                  </p>
                </div>

                <div className="bg-[#121418] border border-white/10 rounded-md p-4 space-y-2">
                  <h4 className="text-xs font-semibold text-slate-100">
                    Selected Target: {compat.label}
                  </h4>
                  <p>{compat.summary}</p>
                  <div className="pt-1">
                    <span className="text-slate-400 block mb-1">Recommended Loaders / Libraries:</span>
                    <ul className="list-disc pl-5 space-y-1 text-slate-200">
                      {compat.recommendedMods.map((mod) => (
                        <li key={mod}>{mod}</li>
                      ))}
                    </ul>
                  </div>
                  <p className="text-slate-400 pt-1">{compat.exportFormatNotes}</p>
                </div>
              </div>
            )
          ) : (
            <div className="space-y-3">
              {isSandstorm && (
                <div className="flex items-center gap-1.5 bg-[#121418] p-1 rounded border border-white/10 w-fit">
                  <button
                    type="button"
                    onClick={() => setSandstormFormat('mod_json')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                      sandstormFormat === 'mod_json'
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Blockstorm Mod (.sandstorm.json)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSandstormFormat('snowstorm')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                      sandstormFormat === 'snowstorm'
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Bedrock Snowstorm (.particle.json)
                  </button>
                </div>
              )}
              <pre className="p-3 sm:p-4 bg-[#0d0f13] border border-white/10 rounded-md text-xs font-mono text-slate-200 overflow-auto max-h-[50dvh] leading-relaxed">
                {formattedJson}
              </pre>
            </div>
          )}
        </div>

        <div className="px-4 sm:px-5 py-2.5 border-t border-white/10 flex flex-wrap items-center justify-end gap-2 bg-[#121418] shrink-0">
          {mode === 'json' && (
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#1f242d] hover:bg-[#2a313d] border border-white/10 rounded text-slate-200 cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copy JSON</span>
                </>
              )}
            </button>
          )}
          {isVfx && (
            <button
              type="button"
              disabled={isZipping}
              onClick={handleDownloadNeoForgeZip}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded bg-violet-600/30 hover:bg-violet-600/40 border border-violet-400/50 text-violet-200 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Archive className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isZipping ? 'Generating ZIP...' : 'NeoForge Mod ZIP'}</span>
            </button>
          )}
          {isSandstorm && onDownloadSandstorm ? (
            <>
              <button
                type="button"
                onClick={() => onDownloadSandstorm('snowstorm')}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded bg-[#121418] hover:bg-white/10 border border-amber-400/50 text-amber-200 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download .particle.json</span>
              </button>
              <button
                type="button"
                onClick={() => onDownloadSandstorm('mod_json')}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download .sandstorm.json</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onDownload}
              className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded cursor-pointer whitespace-nowrap ${
                isVfx
                  ? 'bg-violet-500 hover:bg-violet-400 text-white'
                  : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
              }`}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isVfx ? 'Download .vfx.json' : 'Download .particle.json'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
});
