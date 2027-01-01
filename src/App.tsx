/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Eye,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  SlidersHorizontal,
} from 'lucide-react';
import { createInitialProjectState } from './engine/presets';
import { generateSnowstormJson } from './engine/snowstormExport';
import { renameParticleIdentifier } from './engine/stateRules';
import { ParticleProjectState } from './types/particle';
import { BlockstormGlobalSettings, EditorMode, VfxProjectState } from './types/vfx';
import { SandstormExportFormat, SandstormProjectState } from './types/sandstorm';
import {
  DEFAULT_GLOBAL_SETTINGS,
  computeEffectiveShaderSettings,
  createInitialVfxState,
  renameVfxIdentifier,
} from './engine/vfxPresets';
import {
  createInitialSandstormState,
  renameSandstormIdentifier,
} from './engine/sandstormPresets';
import {
  generateSandstormModJson,
  generateSandstormSnowstormJson,
  parseSandstormModJson,
} from './engine/sandstormExport';
import { parseSnowstormJson } from './engine/snowstormImport';
import { parseVfxJson } from './engine/vfxImport';
import { detectImportEditorMode, getEditorModeDisplayName } from './utils/jsonImportDetect';
import { generateVfxJson } from './engine/vfxExport';
import { TopBar } from './components/TopBar';
import { LeftSidebar } from './components/LeftSidebar';
import { VfxLeftSidebar } from './components/VfxLeftSidebar';
import { SandstormLeftSidebar } from './components/SandstormLeftSidebar';
import { Viewport3D } from './components/Viewport3D';
import { RightSidebar } from './components/RightSidebar';
import { VfxRightSidebar } from './components/VfxRightSidebar';
import { SandstormRightSidebar } from './components/SandstormRightSidebar';
import { ExportModal } from './components/ExportModal';
import { BlockstormSettingsModal } from './components/BlockstormSettingsModal';
import { GuideOverlay } from './components/GuideOverlay';
import { CanvasRecorderHandle, startCanvasWebmRecording } from './utils/canvasRecorder';
import { ViewportSize, computeStudioLayout } from './utils/mobileLayout';
import { saveTextFileToDevice } from './utils/fileSave';

const GLOBAL_SETTINGS_STORAGE_KEY = 'blockstorm_global_settings_v1';

function readViewportSize(): ViewportSize {
  if (typeof window === 'undefined') {
    return { width: 844, height: 390 };
  }
  const vv = window.visualViewport;
  return {
    width: Math.round(vv?.width || window.innerWidth || 844),
    height: Math.round(vv?.height || window.innerHeight || 390),
  };
}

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

