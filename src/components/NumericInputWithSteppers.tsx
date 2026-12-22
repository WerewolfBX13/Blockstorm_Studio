import React, { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { clamp, roundTo } from '../engine/stateRules';

export interface NumericInputWithSteppersProps {
  id: string;
  ariaLabel?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  accent?: 'sky' | 'violet' | 'amber';
  highlightUnlocked?: boolean;
  integer?: boolean;
  widthClassName?: string;
  onChange: (next: number) => void;
}

function decimalsForStep(step: number): number {
  const str = step.toString();
  if (str.includes('e-')) {
    const exp = parseInt(str.split('e-')[1] || '0', 10);
    return Number.isFinite(exp) ? Math.min(6, Math.max(0, exp)) : 2;
  }
  const dotIdx = str.indexOf('.');
  return dotIdx === -1 ? 0 : Math.min(6, str.length - dotIdx - 1);
}

export const NumericInputWithSteppers: React.FC<NumericInputWithSteppersProps> = ({
  id,
  ariaLabel,
  value,
  min,
  max,
  step,
  unit = '',
  accent = 'sky',
  highlightUnlocked = false,
  integer = false,
  widthClassName = 'w-14',
  onChange,
}) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState<string>(String(value));

  useEffect(() => {
    if (!focused) {
      setDraft(String(value));
    }
  }, [value, focused]);

  const decimals = integer ? 0 : Math.max(2, decimalsForStep(step));

  const commitValue = (rawNum: number) => {
    if (!Number.isFinite(rawNum)) return;
    const clamped = clamp(rawNum, min, max);
    const normalized = integer ? Math.round(clamped) : roundTo(clamped, decimals);
    onChange(normalized);
  };

  const adjustBy = (deltaSteps: number) => {
    const nextRaw = (Number.isFinite(value) ? value : min) + deltaSteps * step;
    const clamped = clamp(nextRaw, min, max);
    const normalized = integer ? Math.round(clamped) : roundTo(clamped, decimals);
    onChange(normalized);
    setDraft(String(normalized));
  };

  const focusBorderClass =
    accent === 'violet'
      ? 'focus:border-violet-400'
      : accent === 'amber'
        ? 'focus:border-amber-400'
        : 'focus:border-sky-400';

  const btnHoverClass =
    accent === 'violet'
      ? 'hover:bg-violet-500/20 hover:text-violet-200'
      : accent === 'amber'
        ? 'hover:bg-amber-500/20 hover:text-amber-200'
        : 'hover:bg-sky-500/20 hover:text-sky-200';

  const atMin = Number.isFinite(value) && value <= min + 1e-9;
  const atMax = Number.isFinite(value) && value >= max - 1e-9;

  return (
    <div className="inline-flex items-center gap-1 shrink-0">
      <div
        className={`inline-flex items-stretch bg-[#121418] border overflow-hidden ${
          highlightUnlocked ? 'border-amber-400/75' : 'border-white/15'
        }`}
      >
        <input
          id={id}
          aria-label={ariaLabel}
          type="number"
          min={min}
          max={max}
          step={step}
          value={focused ? draft : value}
          onFocus={() => {
            setFocused(true);
            setDraft(String(value));
          }}
          onChange={(e) => {
            const raw = e.target.value;
            setDraft(raw);
            if (raw === '' || raw === '-' || raw === '.' || raw === '-.') {
              return;
            }
            const parsed = parseFloat(raw);
            if (Number.isFinite(parsed)) {
              commitValue(parsed);
            }
          }}
          onBlur={() => {
            setFocused(false);
            const parsed = parseFloat(draft);
            if (Number.isFinite(parsed)) {
              const clamped = clamp(parsed, min, max);
              const normalized = integer ? Math.round(clamped) : roundTo(clamped, decimals);
              onChange(normalized);
              setDraft(String(normalized));
            } else {
              setDraft(String(value));
            }
          }}
          className={`${widthClassName} px-1.5 py-0.5 text-right text-xs font-mono tabular-nums bg-transparent text-slate-100 focus:outline-none ${focusBorderClass}`}
        />
        <button
          type="button"
          aria-label={`Decrease ${ariaLabel || id}`}
          disabled={atMin}
          onClick={() => adjustBy(-1)}
          className={`w-6 min-h-[26px] flex items-center justify-center border-l border-white/10 bg-[#171a20] text-slate-300 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${btnHoverClass}`}
          title={`Decrease by ${step}`}
        >
          <Minus className="w-3 h-3" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label={`Increase ${ariaLabel || id}`}
          disabled={atMax}
          onClick={() => adjustBy(1)}
          className={`w-6 min-h-[26px] flex items-center justify-center border-l border-white/10 bg-[#171a20] text-slate-300 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${btnHoverClass}`}
          title={`Increase by ${step}`}
        >
          <Plus className="w-3 h-3" aria-hidden="true" />
        </button>
      </div>
      {unit && <span className="text-[11px] text-slate-400 font-mono min-w-[0.9rem]">{unit}</span>}
    </div>
  );
};
