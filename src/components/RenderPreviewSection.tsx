import React from 'react';
import { Square, Video } from 'lucide-react';

interface RenderPreviewSectionProps {
  accentColor: 'violet' | 'sky' | 'amber';
  isRecording: boolean;
  progress: number;
  includeJson: boolean;
  cycleMode: 'cycle' | 'manual';
  jsonExtLabel: string;
  onToggleIncludeJson: (next: boolean) => void;
  onChangeCycleMode: (next: 'cycle' | 'manual') => void;
  onStartRecording: () => void;
  onStopRecording: () => void;
}

export const RenderPreviewSection: React.FC<RenderPreviewSectionProps> = ({
  accentColor,
  isRecording,
  progress,
  includeJson,
  cycleMode,
  jsonExtLabel,
  onToggleIncludeJson,
  onChangeCycleMode,
  onStartRecording,
  onStopRecording,
}) => {
  const isViolet = accentColor === 'violet';
  const isAmber = accentColor === 'amber';
  const activeTabClass = isViolet
    ? 'bg-violet-500 text-slate-950 font-semibold'
    : isAmber
      ? 'bg-amber-500 text-slate-950 font-semibold'
      : 'bg-sky-500 text-slate-950 font-semibold';
  const primaryBtnClass = isViolet
    ? 'bg-violet-500 hover:bg-violet-400 text-slate-950'
    : isAmber
      ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
      : 'bg-sky-500 hover:bg-sky-400 text-slate-950';
  const accentCheckbox = isViolet
    ? 'accent-violet-400'
    : isAmber
      ? 'accent-amber-400'
      : 'accent-sky-400';
  const badgeText = isViolet
    ? 'text-violet-300'
    : isAmber
      ? 'text-amber-300'
      : 'text-sky-300';
  const barBg = isViolet ? 'bg-violet-400' : isAmber ? 'bg-amber-400' : 'bg-sky-400';

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold text-slate-100">Render Preview</h3>
        <span className={`text-[10px] font-mono ${badgeText}`}>.mp4 / .webm</span>
      </div>

      <div className="grid grid-cols-2 gap-1 bg-[#121418] p-1 rounded border border-white/10">
        <button
          type="button"
          disabled={isRecording}
          onClick={() => onChangeCycleMode('cycle')}
          className={`py-1 text-[11px] rounded transition-colors cursor-pointer disabled:opacity-50 ${
            cycleMode === 'cycle'
              ? activeTabClass
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          1 Cycle Auto
        </button>
        <button
          type="button"
          disabled={isRecording}
          onClick={() => onChangeCycleMode('manual')}
          className={`py-1 text-[11px] rounded transition-colors cursor-pointer disabled:opacity-50 ${
            cycleMode === 'manual'
              ? activeTabClass
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Manual Stop
        </button>
      </div>

      <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={includeJson}
          disabled={isRecording}
          onChange={(e) => onToggleIncludeJson(e.target.checked)}
          className={accentCheckbox}
        />
        <span>Save {jsonExtLabel} along with video</span>
      </label>

      {isRecording ? (
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onStopRecording}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold bg-rose-500 hover:bg-rose-400 text-slate-950 rounded-md transition-colors cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            <span>
              {cycleMode === 'cycle'
                ? `Recording ${Math.round(progress * 100)}% (Stop)`
                : 'Stop & Save Video'}
            </span>
          </button>
          {cycleMode === 'cycle' && (
            <div className="w-full h-1.5 bg-[#121418] rounded overflow-hidden border border-white/10">
              <div
                className={`h-full transition-all duration-75 ${barBg}`}
                style={{ width: `${Math.min(100, Math.max(4, Math.round(progress * 100)))}%` }}
              />
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={onStartRecording}
          className={`w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${primaryBtnClass}`}
        >
          <Video className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Render Video Preview</span>
        </button>
      )}
    </section>
  );
};
