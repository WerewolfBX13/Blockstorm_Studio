import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Grid, Image as ImageIcon, Layers, X } from 'lucide-react';
import { TextureSettings } from '../types/particle';
import {
  BUILTIN_FLIPBOOK_TEXTURES,
  BUILTIN_TEXTURES,
  getFlipbookPreviewUrl,
  getTexturePreviewDataUrl,
  renderBuiltinSpriteSheetCanvas,
} from '../utils/proceduralTextures';
import { clamp } from '../engine/stateRules';
import { parseFlipbookDimensions } from '../utils/flipbookParser';
import { saveImportedTextureToDevice } from '../utils/fileSave';
import {
  SavedCustomTextureEntry,
  loadCustomTextures,
  removeCustomTexture,
  subscribeCustomTextures,
  upsertCustomTexture,
} from '../utils/customTextureLibrary';
import { NumericInputWithSteppers } from './NumericInputWithSteppers';

export const SINGLE_TEXTURES_PER_PAGE = 15;
export const FLIPBOOK_TEXTURES_PER_PAGE = 14;

interface TextureSelectionToolsProps {
  texture: TextureSettings;
  accentColor?: 'sky' | 'amber';
  onChangeTexture: (updater: (prev: TextureSettings) => TextureSettings) => void;
  idPrefix?: string;
}

