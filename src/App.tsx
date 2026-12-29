import { useEffect } from 'react';
import { audioPlayer } from './audio/player';
import { CanvasViewport } from './components/CanvasViewport';
import { ControlPanel } from './components/ControlPanel';
import { ExportModal } from './components/ExportModal';
import { LayerList } from './components/LayerList';
import { PresetModal } from './components/PresetModal';
import { Timeline } from './components/Timeline';
import { MobileTabBar, TopBar } from './components/TopBar';
import { useProjectStore } from './store/useProjectStore';

export default function App() {
  const activeModal = useProjectStore((s) => s.activeModal);
  const mobileTab = useProjectStore((s) => s.mobileTab);
  const toast = useProjectStore((s) => s.toast);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      const state = useProjectStore.getState();

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        if (isTyping) return;
        e.preventDefault();
        if (e.shiftKey) state.redo();
        else state.undo();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        if (isTyping) return;
        e.preventDefault();
        state.redo();
        return;
      }

      if (isTyping || state.activeModal !== 'none') return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (!state.audioBuffer) return;
        if (state.isPlaying) {
          const t = audioPlayer.pause();
          state.setIsPlaying(false);
          state.setCurrentTime(t);
        } else {
          void audioPlayer.play(state.currentTime);
          state.setIsPlaying(true);
        }
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (state.selectedLayerId) {
          e.preventDefault();
          state.removeLayer(state.selectedLayerId);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className={`app-shell mobile-tab-${mobileTab}`}>
      <TopBar />

      <div className="workspace">
        <LayerList />
        <CanvasViewport />
        <ControlPanel />
      </div>

      <Timeline />
      <MobileTabBar />

      {activeModal === 'presets' && <PresetModal />}
      {activeModal === 'export' && <ExportModal />}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
