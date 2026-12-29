import { Zip, ZipPassThrough } from 'fflate';
import type { Project } from '../types/project';
import { computeAudioFrameAt, generateSampleAudioFrame, type PcmAudioData } from '../core/fft';
import { render } from '../core/renderer';
import { ensureProjectAssets } from '../core/assets';
import { encodeWavFromChannels, extractAudioChannels } from '../core/wav';
import type { ExportFormat, WorkerOutMessage } from './exportWorker';

export interface ExportProgress {
  percent: number;
  stage: string;
  frame: number;
  totalFrames: number;
}

export interface VideoExportResult {
  blob: Blob;
  filename: string;
  alphaVerified?: {
    hasTransparentPixels: boolean;
    hasOpaquePixels: boolean;
    minAlpha: number;
    maxAlpha: number;
  };
}

export interface AlphaStats {
  hasTransparentPixels: boolean;
  hasOpaquePixels: boolean;
  minAlpha: number;
  maxAlpha: number;
}

export function verifyCanvasAlpha(canvas: HTMLCanvasElement): AlphaStats {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { hasTransparentPixels: false, hasOpaquePixels: false, minAlpha: 255, maxAlpha: 255 };
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  let minAlpha = 255;
  let maxAlpha = 0;
  let hasTransparentPixels = false;
  let hasOpaquePixels = false;
  const step = Math.max(4, Math.floor((width * height) / 10000)) * 4;
  for (let i = 3; i < data.length; i += step) {
    const a = data[i];
    if (a < minAlpha) minAlpha = a;
    if (a > maxAlpha) maxAlpha = a;
    if (a < 10) hasTransparentPixels = true;
    if (a > 240) hasOpaquePixels = true;
    if (hasTransparentPixels && hasOpaquePixels && minAlpha === 0 && maxAlpha === 255) break;
  }
  return { hasTransparentPixels, hasOpaquePixels, minAlpha, maxAlpha };
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function safeBaseName(name: string): string {
  return (name || 'visualizer')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'visualizer';
}

async function prepareWorkerImages(
  project: Project,
): Promise<Array<{ src: string; bitmap: ImageBitmap }>> {
  const assets = await ensureProjectAssets(project);
  const out: Array<{ src: string; bitmap: ImageBitmap }> = [];
  for (const [src, img] of assets.images.entries()) {
    try {
      const bitmap = await createImageBitmap(img as CanvasImageSource);
      out.push({ src, bitmap });
    } catch {
      // skip invalid image
    }
  }
  return out;
}

export interface RunVideoExportOptions {
  project: Project;
  format: Exclude<ExportFormat, 'png-sequence'>;
  fps: 30 | 60;
  bitrateMbps: number;
  audioBuffer: AudioBuffer | null;
  pcmData: PcmAudioData | null;
  durationOverride?: number;
  onProgress: (p: ExportProgress) => void;
  signal?: AbortSignal;
}

export async function runVideoExport(opts: RunVideoExportOptions): Promise<VideoExportResult> {
  const { project, format, fps, bitrateMbps, audioBuffer, pcmData, durationOverride, onProgress, signal } = opts;

  const trimStart = project.audioMeta?.trimStart ?? 0;
  const trimEnd = project.audioMeta?.trimEnd ?? audioBuffer?.duration ?? 10;
  const duration = Math.max(0.5, durationOverride ?? Math.max(0.5, trimEnd - trimStart));

  onProgress({ percent: 0, stage: 'Preparing assets & worker…', frame: 0, totalFrames: Math.ceil(duration * fps) });
  const images = await prepareWorkerImages(project);

  const worker = new Worker(new URL('./exportWorker.ts', import.meta.url), { type: 'module' });

  const pcmCopy = pcmData ? new Float32Array(pcmData.samples) : null;
  let audioChannels: Float32Array[] | null = null;
  let audioChannelSampleRate = 48000;
  if (audioBuffer) {
    const extracted = extractAudioChannels(audioBuffer);
    audioChannels = extracted.channels;
    audioChannelSampleRate = extracted.sampleRate;
  }

  return new Promise<VideoExportResult>((resolve, reject) => {
    const cleanup = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
      worker.terminate();
    };

    const onAbort = () => {
      worker.postMessage({ type: 'cancel' });
    };
    if (signal) signal.addEventListener('abort', onAbort);

    worker.onmessage = (e: MessageEvent<WorkerOutMessage>) => {
      const msg = e.data;
      if (msg.type === 'progress') {
        onProgress({
          percent: msg.percent,
          stage: msg.stage,
          frame: msg.frame,
          totalFrames: msg.totalFrames,
        });
      } else if (msg.type === 'done-video') {
        cleanup();
        const blob = new Blob([msg.buffer], { type: msg.mimeType });
        const suffix = format === 'webm-alpha' ? '-alpha' : format === 'green-mp4' ? '-greenscreen' : format === 'blue-mp4' ? '-bluescreen' : '';
        resolve({
          blob,
          filename: `${safeBaseName(project.name)}${suffix}.${msg.extension}`,
          alphaVerified: msg.alphaVerified,
        });
      } else if (msg.type === 'cancelled') {
        cleanup();
        reject(new DOMException('Export cancelled', 'AbortError'));
      } else if (msg.type === 'error') {
        cleanup();
        reject(new Error(msg.message));
      }
    };

    worker.onerror = (err) => {
      cleanup();
      reject(new Error(err.message || 'Export worker failed'));
    };

    const transfer: Transferable[] = images.map((i) => i.bitmap);
    if (pcmCopy) transfer.push(pcmCopy.buffer);
    if (audioChannels) {
      for (const ch of audioChannels) transfer.push(ch.buffer);
    }

    worker.postMessage(
      {
        type: 'start',
        format,
        project,
        fps,
        duration,
        trimStart,
        bitrateMbps,
        pcmMono: pcmCopy,
        pcmSampleRate: pcmData?.sampleRate ?? 44100,
        audioChannels,
        audioChannelSampleRate,
        images,
      },
      transfer,
    );
  });
}

