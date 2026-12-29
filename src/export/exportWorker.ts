/// <reference lib="webworker" />
import {
  AudioSample,
  AudioSampleSource,
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  WebMOutputFormat,
  canEncodeAudio,
} from 'mediabunny';
import type { AudioFrame, Project, RenderAssets } from '../types/project';
import { computeAudioFrameAt, generateSampleAudioFrame, type PcmAudioData } from '../core/fft';
import { render, type RenderOptions } from '../core/renderer';

export type ExportFormat =
  | 'mp4'
  | 'webm-alpha'
  | 'green-mp4'
  | 'blue-mp4'
  | 'png-sequence';

export interface WorkerStartMessage {
  type: 'start';
  format: ExportFormat;
  project: Project;
  fps: 30 | 60;
  duration: number;
  trimStart: number;
  bitrateMbps: number;
  pcmMono: Float32Array | null;
  pcmSampleRate: number;
  audioChannels: Float32Array[] | null;
  audioChannelSampleRate: number;
  /** Serialized image data URLs -> ImageBitmap transferred into worker */
  images: Array<{ src: string; bitmap: ImageBitmap }>;
}

export interface WorkerCancelMessage {
  type: 'cancel';
}

export type WorkerInMessage = WorkerStartMessage | WorkerCancelMessage;

export interface WorkerProgressMessage {
  type: 'progress';
  frame: number;
  totalFrames: number;
  percent: number;
  stage: string;
}

export interface WorkerDoneVideoMessage {
  type: 'done-video';
  buffer: ArrayBuffer;
  mimeType: string;
  extension: string;
  alphaVerified?: {
    hasTransparentPixels: boolean;
    hasOpaquePixels: boolean;
    minAlpha: number;
    maxAlpha: number;
  };
}

export interface WorkerPngFrameMessage {
  type: 'png-frame';
  index: number;
  totalFrames: number;
  data: Uint8Array;
}

export interface WorkerDoneSequenceMessage {
  type: 'done-sequence';
  totalFrames: number;
}

export interface WorkerErrorMessage {
  type: 'error';
  message: string;
}

export interface WorkerCancelledMessage {
  type: 'cancelled';
}

export type WorkerOutMessage =
  | WorkerProgressMessage
  | WorkerDoneVideoMessage
  | WorkerPngFrameMessage
  | WorkerDoneSequenceMessage
  | WorkerErrorMessage
  | WorkerCancelledMessage;

let cancelled = false;

self.onmessage = (event: MessageEvent<WorkerInMessage>) => {
  const msg = event.data;
  if (msg.type === 'cancel') {
    cancelled = true;
    return;
  }
  if (msg.type === 'start') {
    cancelled = false;
    void runExport(msg);
  }
};

function post(msg: WorkerOutMessage, transfer?: Transferable[]) {
  if (transfer && transfer.length > 0) {
    (self as DedicatedWorkerGlobalScope).postMessage(msg, transfer);
  } else {
    (self as DedicatedWorkerGlobalScope).postMessage(msg);
  }
}

function inspectAlpha(ctx: OffscreenCanvasRenderingContext2D, w: number, h: number) {
  // Sample a grid across the frame to verify real alpha values
  const img = ctx.getImageData(0, 0, w, h).data;
  let minAlpha = 255;
  let maxAlpha = 0;
  let hasTransparent = false;
  let hasOpaque = false;
  const step = Math.max(4, Math.floor((w * h) / 8000)) * 4;
  for (let i = 3; i < img.length; i += step) {
    const a = img[i];
    if (a < minAlpha) minAlpha = a;
    if (a > maxAlpha) maxAlpha = a;
    if (a < 10) hasTransparent = true;
    if (a > 240) hasOpaque = true;
    if (hasTransparent && hasOpaque && minAlpha === 0 && maxAlpha === 255) break;
  }
  return {
    hasTransparentPixels: hasTransparent,
    hasOpaquePixels: hasOpaque,
    minAlpha,
    maxAlpha,
  };
}

function buildPastFrames(
  pcm: PcmAudioData | null,
  time: number,
  fps: number,
  smoothing: number,
  useSampleShape: boolean,
  sampleShape: 'peak' | 'wave' | 'drop' | 'balanced',
): AudioFrame[] {
  const dt = 1 / fps;
  const out: AudioFrame[] = [];
  for (let k = 1; k <= 4; k++) {
    const pt = Math.max(0, time - k * dt);
    if (!pcm || useSampleShape) {
      out.push(generateSampleAudioFrame(pt, sampleShape));
    } else {
      out.push(computeAudioFrameAt(pcm, pt, smoothing));
    }
  }
  return out;
}