export default function App() {
  const [editorMode, setEditorMode] = useState<EditorMode>('vanilla');
  const [state, setState] = useState<ParticleProjectState>(() =>
    createInitialProjectState()
  );
  const [vfxState, setVfxState] = useState<VfxProjectState>(() =>
    createInitialVfxState()
  );
  const [sandstormState, setSandstormState] = useState<SandstormProjectState>(() =>
    createInitialSandstormState()
  );
  const [particleLibrary, setParticleLibrary] = useState<
    Record<string, ParticleProjectState>
  >({});
  const [vfxLibrary, setVfxLibrary] = useState<Record<string, VfxProjectState>>({});
  const [sandstormLibrary, setSandstormLibrary] = useState<
    Record<string, SandstormProjectState>
  >({});
  const [modalState, setModalState] = useState<{
    open: boolean;
    mode: 'json' | 'compatibility';
  }>({ open: false, mode: 'json' });
  const [recentEvents, setRecentEvents] = useState<string[]>([]);
  const [recentVfxEvents, setRecentVfxEvents] = useState<string[]>([]);
  const [recentSandstormEvents, setRecentSandstormEvents] = useState<string[]>([]);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [isRecordingPreview, setIsRecordingPreview] = useState(false);
  const [recordingProgress, setRecordingProgress] = useState(0);
  const [recordIncludeJson, setRecordIncludeJson] = useState(true);
  const [recordCycleMode, setRecordCycleMode] = useState<'cycle' | 'manual'>('cycle');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<'viewport' | 'controls' | 'palette'>('viewport');
  const [landscapePanel, setLandscapePanel] = useState<'controls' | 'palette' | null>('controls');
  const [viewportSize, setViewportSize] = useState<ViewportSize>(readViewportSize);
  const [globalSettings, setGlobalSettings] = useState<BlockstormGlobalSettings>(() =>
    loadInitialGlobalSettings()
  );

  useEffect(() => {
    const syncSize = () => {
      const next = readViewportSize();
      setViewportSize((prev) =>
        prev.width === next.width && prev.height === next.height ? prev : next
      );
    };
    window.addEventListener('resize', syncSize);
    window.addEventListener('orientationchange', syncSize);
    window.visualViewport?.addEventListener('resize', syncSize);
    return () => {
      window.removeEventListener('resize', syncSize);
      window.removeEventListener('orientationchange', syncSize);
      window.visualViewport?.removeEventListener('resize', syncSize);
    };
  }, []);

  const layout = useMemo(() => computeStudioLayout(viewportSize), [viewportSize]);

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
      if (modalState.open || guideOpen) return;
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
  }, [modalState.open, guideOpen, settingsOpen]);

  // Disable browser copy, cut, and paste outside editable inputs
  useEffect(() => {
    const blockClipboard = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
    };
    document.addEventListener('copy', blockClipboard);
    document.addEventListener('cut', blockClipboard);
    document.addEventListener('paste', blockClipboard);
    return () => {
      document.removeEventListener('copy', blockClipboard);
      document.removeEventListener('cut', blockClipboard);
      document.removeEventListener('paste', blockClipboard);
    };
  }, []);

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
    setRecordingPreview: (active: boolean) => void;
  } | null>(null);
  const recorderRef = useRef<CanvasRecorderHandle | null>(null);

  useEffect(() => {
    return () => {
      recorderRef.current?.stop();
      viewportApiRef.current?.setRecordingPreview(false);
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

  const registerLibrarySandstorm = useCallback((cfg: SandstormProjectState) => {
    if (!cfg.identifier) return;
    setSandstormLibrary((prev) => ({
      ...prev,
      [cfg.identifier]: cfg,
    }));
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

  const handleSandstormEventTriggered = useCallback((msg: string) => {
    setRecentSandstormEvents((prev) => {
      if (prev[0] === msg) return prev;
      return [msg, ...prev].slice(0, 8);
    });
  }, []);

  const handleToggleEditorMode = useCallback(() => {
    setEditorMode((prev) => {
      const next: EditorMode =
        prev === 'vanilla'
          ? 'blockstorm_vfx'
          : prev === 'blockstorm_vfx'
            ? 'sandstorm'
            : 'vanilla';
      showBanner(
        next === 'blockstorm_vfx'
          ? 'Switched to Blockstorm Particle Editor (VFX)'
          : next === 'sandstorm'
            ? 'Switched to Sandstorm Particle Editor (Liquid Goo)'
            : 'Switched to Vanilla Particle Editor'
      );
      return next;
    });
  }, [showBanner]);

  const handleRenameActiveIdentifier = useCallback(
    (nextId: string) => {
      if (editorMode === 'blockstorm_vfx') {
        setVfxState((prev) => renameVfxIdentifier(prev, nextId));
      } else if (editorMode === 'sandstorm') {
        setSandstormState((prev) => renameSandstormIdentifier(prev, nextId));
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

  const handleImportSandstorm = useCallback(
    (loaded: SandstormProjectState) => {
      setSandstormState(loaded);
      registerLibrarySandstorm(loaded);
      setRecentSandstormEvents([]);
      showBanner(`Loaded ${loaded.identifier}`);
    },
    [registerLibrarySandstorm, showBanner]
  );

  const handleSmartImportJson = useCallback(
    (rawText: string, filename?: string): string | null => {
      try {
        const detected = detectImportEditorMode(rawText, filename);
        if (!detected) {
          return 'Unrecognized JSON format. Expected a .particle.json, .vfx.json, or .sandstorm.json file.';
        }
        const switched = detected !== editorMode;
        if (detected === 'sandstorm') {
          const parsed = parseSandstormModJson(rawText);
          setSandstormState(parsed);
          registerLibrarySandstorm(parsed);
          setRecentSandstormEvents([]);
          setEditorMode('sandstorm');
          showBanner(
            switched
              ? `Switched to ${getEditorModeDisplayName('sandstorm')} — loaded ${parsed.identifier}`
              : `Loaded ${parsed.identifier}`
          );
          return null;
        }
        if (detected === 'blockstorm_vfx') {
          const parsed = parseVfxJson(rawText, {
            fallbackFilename: filename,
            library: vfxLibrary,
          });
          setVfxState(parsed);
          registerLibraryVfx(parsed);
          setRecentVfxEvents([]);
          setEditorMode('blockstorm_vfx');
          showBanner(
            switched
              ? `Switched to ${getEditorModeDisplayName('blockstorm_vfx')} — loaded ${parsed.identifier}`
              : `Loaded ${parsed.identifier}`
          );
          return null;
        }
        const parsed = parseSnowstormJson(rawText, {
          fallbackFilename: filename,
          library: particleLibrary,
        });
        setState(parsed);
        registerLibraryParticle(parsed);
        setRecentEvents([]);
        setEditorMode('vanilla');
        showBanner(
          switched
            ? `Switched to ${getEditorModeDisplayName('vanilla')} — loaded ${parsed.identifier}`
            : `Loaded ${parsed.identifier}`
        );
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : 'Failed to parse JSON file.';
      }
    },
    [
      editorMode,
      particleLibrary,
      vfxLibrary,
      registerLibraryParticle,
      registerLibraryVfx,
      registerLibrarySandstorm,
      showBanner,
    ]
  );

  const handleDownloadSandstorm = useCallback(
    (format?: SandstormExportFormat) => {
      const targetFmt = format || sandstormState.exportFormat;
      const jsonObj =
        targetFmt === 'snowstorm'
          ? generateSandstormSnowstormJson(sandstormState)
          : generateSandstormModJson(sandstormState);
      const jsonText = JSON.stringify(jsonObj, null, 2);
      const slug = (sandstormState.identifier.split(':').pop() || 'sandstorm').replace(
        /[^a-z0-9_-]/gi,
        '_'
      );
      const ext = targetFmt === 'snowstorm' ? '.particle.json' : '.sandstorm.json';
      const filename = `${slug}${ext}`;

      void saveTextFileToDevice(filename, jsonText, 'application/json').then((res) => {
        showBanner(`Saved ${res.savedPath}`);
      });
    },
    [sandstormState, showBanner]
  );

  const handleDownloadJson = useCallback(() => {
    if (editorMode === 'sandstorm') {
      handleDownloadSandstorm();
      return;
    }
    if (editorMode === 'blockstorm_vfx') {
      registerLibraryVfx(vfxState);
      const jsonObj = generateVfxJson(vfxState);
      const jsonText = JSON.stringify(jsonObj, null, 2);
      const slug = (vfxState.identifier.split(':').pop() || 'vfx').replace(
        /[^a-z0-9_-]/gi,
        '_'
      );
      const filename = `${slug}.vfx.json`;

      void saveTextFileToDevice(filename, jsonText, 'application/json').then((res) => {
        showBanner(`Saved ${res.savedPath}`);
      });
      return;
    }

    registerLibraryParticle(state);
    const jsonObj = generateSnowstormJson(state);
    const jsonText = JSON.stringify(jsonObj, null, 2);
    const slug = (state.identifier.split(':').pop() || 'particle').replace(
      /[^a-z0-9_-]/gi,
      '_'
    );
    const filename = `${slug}.particle.json`;

    void saveTextFileToDevice(filename, jsonText, 'application/json').then((res) => {
      showBanner(`Saved ${res.savedPath}`);
    });
  }, [editorMode, state, vfxState, handleDownloadSandstorm, registerLibraryParticle, registerLibraryVfx, showBanner]);

  const handleResetProject = useCallback(() => {
    if (editorMode === 'blockstorm_vfx') {
      setVfxState(createInitialVfxState());
      setRecentVfxEvents([]);
      showBanner('Reset Blockstorm VFX defaults');
    } else if (editorMode === 'sandstorm') {
      setSandstormState(createInitialSandstormState());
      setRecentSandstormEvents([]);
      showBanner('Reset Sandstorm defaults');
    } else {
      setState(createInitialProjectState());
      setRecentEvents([]);
      showBanner('Reset Vanilla Particle defaults');
    }
  }, [editorMode, showBanner]);

  const handleViewportReady = useCallback(
    (api: {
      getCanvas: () => HTMLCanvasElement | null;
      restartSimulation: () => void;
      setRecordingPreview: (active: boolean) => void;
    }) => {
      viewportApiRef.current = api;
    },
    []
  );

  const handleStopRenderPreview = useCallback(() => {
    recorderRef.current?.stop();
    viewportApiRef.current?.setRecordingPreview(false);
  }, []);

  const handleStartRenderPreview = useCallback(() => {
    if (isRecordingPreview) return;
    const canvas = viewportApiRef.current?.getCanvas();
    if (!canvas) {
      showBanner('3D viewport canvas is not ready yet.');
      return;
    }

    viewportApiRef.current?.restartSimulation();
    viewportApiRef.current?.setRecordingPreview(true);

    if (recordIncludeJson) {
      handleDownloadJson();
    }

    const durationSec =
      recordCycleMode === 'manual'
        ? 0
        : editorMode === 'blockstorm_vfx'
          ? Math.max(0.8, vfxState.shape.duration)
          : editorMode === 'sandstorm'
            ? Math.min(6, Math.max(1.4, sandstormState.emitter.lifetime + 0.8))
            : Math.min(6, Math.max(1.8, state.emission.particleLifetime + 0.6));

    const filenameBase =
      editorMode === 'blockstorm_vfx'
        ? vfxState.identifier
        : editorMode === 'sandstorm'
          ? sandstormState.identifier
          : state.identifier;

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
        viewportApiRef.current?.setRecordingPreview(false);
        setIsRecordingPreview(false);
        setRecordingProgress(0);
        showBanner(`Saved ${filename}`);
      },
      onError: (msg) => {
        recorderRef.current = null;
        viewportApiRef.current?.setRecordingPreview(false);
        setIsRecordingPreview(false);
        setRecordingProgress(0);
        showBanner(msg);
      },
    });

    if (!handle) {
      viewportApiRef.current?.setRecordingPreview(false);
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
    sandstormState.emitter.lifetime,
    sandstormState.identifier,
    state.emission.particleLifetime,
    state.identifier,
    handleDownloadJson,
    showBanner,
  ]);

  const isVfx = editorMode === 'blockstorm_vfx';
  const isSandstorm = editorMode === 'sandstorm';

  const controlsPanelContent = isVfx ? (
    <VfxLeftSidebar
      state={vfxState}
      particleLibrary={particleLibrary}
      vfxLibrary={vfxLibrary}
      sandstormLibrary={sandstormLibrary}
      onChangeState={setVfxState}
      onRegisterLibraryParticle={registerLibraryParticle}
      onRegisterLibraryVfx={registerLibraryVfx}
      onRegisterLibrarySandstorm={registerLibrarySandstorm}
      recentEvents={recentVfxEvents}
      unlockParameters={globalSettings.unlockParameters}
    />
  ) : isSandstorm ? (
    <SandstormLeftSidebar
      state={sandstormState}
      particleLibrary={particleLibrary}
      vfxLibrary={vfxLibrary}
      sandstormLibrary={sandstormLibrary}
      onChangeState={setSandstormState}
      onRegisterLibraryParticle={registerLibraryParticle}
      onRegisterLibraryVfx={registerLibraryVfx}
      onRegisterLibrarySandstorm={registerLibrarySandstorm}
      recentEvents={recentSandstormEvents}
      unlockParameters={globalSettings.unlockParameters}
    />
  ) : (
    <LeftSidebar
      state={state}
      particleLibrary={particleLibrary}
      vfxLibrary={vfxLibrary}
      sandstormLibrary={sandstormLibrary}
      onChangeState={setState}
      onRegisterLibraryParticle={registerLibraryParticle}
      onRegisterLibraryVfx={registerLibraryVfx}
      onRegisterLibrarySandstorm={registerLibrarySandstorm}
      recentEvents={recentEvents}
      unlockParameters={globalSettings.unlockParameters}
      onToggleUnlockParameters={(next) =>
        setGlobalSettings((g) => ({ ...g, unlockParameters: next }))
      }
    />
  );

  const palettePanelContent = isVfx ? (
    <VfxRightSidebar
      state={vfxState}
      vfxLibrary={vfxLibrary}
      onChangeState={setVfxState}
      onImportVfx={handleImportVfx}
      onImportAnyJson={handleSmartImportJson}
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
  ) : isSandstorm ? (
    <SandstormRightSidebar
      state={sandstormState}
      onChangeState={setSandstormState}
      onImportSandstorm={handleImportSandstorm}
      onImportAnyJson={handleSmartImportJson}
      onSaveJson={handleDownloadSandstorm}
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
      onImportAnyJson={handleSmartImportJson}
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
  );

  return (
    <div
      data-layout-mode={layout.mode}
      className="h-dvh w-screen flex flex-col bg-[#121418] text-slate-100 overflow-hidden"
    >
      <TopBar
        editorMode={editorMode}
        identifier={isVfx ? vfxState.identifier : isSandstorm ? sandstormState.identifier : state.identifier}
        target={state.minecraftTarget}
        layoutMode={layout.mode}
        onToggleEditorMode={handleToggleEditorMode}
        onRenameIdentifier={handleRenameActiveIdentifier}
        onOpenCompatibilityModal={() =>
          setModalState({ open: true, mode: 'compatibility' })
        }
        onOpenSettings={() => setSettingsOpen(true)}
        onResetProject={handleResetProject}
        guideOpen={guideOpen}
        onToggleGuide={() => setGuideOpen((prev) => !prev)}
      />

      {statusBanner && (
        <div
          role="status"
          className={`fixed top-12 right-[max(0.75rem,env(safe-area-inset-right))] z-40 px-3 py-1.5 rounded text-white text-xs font-semibold shadow-lg ${
            isVfx ? 'bg-violet-600' : isSandstorm ? 'bg-amber-600' : 'bg-emerald-600'
          }`}
        >
          {statusBanner}
        </div>
      )}

      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Desktop Left Sidebar */}
        {layout.mode === 'desktop' && (
          <div className="w-[340px] shrink-0 border-r border-white/10 flex flex-col min-h-0">
            {controlsPanelContent}
          </div>
        )}

        {/* Mobile / Tablet Landscape Collapsible Side Inspector */}
        {layout.mode === 'landscape_split' && landscapePanel !== null && (
          <div
            data-testid="landscape-inspector"
            style={{ width: layout.inspectorWidthPx }}
            className="shrink-0 h-full bg-[#171a20] border-r border-white/10 flex flex-col min-h-0 pl-[env(safe-area-inset-left)]"
          >
            <div className="h-9 shrink-0 bg-[#121418] border-b border-white/10 px-2 flex items-center justify-between gap-1.5">
              <div
                role="tablist"
                aria-label="Landscape Inspector Panels"
                className="grid grid-cols-2 flex-1 bg-[#171a20] p-0.5 rounded border border-white/10"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={landscapePanel === 'controls'}
                  onClick={() => setLandscapePanel('controls')}
                  className={`py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                    landscapePanel === 'controls'
                      ? isVfx
                        ? 'bg-violet-500/25 text-violet-200'
                        : isSandstorm
                          ? 'bg-amber-500/25 text-amber-200'
                          : 'bg-sky-500/20 text-sky-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Controls
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={landscapePanel === 'palette'}
                  onClick={() => setLandscapePanel('palette')}
                  className={`py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                    landscapePanel === 'palette'
                      ? isVfx
                        ? 'bg-violet-500/25 text-violet-200'
                        : isSandstorm
                          ? 'bg-amber-500/25 text-amber-200'
                          : 'bg-sky-500/20 text-sky-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Palette
                </button>
              </div>
              <button
                type="button"
                onClick={() => setLandscapePanel(null)}
                data-testid="collapse-inspector-btn"
                aria-label="Hide inspector panel"
                title="Expand 3D viewport"
                className="h-7 px-2 rounded bg-[#171a20] border border-white/10 text-slate-300 hover:text-white flex items-center gap-1 text-[10px] font-medium shrink-0 cursor-pointer"
              >
                <PanelLeftClose className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Hide</span>
              </button>
            </div>
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {landscapePanel === 'controls' ? controlsPanelContent : palettePanelContent}
            </div>
          </div>
        )}

        {/* Reopen Inspector Floating Chip in Landscape when collapsed */}
        {layout.mode === 'landscape_split' && landscapePanel === null && (
          <button
            type="button"
            onClick={() => setLandscapePanel('controls')}
            data-testid="reopen-inspector-btn"
            aria-label="Show inspector panel"
            className="absolute top-2 left-[max(0.5rem,env(safe-area-inset-left))] z-30 h-8 px-2.5 rounded-lg bg-[#171a20]/95 border border-white/15 shadow-xl text-slate-200 hover:text-white flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer"
          >
            <PanelLeftOpen className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
            <span>Panel</span>
          </button>
        )}

        {/* 3D Viewport - Always mounted at full size to preserve WebGL context */}
        <Viewport3D
          key="studio-viewport"
          editorMode={editorMode}
          state={state}
          vfxState={effectiveVfxState}
          sandstormState={sandstormState}
          particleLibrary={particleLibrary}
          vfxLibrary={vfxLibrary}
          sandstormLibrary={sandstormLibrary}
          isCompactViewport={layout.isCompactHeight}
          isPortrait={layout.mode === 'portrait'}
          isRecordingPreview={isRecordingPreview}
          onChangeState={setState}
          onChangeVfxState={setVfxState}
          onChangeSandstormState={setSandstormState}
          onEventTriggered={handleEventTriggered}
          onVfxEventTriggered={handleVfxEventTriggered}
          onSandstormEventTriggered={handleSandstormEventTriggered}
          onViewportReady={handleViewportReady}
        />

        {/* Desktop Right Sidebar */}
        {layout.mode === 'desktop' && (
          <div className="w-[330px] shrink-0 border-l border-white/10 flex flex-col min-h-0">
            {palettePanelContent}
          </div>
        )}

        {/* Portrait Tab Overlay (keeps Viewport3D mounted at non-zero dimensions underneath) */}
        {layout.mode === 'portrait' && mobileTab !== 'viewport' && (
          <div
            data-testid={`portrait-panel-${mobileTab}`}
            className="absolute inset-0 z-30 bg-[#171a20] flex flex-col min-h-0"
          >
            {mobileTab === 'controls' ? controlsPanelContent : palettePanelContent}
          </div>
        )}
      </div>

      {/* Portrait Thumb-Zone Navigation Bar (only on narrow vertical screens) */}
      {layout.mode === 'portrait' && (
        <nav
          aria-label="Mobile Portrait Navigation"
          data-testid="portrait-bottom-nav"
          className="shrink-0 bg-[#14171d] border-t border-white/15 flex items-center justify-around px-2 pt-1 pb-[max(0.4rem,env(safe-area-inset-bottom))]"
        >
          <button
            type="button"
            onClick={() => setMobileTab('viewport')}
            className={`flex flex-col items-center justify-center py-1 px-3 rounded-lg min-w-[64px] min-h-[44px] transition-colors cursor-pointer ${
              mobileTab === 'viewport'
                ? isVfx
                  ? 'text-violet-300 font-semibold'
                  : isSandstorm
                    ? 'text-amber-300 font-semibold'
                    : 'text-sky-300 font-semibold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Eye className="w-5 h-5 mb-0.5" aria-hidden="true" />
            <span className="text-[10px]">3D View</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab('controls')}
            className={`flex flex-col items-center justify-center py-1 px-3 rounded-lg min-w-[64px] min-h-[44px] transition-colors cursor-pointer ${
              mobileTab === 'controls'
                ? isVfx
                  ? 'text-violet-300 font-semibold'
                  : isSandstorm
                    ? 'text-amber-300 font-semibold'
                    : 'text-sky-300 font-semibold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <SlidersHorizontal className="w-5 h-5 mb-0.5" aria-hidden="true" />
            <span className="text-[10px]">Controls</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab('palette')}
            className={`flex flex-col items-center justify-center py-1 px-3 rounded-lg min-w-[64px] min-h-[44px] transition-colors cursor-pointer ${
              mobileTab === 'palette'
                ? isVfx
                  ? 'text-violet-300 font-semibold'
                  : isSandstorm
                    ? 'text-amber-300 font-semibold'
                    : 'text-sky-300 font-semibold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Palette className="w-5 h-5 mb-0.5" aria-hidden="true" />
            <span className="text-[10px]">Palette</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadJson}
            className="flex flex-col items-center justify-center py-1 px-3 rounded-lg min-w-[64px] min-h-[44px] text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <Download className="w-5 h-5 mb-0.5 text-emerald-400" aria-hidden="true" />
            <span className="text-[10px] text-emerald-300 font-medium">Save</span>
          </button>
        </nav>
      )}

      <ExportModal
        isOpen={modalState.open}
        mode={modalState.mode}
        editorMode={editorMode}
        state={state}
        vfxState={vfxState}
        sandstormState={sandstormState}
        onClose={() => setModalState((prev) => ({ ...prev, open: false }))}
        onDownload={handleDownloadJson}
        onDownloadSandstorm={handleDownloadSandstorm}
      />

      <BlockstormSettingsModal
        isOpen={settingsOpen}
        settings={globalSettings}
        onChange={setGlobalSettings}
        onClose={() => setSettingsOpen(false)}
      />

      <GuideOverlay
        open={guideOpen}
        editorMode={editorMode}
        onClose={() => setGuideOpen(false)}
      />
    </div>
  );
}
