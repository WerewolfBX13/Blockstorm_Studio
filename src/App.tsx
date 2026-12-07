/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { createInitialProjectState } from './engine/presets';
import { generateSnowstormJson } from './engine/snowstormExport';
import { renameParticleIdentifier } from './engine/stateRules';
import { ParticleProjectState } from './types/particle';
import { BlockstormGlobalSettings, EditorMode, VfxProjectState } from './types/vfx';
import {
  DEFAULT_GLOBAL_SETTINGS,
  computeEffectiveShaderSettings,
  createInitialVfxState,
  renameVfxIdentifier,
} from './engine/vfxPresets';
import { generateVfxJson } from './engine/vfxExport';
import { TopBar } from './components/TopBar';
import { LeftSidebar } from './components/LeftSidebar';
import { VfxLeftSidebar } from './components/VfxLeftSidebar';
import { Viewport3D } from './components/Viewport3D';
import { RightSidebar } from './components/RightSidebar';
import { VfxRightSidebar } from './components/VfxRightSidebar';
import { ExportModal } from './components/ExportModal';
import { BlockstormSettingsModal } from './components/BlockstormSettingsModal';
import { CanvasRecorderHandle, startCanvasWebmRecording } from './utils/canvasRecorder';

const GLOBAL_SETTINGS_STORAGE_KEY = 'blockstorm_global_settings_v1';

