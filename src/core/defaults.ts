import type {
  AppearanceSettings,
  AudioResponseSettings,
  ImageLayer,
  Project,
  TextLayer,
  VisualizerLayer,
  VisualizerStyleId,
} from '../types/project';
import { getStyle } from '../styles';

export interface SizePreset {
  id: string;
  label: string;
  width: number;
  height: number;
}

export const SIZE_PRESETS: SizePreset[] = [
  { id: '16:9-1080', label: 'YouTube 1920×1080', width: 1920, height: 1080 },
  { id: '9:16-1080', label: 'Vertical 1080×1920', width: 1080, height: 1920 },
  { id: '1:1-1080', label: 'Square 1080×1080', width: 1080, height: 1080 },
  { id: '16:9-720', label: 'HD 1280×720', width: 1280, height: 720 },
];

export function createId(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`;
}

export function createDefaultAppearance(): AppearanceSettings {
  return {
    colorMode: 'gradient',
    color: '#38bdf8',
    gradient: {
      type: 'linear',
      angle: 0,
      stops: [
        { offset: 0, color: '#38bdf8' },
        { offset: 0.5, color: '#818cf8' },
        { offset: 1, color: '#ec4899' },
      ],
    },
    frequencyPalette: 'neon',
    opacity: 1,
    glow: 16,
    glowColor: '#6366f1',
    shadowBlur: 0,
    shadowColor: 'rgba(0,0,0,0.6)',
    shadowOffsetX: 0,
    shadowOffsetY: 4,
    trails: 0,
    mirrorX: false,
    mirrorY: false,
    blendMode: 'source-over',
  };
}

export function createDefaultAudioResponse(): AudioResponseSettings {
  return {
    sensitivity: 1.25,
    smoothing: 0.65,
    minFreq: 40,
    maxFreq: 14000,
    bassPulse: 0.15,
  };
}

export function createVisualizerLayer(
  styleId: VisualizerStyleId,
  canvasWidth = 1920,
  canvasHeight = 1080,
  name?: string,
): VisualizerLayer {
  const style = getStyle(styleId);
  const scaleFactor = Math.min(canvasWidth / 1920, canvasHeight / 1080);
  const w = Math.round((style.defaultTransform?.width ?? 1100) * Math.max(0.45, scaleFactor));
  const h = Math.round((style.defaultTransform?.height ?? 360) * Math.max(0.45, scaleFactor));
  return {
    id: createId('viz'),
    kind: 'visualizer',
    name: name ?? style.name,
    visible: true,
    locked: false,
    styleId,
    seed: Math.floor(Math.random() * 100000) + 1,
    transform: {
      x: canvasWidth * 0.5,
      y: canvasHeight * 0.52,
      width: w,
      height: h,
      rotation: 0,
    },
    opacity: 1,
    blendMode: 'source-over',
    appearance: createDefaultAppearance(),
    audio: createDefaultAudioResponse(),
    params: { ...style.defaultParams },
  };
}

export function createTextLayer(
  role: 'title' | 'artist' | 'custom',
  canvasWidth = 1920,
  canvasHeight = 1080,
): TextLayer {
  const isTitle = role === 'title';
  const isArtist = role === 'artist';
  return {
    id: createId('txt'),
    kind: 'text',
    role,
    name: isTitle ? 'Song Title' : isArtist ? 'Artist Name' : 'Text',
    visible: true,
    locked: false,
    text: isTitle ? 'Midnight Pulse' : isArtist ? 'WAVEFORGE' : 'Custom Text',
    fontFamily: 'Inter',
    fontSize: isTitle ? 72 : isArtist ? 36 : 44,
    fontWeight: isTitle ? '800' : '600',
    fontStyle: 'normal',
    color: isTitle ? '#f8fafc' : '#94a3b8',
    align: 'center',
    letterSpacing: isTitle ? -1 : 4,
    outlineWidth: 0,
    outlineColor: '#000000',
    shadowBlur: 18,
    shadowColor: 'rgba(0,0,0,0.65)',
    shadowOffsetX: 0,
    shadowOffsetY: 4,
    bassPulse: isTitle ? 0.08 : 0,
    opacity: 1,
    blendMode: 'source-over',
    transform: {
      x: canvasWidth * 0.5,
      y: isTitle ? canvasHeight * 0.2 : isArtist ? canvasHeight * 0.28 : canvasHeight * 0.8,
      width: Math.round(canvasWidth * 0.6),
      height: isTitle ? 100 : 60,
      rotation: 0,
    },
  };
}

export function createImageLayer(
  canvasWidth = 1920,
  canvasHeight = 1080,
  src = '',
  name = 'Logo / Image',
): ImageLayer {
  const size = Math.round(Math.min(canvasWidth, canvasHeight) * 0.22);
  return {
    id: createId('img'),
    kind: 'image',
    name,
    visible: true,
    locked: false,
    src,
    fit: 'contain',
    borderRadius: 16,
    shadowBlur: 12,
    shadowColor: 'rgba(0,0,0,0.4)',
    bassPulse: 0.1,
    opacity: 1,
    blendMode: 'source-over',
    transform: {
      x: canvasWidth * 0.5,
      y: canvasHeight * 0.5,
      width: size,
      height: size,
      rotation: 0,
    },
  };
}

export function createDefaultProject(): Project {
  const width = 1920;
  const height = 1080;
  const bars = createVisualizerLayer('bars', width, height, 'Main Bars');
  bars.transform.y = height * 0.62;
  const title = createTextLayer('title', width, height);
  title.transform.y = height * 0.24;
  const artist = createTextLayer('artist', width, height);
  artist.transform.y = height * 0.32;

  return {
    version: 1,
    id: createId('proj'),
    name: 'Untitled Visualizer',
    width,
    height,
    fps: 30,
    background: {
      type: 'gradient',
      color: '#09090b',
      gradient: {
        type: 'radial',
        angle: 0,
        stops: [
          { offset: 0, color: '#1e1b4b' },
          { offset: 0.55, color: '#0f172a' },
          { offset: 1, color: '#020617' },
        ],
      },
      imageSrc: '',
      imageFit: 'cover',
      blur: 0,
      darken: 0.25,
      zoomOnBeat: 0.05,
    },
    layers: [bars, title, artist],
    customFonts: [],
    audioMeta: null,
    thumbnail: {
      enabled: false,
      frozenTime: 12,
      useSampleShape: true,
      sampleShape: 'drop',
      format: 'png',
      quality: 0.92,
      backgroundImageSrc: '',
    },
    updatedAt: Date.now(),
  };
}
