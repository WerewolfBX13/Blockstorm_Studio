import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Check,
  Droplets,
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
import { StudioLayoutMode } from '../utils/mobileLayout';
import { usePWAInstall } from '../utils/usePWAInstall';

interface TopBarProps {
  editorMode: EditorMode;
  identifier: string;
  target: MinecraftTarget;
  layoutMode: StudioLayoutMode;
  onToggleEditorMode: () => void;
  onRenameIdentifier: (nextIdentifier: string) => void;
  onOpenCompatibilityModal: () => void;
  onOpenSettings: () => void;
  onResetProject: () => void;
  guideOpen: boolean;
  onToggleGuide: () => void;
}

export const TopBar: React.FC<TopBarProps> = React.memo(({
  editorMode,
  identifier,
  target,
  layoutMode,
  onToggleEditorMode,
  onRenameIdentifier,
  onOpenCompatibilityModal,
  onOpenSettings,
  onResetProject,
  guideOpen,
  onToggleGuide,
}) => {
  const isVfx = editorMode === 'blockstorm_vfx';
  const isSandstorm = editorMode === 'sandstorm';
  const compat = MINECRAFT_TARGETS[target];
  const isDesktop = layoutMode === 'desktop';
  const isLandscapeSplit = layoutMode === 'landscape_split';
  const [isEditingId, setIsEditingId] = useState(false);
  const [draftId, setDraftId] = useState(identifier);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  useEffect(() => {
    setDraftId(identifier);
    setIsEditingId(false);
  }, [identifier, editorMode]);

  useEffect(() => {
    if (isDesktop) {
      setMobileMenuOpen(false);
    }
  }, [isDesktop]);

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
      <header
        className={`shrink-0 bg-[#171a20] border-b border-white/10 flex items-center justify-between gap-2 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] ${
          isLandscapeSplit ? 'h-10' : 'h-12'
        }`}
      >
        {/* Zone 1: Clickable Brand Mode Switcher */}
        <button
          type="button"
          onClick={onToggleEditorMode}
          data-testid="mode-switcher-btn"
          title="Tap to cycle: Vanilla Particles → Blockstorm VFX → Sandstorm Particles"
          aria-label={`Blockstorm Studio — Active mode: ${
            isVfx
              ? 'Blockstorm Particle Editor'
              : isSandstorm
                ? 'Sandstorm Particle Editor'
                : 'Vanilla Particle Editor'
          }. Tap to switch mode.`}
          className="group flex items-center gap-1.5 sm:gap-2 text-left whitespace-nowrap shrink-0 rounded-md px-1.5 py-1 -ml-1 hover:bg-white/5 transition-colors cursor-pointer"
        >
          <img src={iconImg} alt="Blockstorm" className="w-5 h-5 rounded-sm object-contain shrink-0" />
          <span className="text-sm font-bold tracking-tight text-slate-100 group-hover:text-white">
            Blockstorm<span className={isDesktop ? 'inline' : 'hidden sm:inline'}> Studio</span>
          </span>
          <span
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] sm:text-[11px] font-semibold border transition-colors ${
              isVfx
                ? 'bg-violet-500/20 border-violet-400/50 text-violet-200'
                : isSandstorm
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                  : 'bg-sky-500/15 border-sky-400/40 text-sky-200'
            }`}
          >
            {isVfx && <Sparkles className="w-3 h-3 text-violet-300" aria-hidden="true" />}
            {isSandstorm && <Droplets className="w-3 h-3 text-amber-300" aria-hidden="true" />}
            <span>
              {isDesktop
                ? isVfx
                  ? 'Blockstorm Particle Editor'
                  : isSandstorm
                    ? 'Sandstorm Particle Editor'
                    : 'Vanilla Particle Editor'
                : isVfx
                  ? 'VFX'
                  : isSandstorm
                    ? 'Sandstorm'
                    : 'Vanilla'}
            </span>
            <ArrowLeftRight className="w-2.5 h-2.5 sm:w-3 sm:h-3 opacity-75" aria-hidden="true" />
          </span>
        </button>

        {/* Zone 2: Desktop Workspace Actions */}
        {isDesktop && (
          <nav aria-label="Workspace actions" className="flex items-center gap-3.5 text-xs font-medium text-slate-300">
            {isEditingId ? (
              <div
                className={`flex items-center gap-1 bg-[#121418] border rounded px-2 py-0.5 ${
                  isVfx ? 'border-violet-400' : isSandstorm ? 'border-amber-400' : 'border-sky-400'
                }`}
              >
                <input
                  type="text"
                  aria-label={isVfx ? 'VFX identifier' : isSandstorm ? 'Sandstorm identifier' : 'Particle identifier'}
                  value={draftId}
                  autoFocus
                  onChange={(e) => setDraftId(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitRename();
                    if (e.key === 'Escape') cancelRename();
                  }}
                  className="w-44 bg-transparent text-xs font-mono text-slate-100 focus:outline-none"
                  placeholder={isVfx ? 'blockstorm:my_vfx' : isSandstorm ? 'sandstorm:my_effect' : 'blockstorm:my_particle'}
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
                title={isVfx ? 'Tap to rename VFX identifier' : isSandstorm ? 'Tap to rename Sandstorm identifier' : 'Tap to rename particle identifier'}
                aria-label={isVfx ? 'Rename VFX' : isSandstorm ? 'Rename Sandstorm' : 'Rename Particle'}
                className={`group flex items-center gap-1.5 px-2 py-1 rounded bg-[#121418] border border-white/10 transition-colors cursor-pointer ${
                  isVfx ? 'hover:border-violet-400/70' : isSandstorm ? 'hover:border-amber-400/70' : 'hover:border-sky-400/70'
                }`}
              >
                <span className="text-slate-200 font-mono truncate max-w-[200px]">{identifier}</span>
                <Pencil
                  className={`w-3 h-3 text-slate-400 shrink-0 ${
                    isVfx ? 'group-hover:text-violet-400' : isSandstorm ? 'group-hover:text-amber-400' : 'group-hover:text-sky-400'
                  }`}
                  aria-hidden="true"
                />
              </button>
            )}

            <button
              type="button"
              onClick={onOpenCompatibilityModal}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isVfx ? 'hover:text-violet-300' : isSandstorm ? 'hover:text-amber-300' : 'hover:text-sky-400'
              }`}
            >
              {isVfx
                ? 'Target: NeoForge 1.21.1'
                : isSandstorm
                  ? 'Target: Dual (Mod + Bedrock)'
                  : `Target: ${compat.label}`}
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              data-testid="settings-open-btn"
              title="Blockstorm Particle Settings"
              className="flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-semibold bg-[#121418] border-white/10 text-slate-300 hover:text-white hover:border-violet-400/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Settings</span>
            </button>

            {isInstallable && (
              <button
                type="button"
                onClick={install}
                title="Install Blockstorm Studio app on this device"
                className="flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-semibold bg-violet-500/20 border-violet-400/50 text-violet-200 hover:bg-violet-500/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5 text-violet-300" aria-hidden="true" />
                <span>Install App</span>
              </button>
            )}

            <button
              type="button"
              onClick={onResetProject}
              className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reset Defaults
            </button>
          </nav>
        )}

        {/* Zone 3: Mobile Action Sheet Trigger, Quick Settings & Primary Save CTA */}
        <div className="flex items-center gap-1.5 shrink-0">
          {!isDesktop && (
            <>
              <button
                type="button"
                onClick={onOpenSettings}
                data-testid="settings-open-btn"
                aria-label="Open Particle Settings"
                title="Particle Settings"
                className="flex items-center justify-center w-8 h-8 rounded-md bg-[#121418] border border-white/15 text-slate-300 hover:text-white hover:border-violet-400/50 cursor-pointer"
              >
                <Settings className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                data-testid="workspace-menu-btn"
                aria-label="Open Workspace Menu"
                title="Open Workspace Actions"
                className="flex items-center gap-1.5 h-8 px-2 rounded-md bg-[#121418] border border-white/15 text-slate-200 hover:text-white hover:border-white/30 cursor-pointer"
              >
                <Menu className="w-4 h-4 shrink-0" aria-hidden="true" />
                {isLandscapeSplit && (
                  <span className="text-[11px] font-mono text-slate-300 truncate max-w-[120px]">
                    {identifier.split(':').pop() || identifier}
                  </span>
                )}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onToggleGuide}
            data-testid="guide-toggle-btn"
            aria-pressed={guideOpen}
            title="Toggle Interactive GUIDE (hover or tap any control)"
            className={`flex items-center gap-1.5 h-8 px-2.5 sm:px-3.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              guideOpen
                ? isVfx
                  ? 'bg-violet-500 border-violet-300 text-white'
                  : isSandstorm
                    ? 'bg-amber-500 border-amber-300 text-slate-950'
                    : 'bg-sky-500 border-sky-300 text-slate-950'
                : isVfx
                  ? 'bg-violet-500/20 border-violet-400/50 text-violet-200 hover:bg-violet-500/35'
                  : isSandstorm
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-200 hover:bg-amber-500/35'
                    : 'bg-sky-500/20 border-sky-400/50 text-sky-200 hover:bg-sky-500/35'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>GUIDE</span>
          </button>
        </div>
      </header>

      {/* Mobile & Landscape Workspace Actions Sheet */}
      {!isDesktop && mobileMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Workspace Actions Menu"
          className={`fixed inset-0 z-50 flex bg-black/70 backdrop-blur-xs ${
            isLandscapeSplit ? 'items-center justify-center p-3' : 'flex-col justify-end'
          }`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <div
            className={`bg-[#171a20] border-white/20 shadow-2xl overflow-y-auto flex flex-col ${
              isLandscapeSplit
                ? 'w-full max-w-md max-h-[88dvh] rounded-2xl border'
                : 'w-full max-h-[85dvh] rounded-t-2xl border-t pb-[max(1rem,env(safe-area-inset-bottom))]'
            }`}
          >
            {/* Header */}
            <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between sticky top-0 bg-[#171a20] z-10">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-100">Workspace Actions</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-slate-300">
                  {isVfx ? 'VFX' : isSandstorm ? 'Sandstorm' : 'Particle'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="w-9 h-9 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-3.5 space-y-3 text-xs">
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
                    placeholder={isVfx ? 'blockstorm:my_vfx' : isSandstorm ? 'sandstorm:my_effect' : 'blockstorm:my_particle'}
                    className="flex-1 min-w-0 px-2.5 py-1.5 bg-[#171a20] border border-white/15 rounded text-xs font-mono text-slate-100 focus:outline-none focus:border-violet-400"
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
                    {isVfx
                      ? 'NeoForge 1.21.1 (Blockstorm Library)'
                      : isSandstorm
                        ? 'Dual Export (Blockstorm Mod + Bedrock Snowstorm)'
                        : compat.label}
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
                    <span>Install Blockstorm to Device</span>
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
                    <span>Add to iPhone / iPad Home Screen</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Tap Safari <strong>Share</strong>, then tap <strong>Add to Home Screen</strong> for full-screen landscape editing.
                  </p>
                </div>
              )}

              {isInstalled && (
                <div className="p-2.5 rounded-lg bg-emerald-950/30 border border-emerald-500/30 text-emerald-300 text-center text-[11px] font-medium">
                  Running in Standalone App Mode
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
