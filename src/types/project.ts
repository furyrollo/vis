export type BlendMode =
  | 'source-over'
  | 'lighter'
  | 'screen'
  | 'multiply'
  | 'overlay'
  | 'hard-light'
  | 'soft-light'
  | 'color-dodge';

export type ColorMode = 'solid' | 'gradient' | 'frequency';

export type FrequencyPalette =
  | 'rainbow'
  | 'neon'
  | 'sunset'
  | 'ocean'
  | 'fire'
  | 'cyberpunk'
  | 'mint';

export interface GradientStop {
  offset: number; // 0..1
  color: string;
}

export interface GradientConfig {
  type: 'linear' | 'radial';
  angle: number; // degrees
  stops: GradientStop[];
}

export interface Transform {
  x: number; // center X in canvas pixels
  y: number; // center Y in canvas pixels
  width: number; // bounding box width in canvas pixels
  height: number; // bounding box height in canvas pixels
  rotation: number; // degrees
}

export interface AudioResponseSettings {
  sensitivity: number; // 0.1..4
  smoothing: number; // 0..0.95
  minFreq: number; // Hz
  maxFreq: number; // Hz
  bassPulse: number; // 0..1
}

export interface AppearanceSettings {
  colorMode: ColorMode;
  color: string;
  gradient: GradientConfig;
  frequencyPalette: FrequencyPalette;
  opacity: number; // 0..1
  glow: number; // 0..60
  glowColor: string;
  shadowBlur: number; // 0..60
  shadowColor: string;
  shadowOffsetX: number;
  shadowOffsetY: number;
  trails: number; // 0..0.95 (rendered deterministically by sampling past frames)
  mirrorX: boolean;
  mirrorY: boolean;
  blendMode: BlendMode;
}

export interface VisualizerStyleParams {
  [key: string]: number | string | boolean | GradientConfig;
}

export interface BaseLayer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  transform: Transform;
  opacity: number;
  blendMode: BlendMode;
}

export type VisualizerStyleId =
  | 'bars'
  | 'mirrored-bars'
  | 'line'
  | 'filled-wave'
  | 'circular-bars'
  | 'circular-line'
  | 'dots'
  | 'particles';

export interface VisualizerLayer extends BaseLayer {
  kind: 'visualizer';
  styleId: VisualizerStyleId;
  seed: number;
  appearance: AppearanceSettings;
  audio: AudioResponseSettings;
  params: VisualizerStyleParams;
}

export interface TextLayer extends BaseLayer {
  kind: 'text';
  text: string;
  role: 'title' | 'artist' | 'custom';
  fontFamily: string;
  fontSize: number;
  fontWeight: '400' | '500' | '600' | '700' | '800' | '900';
  fontStyle: 'normal' | 'italic';
  color: string;
  align: 'left' | 'center' | 'right';
  letterSpacing: number;
  outlineWidth: number;
  outlineColor: string;
  shadowBlur: number;
  shadowColor: string;
  shadowOffsetX: number;
  shadowOffsetY: number;
  bassPulse: number;
}

export interface ImageLayer extends BaseLayer {
  kind: 'image';
  src: string; // data URL or empty
  fit: 'contain' | 'cover';
  borderRadius: number;
  shadowBlur: number;
  shadowColor: string;
  bassPulse: number;
}

export type Layer = VisualizerLayer | TextLayer | ImageLayer;

export type BackgroundType = 'transparent' | 'color' | 'gradient' | 'image';

export interface BackgroundSettings {
  type: BackgroundType;
  color: string;
  gradient: GradientConfig;
  imageSrc: string;
  imageFit: 'cover' | 'contain';
  blur: number; // px
  darken: number; // 0..1
  zoomOnBeat: number; // 0..0.3
}

export interface CustomFontAsset {
  family: string;
  dataUrl: string;
}

export interface AudioMeta {
  name: string;
  duration: number;
  sampleRate: number;
  channels: number;
  trimStart: number;
  trimEnd: number;
}

export interface ThumbnailSettings {
  enabled: boolean;
  frozenTime: number;
  useSampleShape: boolean;
  sampleShape: 'peak' | 'wave' | 'drop' | 'balanced';
  format: 'png' | 'jpg';
  quality: number; // 0.1..1
  backgroundImageSrc: string;
}

export interface Project {
  version: 1;
  id: string;
  name: string;
  width: number;
  height: number;
  fps: 30 | 60;
  background: BackgroundSettings;
  layers: Layer[];
  customFonts: CustomFontAsset[];
  audioMeta: AudioMeta | null;
  thumbnail: ThumbnailSettings;
  updatedAt: number;
}

/**
 * Computed audio snapshot for a specific timestamp.
 * Pure data structure shared by preview, video export, PNG export, and thumbnail mode.
 */
export interface AudioFrame {
  time: number;
  /** Normalized frequency magnitudes 0..1, length = fftSize/2 */
  spectrum: Float32Array;
  /** Sample rate used for FFT calculation */
  sampleRate: number;
  /** FFT size used */
  fftSize: number;
  /** Normalized time-domain waveform -1..1, length = 512 */
  waveform: Float32Array;
  /** Overall RMS energy 0..1 */
  energy: number;
  /** Bass energy (20-180 Hz) 0..1 */
  bass: number;
  /** Mid energy (180-2000 Hz) 0..1 */
  mid: number;
  /** High energy (2000-16000 Hz) 0..1 */
  high: number;
}

export interface RenderAssets {
  images: Map<string, HTMLImageElement | ImageBitmap>;
}

/**
 * Schema descriptor for generating the control panel automatically from each style module.
 */
export type SettingFieldType = 'number' | 'color' | 'select' | 'boolean';

export interface SettingOption {
  label: string;
  value: string | number;
}

export interface SettingDescriptor {
  key: string;
  label: string;
  type: SettingFieldType;
  group: 'basic' | 'advanced';
  defaultValue: number | string | boolean;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: SettingOption[];
  description?: string;
}

export interface StyleRenderContext {
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  layer: VisualizerLayer;
  frame: AudioFrame;
  /** Past audio frames for deterministic trail rendering (newest first, index 0 = previous frame) */
  pastFrames: AudioFrame[];
  time: number;
  width: number;
  height: number;
  /** Pre-binned frequency values according to minFreq, maxFreq, sensitivity */
  getBins: (count: number) => Float32Array;
}

export interface VisualizerStyleModule {
  id: VisualizerStyleId;
  name: string;
  description: string;
  defaultParams: VisualizerStyleParams;
  settings: SettingDescriptor[];
  defaultTransform?: Partial<Transform>;
  draw: (rc: StyleRenderContext) => void;
}