export const TextureSelectionTools: React.FC<TextureSelectionToolsProps> = ({
  texture,
  accentColor = 'sky',
  onChangeTexture,
  idPrefix = 'tex',
}) => {
  const textureInputRef = useRef<HTMLInputElement | null>(null);
  const flipbookInputRef = useRef<HTMLInputElement | null>(null);
  const spritesheetInputRef = useRef<HTMLInputElement | null>(null);
  const [singlePage, setSinglePage] = useState(0);
  const [flipbookPage, setFlipbookPage] = useState(0);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [savedTextures, setSavedTextures] = useState<SavedCustomTextureEntry[]>(() =>
    loadCustomTextures()
  );

  useEffect(() => {
    return subscribeCustomTextures(() => {
      setSavedTextures(loadCustomTextures());
    });
  }, []);

  const isAmber = accentColor === 'amber';
  const activeTabClass = isAmber
    ? 'bg-amber-500 text-slate-950 font-semibold'
    : 'bg-sky-500 text-slate-950 font-semibold';
  const selectedCardClass = isAmber
    ? 'bg-amber-500/15 border-amber-400'
    : 'bg-sky-500/15 border-sky-400';
  const badgeTextClass = isAmber ? 'text-amber-300/85' : 'text-sky-300/80';
  const hoverBorderClass = isAmber ? 'hover:border-amber-400 hover:bg-amber-500/15' : 'hover:border-sky-400 hover:bg-sky-500/15';
  const navBtnActiveClass = isAmber
    ? 'bg-[#121418] border-amber-400/50 text-amber-200 hover:bg-amber-500/20'
    : 'bg-[#121418] border-sky-400/50 text-sky-200 hover:bg-sky-500/20';

  const savedSingles = useMemo(
    () => savedTextures.filter((t) => t.mode === 'single'),
    [savedTextures]
  );
  const savedFlipbooks = useMemo(
    () => savedTextures.filter((t) => t.mode === 'flipbook'),
    [savedTextures]
  );
  const savedSheets = useMemo(
    () => savedTextures.filter((t) => t.mode === 'spritesheet'),
    [savedTextures]
  );

  const allSingleItems = useMemo(() => {
    const customItems = savedSingles.map((t) => ({
      kind: 'custom' as const,
      id: t.id,
      label: t.label,
      name: t.name,
      dataUrl: t.dataUrl,
    }));
    const builtinItems = BUILTIN_TEXTURES.map((t) => ({
      kind: 'builtin' as const,
      id: t.id,
      label: t.label,
    }));
    return [...customItems, ...builtinItems];
  }, [savedSingles]);

  const singleTotalPages = Math.max(1, Math.ceil(allSingleItems.length / SINGLE_TEXTURES_PER_PAGE));
  const safeSinglePage = Math.min(singlePage, singleTotalPages - 1);
  const visibleSingles = useMemo(() => {
    const start = safeSinglePage * SINGLE_TEXTURES_PER_PAGE;
    return allSingleItems.slice(start, start + SINGLE_TEXTURES_PER_PAGE);
  }, [allSingleItems, safeSinglePage]);
  const singleFillerCount = Math.max(0, SINGLE_TEXTURES_PER_PAGE - visibleSingles.length);

  const allFlipbookItems = useMemo(() => {
    const customItems = savedFlipbooks.map((t) => ({
      kind: 'custom' as const,
      id: t.id,
      label: t.label,
      name: t.name,
      dataUrl: t.dataUrl,
      columns: t.columns,
      rows: t.rows,
      frames: t.columns * t.rows,
      defaultFps: t.fps,
    }));
    const builtinItems = BUILTIN_FLIPBOOK_TEXTURES.map((t) => ({
      kind: 'builtin' as const,
      id: t.id,
      label: t.label,
      columns: t.columns,
      rows: t.rows,
      frames: t.frames,
      defaultFps: t.defaultFps,
    }));
    return [...customItems, ...builtinItems];
  }, [savedFlipbooks]);

  const flipbookTotalPages = Math.max(
    1,
    Math.ceil(allFlipbookItems.length / FLIPBOOK_TEXTURES_PER_PAGE)
  );
  const safeFlipbookPage = Math.min(flipbookPage, flipbookTotalPages - 1);
  const visibleFlipbooks = useMemo(() => {
    const start = safeFlipbookPage * FLIPBOOK_TEXTURES_PER_PAGE;
    return allFlipbookItems.slice(start, start + FLIPBOOK_TEXTURES_PER_PAGE);
  }, [allFlipbookItems, safeFlipbookPage]);
  const flipbookFillerCount = Math.max(0, FLIPBOOK_TEXTURES_PER_PAGE - visibleFlipbooks.length);

  const previewUrl = useMemo(() => {
    if (texture.mode === 'flipbook') {
      return (
        texture.flipbook.dataUrl ||
        getFlipbookPreviewUrl(
          texture.flipbook.presetId,
          texture.flipbook.columns,
          texture.flipbook.rows
        )
      );
    }
    if (texture.mode === 'spritesheet') {
      return (
        texture.spritesheet.dataUrl ||
        renderBuiltinSpriteSheetCanvas(
          texture.spritesheet.columns,
          texture.spritesheet.rows,
          24
        ).toDataURL()
      );
    }
    return texture.customDataUrl || getTexturePreviewDataUrl(texture.presetId);
  }, [texture]);

  const handleImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'single' | 'flipbook' | 'spritesheet'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : null;
      if (!dataUrl) return;

      const applyLoadedTexture = (detected?: { columns: number; rows: number }) => {
        const nextCols =
          kind === 'flipbook'
            ? detected?.columns ?? texture.flipbook.columns
            : kind === 'spritesheet'
              ? texture.spritesheet.columns
              : 1;
        const nextRows =
          kind === 'flipbook'
            ? detected?.rows ?? texture.flipbook.rows
            : kind === 'spritesheet'
              ? texture.spritesheet.rows
              : 1;

        setSavedTextures(
          upsertCustomTexture({
            mode: kind,
            name: file.name,
            dataUrl,
            columns: nextCols,
            rows: nextRows,
            fps: kind === 'flipbook' ? texture.flipbook.fps : 10,
          })
        );
        if (kind === 'single') setSinglePage(0);
        if (kind === 'flipbook') setFlipbookPage(0);

        onChangeTexture((prev) => {
          if (kind === 'single') {
            return {
              ...prev,
              mode: 'single',
              textureName: file.name,
              customDataUrl: dataUrl,
            };
          }
          if (kind === 'flipbook') {
            return {
              ...prev,
              mode: 'flipbook',
              flipbook: {
                ...prev.flipbook,
                presetId: undefined,
                name: file.name,
                dataUrl,
                ...(detected ? { columns: detected.columns, rows: detected.rows } : {}),
              },
            };
          }
          return {
            ...prev,
            mode: 'spritesheet',
            spritesheet: {
              ...prev.spritesheet,
              name: file.name,
              dataUrl,
            },
          };
        });
      };

      if (kind === 'flipbook') {
        const img = new Image();
        img.onload = () => {
          const layout = parseFlipbookDimensions(img.naturalWidth, img.naturalHeight);
          applyLoadedTexture(layout ? { columns: layout.columns, rows: layout.rows } : undefined);
        };
        img.onerror = () => applyLoadedTexture();
        img.src = dataUrl;
      } else {
        applyLoadedTexture();
      }

      void saveImportedTextureToDevice(file.name, dataUrl).then((res) => {
        if (res.target === 'pc_assets' || res.target === 'mobile_app_data') {
          setSavedNotice(`Saved to ${res.savedPath}`);
        } else {
          setSavedNotice('Saved to Particle Textures inventory');
        }
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const singleShowingPrev = safeSinglePage >= singleTotalPages - 1 && singleTotalPages > 1;
  const flipbookShowingPrev = safeFlipbookPage >= flipbookTotalPages - 1 && flipbookTotalPages > 1;

  return (
    <section className="space-y-3" data-testid={`${idPrefix}-texture-tools`}>
      {/* Hidden File Inputs */}
      <input
        ref={textureInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        aria-hidden="true"
        onChange={(e) => handleImageUpload(e, 'single')}
      />
      <input
        ref={flipbookInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        aria-hidden="true"
        onChange={(e) => handleImageUpload(e, 'flipbook')}
      />
      <input
        ref={spritesheetInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        aria-hidden="true"
        onChange={(e) => handleImageUpload(e, 'spritesheet')}
      />

      {/* Preview & Tint Header */}
      <div className="flex items-center gap-3 bg-[#121418] border border-white/10 rounded-md p-2.5">
        <div className="w-14 h-14 rounded bg-[#0c0e11] border border-white/10 flex items-center justify-center shrink-0 overflow-hidden">
          {texture.mode === 'flipbook' ? (
            <div className="w-12 h-12 overflow-hidden shrink-0">
              <img
                src={previewUrl}
                alt="Active particle texture preview"
                className="max-w-none pixelated block"
                style={{
                  width: `${Math.max(1, texture.flipbook.columns) * 100}%`,
                  height: `${Math.max(1, texture.flipbook.rows) * 100}%`,
                  filter: `drop-shadow(0 0 4px ${texture.tintColor}55)`,
                }}
              />
            </div>
          ) : (
            <img
              src={previewUrl}
              alt="Active particle texture preview"
              className="w-12 h-12 object-contain pixelated"
              style={{
                filter: `drop-shadow(0 0 4px ${texture.tintColor}55)`,
              }}
            />
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="text-xs font-semibold text-slate-100 truncate">
            {texture.mode === 'flipbook'
              ? texture.flipbook.name
              : texture.mode === 'spritesheet'
                ? texture.spritesheet.name
                : texture.textureName}
          </div>
          <div
            className="flex items-center gap-2"
            data-guide="Tint & Blend Mode | Tints your particle texture or toggles No Tint for raw pixel colors, plus selects Additive vs Alpha blending."
          >
            <label htmlFor={`${idPrefix}-tint-color`} className="text-[11px] text-slate-400">
              Tint
            </label>
            <input
              id={`${idPrefix}-tint-color`}
              type="color"
              disabled={texture.noTint}
              value={texture.tintColor}
              onChange={(e) =>
                onChangeTexture((p) => ({ ...p, tintColor: e.target.value }))
              }
              className={`w-6 h-5 bg-transparent border-0 cursor-pointer p-0 ${texture.noTint ? 'opacity-40 cursor-not-allowed' : ''}`}
            />
            <button
              type="button"
              onClick={() => onChangeTexture((p) => ({ ...p, noTint: !p.noTint }))}
              className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border transition-colors cursor-pointer ${
                texture.noTint
                  ? 'bg-amber-500/20 text-amber-300 border-amber-400'
                  : 'bg-[#1a1e26] text-slate-400 border-white/10 hover:text-slate-200'
              }`}
              title="Toggle No Tint (bypasses color modulation to render raw texture colors)"
            >
              {texture.noTint ? 'No Tint' : 'Tinted'}
            </button>
            <select
              aria-label="Blend mode"
              value={texture.blendMode}
              onChange={(e) =>
                onChangeTexture((p) => ({
                  ...p,
                  blendMode: e.target.value as 'alpha' | 'add',
                }))
              }
              className="ml-auto px-1.5 py-0.5 text-[11px] bg-[#1a1e26] border border-white/10 rounded text-slate-200"
            >
              <option value="add">Additive</option>
              <option value="alpha">Alpha</option>
            </select>
          </div>
        </div>
      </div>

      {/* Import & No-Tint Buttons */}
      <div className="space-y-1.5">
        <button
          type="button"
          data-guide="No Tint (Natural Colors) | Preserves original custom/built-in PNG colors without multiplying by a tint color."
          onClick={() => onChangeTexture((p) => ({ ...p, noTint: !p.noTint }))}
          className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
            texture.noTint
              ? 'bg-amber-500/15 border-amber-400 text-amber-200'
              : 'bg-[#121418] hover:bg-white/5 border-white/10 text-slate-200'
          }`}
        >
          <span className="flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${
                texture.noTint ? 'bg-amber-400 ring-2 ring-amber-400/40' : 'bg-slate-500'
              }`}
            />
            <span>No Tint (Natural Colors)</span>
          </span>
          <span className="text-[10px] font-mono text-slate-400">
            {texture.noTint ? 'ACTIVE' : 'OFF'}
          </span>
        </button>

        <button
          type="button"
          data-guide="Import Texture | Upload a static 16x16 or custom PNG/WEBP particle image."
          onClick={() => textureInputRef.current?.click()}
          className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium bg-[#121418] border border-white/10 rounded-md text-slate-100 transition-colors cursor-pointer ${hoverBorderClass}`}
        >
          <span className="flex items-center gap-2">
            <ImageIcon className={`w-3.5 h-3.5 ${isAmber ? 'text-amber-400' : 'text-sky-400'}`} aria-hidden="true" />
            <span>Import Texture</span>
          </span>
          <span className="text-[10px] text-slate-400">PNG / WEBP</span>
        </button>

        <button
          type="button"
          data-guide="Import Flipbook Animation | Upload a vertical/grid animated PNG strip and set columns, rows, and FPS."
          onClick={() => flipbookInputRef.current?.click()}
          className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium bg-[#121418] border border-white/10 rounded-md text-slate-100 transition-colors cursor-pointer ${hoverBorderClass}`}
        >
          <span className="flex items-center gap-2">
            <Layers className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            <span>Import Flipbook Animation</span>
          </span>
          <span className="text-[10px] text-slate-400">Animated</span>
        </button>

        <button
          type="button"
          data-guide="Import Sprite Sheet | Upload an atlas sheet to pick a fixed cell frame or cycle frames over particle age."
          onClick={() => spritesheetInputRef.current?.click()}
          className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium bg-[#121418] border border-white/10 rounded-md text-slate-100 transition-colors cursor-pointer ${hoverBorderClass}`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Grid className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
            <span className="truncate">Import Animated Texture Sprite Sheet</span>
          </span>
          <span className="text-[10px] text-slate-400 shrink-0">Atlas</span>
        </button>

        {savedNotice && (
          <div className="text-[10px] font-mono text-emerald-300 truncate px-1">
            {savedNotice}
          </div>
        )}
      </div>

      {/* Built-in Texture Presets & Mode Switch */}
      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-slate-300">
            Built-in Particle Textures
          </span>
          <div className="flex gap-1">
            {(['single', 'flipbook', 'spritesheet'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onChangeTexture((p) => ({ ...p, mode: m }))}
                className={`px-1.5 py-0.5 text-[10px] font-medium rounded capitalize cursor-pointer ${
                  texture.mode === m
                    ? activeTabClass
                    : 'bg-[#121418] text-slate-400 hover:text-slate-200'
                }`}
              >
                {m === 'spritesheet' ? 'Sheet' : m}
              </button>
            ))}
          </div>
        </div>

        {/* Single: 4x4 grid, 15 items per page + slot 16 Next/Prev button */}
        {texture.mode === 'single' && (
          <div className="grid grid-cols-4 gap-1.5" data-testid={`${idPrefix}-single-grid`}>
            {visibleSingles.map((tex) => {
              if (tex.kind === 'custom') {
                const selected =
                  texture.customDataUrl === tex.dataUrl && texture.textureName === tex.name;
                return (
                  <div key={tex.id} className="relative group">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeTexture((p) => ({
                          ...p,
                          mode: 'single',
                          textureName: tex.name,
                          customDataUrl: tex.dataUrl,
                        }))
                      }
                      title={`${tex.name} (Saved)`}
                      className={`w-full p-1.5 rounded border flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                        selected
                          ? selectedCardClass
                          : 'bg-[#121418] border-emerald-500/30 hover:border-emerald-400/70'
                      }`}
                    >
                      <img
                        src={tex.dataUrl}
                        alt={tex.label}
                        className="w-7 h-7 object-contain pixelated"
                      />
                      <span className="text-[9px] text-emerald-200 truncate w-full text-center">
                        {tex.label}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove saved texture ${tex.label}`}
                      onClick={() => setSavedTextures(removeCustomTexture(tex.id))}
                      className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#1a1e26] border border-white/20 text-slate-300 hover:text-rose-300 hover:border-rose-400 hidden group-hover:flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-2.5 h-2.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              }
              const selected = !texture.customDataUrl && texture.presetId === tex.id;
              return (
                <button
                  key={tex.id}
                  type="button"
                  onClick={() =>
                    onChangeTexture((p) => ({
                      ...p,
                      mode: 'single',
                      presetId: tex.id,
                      textureName: `${tex.label} (Built-in)`,
                      customDataUrl: null,
                    }))
                  }
                  title={tex.label}
                  className={`p-1.5 rounded border flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                    selected
                      ? selectedCardClass
                      : 'bg-[#121418] border-white/10 hover:border-white/25'
                  }`}
                >
                  <img
                    src={getTexturePreviewDataUrl(tex.id)}
                    alt={tex.label}
                    className="w-7 h-7 object-contain pixelated"
                  />
                  <span className="text-[9px] text-slate-300 truncate w-full text-center">
                    {tex.id === 'smoke_puff'
                      ? 'Smoke'
                      : tex.id === 'star'
                        ? 'Star'
                        : tex.id === 'fireplace_smoke'
                          ? 'FP Smoke'
                          : tex.label}
                  </span>
                </button>
              );
            })}

            {Array.from({ length: singleFillerCount }).map((_, idx) => (
              <div key={`single-filler-${idx}`} aria-hidden="true" className="min-h-[54px]" />
            ))}

            {/* Slot 16: NEXT / PREVIOUS */}
            <button
              type="button"
              data-testid={`${idPrefix}-single-page-btn`}
              disabled={singleTotalPages <= 1}
              onClick={() =>
                setSinglePage((prev) =>
                  prev >= singleTotalPages - 1 ? Math.max(0, prev - 1) : prev + 1
                )
              }
              aria-label={
                singleTotalPages <= 1
                  ? 'Single textures page 1 of 1'
                  : singleShowingPrev
                    ? 'Previous single textures page'
                    : 'Next single textures page'
              }
              className={`p-1.5 rounded border flex flex-col items-center justify-center gap-0.5 transition-colors min-h-[54px] ${
                singleTotalPages <= 1
                  ? 'bg-[#121418]/60 border-white/10 text-slate-500 cursor-default'
                  : `${navBtnActiveClass} cursor-pointer`
              }`}
            >
              <span className="text-[10px] font-semibold leading-none tracking-wide">
                {singleShowingPrev ? 'PREVIOUS' : 'NEXT'}
              </span>
            </button>
          </div>
        )}

        {/* Flipbook: 3x5 grid, 14 items per page + slot 15 Next/Prev button */}
        {texture.mode === 'flipbook' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-3 gap-1.5" data-testid={`${idPrefix}-flipbook-grid`}>
              {visibleFlipbooks.map((tex) => {
                if (tex.kind === 'custom') {
                  const selected =
                    texture.flipbook.dataUrl === tex.dataUrl &&
                    texture.flipbook.name === tex.name;
                  return (
                    <div key={tex.id} className="relative group">
                      <button
                        type="button"
                        onClick={() =>
                          onChangeTexture((p) => ({
                            ...p,
                            mode: 'flipbook',
                            flipbook: {
                              ...p.flipbook,
                              presetId: undefined,
                              name: tex.name,
                              dataUrl: tex.dataUrl,
                              columns: tex.columns,
                              rows: tex.rows,
                              fps: tex.defaultFps,
                            },
                          }))
                        }
                        title={`${tex.name} (${tex.frames} frames, Saved)`}
                        className={`relative w-full p-1.5 rounded border flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                          selected
                            ? selectedCardClass
                            : 'bg-[#121418] border-emerald-500/30 hover:border-emerald-400/70'
                        }`}
                      >
                        <span className="absolute top-1 right-1 text-[8px] font-mono text-emerald-300">
                          {tex.frames}f
                        </span>
                        <div className="w-7 h-7 overflow-hidden shrink-0">
                          <img
                            src={tex.dataUrl}
                            alt={tex.label}
                            className="max-w-none pixelated block"
                            style={{
                              width: `${tex.columns * 100}%`,
                              height: `${tex.rows * 100}%`,
                            }}
                          />
                        </div>
                        <span className="text-[9px] text-emerald-200 truncate w-full text-center">
                          {tex.label}
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove saved flipbook ${tex.label}`}
                        onClick={() => setSavedTextures(removeCustomTexture(tex.id))}
                        className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#1a1e26] border border-white/20 text-slate-300 hover:text-rose-300 hover:border-rose-400 hidden group-hover:flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" aria-hidden="true" />
                      </button>
                    </div>
                  );
                }
                const selected = !texture.flipbook.dataUrl && texture.flipbook.presetId === tex.id;
                const shortLabel = tex.label
                  .replace('Glowing Light ', 'Glow ')
                  .replace(' 4x4', '');
                return (
                  <button
                    key={tex.id}
                    type="button"
                    onClick={() =>
                      onChangeTexture((p) => ({
                        ...p,
                        mode: 'flipbook',
                        flipbook: {
                          ...p.flipbook,
                          presetId: tex.id,
                          name: `${tex.label} (Built-in)`,
                          dataUrl: null,
                          columns: tex.columns,
                          rows: tex.rows,
                          fps: tex.defaultFps,
                        },
                      }))
                    }
                    title={`${tex.label} (${tex.frames} frames)`}
                    className={`relative p-1.5 rounded border flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                      selected
                        ? selectedCardClass
                        : 'bg-[#121418] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <span className={`absolute top-1 right-1 text-[8px] font-mono ${badgeTextClass}`}>
                      {tex.frames}f
                    </span>
                    <div className="w-7 h-7 overflow-hidden shrink-0">
                      <img
                        src={getFlipbookPreviewUrl(tex.id, tex.columns, tex.rows)}
                        alt={tex.label}
                        className="max-w-none pixelated block"
                        style={{
                          width: `${tex.columns * 100}%`,
                          height: `${tex.rows * 100}%`,
                        }}
                      />
                    </div>
                    <span className="text-[9px] text-slate-300 truncate w-full text-center">
                      {shortLabel}
                    </span>
                  </button>
                );
              })}

              {Array.from({ length: flipbookFillerCount }).map((_, idx) => (
                <div key={`flipbook-filler-${idx}`} aria-hidden="true" className="min-h-[54px]" />
              ))}

              {/* Slot 15: NEXT / PREVIOUS */}
              <button
                type="button"
                data-testid={`${idPrefix}-flipbook-page-btn`}
                disabled={flipbookTotalPages <= 1}
                onClick={() =>
                  setFlipbookPage((prev) =>
                    prev >= flipbookTotalPages - 1 ? Math.max(0, prev - 1) : prev + 1
                  )
                }
                aria-label={
                  flipbookTotalPages <= 1
                    ? 'Flipbook textures page 1 of 1'
                    : flipbookShowingPrev
                      ? 'Previous flipbook textures page'
                      : 'Next flipbook textures page'
                }
                className={`p-1.5 rounded border flex flex-col items-center justify-center gap-0.5 transition-colors min-h-[54px] ${
                  flipbookTotalPages <= 1
                    ? 'bg-[#121418]/60 border-white/10 text-slate-500 cursor-default'
                    : `${navBtnActiveClass} cursor-pointer`
                }`}
              >
                <span className="text-[10px] font-semibold leading-none tracking-wide">
                  {flipbookShowingPrev ? 'PREVIOUS' : 'NEXT'}
                </span>
              </button>
            </div>

            <div className="bg-[#121418] border border-white/10 rounded p-2.5 space-y-2">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor={`${idPrefix}-flipbook-cols`} className="text-[11px] text-slate-300">
                    Cols
                  </label>
                  <NumericInputWithSteppers
                    id={`${idPrefix}-flipbook-cols`}
                    ariaLabel="Flipbook columns"
                    value={texture.flipbook.columns}
                    min={1}
                    max={64}
                    step={1}
                    integer
                    accent={isAmber ? 'amber' : 'sky'}
                    onChange={(v) =>
                      onChangeTexture((p) => ({
                        ...p,
                        flipbook: {
                          ...p.flipbook,
                          columns: Math.round(clamp(v, 1, 64)),
                        },
                      }))
                    }
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor={`${idPrefix}-flipbook-rows`} className="text-[11px] text-slate-300">
                    Rows
                  </label>
                  <NumericInputWithSteppers
                    id={`${idPrefix}-flipbook-rows`}
                    ariaLabel="Flipbook rows"
                    value={texture.flipbook.rows}
                    min={1}
                    max={64}
                    step={1}
                    integer
                    accent={isAmber ? 'amber' : 'sky'}
                    onChange={(v) =>
                      onChangeTexture((p) => ({
                        ...p,
                        flipbook: {
                          ...p.flipbook,
                          rows: Math.round(clamp(v, 1, 64)),
                        },
                      }))
                    }
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor={`${idPrefix}-flipbook-fps`} className="text-[11px] text-slate-300">
                    FPS
                  </label>
                  <NumericInputWithSteppers
                    id={`${idPrefix}-flipbook-fps`}
                    ariaLabel="Flipbook FPS"
                    value={texture.flipbook.fps}
                    min={1}
                    max={60}
                    step={1}
                    integer
                    accent={isAmber ? 'amber' : 'sky'}
                    onChange={(v) =>
                      onChangeTexture((p) => ({
                        ...p,
                        flipbook: {
                          ...p.flipbook,
                          fps: Math.round(clamp(v, 1, 60)),
                        },
                      }))
                    }
                  />
                </div>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-300">
                <span>Stretch to Particle Lifetime</span>
                <div
                  className="inline-flex rounded bg-[#171a20] p-0.5 border border-white/10"
                  role="group"
                  aria-label="Stretch to Particle Lifetime"
                >
                  <button
                    type="button"
                    aria-pressed={texture.flipbook.stretchToLifetime}
                    onClick={() =>
                      onChangeTexture((p) => ({
                        ...p,
                        flipbook: { ...p.flipbook, stretchToLifetime: true },
                      }))
                    }
                    className={`px-1.5 py-0.5 text-[9.5px] font-semibold rounded cursor-pointer ${
                      texture.flipbook.stretchToLifetime
                        ? activeTabClass
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    aria-pressed={!texture.flipbook.stretchToLifetime}
                    onClick={() =>
                      onChangeTexture((p) => ({
                        ...p,
                        flipbook: { ...p.flipbook, stretchToLifetime: false },
                      }))
                    }
                    className={`px-1.5 py-0.5 text-[9.5px] font-semibold rounded cursor-pointer ${
                      !texture.flipbook.stretchToLifetime
                        ? 'bg-slate-700 text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    No
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Spritesheet */}
        {texture.mode === 'spritesheet' && (
          <div className="space-y-2.5">
            {savedSheets.length > 0 && (
              <div className="grid grid-cols-3 gap-1.5" data-testid={`${idPrefix}-spritesheet-grid`}>
                {savedSheets.map((tex) => {
                  const selected =
                    texture.spritesheet.dataUrl === tex.dataUrl &&
                    texture.spritesheet.name === tex.name;
                  return (
                    <div key={tex.id} className="relative group">
                      <button
                        type="button"
                        onClick={() =>
                          onChangeTexture((p) => ({
                            ...p,
                            mode: 'spritesheet',
                            spritesheet: {
                              ...p.spritesheet,
                              name: tex.name,
                              dataUrl: tex.dataUrl,
                              columns: tex.columns,
                              rows: tex.rows,
                            },
                          }))
                        }
                        title={`${tex.name} (Saved)`}
                        className={`w-full p-1.5 rounded border flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                          selected
                            ? selectedCardClass
                            : 'bg-[#121418] border-emerald-500/30 hover:border-emerald-400/70'
                        }`}
                      >
                        <img
                          src={tex.dataUrl}
                          alt={tex.label}
                          className="w-7 h-7 object-contain pixelated"
                        />
                        <span className="text-[9px] text-emerald-200 truncate w-full text-center">
                          {tex.label}
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove saved spritesheet ${tex.label}`}
                        onClick={() => setSavedTextures(removeCustomTexture(tex.id))}
                        className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#1a1e26] border border-white/20 text-slate-300 hover:text-rose-300 hover:border-rose-400 hidden group-hover:flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="bg-[#121418] border border-white/10 rounded p-2.5 space-y-2">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={`${idPrefix}-spritesheet-cols`} className="text-[11px] text-slate-300">
                  Cols
                </label>
                <NumericInputWithSteppers
                  id={`${idPrefix}-spritesheet-cols`}
                  ariaLabel="Spritesheet columns"
                  value={texture.spritesheet.columns}
                  min={1}
                  max={16}
                  step={1}
                  integer
                  accent={isAmber ? 'amber' : 'sky'}
                  onChange={(v) =>
                    onChangeTexture((p) => ({
                      ...p,
                      spritesheet: {
                        ...p.spritesheet,
                        columns: Math.round(clamp(v, 1, 16)),
                      },
                    }))
                  }
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={`${idPrefix}-spritesheet-rows`} className="text-[11px] text-slate-300">
                  Rows
                </label>
                <NumericInputWithSteppers
                  id={`${idPrefix}-spritesheet-rows`}
                  ariaLabel="Spritesheet rows"
                  value={texture.spritesheet.rows}
                  min={1}
                  max={16}
                  step={1}
                  integer
                  accent={isAmber ? 'amber' : 'sky'}
                  onChange={(v) =>
                    onChangeTexture((p) => ({
                      ...p,
                      spritesheet: {
                        ...p.spritesheet,
                        rows: Math.round(clamp(v, 1, 16)),
                      },
                    }))
                  }
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={`${idPrefix}-spritesheet-frame`} className="text-[11px] text-slate-300">
                  Frame
                </label>
                <NumericInputWithSteppers
                  id={`${idPrefix}-spritesheet-frame`}
                  ariaLabel="Spritesheet frame index"
                  value={texture.spritesheet.frameIndex}
                  min={0}
                  max={Math.max(
                    0,
                    texture.spritesheet.columns * texture.spritesheet.rows - 1
                  )}
                  step={1}
                  integer
                  accent={isAmber ? 'amber' : 'sky'}
                  onChange={(v) =>
                    onChangeTexture((p) => ({
                      ...p,
                      spritesheet: {
                        ...p.spritesheet,
                        frameIndex: Math.max(0, Math.round(v)),
                      },
                    }))
                  }
                />
              </div>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-300">
              <span>Animate Sheet Frames</span>
              <div
                className="inline-flex rounded bg-[#171a20] p-0.5 border border-white/10"
                role="group"
                aria-label="Animate Sheet Frames"
              >
                <button
                  type="button"
                  aria-pressed={texture.spritesheet.animateFrames}
                  onClick={() =>
                    onChangeTexture((p) => ({
                      ...p,
                      spritesheet: { ...p.spritesheet, animateFrames: true },
                    }))
                  }
                  className={`px-1.5 py-0.5 text-[9.5px] font-semibold rounded cursor-pointer ${
                    texture.spritesheet.animateFrames
                      ? activeTabClass
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Yes
                </button>
                <button
                  type="button"
                  aria-pressed={!texture.spritesheet.animateFrames}
                  onClick={() =>
                    onChangeTexture((p) => ({
                      ...p,
                      spritesheet: { ...p.spritesheet, animateFrames: false },
                    }))
                  }
                  className={`px-1.5 py-0.5 text-[9.5px] font-semibold rounded cursor-pointer ${
                    !texture.spritesheet.animateFrames
                      ? 'bg-slate-700 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  No
                </button>
              </div>
            </div>
          </div>
          </div>
        )}
      </div>
    </section>
  );
};
