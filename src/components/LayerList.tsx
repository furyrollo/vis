import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  AudioWaveform,
  Copy,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Lock,
  Plus,
  Trash2,
  Type,
  Unlock,
} from 'lucide-react';
import { STYLES } from '../styles';
import { useProjectStore } from '../store/useProjectStore';
import { fileToDataUrl } from '../core/assets';

export function LayerList() {
  const project = useProjectStore((s) => s.project);
  const selectedLayerId = useProjectStore((s) => s.selectedLayerId);
  const selectLayer = useProjectStore((s) => s.selectLayer);
  const addVisualizerLayer = useProjectStore((s) => s.addVisualizerLayer);
  const addTextLayer = useProjectStore((s) => s.addTextLayer);
  const addImageLayer = useProjectStore((s) => s.addImageLayer);
  const removeLayer = useProjectStore((s) => s.removeLayer);
  const duplicateLayer = useProjectStore((s) => s.duplicateLayer);
  const moveLayer = useProjectStore((s) => s.moveLayer);
  const updateLayer = useProjectStore((s) => s.updateLayer);
  const showToast = useProjectStore((s) => s.showToast);

  const [showAddMenu, setShowAddMenu] = useState(false);

  const handleUploadLogo = async (file: File) => {
    try {
      const dataUrl = await fileToDataUrl(file);
      addImageLayer(dataUrl, file.name.replace(/\.[^.]+$/, ''));
      setShowAddMenu(false);
    } catch {
      showToast('Could not read image file');
    }
  };

  // Display top-most layer first in the list
  const reversedLayers = [...project.layers].reverse();

  return (
    <aside className="panel panel-left">
      <div className="panel-header">
        <span className="panel-title">Layers</span>
        <div className="relative">
          <button
            className="btn btn-primary btn-xs"
            onClick={() => setShowAddMenu((v) => !v)}
          >
            <Plus size={14} /> Add
          </button>

          {showAddMenu && (
            <div className="add-menu" onMouseLeave={() => setShowAddMenu(false)}>
              <div className="add-menu-group">Visualizers</div>
              {STYLES.map((st) => (
                <button
                  key={st.id}
                  className="add-menu-item"
                  onClick={() => {
                    addVisualizerLayer(st.id);
                    setShowAddMenu(false);
                  }}
                >
                  <AudioWaveform size={13} />
                  <span>{st.name}</span>
                </button>
              ))}
              <div className="add-menu-divider" />
              <div className="add-menu-group">Text & Media</div>
              <button
                className="add-menu-item"
                onClick={() => {
                  addTextLayer('title');
                  setShowAddMenu(false);
                }}
              >
                <Type size={13} /> Song Title
              </button>
              <button
                className="add-menu-item"
                onClick={() => {
                  addTextLayer('artist');
                  setShowAddMenu(false);
                }}
              >
                <Type size={13} /> Artist Name
              </button>
              <button
                className="add-menu-item"
                onClick={() => {
                  addTextLayer('custom');
                  setShowAddMenu(false);
                }}
              >
                <Type size={13} /> Custom Text
              </button>
              <label className="add-menu-item" style={{ cursor: 'pointer' }}>
                <ImageIcon size={13} /> Logo / Image…
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleUploadLogo(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          )}
        </div>
      </div>

      <div className="layer-list">
        {reversedLayers.length === 0 && (
          <div className="empty-state">
            No layers yet. Click <strong>+ Add</strong> to add a visualizer, text, or logo.
          </div>
        )}

        {reversedLayers.map((layer) => {
          const isSelected = layer.id === selectedLayerId;
          return (
            <div
              key={layer.id}
              className={`layer-item ${isSelected ? 'is-selected' : ''} ${!layer.visible ? 'is-hidden' : ''}`}
              onClick={() => selectLayer(layer.id)}
            >
              <div className="layer-item-icon">
                {layer.kind === 'visualizer' && <AudioWaveform size={14} />}
                {layer.kind === 'text' && <Type size={14} />}
                {layer.kind === 'image' && <ImageIcon size={14} />}
              </div>

              <div className="layer-item-meta">
                <div className="layer-item-name">{layer.name}</div>
                <div className="layer-item-sub">
                  {layer.kind === 'visualizer' ? layer.styleId.replace('-', ' ') : layer.kind}
                </div>
              </div>

              <div className="layer-item-actions" onClick={(e) => e.stopPropagation()}>
                <button
                  className="icon-btn"
                  title={layer.visible ? 'Hide' : 'Show'}
                  onClick={() =>
                    updateLayer(layer.id, (l) => ({ ...l, visible: !l.visible }), true)
                  }
                >
                  {layer.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                </button>
                <button
                  className="icon-btn"
                  title={layer.locked ? 'Unlock' : 'Lock'}
                  onClick={() =>
                    updateLayer(layer.id, (l) => ({ ...l, locked: !l.locked }), true)
                  }
                >
                  {layer.locked ? <Lock size={13} /> : <Unlock size={13} />}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {selectedLayerId && (
        <div className="layer-footer">
          <button
            className="btn btn-ghost btn-xs"
            onClick={() => moveLayer(selectedLayerId, 'up')}
            title="Bring forward"
          >
            <ArrowUp size={13} /> Forward
          </button>
          <button
            className="btn btn-ghost btn-xs"
            onClick={() => moveLayer(selectedLayerId, 'down')}
            title="Send backward"
          >
            <ArrowDown size={13} /> Back
          </button>
          <button
            className="btn btn-ghost btn-xs"
            onClick={() => duplicateLayer(selectedLayerId)}
            title="Duplicate"
          >
            <Copy size={13} />
          </button>
          <button
            className="btn btn-ghost btn-xs danger"
            onClick={() => removeLayer(selectedLayerId)}
            title="Delete layer"
          >
            <Trash2 size={13} />
          </button>
        </div>
      )}
    </aside>
  );
}
