import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Check,
  Download,
  Pencil,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import iconImg from '../assets/icon.png';
import { MinecraftTarget } from '../types/particle';
import { EditorMode } from '../types/vfx';
import { MINECRAFT_TARGETS } from '../engine/snowstormExport';

interface TopBarProps {
  editorMode: EditorMode;
  identifier: string;
  target: MinecraftTarget;
  guideEnabled: boolean;
  onToggleEditorMode: () => void;
  onRenameIdentifier: (nextIdentifier: string) => void;
  onToggleGuide: () => void;
  onOpenCompatibilityModal: () => void;
  onOpenSettings: () => void;
  onResetProject: () => void;
  onSaveJson: () => void;
}

export const TopBar: React.FC<TopBarProps> = React.memo(({
  editorMode,
  identifier,
  target,
  guideEnabled,
  onToggleEditorMode,
  onRenameIdentifier,
  onToggleGuide,
  onOpenCompatibilityModal,
  onOpenSettings,
  onResetProject,
  onSaveJson,
}) => {
  const isVfx = editorMode === 'blockstorm_vfx';
  const compat = MINECRAFT_TARGETS[target];
  const [isEditingId, setIsEditingId] = useState(false);
  const [draftId, setDraftId] = useState(identifier);

  useEffect(() => {
    setDraftId(identifier);
    setIsEditingId(false);
  }, [identifier, editorMode]);

  const commitRename = () => {
    onRenameIdentifier(draftId);
    setIsEditingId(false);
  };

  const cancelRename = () => {
    setDraftId(identifier);
    setIsEditingId(false);
  };

  return (
    <header className="h-12 shrink-0 bg-[#171a20] border-b border-white/10 px-4 flex items-center justify-between gap-4">
      {/* Zone 1: Clickable Brand Mode Switcher ("Blockstorm Studio") */}
      <button
        type="button"
        onClick={onToggleEditorMode}
        data-testid="mode-switcher-btn"
        data-guide="Editor Mode Switcher | Click to toggle between Vanilla Particle Editor (.particle.json) and Blockstorm VFX Shader Editor (.vfx.json)."
        title="Click to switch between Vanilla Particle Editor and Blockstorm Particle Editor"
        aria-label={`Blockstorm Studio — Active mode: ${
          isVfx ? 'Blockstorm Particle Editor' : 'Vanilla Particle Editor'
        }. Click to switch mode.`}
        className="group flex items-center gap-2 text-left whitespace-nowrap shrink-0 rounded-md px-2 py-1 -ml-2 hover:bg-white/5 transition-colors cursor-pointer"
      >
        <img src={iconImg} alt="Blockstorm" className="w-5 h-5 rounded-sm object-contain shrink-0" />
        <span className="text-base font-bold tracking-tight text-slate-100 group-hover:text-white">
          Blockstorm Studio
        </span>
        <span
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-semibold border transition-colors ${
            isVfx
              ? 'bg-violet-500/20 border-violet-400/50 text-violet-200'
              : 'bg-sky-500/15 border-sky-400/40 text-sky-200'
          }`}
        >
          {isVfx && <Sparkles className="w-3 h-3 text-violet-300" aria-hidden="true" />}
          <span>{isVfx ? 'Blockstorm Particle Editor' : 'Vanilla Particle Editor'}</span>
          <ArrowLeftRight className="w-3 h-3 opacity-75" aria-hidden="true" />
        </span>
      </button>

      {/* Zone 2: Identifier rename & workspace actions */}
      <nav aria-label="Workspace actions" className="hidden md:flex items-center gap-4 text-xs font-medium text-slate-300">
        {isEditingId ? (
          <div
            className={`flex items-center gap-1 bg-[#121418] border rounded px-2 py-0.5 ${
              isVfx ? 'border-violet-400' : 'border-sky-400'
            }`}
          >
            <input
              type="text"
              aria-label={isVfx ? 'VFX identifier' : 'Particle identifier'}
              value={draftId}
              autoFocus
              onChange={(e) => setDraftId(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename();
                if (e.key === 'Escape') cancelRename();
              }}
              className="w-44 bg-transparent text-xs font-mono text-slate-100 focus:outline-none"
              placeholder={isVfx ? 'blockstorm:my_vfx' : 'blockstorm:my_particle'}
            />
            <button
              type="button"
              aria-label="Confirm rename"
              onClick={commitRename}
              className="p-0.5 text-emerald-400 hover:text-emerald-300 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Cancel rename"
              onClick={cancelRename}
              className="p-0.5 text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraftId(identifier);
              setIsEditingId(true);
            }}
            data-guide="Rename Identifier | Sets the export namespace:id saved inside your JSON file so stacked events and mods reference it accurately."
            title={isVfx ? 'Click to rename VFX identifier' : 'Click to rename particle identifier'}
            aria-label={isVfx ? 'Rename VFX' : 'Rename Particle'}
            className={`group flex items-center gap-1.5 px-2 py-1 rounded bg-[#121418] border border-white/10 transition-colors cursor-pointer ${
              isVfx ? 'hover:border-violet-400/70' : 'hover:border-sky-400/70'
            }`}
          >
            <span className="text-slate-200 font-mono truncate max-w-[200px]">{identifier}</span>
            <Pencil
              className={`w-3 h-3 text-slate-400 shrink-0 ${
                isVfx ? 'group-hover:text-violet-400' : 'group-hover:text-sky-400'
              }`}
              aria-hidden="true"
            />
          </button>
        )}

        <button
          type="button"
          onClick={onOpenCompatibilityModal}
          data-guide="Minecraft Target Compatibility | Inspects whether your active particle or VFX features work natively in Bedrock/Java or use the Blockstorm NeoForge 1.21.1 library."
          className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            isVfx ? 'hover:text-violet-300' : 'hover:text-sky-400'
          }`}
        >
          {isVfx ? 'Target: NeoForge 1.21.1' : `Target: ${compat.label}`}
        </button>

        <button
          type="button"
          onClick={onToggleGuide}
          aria-pressed={guideEnabled}
          data-testid="guide-toggle-btn"
          data-guide="Interactive Hover Guide | Toggle interactive help tooltips for sliders, switches, and grids while hovering over controls."
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            guideEnabled
              ? isVfx
                ? 'bg-violet-500/25 border-violet-400 text-violet-200 shadow-sm shadow-violet-500/20'
                : 'bg-sky-500/25 border-sky-400 text-sky-200 shadow-sm shadow-sky-500/20'
              : 'bg-[#121418] border-white/10 text-slate-300 hover:text-white hover:border-white/25'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Guide</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          data-testid="settings-open-btn"
          data-guide="Blockstorm Particle Settings (ESC) | Open global HDR bloom, glow weight, No Glow, and Unlock Parameters overrides."
          title="Blockstorm Particle Settings (ESC)"
          className="flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-semibold bg-[#121418] border-white/10 text-slate-300 hover:text-white hover:border-violet-400/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5" aria-hidden="true" />
          <span>ESC</span>
        </button>

        <button
          type="button"
          onClick={onResetProject}
          data-guide="Reset Defaults | Restores all controls in the active editor back to their factory starter values."
          className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Reset Defaults
        </button>
      </nav>

      {/* Zone 3: Primary CTA */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onSaveJson}
          data-guide="Save JSON | Exports your current particle or VFX configuration file directly to disk for Minecraft or re-importing later."
          className={`flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            isVfx
              ? 'bg-violet-500 hover:bg-violet-400 text-white'
              : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
          }`}
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isVfx ? 'Save VFX JSON' : 'Save Particle JSON'}</span>
        </button>
      </div>
    </header>
  );
});
