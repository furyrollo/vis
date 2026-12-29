import { useState } from 'react';
import {
  Download,
  Image as ImageIcon,
  Layers,
  Redo2,
  Sparkles,
  Undo2,
  AudioWaveform,
  Magnet,
} from 'lucide-react';
import { SIZE_PRESETS } from '../core/defaults';
import { useProjectStore } from '../store/useProjectStore';

export function TopBar() {
  const project = useProjectStore((s) => s.project);
  const pastLen = useProjectStore((s) => s.past.length);
  const futureLen = useProjectStore((s) => s.future.length);
  const snapEnabled = useProjectStore((s) => s.snapEnabled);
  const setSnapEnabled = useProjectStore((s) => s.setSnapEnabled);
  const undo = useProjectStore((s) => s.undo);
  const redo = useProjectStore((s) => s.redo);
  const updateProjectMeta = useProjectStore((s) => s.updateProjectMeta);
  const updateThumbnail = useProjectStore((s) => s.updateThumbnail);
  const setActiveModal = useProjectStore((s) => s.setActiveModal);

  const [showCustomSize, setShowCustomSize] = useState(false);
  const [customW, setCustomW] = useState(String(project.width));
  const [customH, setCustomH] = useState(String(project.height));

  const currentPresetId =
    SIZE_PRESETS.find((p) => p.width === project.width && p.height === project.height)?.id ??
    'custom';

  const applyCustomSize = () => {
    const w = Math.max(256, Math.min(3840, Math.round(Number(customW) || 1920)));
    const h = Math.max(256, Math.min(3840, Math.round(Number(customH) || 1080)));
    const evenW = w % 2 === 0 ? w : w + 1;
    const evenH = h % 2 === 0 ? h : h + 1;
    updateProjectMeta({ width: evenW, height: evenH });
    setShowCustomSize(false);
  };

  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="brand">
          <div className="brand-icon">
            <AudioWaveform size={18} />
          </div>
          <span className="brand-name">WaveForge</span>
        </div>

        <input
          className="project-name-input"
          value={project.name}
          onChange={(e) => updateProjectMeta({ name: e.target.value })}
          aria-label="Project name"
          title="Rename project"
        />
      </div>

      <div className="topbar-center">
        <select
          className="select-input compact"
          value={currentPresetId}
          aria-label="Canvas size"
          onChange={(e) => {
            if (e.target.value === 'custom') {
              setCustomW(String(project.width));
              setCustomH(String(project.height));
              setShowCustomSize(true);
              return;
            }
            const preset = SIZE_PRESETS.find((p) => p.id === e.target.value);
            if (preset) {
              updateProjectMeta({ width: preset.width, height: preset.height });
            }
          }}
        >
          {SIZE_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
          <option value="custom">
            Custom ({project.width}×{project.height})
          </option>
        </select>

        {showCustomSize && (
          <div className="custom-size-popover">
            <input
              type="number"
              className="number-input compact"
              value={customW}
              onChange={(e) => setCustomW(e.target.value)}
              min={256}
              max={3840}
              step={2}
            />
            <span className="muted">×</span>
            <input
              type="number"
              className="number-input compact"
              value={customH}
              onChange={(e) => setCustomH(e.target.value)}
              min={256}
              max={3840}
              step={2}
            />
            <button className="btn btn-primary btn-xs" onClick={applyCustomSize}>
              Apply
            </button>
            <button className="btn btn-ghost btn-xs" onClick={() => setShowCustomSize(false)}>
              ×
            </button>
          </div>
        )}

        <div className="divider-v" />

        <button
          className="btn btn-ghost btn-icon"
          onClick={undo}
          disabled={pastLen === 0}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
        >
          <Undo2 size={16} />
        </button>
        <button
          className="btn btn-ghost btn-icon"
          onClick={redo}
          disabled={futureLen === 0}
          title="Redo (Ctrl+Y)"
          aria-label="Redo"
        >
          <Redo2 size={16} />
        </button>
        <button
          className={`btn btn-ghost btn-icon ${snapEnabled ? 'is-active' : ''}`}
          onClick={() => setSnapEnabled(!snapEnabled)}
          title="Toggle snapping"
          aria-label="Toggle snapping"
        >
          <Magnet size={16} />
        </button>
      </div>

      <div className="topbar-right">
        <button
          className={`btn btn-sm ${project.thumbnail.enabled ? 'btn-accent-soft' : 'btn-ghost'}`}
          onClick={() => updateThumbnail({ enabled: !project.thumbnail.enabled })}
          title="Toggle YouTube thumbnail mode"
        >
          <ImageIcon size={15} />
          <span className="hide-sm">Thumbnail</span>
        </button>

        <button
          className="btn btn-ghost btn-sm"
          onClick={() => setActiveModal('presets')}
        >
          <Sparkles size={15} />
          <span className="hide-sm">Presets</span>
        </button>

        <button
          className="btn btn-primary btn-sm"
          onClick={() => setActiveModal('export')}
        >
          <Download size={15} />
          <span>Export</span>
        </button>
      </div>
    </header>
  );
}

export function MobileTabBar() {
  const mobileTab = useProjectStore((s) => s.mobileTab);
  const setMobileTab = useProjectStore((s) => s.setMobileTab);
  return (
    <nav className="mobile-tabbar" aria-label="Workspace panels">
      <button
        className={mobileTab === 'layers' ? 'is-active' : ''}
        onClick={() => setMobileTab('layers')}
      >
        <Layers size={16} />
        Layers
      </button>
      <button
        className={mobileTab === 'canvas' ? 'is-active' : ''}
        onClick={() => setMobileTab('canvas')}
      >
        <AudioWaveform size={16} />
        Preview
      </button>
      <button
        className={mobileTab === 'controls' ? 'is-active' : ''}
        onClick={() => setMobileTab('controls')}
      >
        <Sparkles size={16} />
        Controls
      </button>
    </nav>
  );
}
