import { useEffect, useState } from 'react';
import { Download, Film, Image as ImageIcon, Trash2 } from 'lucide-react';
import { fileToDataUrl } from '../core/assets';
import { renderThumbnailBlob, triggerDownload } from '../export/exportManager';
import { useProjectStore } from '../store/useProjectStore';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ThumbnailPanel() {
  const project = useProjectStore((s) => s.project);
  const pcmData = useProjectStore((s) => s.pcmData);
  const audioBuffer = useProjectStore((s) => s.audioBuffer);
  const updateThumbnail = useProjectStore((s) => s.updateThumbnail);
  const setActiveModal = useProjectStore((s) => s.setActiveModal);
  const showToast = useProjectStore((s) => s.showToast);

  const [estimatedSize, setEstimatedSize] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);

  const thumb = project.thumbnail;
  const maxTime = audioBuffer?.duration ?? 30;

  // Live file size estimation when thumbnail mode settings change
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      renderThumbnailBlob(project, pcmData, thumb.format, thumb.quality)
        .then((blob) => {
          if (active) setEstimatedSize(blob.size);
        })
        .catch(() => {
          if (active) setEstimatedSize(null);
        });
    }, 280);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [project, pcmData, thumb.format, thumb.quality, thumb.frozenTime, thumb.sampleShape, thumb.useSampleShape]);

  const handleUploadThumb = async (file: File) => {
    try {
      const dataUrl = await fileToDataUrl(file);
      updateThumbnail({ enabled: true, backgroundImageSrc: dataUrl });
      showToast('YouTube thumbnail loaded as background');
    } catch {
      showToast('Could not read thumbnail image');
    }
  };

  const handleDownload = async () => {
    setExporting(true);
    try {
      const blob = await renderThumbnailBlob(project, pcmData, thumb.format, thumb.quality);
      setEstimatedSize(blob.size);
      const safeName = (project.name || 'thumbnail')
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, '-');
      triggerDownload(blob, `${safeName}-1280x720.${thumb.format}`);
      showToast(`Exported 1280×720 ${thumb.format.toUpperCase()} (${formatBytes(blob.size)})`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Thumbnail export failed');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="ctrl-group">
      <div className="ctrl-section">
        <div className="ctrl-section-body">
          <label className="field-row field-toggle">
            <span className="field-label">Enable Thumbnail Mode</span>
            <input
              type="checkbox"
              checked={thumb.enabled}
              onChange={(e) => updateThumbnail({ enabled: e.target.checked })}
            />
          </label>
          <p className="field-hint">
            Upload a YouTube thumbnail, position your visualizer & text, freeze an audio moment (or use a sample shape), and export 1280×720 PNG/JPG or video.
          </p>

          <label className="btn btn-secondary btn-sm full-width" style={{ cursor: 'pointer' }}>
            <ImageIcon size={14} /> {thumb.backgroundImageSrc ? 'Replace Thumbnail' : 'Upload YouTube Thumbnail'}
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadThumb(f);
                e.target.value = '';
              }}
            />
          </label>

          {thumb.backgroundImageSrc && (
            <button
              className="btn btn-ghost btn-xs full-width danger"
              onClick={() => updateThumbnail({ backgroundImageSrc: '' })}
            >
              <Trash2 size={13} /> Clear Thumbnail Image
            </button>
          )}

          <div className="divider-h" />

          <label className="field-row field-toggle">
            <span className="field-label">Use Sample Shape</span>
            <input
              type="checkbox"
              checked={thumb.useSampleShape || !pcmData}
              disabled={!pcmData}
              onChange={(e) => updateThumbnail({ useSampleShape: e.target.checked })}
            />
          </label>

          {thumb.useSampleShape || !pcmData ? (
            <div className="field-row">
              <span className="field-label">Shape</span>
              <select
                className="select-input compact"
                value={thumb.sampleShape}
                onChange={(e) =>
                  updateThumbnail({
                    sampleShape: e.target.value as 'peak' | 'wave' | 'drop' | 'balanced',
                  })
                }
              >
                <option value="drop">Bass Drop</option>
                <option value="peak">Center Peak</option>
                <option value="wave">Rolling Wave</option>
                <option value="balanced">Balanced</option>
              </select>
            </div>
          ) : (
            <div className="field-stack">
              <div className="field-header">
                <span className="field-label">Freeze Moment</span>
                <span className="field-value mono">{thumb.frozenTime.toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={0}
                max={maxTime}
                step={0.1}
                value={Math.min(maxTime, thumb.frozenTime)}
                onChange={(e) => updateThumbnail({ frozenTime: Number(e.target.value) })}
              />
            </div>
          )}

          <div className="divider-h" />

          <div className="field-row">
            <span className="field-label">Format (1280×720)</span>
            <select
              className="select-input compact"
              value={thumb.format}
              onChange={(e) => updateThumbnail({ format: e.target.value as 'png' | 'jpg' })}
            >
              <option value="png">PNG (Lossless)</option>
              <option value="jpg">JPG (Compressed)</option>
            </select>
          </div>

          {thumb.format === 'jpg' && (
            <div className="field-stack">
              <div className="field-header">
                <span className="field-label">JPG Quality</span>
                <span className="field-value mono">{Math.round(thumb.quality * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.02}
                value={thumb.quality}
                onChange={(e) => updateThumbnail({ quality: Number(e.target.value) })}
              />
            </div>
          )}

          <div className="size-readout">
            <span>Estimated file size</span>
            <strong className="mono">{estimatedSize !== null ? formatBytes(estimatedSize) : '…'}</strong>
          </div>

          <button
            className="btn btn-primary btn-sm full-width"
            disabled={exporting}
            onClick={() => void handleDownload()}
          >
            <Download size={14} /> {exporting ? 'Rendering…' : `Export 1280×720 ${thumb.format.toUpperCase()}`}
          </button>

          <button
            className="btn btn-secondary btn-sm full-width"
            onClick={() => setActiveModal('export')}
          >
            <Film size={14} /> Export Layout as Video
          </button>
        </div>
      </div>
    </div>
  );
}
