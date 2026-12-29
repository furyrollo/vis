import type {
  AudioFrame,
  ImageLayer,
  Layer,
  Project,
  RenderAssets,
  TextLayer,
  VisualizerLayer,
} from '../types/project';
import { getStyle } from '../styles';
import { buildCanvasGradient } from './color';
import { sampleFrequencyBins } from './fft';

export interface RenderOptions {
  /** Override background mode (e.g. for transparent PNG export, green/blue screen MP4) */
  forceBackground?:
    | { type: 'transparent' }
    | { type: 'color'; color: string };
  /** Past audio frames for deterministic trails (newest first) */
  pastFrames?: AudioFrame[];
  /** Optional thumbnail background image src override */
  overrideBackgroundImageSrc?: string;
}

function drawBackground(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  project: Project,
  frame: AudioFrame,
  assets: RenderAssets | undefined,
  options?: RenderOptions,
): void {
  const { width, height } = project;
  const forced = options?.forceBackground;

  if (forced) {
    if (forced.type === 'transparent') {
      return;
    }
    ctx.fillStyle = forced.color;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  const bg = project.background;
  const thumbBgSrc =
    project.thumbnail.enabled && project.thumbnail.backgroundImageSrc
      ? project.thumbnail.backgroundImageSrc
      : undefined;
  const activeImageSrc = options?.overrideBackgroundImageSrc ?? thumbBgSrc ?? bg.imageSrc;

  if (thumbBgSrc || (bg.type === 'image' && activeImageSrc)) {
    const img = assets?.images.get(activeImageSrc);
    if (img) {
      const iw = 'naturalWidth' in img ? img.naturalWidth : img.width;
      const ih = 'naturalHeight' in img ? img.naturalHeight : img.height;
      if (iw > 0 && ih > 0) {
        const fit = bg.imageFit ?? 'cover';
        const scaleBase =
          fit === 'cover' ? Math.max(width / iw, height / ih) : Math.min(width / iw, height / ih);
        const pulseScale = 1 + frame.bass * (bg.zoomOnBeat ?? 0);
        const scale = scaleBase * pulseScale;
        const dw = iw * scale;
        const dh = ih * scale;
        const dx = (width - dw) * 0.5;
        const dy = (height - dh) * 0.5;

        ctx.save();
        if (bg.blur > 0 && 'filter' in ctx) {
          ctx.filter = `blur(${bg.blur}px)`;
        }
        ctx.drawImage(img as CanvasImageSource, dx, dy, dw, dh);
        ctx.restore();

        if (bg.darken > 0) {
          ctx.fillStyle = `rgba(0, 0, 0, ${Math.max(0, Math.min(1, bg.darken))})`;
          ctx.fillRect(0, 0, width, height);
        }
        return;
      }
    }
    // Fallback if image not loaded yet
    ctx.fillStyle = bg.color || '#09090b';
    ctx.fillRect(0, 0, width, height);
    return;
  }

  if (bg.type === 'transparent') {
    return;
  }

  if (bg.type === 'gradient') {
    ctx.fillStyle = buildCanvasGradient(ctx, bg.gradient, width, height, width * 0.5, height * 0.5);
    ctx.fillRect(0, 0, width, height);
    return;
  }

  ctx.fillStyle = bg.color || '#09090b';
  ctx.fillRect(0, 0, width, height);
}

function drawVisualizerLayer(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  layer: VisualizerLayer,
  frame: AudioFrame,
  time: number,
  pastFrames: AudioFrame[],
): void {
  const style = getStyle(layer.styleId);
  const { width, height, rotation, x, y } = layer.transform;
  const app = layer.appearance;
  const pulse = 1 + frame.bass * layer.audio.bassPulse * 0.35;

  const drawSinglePass = (passFrame: AudioFrame, passAlpha: number, isTrail: boolean) => {
    ctx.save();
    ctx.translate(x, y);
    if (rotation !== 0) ctx.rotate((rotation * Math.PI) / 180);
    if (pulse !== 1) ctx.scale(pulse, pulse);
    ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity * app.opacity * passAlpha));
    ctx.globalCompositeOperation = app.blendMode || layer.blendMode || 'source-over';

    if (!isTrail) {
      if (app.glow > 0) {
        ctx.shadowBlur = app.glow;
        ctx.shadowColor = app.glowColor || app.color;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
      } else if (app.shadowBlur > 0 || app.shadowOffsetX !== 0 || app.shadowOffsetY !== 0) {
        ctx.shadowBlur = app.shadowBlur;
        ctx.shadowColor = app.shadowColor;
        ctx.shadowOffsetX = app.shadowOffsetX;
        ctx.shadowOffsetY = app.shadowOffsetY;
      }
    }

    const getBins = (count: number) =>
      sampleFrequencyBins(
        passFrame,
        count,
        layer.audio.minFreq,
        layer.audio.maxFreq,
        layer.audio.sensitivity,
      );

    const drawWithMirror = (sx: number, sy: number) => {
      ctx.save();
      if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
      style.draw({
        ctx,
        layer,
        frame: passFrame,
        pastFrames,
        time: passFrame.time,
        width,
        height,
        getBins,
      });
      ctx.restore();
    };

    drawWithMirror(1, 1);
    if (app.mirrorX) drawWithMirror(-1, 1);
    if (app.mirrorY) drawWithMirror(1, -1);
    if (app.mirrorX && app.mirrorY) drawWithMirror(-1, -1);

    ctx.restore();
  };

  // Deterministic trails using past audio frames
  const trails = Math.max(0, Math.min(0.95, app.trails ?? 0));
  if (trails > 0.02 && pastFrames.length > 0) {
    const count = Math.min(pastFrames.length, trails > 0.65 ? 4 : trails > 0.3 ? 3 : 2);
    for (let i = count - 1; i >= 0; i--) {
      const alpha = trails * Math.pow(0.58, i + 1);
      drawSinglePass(pastFrames[i], alpha, true);
    }
  }

  drawSinglePass(frame, 1, false);
}

