import React, { useMemo, useState } from 'react';
import { X, Copy, Check, Download } from 'lucide-react';
import { ParticleProjectState } from '../types/particle';
import { EditorMode, VfxProjectState } from '../types/vfx';
import { MINECRAFT_TARGETS, generateSnowstormJson } from '../engine/snowstormExport';
import { generateVfxJson } from '../engine/vfxExport';

interface ExportModalProps {
  isOpen: boolean;
  mode: 'json' | 'compatibility';
  editorMode: EditorMode;
  state: ParticleProjectState;
  vfxState: VfxProjectState;
  onClose: () => void;
  onDownload: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  mode,
  editorMode,
  state,
  vfxState,
  onClose,
  onDownload,
}) => {
  const [copied, setCopied] = useState(false);
  const isVfx = editorMode === 'blockstorm_vfx';

  const formattedJson = useMemo(
    () =>
      JSON.stringify(
        isVfx ? generateVfxJson(vfxState) : generateSnowstormJson(state),
        null,
        2
      ),
    [isVfx, state, vfxState]
  );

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
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
    >
      <div className="bg-[#171a20] border border-white/15 rounded-lg w-full max-w-3xl max-h-[85vh] flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              {mode === 'json'
                ? isVfx
                  ? 'Generated Blockstorm Shader VFX JSON (format_version 1.0.0)'
                  : 'Generated Snowstorm Particle JSON (format_version 1.10.0)'
                : isVfx
                  ? 'Blockstorm Library Mod (NeoForge 1.21.1) Guide'
                  : 'Minecraft Compatibility & Library Mod Guide'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {isVfx
                ? `${vfxState.identifier} · Target: NeoForge 1.21.1 (Blockstorm Library)`
                : `${state.identifier} · Target: ${compat.label}`}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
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
                    Your upcoming <strong>Blockstorm Library Mod</strong> for{' '}
                    <strong>NeoForge 1.21.1</strong> will load both standard{' '}
                    <code className="font-mono text-sky-300">.particle.json</code> emitters and{' '}
                    <code className="font-mono text-violet-300">.vfx.json</code> shader bundles from
                    the same resource namespace without any node-graph runtime overhead.
                  </p>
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
            <pre className="p-4 bg-[#0d0f13] border border-white/10 rounded-md text-xs font-mono text-slate-200 overflow-auto max-h-[54vh] leading-relaxed">
              {formattedJson}
            </pre>
          )}
        </div>

        <div className="px-5 py-3 border-t border-white/10 flex items-center justify-end gap-2.5 bg-[#121418]">
          {mode === 'json' && (
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1f242d] hover:bg-[#2a313d] border border-white/10 rounded text-slate-200 cursor-pointer"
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
          <button
            type="button"
            onClick={onDownload}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded cursor-pointer ${
              isVfx
                ? 'bg-violet-500 hover:bg-violet-400 text-white'
                : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
            }`}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isVfx ? 'Download .vfx.json' : 'Download .particle.json'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
