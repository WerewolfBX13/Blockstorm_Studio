import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Check,
  Download,
  Menu,
  Pencil,
  RotateCcw,
  Settings,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import iconImg from '../assets/icon.png';
import { MinecraftTarget } from '../types/particle';
import { EditorMode } from '../types/vfx';
import { MINECRAFT_TARGETS } from '../engine/snowstormExport';
import { usePWAInstall } from '../utils/usePWAInstall';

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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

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
    <>
      <header className="h-12 shrink-0 bg-[#171a20] border-b border-white/10 px-3 sm:px-4 flex items-center justify-between gap-2 sm:gap-4">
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
          className="group flex items-center gap-1.5 sm:gap-2 text-left whitespace-nowrap shrink-0 rounded-md px-1.5 sm:px-2 py-1 -ml-1 sm:-ml-2 hover:bg-white/5 transition-colors cursor-pointer"
        >
          <img src={iconImg} alt="Blockstorm" className="w-5 h-5 rounded-sm object-contain shrink-0" />
          <span className="text-sm sm:text-base font-bold tracking-tight text-slate-100 group-hover:text-white">
            Blockstorm<span className="hidden sm:inline"> Studio</span>
          </span>
          <span
            className={`inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded text-[10px] sm:text-[11px] font-semibold border transition-colors ${
              isVfx
                ? 'bg-violet-500/20 border-violet-400/50 text-violet-200'
                : 'bg-sky-500/15 border-sky-400/40 text-sky-200'
            }`}
          >
            {isVfx && <Sparkles className="w-3 h-3 text-violet-300" aria-hidden="true" />}
            <span className="hidden md:inline">{isVfx ? 'Blockstorm Particle Editor' : 'Vanilla Particle Editor'}</span>
            <span className="md:hidden">{isVfx ? 'VFX' : 'Vanilla'}</span>
            <ArrowLeftRight className="w-2.5 h-2.5 sm:w-3 sm:h-3 opacity-75" aria-hidden="true" />
          </span>
        </button>

        {/* Zone 2: Desktop Workspace Actions */}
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
            <span>Settings</span>
          </button>

          {isInstallable && (
            <button
              type="button"
              onClick={install}
              title="Install Blockstorm Studio PWA app on this device"
              className="flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-semibold bg-violet-500/20 border-violet-400/50 text-violet-200 hover:bg-violet-500/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5 text-violet-300" aria-hidden="true" />
              <span>Install App</span>
            </button>
          )}

          <button
            type="button"
            onClick={onResetProject}
            data-guide="Reset Defaults | Restores all controls in the active editor back to their factory starter values."
            className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Reset Defaults
          </button>
        </nav>

        {/* Zone 3: Mobile Action Sheet Trigger & Primary CTA */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open Workspace Menu"
            title="Open Workspace Actions"
            className="md:hidden flex items-center justify-center w-8 h-8 rounded-md bg-[#121418] border border-white/15 text-slate-300 hover:text-white hover:border-white/30 cursor-pointer"
          >
            <Menu className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onSaveJson}
            data-guide="Save JSON | Exports your current particle or VFX configuration file directly to disk for Minecraft or re-importing later."
            className={`flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isVfx
                ? 'bg-violet-500 hover:bg-violet-400 text-white'
                : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
            }`}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{isVfx ? 'Save VFX JSON' : 'Save Particle JSON'}</span>
            <span className="sm:hidden">Save</span>
          </button>
        </div>
      </header>

      {/* Mobile Workspace Actions Drawer */}
      {mobileMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Workspace Actions Menu"
          className="fixed inset-0 z-50 flex flex-col justify-end bg-black/70 backdrop-blur-xs md:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <div className="w-full max-h-[85vh] bg-[#171a20] border-t border-white/20 rounded-t-2xl shadow-2xl overflow-y-auto flex flex-col pb-[max(1rem,env(safe-area-inset-bottom))] animate-in slide-in-from-bottom duration-200">
            {/* Header */}
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between sticky top-0 bg-[#171a20] z-10">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-100">Workspace Actions</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-slate-300">
                  {isVfx ? 'VFX' : 'Particle'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-4 space-y-4 text-xs">
              {/* Identifier Rename */}
              <div className="space-y-1.5 bg-[#121418] p-3 rounded-lg border border-white/10">
                <label htmlFor="mobile-identifier-input" className="text-slate-300 font-semibold block">
                  Identifier Name
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="mobile-identifier-input"
                    type="text"
                    value={draftId}
                    onChange={(e) => setDraftId(e.target.value)}
                    placeholder={isVfx ? 'blockstorm:my_vfx' : 'blockstorm:my_particle'}
                    className="flex-1 px-2.5 py-1.5 bg-[#171a20] border border-white/15 rounded text-xs font-mono text-slate-100 focus:outline-none focus:border-violet-400"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      commitRename();
                    }}
                    className="px-3 py-1.5 bg-violet-600 hover:bg-violet-500 text-white font-semibold rounded shrink-0 cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </div>

              {/* Target Platform */}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenCompatibilityModal();
                }}
                className="w-full flex items-center justify-between p-3 rounded-lg bg-[#121418] border border-white/10 hover:border-white/20 text-left cursor-pointer"
              >
                <div>
                  <div className="font-semibold text-slate-200">Target Platform</div>
                  <div className="text-[11px] text-slate-400">
                    {isVfx ? 'NeoForge 1.21.1 (Blockstorm Library)' : compat.label}
                  </div>
                </div>
                <span className="text-[11px] font-semibold text-violet-300 bg-violet-500/20 px-2 py-0.5 rounded">
                  Inspect
                </span>
              </button>

              {/* Global Settings */}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenSettings();
                }}
                className="w-full flex items-center gap-2.5 p-3 rounded-lg bg-[#121418] border border-white/10 hover:border-violet-400/50 text-slate-200 font-semibold cursor-pointer"
              >
                <Settings className="w-4 h-4 text-violet-300 shrink-0" aria-hidden="true" />
                <span>Global Particle Settings (HDR Bloom & Glow)</span>
              </button>

              {/* Interactive Guide Toggle */}
              <button
                type="button"
                onClick={() => {
                  onToggleGuide();
                }}
                className={`w-full flex items-center justify-between p-3 rounded-lg border font-semibold cursor-pointer ${
                  guideEnabled
                    ? 'bg-violet-500/20 border-violet-400 text-violet-200'
                    : 'bg-[#121418] border-white/10 text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4" aria-hidden="true" />
                  <span>Interactive Guide Tooltips</span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded bg-black/30">
                  {guideEnabled ? 'Enabled' : 'Disabled'}
                </span>
              </button>

              {/* PWA Install Action */}
              {isInstallable && (
                <button
                  type="button"
                  onClick={async () => {
                    await install();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-between p-3 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-semibold cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <Smartphone className="w-4 h-4" aria-hidden="true" />
                    <span>Install Blockstorm to Device (PWA)</span>
                  </div>
                  <span className="text-[10px] uppercase font-bold bg-emerald-500/30 px-2 py-0.5 rounded">
                    Install
                  </span>
                </button>
              )}

              {isIOS && !isInstalled && (
                <div className="p-3 rounded-lg bg-[#121418] border border-white/10 text-slate-300 space-y-1">
                  <div className="font-semibold text-slate-200 flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                    <span>Install on iPhone / iPad:</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Tap the Safari <strong>Share</strong> button (⎋), then scroll down and tap <strong>Add to Home Screen</strong> (⊞) for full-screen touch mode.
                  </p>
                </div>
              )}

              {isInstalled && (
                <div className="p-2.5 rounded-lg bg-emerald-950/30 border border-emerald-500/30 text-emerald-300 text-center text-[11px] font-medium">
                  ✓ Running in Standalone Mobile App Mode
                </div>
              )}

              {/* Reset Defaults */}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onResetProject();
                }}
                className="w-full flex items-center justify-center gap-1.5 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 hover:bg-rose-500/20 font-semibold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Project Defaults</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
});
