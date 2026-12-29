import { useState } from 'react';
import { Download, Save, Trash2, Upload, X } from 'lucide-react';
import { BUILT_IN_PRESETS } from '../core/presets';
import { triggerDownload } from '../export/exportManager';
import { useProjectStore } from '../store/useProjectStore';
import type { Project } from '../types/project';

export function PresetModal() {
  const project = useProjectStore((s) => s.project);
  const savedPresets = useProjectStore((s) => s.savedPresets);
  const setProject = useProjectStore((s) => s.setProject);
  const saveUserPreset = useProjectStore((s) => s.saveUserPreset);
  const deleteUserPreset = useProjectStore((s) => s.deleteUserPreset);
  const setActiveModal = useProjectStore((s) => s.setActiveModal);
  const showToast = useProjectStore((s) => s.showToast);

  const [newName, setNewName] = useState(project.name);

  const handleExportJson = () => {
    const json = JSON.stringify(project, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const safe = (project.name || 'visualizer').toLowerCase().replace(/[^a-z0-9-_]+/g, '-');
    triggerDownload(blob, `${safe}.json`);
    showToast('Exported project JSON');
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Project;
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.layers)) {
        throw new Error('Invalid project JSON format');
      }
      setProject(parsed, true);
      showToast(`Imported "${parsed.name}"`);
      setActiveModal('none');
    } catch {
      showToast('Invalid JSON preset file');
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => setActiveModal('none')}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>Presets & Project JSON</h2>
            <p className="muted tiny">14 built-in styles plus local save, import, and export</p>
          </div>
          <button className="icon-btn" onClick={() => setActiveModal('none')} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="preset-toolbar">
            <div className="save-preset-form">
              <input
                className="text-input compact"
                placeholder="Preset name…"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
              <button
                className="btn btn-primary btn-xs"
                onClick={() => {
                  saveUserPreset(newName);
                  setNewName('');
                }}
              >
                <Save size={13} /> Save Current
              </button>
            </div>
            <div className="preset-io">
              <button className="btn btn-secondary btn-xs" onClick={handleExportJson}>
                <Download size={13} /> Export JSON
              </button>
              <label className="btn btn-secondary btn-xs" style={{ cursor: 'pointer' }}>
                <Upload size={13} /> Import JSON
                <input
                  type="file"
                  accept=".json,application/json"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleImportJson(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          {savedPresets.length > 0 && (
            <>
              <h3 className="preset-section-title">Saved Presets</h3>
              <div className="preset-grid">
                {savedPresets.map((sp) => (
                  <div key={sp.id} className="preset-card">
                    <div className="preset-card-top">
                      <strong>{sp.name}</strong>
                      <button
                        className="icon-btn danger"
                        onClick={() => deleteUserPreset(sp.id)}
                        title="Delete saved preset"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    <p className="tiny muted">
                      {sp.project.width}×{sp.project.height} · {sp.project.layers.length} layers
                    </p>
                    <button
                      className="btn btn-secondary btn-xs full-width"
                      onClick={() => {
                        setProject(sp.project, true);
                        setActiveModal('none');
                        showToast(`Loaded "${sp.name}"`);
                      }}
                    >
                      Load Preset
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          <h3 className="preset-section-title">Built-in Presets ({BUILT_IN_PRESETS.length})</h3>
          <div className="preset-grid">
            {BUILT_IN_PRESETS.map((preset) => (
              <button
                key={preset.id}
                className="preset-card preset-card-btn"
                onClick={() => {
                  const built = preset.build();
                  // Keep current loaded audio metadata if user already uploaded audio
                  built.audioMeta = project.audioMeta;
                  setProject(built, true);
                  setActiveModal('none');
                  showToast(`Applied "${preset.name}"`);
                }}
              >
                <div className="preset-swatch" style={{ background: preset.accent }} />
                <div className="preset-card-meta">
                  <span className="preset-cat">{preset.category}</span>
                  <strong>{preset.name}</strong>
                  <p className="tiny muted">{preset.description}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
