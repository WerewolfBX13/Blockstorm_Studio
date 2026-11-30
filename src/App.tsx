/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useState } from 'react';
import { createInitialProjectState } from './engine/presets';
import { generateSnowstormJson } from './engine/snowstormExport';
import { renameParticleIdentifier } from './engine/stateRules';
import { ParticleProjectState } from './types/particle';
import { TopBar } from './components/TopBar';
import { LeftSidebar } from './components/LeftSidebar';
import { Viewport3D } from './components/Viewport3D';
import { RightSidebar } from './components/RightSidebar';
import { ExportModal } from './components/ExportModal';

export default function App() {
  const [state, setState] = useState<ParticleProjectState>(() =>
    createInitialProjectState()
  );
  const [particleLibrary, setParticleLibrary] = useState<
    Record<string, ParticleProjectState>
  >({});
  const [modalState, setModalState] = useState<{
    open: boolean;
    mode: 'json' | 'compatibility';
  }>({ open: false, mode: 'json' });
  const [recentEvents, setRecentEvents] = useState<string[]>([]);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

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

  const handleEventTriggered = useCallback((msg: string) => {
    setRecentEvents((prev) => {
      if (prev[0] === msg) return prev;
      return [msg, ...prev].slice(0, 6);
    });
  }, []);

  const handleRenameIdentifier = useCallback((nextId: string) => {
    setState((prev) => renameParticleIdentifier(prev, nextId));
  }, []);

  const handleImportParticle = useCallback(
    (loaded: ParticleProjectState) => {
      setState(loaded);
      registerLibraryParticle(loaded);
      setRecentEvents([]);
      showBanner(`Loaded ${loaded.identifier}`);
    },
    [registerLibraryParticle, showBanner]
  );

  const handleDownloadJson = useCallback(() => {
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
  }, [state, registerLibraryParticle, showBanner]);

  const handleResetProject = useCallback(() => {
    setState(createInitialProjectState());
    setRecentEvents([]);
  }, []);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#121418] text-slate-100 overflow-hidden">
      <TopBar
        identifier={state.identifier}
        target={state.minecraftTarget}
        onRenameIdentifier={handleRenameIdentifier}
        onOpenJsonModal={() => setModalState({ open: true, mode: 'json' })}
        onOpenCompatibilityModal={() =>
          setModalState({ open: true, mode: 'compatibility' })
        }
        onResetProject={handleResetProject}
        onSaveJson={handleDownloadJson}
      />

      {statusBanner && (
        <div
          role="status"
          className="fixed top-14 right-4 z-40 px-3 py-1.5 rounded bg-emerald-600 text-white text-xs font-semibold shadow-lg"
        >
          {statusBanner}
        </div>
      )}

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <LeftSidebar
          state={state}
          particleLibrary={particleLibrary}
          onChangeState={setState}
          onRegisterLibraryParticle={registerLibraryParticle}
          recentEvents={recentEvents}
        />

        <Viewport3D
          state={state}
          particleLibrary={particleLibrary}
          onChangeState={setState}
          onEventTriggered={handleEventTriggered}
        />

        <RightSidebar
          state={state}
          particleLibrary={particleLibrary}
          onChangeState={setState}
          onImportParticle={handleImportParticle}
          onSaveJson={handleDownloadJson}
          onOpenJsonModal={() => setModalState({ open: true, mode: 'json' })}
        />
      </div>

      <ExportModal
        isOpen={modalState.open}
        mode={modalState.mode}
        state={state}
        onClose={() => setModalState((prev) => ({ ...prev, open: false }))}
        onDownload={handleDownloadJson}
      />
    </div>
  );
}
