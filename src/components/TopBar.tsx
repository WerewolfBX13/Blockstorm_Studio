import React, { useEffect, useState } from 'react';
import { Check, Download, Pencil, X } from 'lucide-react';
import { MinecraftTarget } from '../types/particle';
import { MINECRAFT_TARGETS } from '../engine/snowstormExport';

interface TopBarProps {
  identifier: string;
  target: MinecraftTarget;
  onRenameIdentifier: (nextIdentifier: string) => void;
  onOpenJsonModal: () => void;
  onOpenCompatibilityModal: () => void;
  onResetProject: () => void;
  onSaveJson: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  identifier,
  target,
  onRenameIdentifier,
  onOpenJsonModal,
  onOpenCompatibilityModal,
  onResetProject,
  onSaveJson,
}) => {
  const compat = MINECRAFT_TARGETS[target];
  const [isEditingId, setIsEditingId] = useState(false);
  const [draftId, setDraftId] = useState(identifier);

  useEffect(() => {
    setDraftId(identifier);
  }, [identifier]);

  const commitRename = () => {
    onRenameIdentifier(draftId);
    setIsEditingId(false);
  };

  const cancelRename = () => {
    setDraftId(identifier);
    setIsEditingId(false);
  };

  return (
    <header className="h-12 shrink-0 bg-[#171a20] border-b border-white/10 px-4 flex items-center justify-between gap-6">
      {/* Zone 1: Single-line Brand Wordmark */}
      <a
        href="#top"
        onClick={(e) => e.preventDefault()}
        className="text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
      >
        Blockstorm Studio
      </a>

      {/* Zone 2: Concise single-line navigation/workspace actions + Rename Particle */}
      <nav aria-label="Workspace actions" className="hidden md:flex items-center gap-5 text-xs font-medium text-slate-300">
        {isEditingId ? (
          <div className="flex items-center gap-1 bg-[#121418] border border-sky-400 rounded px-2 py-0.5">
            <input
              type="text"
              aria-label="Particle identifier"
              value={draftId}
              autoFocus
              onChange={(e) => setDraftId(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename();
                if (e.key === 'Escape') cancelRename();
              }}
              className="w-44 bg-transparent text-xs font-mono text-slate-100 focus:outline-none"
              placeholder="blockstorm:my_particle"
            />
            <button
              type="button"
              aria-label="Confirm rename particle"
              onClick={commitRename}
              className="p-0.5 text-emerald-400 hover:text-emerald-300 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Cancel rename particle"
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
            title="Click to rename particle identifier"
            aria-label="Rename Particle"
            className="group flex items-center gap-1.5 px-2 py-1 rounded bg-[#121418] border border-white/10 hover:border-sky-400/70 transition-colors cursor-pointer"
          >
            <span className="text-slate-200 font-mono truncate max-w-[200px]">{identifier}</span>
            <Pencil className="w-3 h-3 text-slate-400 group-hover:text-sky-400 shrink-0" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={onOpenCompatibilityModal}
          className="hover:text-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Target: {compat.label}
        </button>
        <button
          type="button"
          onClick={onOpenJsonModal}
          className="hover:text-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Inspect JSON
        </button>
        <button
          type="button"
          onClick={onResetProject}
          className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Reset Defaults
        </button>
      </nav>

      {/* Zone 3: 1 Primary CTA */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onSaveJson}
          className="flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Save Particle JSON</span>
        </button>
      </div>
    </header>
  );
};