function drawTextLayer(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  layer: TextLayer,
  frame: AudioFrame,
): void {
  if (!layer.text) return;
  const { x, y, rotation } = layer.transform;
  const pulse = 1 + frame.bass * (layer.bassPulse ?? 0) * 0.25;

  ctx.save();
  ctx.translate(x, y);
  if (rotation !== 0) ctx.rotate((rotation * Math.PI) / 180);
  if (pulse !== 1) ctx.scale(pulse, pulse);
  ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity));
  ctx.globalCompositeOperation = layer.blendMode || 'source-over';

  ctx.font = `${layer.fontStyle} ${layer.fontWeight} ${layer.fontSize}px "${layer.fontFamily}", sans-serif`;
  ctx.textAlign = layer.align;
  ctx.textBaseline = 'middle';
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D).letterSpacing = `${layer.letterSpacing ?? 0}px`;
  }

  if (layer.shadowBlur > 0 || layer.shadowOffsetX !== 0 || layer.shadowOffsetY !== 0) {
    ctx.shadowBlur = layer.shadowBlur;
    ctx.shadowColor = layer.shadowColor;
    ctx.shadowOffsetX = layer.shadowOffsetX;
    ctx.shadowOffsetY = layer.shadowOffsetY;
  }

  const lines = layer.text.split('\n');
  const lineHeight = layer.fontSize * 1.18;
  const startY = -((lines.length - 1) * lineHeight) * 0.5;

  for (let i = 0; i < lines.length; i++) {
    const ly = startY + i * lineHeight;
    if (layer.outlineWidth > 0) {
      ctx.lineWidth = layer.outlineWidth * 2;
      ctx.strokeStyle = layer.outlineColor || '#000000';
      ctx.lineJoin = 'round';
      ctx.strokeText(lines[i], 0, ly);
    }
    ctx.fillStyle = layer.color;
    ctx.fillText(lines[i], 0, ly);
  }

  ctx.restore();
}

function drawImageLayer(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  layer: ImageLayer,
  frame: AudioFrame,
  assets: RenderAssets | undefined,
): void {
  if (!layer.src) return;
  const img = assets?.images.get(layer.src);
  if (!img) return;
  const iw = 'naturalWidth' in img ? img.naturalWidth : img.width;
  const ih = 'naturalHeight' in img ? img.naturalHeight : img.height;
  if (iw <= 0 || ih <= 0) return;

  const { x, y, width, height, rotation } = layer.transform;
  const pulse = 1 + frame.bass * (layer.bassPulse ?? 0) * 0.25;

  ctx.save();
  ctx.translate(x, y);
  if (rotation !== 0) ctx.rotate((rotation * Math.PI) / 180);
  if (pulse !== 1) ctx.scale(pulse, pulse);
  ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity));
  ctx.globalCompositeOperation = layer.blendMode || 'source-over';

  if (layer.shadowBlur > 0) {
    ctx.shadowBlur = layer.shadowBlur;
    ctx.shadowColor = layer.shadowColor;
  }

  const left = -width * 0.5;
  const top = -height * 0.5;

  if (layer.borderRadius > 0) {
    const r = Math.min(layer.borderRadius, width * 0.5, height * 0.5);
    ctx.beginPath();
    ctx.roundRect(left, top, width, height, r);
    ctx.clip();
  }

  const scale =
    layer.fit === 'cover' ? Math.max(width / iw, height / ih) : Math.min(width / iw, height / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(img as CanvasImageSource, -dw * 0.5, -dh * 0.5, dw, dh);

  ctx.restore();
}

function drawLayer(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  layer: Layer,
  frame: AudioFrame,
  time: number,
  assets: RenderAssets | undefined,
  pastFrames: AudioFrame[],
): void {
  if (!layer.visible) return;
  if (layer.kind === 'visualizer') {
    drawVisualizerLayer(ctx, layer, frame, time, pastFrames);
  } else if (layer.kind === 'text') {
    drawTextLayer(ctx, layer, frame);
  } else if (layer.kind === 'image') {
    drawImageLayer(ctx, layer, frame, assets);
  }
}

/**
 * Single pure render function shared across:
 * - Live canvas preview
 * - Video export (MP4, WebM with alpha, green/blue screen)
 * - PNG sequence export
 * - Transparent PNG still export
 * - Thumbnail mode (PNG/JPG and video)
 */
export function render(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  project: Project,
  audioFrame: AudioFrame,
  time: number,
  assets?: RenderAssets,
  options?: RenderOptions,
): void {
  const { width, height } = project;
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  drawBackground(ctx, project, audioFrame, assets, options);

  const pastFrames = options?.pastFrames ?? [];
  for (let i = 0; i < project.layers.length; i++) {
    drawLayer(ctx, project.layers[i], audioFrame, time, assets, pastFrames);
  }

  ctx.restore();
}