function packPlanarFloat32(
  channels: Float32Array[],
  startFrame: number,
  frameCount: number,
): Float32Array {
  const numChannels = channels.length;
  const out = new Float32Array(numChannels * frameCount);
  for (let ch = 0; ch < numChannels; ch++) {
    const src = channels[ch];
    const destOffset = ch * frameCount;
    const avail = Math.max(0, Math.min(frameCount, src.length - startFrame));
    if (avail > 0) {
      out.set(src.subarray(startFrame, startFrame + avail), destOffset);
    }
  }
  return out;
}

async function runExport(msg: WorkerStartMessage): Promise<void> {
  const {
    format,
    project,
    fps,
    duration,
    trimStart,
    bitrateMbps,
    pcmMono,
    pcmSampleRate,
    audioChannels,
    audioChannelSampleRate,
    images,
  } = msg;

  try {
    const width = project.width;
    const height = project.height;
    const totalFrames = Math.max(1, Math.ceil(duration * fps));
    const frameDuration = 1 / fps;

    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) throw new Error('Could not initialize OffscreenCanvas 2D context in worker.');

    const assetMap = new Map<string, ImageBitmap>();
    for (const item of images) assetMap.set(item.src, item.bitmap);
    const assets: RenderAssets = { images: assetMap };

    const pcm: PcmAudioData | null = pcmMono
      ? { samples: pcmMono, sampleRate: pcmSampleRate, duration: pcmMono.length / pcmSampleRate }
      : null;

    const primaryViz = project.layers.find((l) => l.kind === 'visualizer');
    const smoothing = primaryViz && primaryViz.kind === 'visualizer' ? primaryViz.audio.smoothing : 0.65;
    const needsTrails = project.layers.some(
      (l) => l.kind === 'visualizer' && l.visible && l.appearance.trails > 0.02,
    );

    const forceBackground: RenderOptions['forceBackground'] =
      format === 'webm-alpha' || format === 'png-sequence'
        ? { type: 'transparent' }
        : format === 'green-mp4'
          ? { type: 'color', color: '#00ff00' }
          : format === 'blue-mp4'
            ? { type: 'color', color: '#0000ff' }
            : undefined;

    // Transparent PNG sequence streaming
    if (format === 'png-sequence') {
      for (let i = 0; i < totalFrames; i++) {
        if (cancelled) {
          post({ type: 'cancelled' });
          return;
        }
        const t = trimStart + i * frameDuration;
        const frame =
          !pcm || (project.thumbnail.enabled && project.thumbnail.useSampleShape)
            ? generateSampleAudioFrame(t, project.thumbnail.sampleShape)
            : computeAudioFrameAt(pcm, t, smoothing);
        const pastFrames = needsTrails
          ? buildPastFrames(
              pcm,
              t,
              fps,
              smoothing,
              project.thumbnail.enabled && project.thumbnail.useSampleShape,
              project.thumbnail.sampleShape,
            )
          : [];

        render(ctx, project, frame, t, assets, { forceBackground, pastFrames });
        const blob = await canvas.convertToBlob({ type: 'image/png' });
        const arr = new Uint8Array(await blob.arrayBuffer());
        post(
          { type: 'png-frame', index: i, totalFrames, data: arr },
          [arr.buffer],
        );
        post({
          type: 'progress',
          frame: i + 1,
          totalFrames,
          percent: Math.round(((i + 1) / totalFrames) * 100),
          stage: `Rendering PNG frame ${i + 1} / ${totalFrames}`,
        });
      }
      post({ type: 'done-sequence', totalFrames });
      return;
    }

    // Video encoding with Mediabunny
    const isWebm = format === 'webm-alpha';
    const target = new BufferTarget();
    const output = new Output({
      format: isWebm ? new WebMOutputFormat() : new Mp4OutputFormat({ fastStart: 'in-memory' }),
      target,
    });

    const videoSource = new CanvasSource(canvas, {
      codec: isWebm ? 'vp9' : 'avc',
      bitrate: Math.max(1_000_000, Math.round(bitrateMbps * 1_000_000)),
      alpha: isWebm ? 'keep' : 'discard',
      latencyMode: 'quality',
    });
    output.addVideoTrack(videoSource, { frameRate: fps });

    let audioSource: AudioSampleSource | null = null;
    if (audioChannels && audioChannels.length > 0) {
      const preferredCodec = isWebm ? 'opus' : 'aac';
      const supported = await canEncodeAudio(preferredCodec, {
        numberOfChannels: audioChannels.length,
        sampleRate: audioChannelSampleRate,
        bitrate: isWebm ? 160_000 : 192_000,
      }).catch(() => false);

      if (supported) {
        audioSource = new AudioSampleSource({
          codec: preferredCodec,
          bitrate: isWebm ? 160_000 : 192_000,
        });
        output.addAudioTrack(audioSource);
      }
    }

    await output.start();

    // Render and encode video frames at exact timestamps
    let alphaVerified: WorkerDoneVideoMessage['alphaVerified'];
    for (let i = 0; i < totalFrames; i++) {
      if (cancelled) {
        await output.cancel().catch(() => {});
        post({ type: 'cancelled' });
        return;
      }
      const relTime = i * frameDuration;
      const t = trimStart + relTime;
      const frame =
        !pcm || (project.thumbnail.enabled && project.thumbnail.useSampleShape)
          ? generateSampleAudioFrame(t, project.thumbnail.sampleShape)
          : computeAudioFrameAt(pcm, t, smoothing);
      const pastFrames = needsTrails
        ? buildPastFrames(
            pcm,
            t,
            fps,
            smoothing,
            project.thumbnail.enabled && project.thumbnail.useSampleShape,
            project.thumbnail.sampleShape,
          )
        : [];

      render(ctx, project, frame, t, assets, { forceBackground, pastFrames });

      if (isWebm && i === Math.floor(totalFrames * 0.25)) {
        alphaVerified = inspectAlpha(ctx, width, height);
      }

      await videoSource.add(relTime, frameDuration);

      if (i % 2 === 0 || i === totalFrames - 1) {
        const weight = audioSource ? 0.85 : 0.98;
        post({
          type: 'progress',
          frame: i + 1,
          totalFrames,
          percent: Math.round(((i + 1) / totalFrames) * 100 * weight),
          stage: `Encoding video frame ${i + 1} / ${totalFrames}`,
        });
      }
    }
    videoSource.close();

    // Encode audio chunks aligned exactly to trimStart..trimStart+duration
    if (audioSource && audioChannels && audioChannels.length > 0) {
      const sr = audioChannelSampleRate;
      const numChannels = audioChannels.length;
      const startSample = Math.max(0, Math.floor(trimStart * sr));
      const totalSamples = Math.min(
        Math.ceil(duration * sr),
        Math.max(0, audioChannels[0].length - startSample),
      );
      const chunkFrames = 4096;
      for (let pos = 0; pos < totalSamples; pos += chunkFrames) {
        if (cancelled) {
          await output.cancel().catch(() => {});
          post({ type: 'cancelled' });
          return;
        }
        const count = Math.min(chunkFrames, totalSamples - pos);
        const packed = packPlanarFloat32(audioChannels, startSample + pos, count);
        const sample = new AudioSample({
          data: packed,
          format: 'f32-planar',
          numberOfChannels: numChannels,
          sampleRate: sr,
          timestamp: pos / sr,
        });
        await audioSource.add(sample);
        sample.close();

        if (pos % (chunkFrames * 16) === 0) {
          post({
            type: 'progress',
            frame: totalFrames,
            totalFrames,
            percent: 85 + Math.round((pos / Math.max(1, totalSamples)) * 13),
            stage: 'Encoding audio track…',
          });
        }
      }
      audioSource.close();
    }

    post({
      type: 'progress',
      frame: totalFrames,
      totalFrames,
      percent: 99,
      stage: 'Finalizing container…',
    });

    await output.finalize();
    const buffer = target.buffer;
    if (!buffer) throw new Error('Mediabunny produced an empty output buffer.');

    // Clean up ImageBitmaps
    for (const bmp of assetMap.values()) {
      bmp.close();
    }

    post(
      {
        type: 'done-video',
        buffer,
        mimeType: isWebm ? 'video/webm' : 'video/mp4',
        extension: isWebm ? 'webm' : 'mp4',
        alphaVerified,
      },
      [buffer],
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    post({ type: 'error', message });
  }
}
