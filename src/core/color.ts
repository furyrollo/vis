import type { AppearanceSettings, FrequencyPalette, GradientConfig } from '../types/project';

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

export function hexToRgba(hex: string, alpha = 1): string {
  const clean = hex.replace('#', '').trim();
  let r = 255;
  let g = 255;
  let b = 255;
  if (clean.length === 3) {
    r = parseInt(clean[0] + clean[0], 16);
    g = parseInt(clean[1] + clean[1], 16);
    b = parseInt(clean[2] + clean[2], 16);
  } else if (clean.length >= 6) {
    r = parseInt(clean.slice(0, 2), 16);
    g = parseInt(clean.slice(2, 4), 16);
    b = parseInt(clean.slice(4, 6), 16);
  }
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

export function frequencyColor(t: number, palette: FrequencyPalette, alpha = 1): string {
  const x = Math.max(0, Math.min(1, t));
  let h = 0;
  let s = 0.9;
  let l = 0.58;
  switch (palette) {
    case 'rainbow':
      h = x * 300;
      s = 0.92;
      l = 0.58;
      break;
    case 'neon':
      h = 180 + x * 140;
      s = 1;
      l = 0.6;
      break;
    case 'sunset':
      h = 340 + x * 65;
      s = 0.95;
      l = 0.6;
      break;
    case 'ocean':
      h = 175 + x * 75;
      s = 0.85;
      l = 0.55;
      break;
    case 'fire':
      h = x * 52;
      s = 1;
      l = 0.48 + x * 0.18;
      break;
    case 'cyberpunk':
      h = x < 0.5 ? 310 + x * 40 : 175 + (x - 0.5) * 40;
      s = 1;
      l = 0.58;
      break;
    case 'mint':
      h = 135 + x * 55;
      s = 0.8;
      l = 0.58;
      break;
  }
  const [r, g, b] = hslToRgb(h, s, l);
  if (alpha >= 0.999) return `rgb(${r}, ${g}, ${b})`;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function buildCanvasGradient(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  gradient: GradientConfig,
  width: number,
  height: number,
  cx = 0,
  cy = 0,
): CanvasGradient {
  const stops =
    gradient.stops.length > 0
      ? [...gradient.stops].sort((a, b) => a.offset - b.offset)
      : [
          { offset: 0, color: '#38bdf8' },
          { offset: 1, color: '#a855f7' },
        ];

  let grad: CanvasGradient;
  if (gradient.type === 'radial') {
    const r = Math.max(width, height) * 0.5;
    grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  } else {
    const rad = (gradient.angle * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    const halfLen = (Math.abs(width * dx) + Math.abs(height * dy)) * 0.5;
    grad = ctx.createLinearGradient(
      cx - dx * halfLen,
      cy - dy * halfLen,
      cx + dx * halfLen,
      cy + dy * halfLen,
    );
  }
  for (const s of stops) {
    grad.addColorStop(Math.max(0, Math.min(1, s.offset)), s.color);
  }
  return grad;
}

export function resolvePaint(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  appearance: AppearanceSettings,
  width: number,
  height: number,
  freqT?: number,
  cx = 0,
  cy = 0,
): string | CanvasGradient {
  if (appearance.colorMode === 'frequency' && freqT !== undefined) {
    return frequencyColor(freqT, appearance.frequencyPalette);
  }
  if (appearance.colorMode === 'gradient') {
    return buildCanvasGradient(ctx, appearance.gradient, width, height, cx, cy);
  }
  return appearance.color;
}
