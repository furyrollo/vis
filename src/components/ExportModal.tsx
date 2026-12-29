import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FolderOpen,
  Image as ImageIcon,
  X,
  XCircle,
} from 'lucide-react';
import { detectCodecSupport, type CodecSupportReport } from '../core/codec';
import {
  exportTransparentPngStill,
  runPngSequenceExport,
  runVideoExport,
  triggerDownload,
  type ExportProgress,
} from '../export/exportManager';
import { useProjectStore } from '../store/useProjectStore';
import type { ExportFormat } from '../export/exportWorker';

type UiExportOption = ExportFormat | 'png-still';

export function ExportModal() {
  const project = useProjectStore((s) => s.project);
  const audioBuffer = useProjectStore((s) => s.audioBuffer);
  const pcmData = useProjectStore((s) => s.pcmData);
  const currentTime = useProjectStore((s) => s.currentTime);
  const setActiveModal = useProjectStore((s) => s.setActiveModal);
  const showToast = useProjectStore((s) => s.showToast);

  const [format, setFormat] = useState<UiExportOption>('mp4');
  const [fps, setFps] = useState<30 | 60>(project.fps);
  const [bitrateMbps, setBitrateMbps] = useState(8);
  const [seqMode, setSeqMode] = useState<'zip' | 'folder'>('zip');
  const [sampleDuration, setSampleDuration] = useState(10);

  const [codecs, setCodecs] = useState<CodecSupportReport | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [resultNote, setResultNote] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    void detectCodecSupport(project.width, project.height, fps).then((r) => {
      if (active) setCodecs(r);
    });
    return () => {
      active = false;
    };
  }, [project.width, project.height, fps]);

  const trimStart = project.audioMeta?.trimStart ?? 0;
  const trimEnd = project.audioMeta?.trimEnd ?? audioBuffer?.duration ?? sampleDuration;
  const duration = audioBuffer ? Math.max(0.5, trimEnd - trimStart) : sampleDuration;

  const isDisabled =
    running ||
    (format === 'mp4' && codecs !== null && !codecs.mp4Supported) ||
    (format === 'green-mp4' && codecs !== null && !codecs.mp4Supported) ||
    (format === 'blue-mp4' && codecs !== null && !codecs.mp4Supported) ||
    (format === 'webm-alpha' && codecs !== null && !codecs.webmAlphaSupported);

  const handleStart = async () => {
    setErrorMsg(null);
    setResultNote(null);
    setRunning(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      if (format === 'png-still') {
        const res = await exportTransparentPngStill(project, pcmData, currentTime);
        triggerDownload(res.blob, res.filename);
        setResultNote(
          `Saved ${res.filename}. Alpha check: min=${res.alphaStats.minAlpha}, max=${res.alphaStats.maxAlpha} (${res.alphaStats.hasTransparentPixels ? 'real transparency verified' : 'opaque frame'}).`,
        );
        showToast('Exported transparent PNG still');
        return;
      }

      if (format === 'png-sequence') {
        setProgress({ percent: 0, stage: 'Starting PNG sequence…', frame: 0, totalFrames: Math.ceil(duration * fps) });
        await runPngSequenceExport({
          project,
          fps,
          mode: seqMode,
          audioBuffer,
          pcmData,
          durationOverride: audioBuffer ? undefined : sampleDuration,
          onProgress: setProgress,
          signal: controller.signal,
        });
        setResultNote(
          seqMode === 'folder'
            ? 'PNG sequence + WAV streamed directly to your selected folder.'
            : 'PNG sequence + WAV downloaded as ZIP.',
        );
        showToast('PNG sequence export complete');
        return;
      }

      setProgress({ percent: 0, stage: 'Initializing encoder worker…', frame: 0, totalFrames: Math.ceil(duration * fps) });
      const res = await runVideoExport({
        project,
        format,
        fps,
        bitrateMbps,
        audioBuffer,
        pcmData,
        durationOverride: audioBuffer ? undefined : sampleDuration,
        onProgress: setProgress,
        signal: controller.signal,
      });
      triggerDownload(res.blob, res.filename);
      let note = `Saved ${res.filename} (${(res.blob.size / (1024 * 1024)).toFixed(2)} MB).`;
      if (res.alphaVerified) {
        note += ` Alpha channel check: min=${res.alphaVerified.minAlpha}, max=${res.alphaVerified.maxAlpha} (${res.alphaVerified.hasTransparentPixels ? 'real transparency verified' : 'no transparent pixels detected'}).`;
      }
      setResultNote(note);
      showToast('Video export complete!');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setErrorMsg('Export cancelled.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Export failed.');
      }
    } finally {
      setRunning(false);
      abortRef.current = null;
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const optionCards: Array<{
    id: UiExportOption;
    title: string;
    subtitle: string;
    supported: boolean;
    reason?: string;
    badge?: string;
  }> = [
    {
      id: 'mp4',
      title: 'MP4 (H.264 + AAC)',
      subtitle: 'Best for YouTube, TikTok, Instagram, standard players',
      supported: codecs ? codecs.mp4Supported : true,
      reason: codecs?.mp4Reason,
    },
    {
      id: 'webm-alpha',
      title: 'Transparent WebM (VP9 Alpha)',
      subtitle: 'Real alpha channel using Mediabunny alpha: "keep"',
      supported: codecs ? codecs.webmAlphaSupported : true,
      reason: codecs?.webmAlphaReason,
      badge: 'ALPHA',
    },
    {
      id: 'png-sequence',
      title: 'Transparent PNG Sequence + WAV',
      subtitle: 'Best for Premiere, After Effects, DaVinci, editors without WebM alpha',
      supported: true,
      badge: 'ALPHA',
    },
    {
      id: 'green-mp4',
      title: 'Green Screen MP4',
      subtitle: 'Fallback chroma-key (#00FF00) H.264 MP4',
      supported: codecs ? codecs.mp4Supported : true,
      reason: codecs?.mp4Reason,
    },
    {
      id: 'blue-mp4',
      title: 'Blue Screen MP4',
      subtitle: 'Fallback chroma-key (#0000FF) H.264 MP4',
      supported: codecs ? codecs.mp4Supported : true,
      reason: codecs?.mp4Reason,
    },
    {
      id: 'png-still',
      title: 'Transparent PNG Still',
      subtitle: 'Single high-res transparent frame at current time',
      supported: true,
      badge: 'ALPHA',
    },
  ];

  return (
    <div className="modal-backdrop" onClick={() => !running && setActiveModal('none')}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>Export</h2>
            <p className="muted tiny">
              Rendered in a Web Worker using exact-timestamp FFT · 100% local in your browser
            </p>
          </div>
          <button
            className="icon-btn"
            disabled={running}
            onClick={() => setActiveModal('none')}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {codecs && (
            <div className={`codec-banner ${codecs.mp4Supported && codecs.webmAlphaSupported ? 'is-ok' : 'is-warn'}`}>
              {codecs.mp4Supported && codecs.webmAlphaSupported ? (
                <CheckCircle2 size={15} />
              ) : (
                <AlertTriangle size={15} />
              )}
              <span>{codecs.browserNote}</span>
            </div>
          )}

          <div className="export-grid">
            {optionCards.map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={running}
                className={`export-card ${format === opt.id ? 'is-selected' : ''} ${!opt.supported ? 'is-unsupported' : ''}`}
                onClick={() => setFormat(opt.id)}
              >
                <div className="export-card-top">
                  <strong>{opt.title}</strong>
                  {opt.badge && <span className="pill-badge">{opt.badge}</span>}
                  {!opt.supported && <XCircle size={14} className="danger-text" />}
                </div>
                <p className="tiny muted">{opt.subtitle}</p>
                {!opt.supported && opt.reason && (
                  <p className="tiny warn-text">{opt.reason}</p>
                )}
              </button>
            ))}
          </div>

          {format !== 'png-still' && (
            <div className="export-options">
              <div className="field-grid-2">
                <label className="field-stack">
                  <span className="field-label">Frame Rate</span>
                  <select
                    className="select-input"
                    value={fps}
                    disabled={running}
                    onChange={(e) => setFps(Number(e.target.value) as 30 | 60)}
                  >
                    <option value={30}>30 fps (Faster)</option>
                    <option value={60}>60 fps (Smoother)</option>
                  </select>
                </label>

                {format !== 'png-sequence' ? (
                  <label className="field-stack">
                    <span className="field-label">Video Bitrate ({bitrateMbps} Mbps)</span>
                    <input
                      type="range"
                      min={2}
                      max={20}
                      step={1}
                      disabled={running}
                      value={bitrateMbps}
                      onChange={(e) => setBitrateMbps(Number(e.target.value))}
                    />
                  </label>
                ) : (
                  <label className="field-stack">
                    <span className="field-label">Output Destination</span>
                    <select
                      className="select-input"
                      value={seqMode}
                      disabled={running}
                      onChange={(e) => setSeqMode(e.target.value as 'zip' | 'folder')}
                    >
                      <option value="zip">Stream to ZIP Download</option>
                      <option value="folder" disabled={!codecs?.folderAccessSupported}>
                        Stream to Folder {codecs?.folderAccessSupported ? '(Zero-RAM)' : '(Chrome/Edge only)'}
                      </option>
                    </select>
                  </label>
                )}
              </div>

              {!audioBuffer && (
                <div className="field-stack">
                  <div className="field-header">
                    <span className="field-label">No audio loaded — Sample clip length</span>
                    <span className="field-value mono">{sampleDuration}s</span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={30}
                    step={1}
                    disabled={running}
                    value={sampleDuration}
                    onChange={(e) => setSampleDuration(Number(e.target.value))}
                  />
                </div>
              )}

              <div className="export-summary mono tiny">
                <span>{project.width} × {project.height}</span>
                <span>·</span>
                <span>{fps} fps</span>
                <span>·</span>
                <span>{duration.toFixed(1)}s ({Math.ceil(duration * fps)} frames)</span>
                <span>·</span>
                <span>{audioBuffer ? `Audio: ${project.audioMeta?.name}` : 'Silent sample shape'}</span>
              </div>
            </div>
          )}

          {running && progress && (
            <div className="progress-box">
              <div className="progress-meta">
                <span>{progress.stage}</span>
                <span className="mono">{progress.percent}%</span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${progress.percent}%` }} />
              </div>
            </div>
          )}

          {resultNote && (
            <div className="result-box is-ok">
              <CheckCircle2 size={15} />
              <span>{resultNote}</span>
            </div>
          )}

          {errorMsg && (
            <div className="result-box is-err">
              <AlertTriangle size={15} />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        <div className="modal-footer">
          {running ? (
            <button className="btn btn-secondary btn-sm danger" onClick={handleCancel}>
              Cancel Export
            </button>
          ) : (
            <button className="btn btn-ghost btn-sm" onClick={() => setActiveModal('none')}>
              Close
            </button>
          )}
          <button
            className="btn btn-primary btn-sm"
            disabled={isDisabled}
            onClick={() => void handleStart()}
          >
            {format === 'png-sequence' && seqMode === 'folder' ? (
              <FolderOpen size={15} />
            ) : format === 'png-still' ? (
              <ImageIcon size={15} />
            ) : (
              <Download size={15} />
            )}
            <span>{running ? 'Exporting…' : 'Start Export'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
