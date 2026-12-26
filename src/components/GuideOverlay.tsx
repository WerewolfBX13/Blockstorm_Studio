import React, { useEffect, useState } from 'react';
import { BookOpen, X } from 'lucide-react';
import { EditorMode } from '../types/vfx';

interface GuideOverlayProps {
  open: boolean;
  editorMode: EditorMode;
  onClose: () => void;
}

interface ActiveGuideInfo {
  title: string;
  description: string;
  rect: DOMRect;
}

function parseGuideAttr(raw: string): { title: string; description: string } {
  const parts = raw.split('|');
  if (parts.length >= 2) {
    return {
      title: parts[0].trim(),
      description: parts.slice(1).join('|').trim(),
    };
  }
  return {
    title: 'Control Guide',
    description: raw.trim(),
  };
}

export const GuideOverlay: React.FC<GuideOverlayProps> = ({ open, editorMode, onClose }) => {
  const [info, setInfo] = useState<ActiveGuideInfo | null>(null);

  useEffect(() => {
    if (!open) {
      setInfo(null);
      return;
    }

    const inspectTarget = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return;
      if (target.closest('[data-guide-overlay="true"]')) return;
      const el = target.closest('[data-guide]');
      if (!el) return;
      const raw = el.getAttribute('data-guide');
      if (!raw) return;
      const parsed = parseGuideAttr(raw);
      setInfo({
        title: parsed.title,
        description: parsed.description,
        rect: el.getBoundingClientRect(),
      });
    };

    const handleMove = (e: PointerEvent) => inspectTarget(e.target);
    const handleClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (target?.closest('[data-guide-overlay="true"]')) return;
      if (target?.closest('[data-testid="guide-toggle-btn"]')) return;
      if (target?.closest('[data-guide]')) {
        inspectTarget(target);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    window.addEventListener('click', handleClick, true);
    window.addEventListener('keydown', handleKey, true);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('click', handleClick, true);
      window.removeEventListener('keydown', handleKey, true);
    };
  }, [open, onClose]);

  if (!open) return null;

  const accentBorder =
    editorMode === 'blockstorm_vfx'
      ? 'border-violet-400/80'
      : editorMode === 'sandstorm'
        ? 'border-amber-400/80'
        : 'border-sky-400/80';
  const accentText =
    editorMode === 'blockstorm_vfx'
      ? 'text-violet-300'
      : editorMode === 'sandstorm'
        ? 'text-amber-300'
        : 'text-sky-300';
  const ringBorder =
    editorMode === 'blockstorm_vfx'
      ? 'border-violet-400'
      : editorMode === 'sandstorm'
        ? 'border-amber-400'
        : 'border-sky-400';

  return (
    <>
      {info && (
        <div
          aria-hidden="true"
          className={`fixed pointer-events-none z-[58] rounded border-2 ${ringBorder} transition-all duration-75`}
          style={{
            top: Math.max(2, info.rect.top - 2),
            left: Math.max(2, info.rect.left - 2),
            width: Math.max(12, info.rect.width + 4),
            height: Math.max(12, info.rect.height + 4),
          }}
        />
      )}

      <div
        data-guide-overlay="true"
        role="status"
        aria-live="polite"
        className={`fixed top-28 left-1/2 -translate-x-1/2 z-[60] w-[min(460px,92vw)] rounded-lg bg-[#14171d] border ${accentBorder} shadow-2xl px-3.5 py-2.5`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2 min-w-0">
            <BookOpen className={`w-4 h-4 mt-0.5 shrink-0 ${accentText}`} aria-hidden="true" />
            <div className="min-w-0 space-y-0.5">
              <div className={`text-xs font-bold ${accentText}`}>
                {info ? info.title : 'Interactive Guide Active'}
              </div>
              <p className="text-[11px] text-slate-200 leading-relaxed">
                {info
                  ? info.description
                  : 'Hover or tap any panel, slider, tab, or viewport button to inspect what it does. Press S or double-tap the viewport for 0.25x Slow-Mo.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Guide"
            className="p-1 rounded bg-white/5 hover:bg-white/15 border border-white/10 text-slate-300 hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </>
  );
};