export interface RunPngSequenceOptions {
  project: Project;
  fps: 30 | 60;
  mode: 'folder' | 'zip';
  audioBuffer: AudioBuffer | null;
  pcmData: PcmAudioData | null;
  durationOverride?: number;
  onProgress: (p: ExportProgress) => void;
  signal?: AbortSignal;
}

/**
 * Exports transparent PNG sequence + WAV.
 * - 'folder': streams every PNG frame + WAV directly to user-chosen directory via File System Access API (zero memory buildup).
 * - 'zip': streams PNG frames through fflate Zip writer directly into chunks without storing raw uncompressed frames in memory.
 */
export async function runPngSequenceExport(opts: RunPngSequenceOptions): Promise<void> {
  const { project, fps, mode, audioBuffer, pcmData, durationOverride, onProgress, signal } = opts;

  const trimStart = project.audioMeta?.trimStart ?? 0;
  const trimEnd = project.audioMeta?.trimEnd ?? audioBuffer?.duration ?? 10;
  const duration = Math.max(0.5, durationOverride ?? Math.max(0.5, trimEnd - trimStart));
  const baseName = safeBaseName(project.name);

  let dirHandle: FileSystemDirectoryHandle | null = null;
  if (mode === 'folder') {
    const picker = (window as unknown as { showDirectoryPicker?: (opts?: { mode?: string }) => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker;
    if (!picker) {
      throw new Error('Folder streaming is not supported in this browser. Choose ZIP export instead.');
    }
    dirHandle = await picker({ mode: 'readwrite' });
  }

  const images = await prepareWorkerImages(project);
  const worker = new Worker(new URL('./exportWorker.ts', import.meta.url), { type: 'module' });
  const pcmCopy = pcmData ? new Float32Array(pcmData.samples) : null;

  // Streaming ZIP setup
  const zipChunks: Uint8Array[] = [];
  let zipInstance: Zip | null = null;
  if (mode === 'zip') {
    zipInstance = new Zip((err, chunk) => {
      if (err) throw err;
      zipChunks.push(chunk);
    });
  }

  const writeFileToDir = async (name: string, data: Uint8Array) => {
    if (!dirHandle) return;
    const fh = await dirHandle.getFileHandle(name, { create: true });
    const writable = await fh.createWritable();
    await writable.write(new Blob([data.slice().buffer]));
    await writable.close();
  };

  // Write WAV audio file upfront if audio is loaded
  if (audioBuffer) {
    const extracted = extractAudioChannels(audioBuffer);
    const wavBytes = encodeWavFromChannels(
      extracted.channels,
      extracted.sampleRate,
      trimStart,
      trimStart + duration,
    );
    const wavName = `${baseName}.wav`;
    if (mode === 'folder') {
      await writeFileToDir(wavName, wavBytes);
    } else if (zipInstance) {
      const entry = new ZipPassThrough(wavName);
      zipInstance.add(entry);
      entry.push(wavBytes, true);
    }
  }

  await new Promise<void>((resolve, reject) => {
    let writeChain = Promise.resolve();

    const cleanup = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
      worker.terminate();
    };

    const onAbort = () => worker.postMessage({ type: 'cancel' });
    if (signal) signal.addEventListener('abort', onAbort);

    worker.onmessage = (e: MessageEvent<WorkerOutMessage>) => {
      const msg = e.data;
      if (msg.type === 'png-frame') {
        const padded = String(msg.index).padStart(5, '0');
        const fname = `frame_${padded}.png`;
        if (mode === 'folder') {
          writeChain = writeChain.then(() => writeFileToDir(fname, msg.data));
        } else if (zipInstance) {
          const entry = new ZipPassThrough(fname);
          zipInstance.add(entry);
          entry.push(msg.data, true);
        }
      } else if (msg.type === 'progress') {
        onProgress({
          percent: msg.percent,
          stage: msg.stage,
          frame: msg.frame,
          totalFrames: msg.totalFrames,
        });
      } else if (msg.type === 'done-sequence') {
        writeChain
          .then(() => {
            if (mode === 'zip' && zipInstance) {
              zipInstance.end();
              const blob = new Blob(
                zipChunks.map((c) => c.slice().buffer),
                { type: 'application/zip' },
              );
              triggerDownload(blob, `${baseName}-png-sequence.zip`);
            }
            cleanup();
            resolve();
          })
          .catch((err) => {
            cleanup();
            reject(err);
          });
      } else if (msg.type === 'cancelled') {
        cleanup();
        reject(new DOMException('Export cancelled', 'AbortError'));
      } else if (msg.type === 'error') {
        cleanup();
        reject(new Error(msg.message));
      }
    };

    worker.onerror = (err) => {
      cleanup();
      reject(new Error(err.message || 'PNG sequence worker failed'));
    };

    const transfer: Transferable[] = images.map((i) => i.bitmap);
    if (pcmCopy) transfer.push(pcmCopy.buffer);

    worker.postMessage(
      {
        type: 'start',
        format: 'png-sequence',
        project,
        fps,
        duration,
        trimStart,
        bitrateMbps: 6,
        pcmMono: pcmCopy,
        pcmSampleRate: pcmData?.sampleRate ?? 44100,
        audioChannels: null,
        audioChannelSampleRate: 48000,
        images,
      },
      transfer,
    );
  });
}

export async function exportTransparentPngStill(
  project: Project,
  pcmData: PcmAudioData | null,
  time: number,
): Promise<{ blob: Blob; filename: string; alphaStats: AlphaStats }> {
  const canvas = document.createElement('canvas');
  canvas.width = project.width;
  canvas.height = project.height;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  const assets = await ensureProjectAssets(project);
  const primaryViz = project.layers.find((l) => l.kind === 'visualizer');
  const smoothing = primaryViz && primaryViz.kind === 'visualizer' ? primaryViz.audio.smoothing : 0.65;
  const frame =
    !pcmData || (project.thumbnail.enabled && project.thumbnail.useSampleShape)
      ? generateSampleAudioFrame(time, project.thumbnail.sampleShape)
      : computeAudioFrameAt(pcmData, time, smoothing);

  render(ctx, project, frame, time, assets, { forceBackground: { type: 'transparent' } });
  const alphaStats = verifyCanvasAlpha(canvas);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png'),
  );
  return {
    blob,
    filename: `${safeBaseName(project.name)}-frame.png`,
    alphaStats,
  };
}

