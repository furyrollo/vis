import { canEncodeAudio, canEncodeVideo } from 'mediabunny';

export interface CodecSupportReport {
  webCodecsAvailable: boolean;
  mp4Video: boolean;
  mp4Audio: boolean;
  mp4Supported: boolean;
  mp4Reason?: string;

  webmVp9AlphaVideo: boolean;
  webmAudio: boolean;
  webmAlphaSupported: boolean;
  webmAlphaReason?: string;

  folderAccessSupported: boolean;
  browserNote: string;
}

let cachedReport: CodecSupportReport | null = null;
let cachedKey = '';

export async function detectCodecSupport(
  width = 1920,
  height = 1080,
  fps = 30,
): Promise<CodecSupportReport> {
  const key = `${width}x${height}@${fps}`;
  if (cachedReport && cachedKey === key) return cachedReport;

  const hasWebCodecs = typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';
  const folderAccessSupported =
    typeof window !== 'undefined' && 'showDirectoryPicker' in window;

  if (!hasWebCodecs) {
    const report: CodecSupportReport = {
      webCodecsAvailable: false,
      mp4Video: false,
      mp4Audio: false,
      mp4Supported: false,
      mp4Reason: 'WebCodecs API is not available in this browser. Use latest Chrome or Edge for video export, or export PNG sequence + WAV.',
      webmVp9AlphaVideo: false,
      webmAudio: false,
      webmAlphaSupported: false,
      webmAlphaReason: 'WebCodecs API is required for transparent WebM encoding. Use latest Chrome or Edge, or use PNG sequence + WAV.',
      folderAccessSupported,
      browserNote: 'Limited browser: PNG sequence + WAV and PNG/JPG stills still work fully.',
    };
    cachedReport = report;
    cachedKey = key;
    return report;
  }

  let mp4Video = false;
  let mp4Audio = false;
  let webmVp9AlphaVideo = false;
  let webmAudio = false;

  try {
    mp4Video = await canEncodeVideo('avc', { width, height, frameRate: fps, bitrate: 6_000_000 });
  } catch {
    mp4Video = false;
  }

  try {
    mp4Audio = await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000, bitrate: 192_000 });
  } catch {
    mp4Audio = false;
  }

  try {
    webmVp9AlphaVideo = await canEncodeVideo('vp9', {
      width,
      height,
      frameRate: fps,
      bitrate: 6_000_000,
      alpha: 'keep',
    });
  } catch {
    webmVp9AlphaVideo = false;
  }

  try {
    webmAudio = await canEncodeAudio('opus', { numberOfChannels: 2, sampleRate: 48000, bitrate: 160_000 });
  } catch {
    webmAudio = false;
  }

  const mp4Supported = mp4Video;
  const mp4Reason = !mp4Video
    ? 'This browser cannot encode H.264 (AVC) at this resolution. Try latest Chrome/Edge or lower the resolution.'
    : !mp4Audio
      ? 'H.264 video is supported, but AAC audio encoding is unavailable in this browser. MP4 will export video-only.'
      : undefined;

  const webmAlphaSupported = webmVp9AlphaVideo;
  const webmAlphaReason = !webmVp9AlphaVideo
    ? 'VP9 alpha ("keep") encoding is not supported by this browser. Use PNG sequence + WAV or Green/Blue screen MP4 as a fallback.'
    : undefined;

  const browserNote =
    mp4Supported && webmAlphaSupported
      ? 'Full codec support detected (H.264 MP4 + VP9 Alpha WebM).'
      : 'Partial codec support detected. Unavailable options are clearly labeled with fallbacks.';

  const report: CodecSupportReport = {
    webCodecsAvailable: true,
    mp4Video,
    mp4Audio,
    mp4Supported,
    mp4Reason,
    webmVp9AlphaVideo,
    webmAudio,
    webmAlphaSupported,
    webmAlphaReason,
    folderAccessSupported,
    browserNote,
  };
  cachedReport = report;
  cachedKey = key;
  return report;
}