function loadInitialGlobalSettings(): BlockstormGlobalSettings {
  try {
    const raw = window.localStorage.getItem(GLOBAL_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_GLOBAL_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<BlockstormGlobalSettings>;
    return {
      bloomOverride:
        parsed.bloomOverride === 'force_on' || parsed.bloomOverride === 'force_off'
          ? parsed.bloomOverride
          : 'default',
      noGlowOverride:
        parsed.noGlowOverride === 'force_on' || parsed.noGlowOverride === 'force_off'
          ? parsed.noGlowOverride
          : 'default',
      glowBoostWeight:
        typeof parsed.glowBoostWeight === 'number' && Number.isFinite(parsed.glowBoostWeight)
          ? parsed.glowBoostWeight
          : 1.0,
      bloomIntensityWeight:
        typeof parsed.bloomIntensityWeight === 'number' &&
        Number.isFinite(parsed.bloomIntensityWeight)
          ? parsed.bloomIntensityWeight
          : 1.0,
      unlockParameters: Boolean(parsed.unlockParameters),
    };
  } catch {
    return { ...DEFAULT_GLOBAL_SETTINGS };
  }
}

interface GuideTip {
  title: string;
  text: string;
}

function parseGuideAttr(raw: string | null): GuideTip | null {
  if (!raw) return null;
  const sep = raw.indexOf('|');
  if (sep === -1) return { title: 'Control Guide', text: raw.trim() };
  return {
    title: raw.slice(0, sep).trim(),
    text: raw.slice(sep + 1).trim(),
  };
}

export default function App() {
  const [editorMode, setEditorMode] = useState<EditorMode>('vanilla');
  const [state, setState] = useState<ParticleProjectState>(() =>
    createInitialProjectState()
  );
  const [vfxState, setVfxState] = useState<VfxProjectState>(() =>
    createInitialVfxState()
  );
  const [particleLibrary, setParticleLibrary] = useState<
    Record<string, ParticleProjectState>
  >({});
  const [vfxLibrary, setVfxLibrary] = useState<Record<string, VfxProjectState>>({});
  const [modalState, setModalState] = useState<{
    open: boolean;
    mode: 'json' | 'compatibility';
  }>({ open: false, mode: 'json' });
  const [recentEvents, setRecentEvents] = useState<string[]>([]);
  const [recentVfxEvents, setRecentVfxEvents] = useState<string[]>([]);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [guideEnabled, setGuideEnabled] = useState(false);
  const [activeGuide, setActiveGuide] = useState<GuideTip | null>(null);
  const [isRecordingPreview, setIsRecordingPreview] = useState(false);
  const [recordingProgress, setRecordingProgress] = useState(0);
  const [recordIncludeJson, setRecordIncludeJson] = useState(true);
  const [recordCycleMode, setRecordCycleMode] = useState<'cycle' | 'manual'>('cycle');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [globalSettings, setGlobalSettings] = useState<BlockstormGlobalSettings>(() =>
    loadInitialGlobalSettings()
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(GLOBAL_SETTINGS_STORAGE_KEY, JSON.stringify(globalSettings));
    } catch {
      // ignore storage quota / privacy errors
    }
  }, [globalSettings]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (modalState.open) return;
      const active = document.activeElement as HTMLElement | null;
      if (
        !settingsOpen &&
        active &&
        (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      setSettingsOpen((prev) => !prev);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalState.open, settingsOpen]);

  const effectiveVfxState = useMemo<VfxProjectState>(
    () => ({
      ...vfxState,
      shader: computeEffectiveShaderSettings(vfxState.shader, globalSettings),
    }),
    [vfxState, globalSettings]
  );

  const viewportApiRef = useRef<{
    getCanvas: () => HTMLCanvasElement | null;
    restartSimulation: () => void;
  } | null>(null);
  const recorderRef = useRef<CanvasRecorderHandle | null>(null);

  useEffect(() => {
    return () => {
      recorderRef.current?.stop();
    };
  }, []);

  const showBanner = useCallback((msg: string) => {
    setStatusBanner(msg);
    setTimeout(() => setStatusBanner(null), 2600);
  }, []);

  const registerLibraryParticle = useCallback((cfg: ParticleProjectState) => {
    if (!cfg.identifier) return;
    setParticleLibrary((prev) => ({
      ...prev,
      [cfg.identifier]: cfg,
    }));
  }, []);

  const registerLibraryVfx = useCallback((cfg: VfxProjectState) => {
    if (!cfg.identifier) return;
    setVfxLibrary((prev) => {
      const next = { ...prev, [cfg.identifier]: cfg };
      const collect = (node: VfxProjectState, depth: number) => {
        if (depth >= 4) return;
        for (const k of ['atStart', 'atImpact', 'atPeak', 'atEnd'] as const) {
          const child = node.events?.[k]?.spawnVfx?.importedConfig;
          if (child?.identifier) {
            next[child.identifier] = child;
            collect(child, depth + 1);
          }
        }
      };
      collect(cfg, 0);
      return next;
    });
  }, []);

  const handleEventTriggered = useCallback((msg: string) => {
    setRecentEvents((prev) => {
      if (prev[0] === msg) return prev;
      return [msg, ...prev].slice(0, 6);
    });
  }, []);

  const handleVfxEventTriggered = useCallback((msg: string) => {
    setRecentVfxEvents((prev) => {
      if (prev[0] === msg) return prev;
      return [msg, ...prev].slice(0, 6);
    });
  }, []);

  const handleToggleEditorMode = useCallback(() => {
    setEditorMode((prev) => {
      const next: EditorMode = prev === 'vanilla' ? 'blockstorm_vfx' : 'vanilla';
      showBanner(
        next === 'blockstorm_vfx'
          ? 'Switched to Blockstorm Particle Editor (VFX)'
          : 'Switched to Vanilla Particle Editor'
      );
      return next;
    });
  }, [showBanner]);

  const handleRenameActiveIdentifier = useCallback(
    (nextId: string) => {
      if (editorMode === 'blockstorm_vfx') {
        setVfxState((prev) => renameVfxIdentifier(prev, nextId));
      } else {
        setState((prev) => renameParticleIdentifier(prev, nextId));
      }
    },
    [editorMode]
  );

  const handleImportParticle = useCallback(
    (loaded: ParticleProjectState) => {
      setState(loaded);
      registerLibraryParticle(loaded);
      setRecentEvents([]);
      showBanner(`Loaded ${loaded.identifier}`);
    },
    [registerLibraryParticle, showBanner]
  );

  const handleImportVfx = useCallback(
    (loaded: VfxProjectState) => {
      setVfxState(loaded);
      registerLibraryVfx(loaded);
      setRecentVfxEvents([]);
      showBanner(`Loaded ${loaded.identifier}`);
    },
    [registerLibraryVfx, showBanner]
  );

  const handleDownloadJson = useCallback(() => {
    if (editorMode === 'blockstorm_vfx') {
      registerLibraryVfx(vfxState);
      const jsonObj = generateVfxJson(vfxState);
      const jsonText = JSON.stringify(jsonObj, null, 2);
      const blob = new Blob([jsonText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const slug = (vfxState.identifier.split(':').pop() || 'vfx').replace(
        /[^a-z0-9_-]/gi,
        '_'
      );
      const filename = `${slug}.vfx.json`;

      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      showBanner(`Saved ${filename}`);
      return;
    }

    registerLibraryParticle(state);
    const jsonObj = generateSnowstormJson(state);
    const jsonText = JSON.stringify(jsonObj, null, 2);
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const slug = (state.identifier.split(':').pop() || 'particle').replace(
      /[^a-z0-9_-]/gi,
      '_'
    );
    const filename = `${slug}.particle.json`;

    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showBanner(`Saved ${filename}`);
  }, [editorMode, state, vfxState, registerLibraryParticle, registerLibraryVfx, showBanner]);

  const handleResetProject = useCallback(() => {
    if (editorMode === 'blockstorm_vfx') {
      setVfxState(createInitialVfxState());
      setRecentVfxEvents([]);
      showBanner('Reset Blockstorm VFX defaults');
    } else {
      setState(createInitialProjectState());
      setRecentEvents([]);
      showBanner('Reset Vanilla Particle defaults');
    }
  }, [editorMode, showBanner]);

  const handleGuideMouseOver = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!guideEnabled) return;
      const target = e.target as HTMLElement | null;
      const host = target?.closest?.('[data-guide]') as HTMLElement | null;
      const parsed = parseGuideAttr(host?.getAttribute('data-guide') ?? null);
      setActiveGuide((prev) => {
        if (!parsed && !prev) return prev;
        if (parsed && prev && parsed.title === prev.title && parsed.text === prev.text) {
          return prev;
        }
        return parsed;
      });
    },
    [guideEnabled]
  );

  const handleGuideMouseLeave = useCallback(() => {
    if (!guideEnabled) return;
    setActiveGuide(null);
  }, [guideEnabled]);

  const handleViewportReady = useCallback(
    (api: { getCanvas: () => HTMLCanvasElement | null; restartSimulation: () => void }) => {
      viewportApiRef.current = api;
    },
    []
  );

  const handleStopRenderPreview = useCallback(() => {
    recorderRef.current?.stop();
  }, []);

  const handleStartRenderPreview = useCallback(() => {
    if (isRecordingPreview) return;
    const canvas = viewportApiRef.current?.getCanvas();
    if (!canvas) {
      showBanner('3D viewport canvas is not ready yet.');
      return;
    }

    viewportApiRef.current?.restartSimulation();

    if (recordIncludeJson) {
      handleDownloadJson();
    }

    const durationSec =
      recordCycleMode === 'manual'
        ? 0
        : editorMode === 'blockstorm_vfx'
          ? Math.max(0.8, vfxState.shape.duration)
          : Math.min(6, Math.max(1.8, state.emission.particleLifetime + 0.6));

    const filenameBase =
      editorMode === 'blockstorm_vfx' ? vfxState.identifier : state.identifier;

    setIsRecordingPreview(true);
    setRecordingProgress(0);

    const handle = startCanvasWebmRecording({
      canvas,
      filenameBase,
      durationSec,
      fps: 30,
      onProgress: (p) => setRecordingProgress(p),
      onComplete: (filename) => {
        recorderRef.current = null;
        setIsRecordingPreview(false);
        setRecordingProgress(0);
        showBanner(`Saved ${filename}`);
      },
      onError: (msg) => {
        recorderRef.current = null;
        setIsRecordingPreview(false);
        setRecordingProgress(0);
        showBanner(msg);
      },
    });

    if (!handle) {
      setIsRecordingPreview(false);
      setRecordingProgress(0);
      return;
    }
    recorderRef.current = handle;
  }, [
    isRecordingPreview,
    recordIncludeJson,
    recordCycleMode,
    editorMode,
    vfxState.shape.duration,
    vfxState.identifier,
    state.emission.particleLifetime,
    state.identifier,
    handleDownloadJson,
    showBanner,
  ]);

  const isVfx = editorMode === 'blockstorm_vfx';

  return (
    <div
      onMouseOver={handleGuideMouseOver}
      onMouseLeave={handleGuideMouseLeave}
      className="h-screen w-screen flex flex-col bg-[#121418] text-slate-100 overflow-hidden"
    >
      <TopBar
        editorMode={editorMode}
        identifier={isVfx ? vfxState.identifier : state.identifier}
        target={state.minecraftTarget}
        guideEnabled={guideEnabled}
        onToggleEditorMode={handleToggleEditorMode}
        onRenameIdentifier={handleRenameActiveIdentifier}
        onToggleGuide={() => {
          setGuideEnabled((prev) => {
            if (prev) setActiveGuide(null);
            return !prev;
          });
        }}
        onOpenCompatibilityModal={() =>
          setModalState({ open: true, mode: 'compatibility' })
        }
        onOpenSettings={() => setSettingsOpen(true)}
        onResetProject={handleResetProject}
        onSaveJson={handleDownloadJson}
      />

      {statusBanner && (
        <div
          role="status"
          className={`fixed top-14 right-4 z-40 px-3 py-1.5 rounded text-white text-xs font-semibold shadow-lg ${
            isVfx ? 'bg-violet-600' : 'bg-emerald-600'
          }`}
        >
          {statusBanner}
        </div>
      )}

      {guideEnabled && (
        <div
          role="note"
          data-testid="guide-hud-card"
          className={`pointer-events-none fixed bottom-20 left-[356px] z-30 w-80 rounded-lg border px-3.5 py-2.5 shadow-2xl bg-[#171a20] ${
            isVfx ? 'border-violet-400/70' : 'border-sky-400/70'
          }`}
        >
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide mb-1">
            <BookOpen
              className={`w-3.5 h-3.5 ${isVfx ? 'text-violet-300' : 'text-sky-300'}`}
              aria-hidden="true"
            />
            <span className={isVfx ? 'text-violet-200' : 'text-sky-200'}>
              {activeGuide ? activeGuide.title : 'Interactive Guide Active'}
            </span>
          </div>
          <p className="text-xs text-slate-300 leading-snug">
            {activeGuide
              ? activeGuide.text
              : 'Hover over any slider, switch, button, or tab to read what it controls.'}
          </p>
        </div>
      )}

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {isVfx ? (
          <VfxLeftSidebar
            state={vfxState}
            particleLibrary={particleLibrary}
            vfxLibrary={vfxLibrary}
            onChangeState={setVfxState}
            onRegisterLibraryParticle={registerLibraryParticle}
            onRegisterLibraryVfx={registerLibraryVfx}
            recentEvents={recentVfxEvents}
            unlockParameters={globalSettings.unlockParameters}
          />
        ) : (
          <LeftSidebar
            state={state}
            particleLibrary={particleLibrary}
            onChangeState={setState}
            onRegisterLibraryParticle={registerLibraryParticle}
            recentEvents={recentEvents}
          />
        )}

        <Viewport3D
          editorMode={editorMode}
          state={state}
          vfxState={effectiveVfxState}
          particleLibrary={particleLibrary}
          vfxLibrary={vfxLibrary}
          onChangeState={setState}
          onChangeVfxState={setVfxState}
          onEventTriggered={handleEventTriggered}
          onVfxEventTriggered={handleVfxEventTriggered}
          onViewportReady={handleViewportReady}
        />

        {isVfx ? (
          <VfxRightSidebar
            state={vfxState}
            vfxLibrary={vfxLibrary}
            onChangeState={setVfxState}
            onImportVfx={handleImportVfx}
            onSaveVfxJson={handleDownloadJson}
            onOpenJsonModal={() => setModalState({ open: true, mode: 'json' })}
            isRecordingPreview={isRecordingPreview}
            recordingProgress={recordingProgress}
            recordIncludeJson={recordIncludeJson}
            recordCycleMode={recordCycleMode}
            onToggleRecordIncludeJson={setRecordIncludeJson}
            onChangeRecordCycleMode={setRecordCycleMode}
            onStartRenderPreview={handleStartRenderPreview}
            onStopRenderPreview={handleStopRenderPreview}
          />
        ) : (
          <RightSidebar
            state={state}
            particleLibrary={particleLibrary}
            onChangeState={setState}
            onImportParticle={handleImportParticle}
            onSaveJson={handleDownloadJson}
            onOpenJsonModal={() => setModalState({ open: true, mode: 'json' })}
            isRecordingPreview={isRecordingPreview}
            recordingProgress={recordingProgress}
            recordIncludeJson={recordIncludeJson}
            recordCycleMode={recordCycleMode}
            onToggleRecordIncludeJson={setRecordIncludeJson}
            onChangeRecordCycleMode={setRecordCycleMode}
            onStartRenderPreview={handleStartRenderPreview}
            onStopRenderPreview={handleStopRenderPreview}
          />
        )}
      </div>

      <ExportModal
        isOpen={modalState.open}
        mode={modalState.mode}
        editorMode={editorMode}
        state={state}
        vfxState={vfxState}
        onClose={() => setModalState((prev) => ({ ...prev, open: false }))}
        onDownload={handleDownloadJson}
      />

      <BlockstormSettingsModal
        isOpen={settingsOpen}
        settings={globalSettings}
        onChange={setGlobalSettings}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