export async function renderThumbnailBlob(
  project: Project,
  pcmData: PcmAudioData | null,
  format: 'png' | 'jpg',
  quality: number,
): Promise<Blob> {
  const thumbProject: Project = {
    ...project,
    width: 1280,
    height: 720,
    layers: project.layers.map((l) => ({
      ...l,
      transform: {
        ...l.transform,
        x: (l.transform.x / project.width) * 1280,
        y: (l.transform.y / project.height) * 720,
        width: (l.transform.width / project.width) * 1280,
        height: (l.transform.height / project.height) * 720,
      },
      ...(l.kind === 'text' ? { fontSize: Math.round((l.fontSize / project.height) * 720) } : {}),
    })),
  };

  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d', { alpha: format === 'png' });
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  const assets = await ensureProjectAssets(thumbProject);
  const primaryViz = thumbProject.layers.find((l) => l.kind === 'visualizer');
  const smoothing = primaryViz && primaryViz.kind === 'visualizer' ? primaryViz.audio.smoothing : 0.65;
  const t = thumbProject.thumbnail.frozenTime;
  const frame =
    !pcmData || thumbProject.thumbnail.useSampleShape
      ? generateSampleAudioFrame(t, thumbProject.thumbnail.sampleShape)
      : computeAudioFrameAt(pcmData, t, smoothing);

  render(ctx, thumbProject, frame, t, assets);

  const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Thumbnail export failed'))),
      mime,
      format === 'jpg' ? Math.max(0.1, Math.min(1, quality)) : undefined,
    ),
  );
}
