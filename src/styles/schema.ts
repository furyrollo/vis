import type { SettingDescriptor } from '../types/project';

export function roundedRectPath(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  if (radius <= 0.01) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export const BAR_BASIC_SETTINGS: SettingDescriptor[] = [
  {
    key: 'barCount',
    label: 'Bar Count',
    type: 'number',
    group: 'basic',
    defaultValue: 64,
    min: 8,
    max: 192,
    step: 1,
  },
  {
    key: 'barWidthRatio',
    label: 'Bar Width',
    type: 'number',
    group: 'basic',
    defaultValue: 0.72,
    min: 0.1,
    max: 1,
    step: 0.02,
  },
  {
    key: 'barGap',
    label: 'Bar Gap',
    type: 'number',
    group: 'basic',
    defaultValue: 4,
    min: 0,
    max: 24,
    step: 0.5,
    unit: 'px',
  },
  {
    key: 'barRadius',
    label: 'Corner Rounding',
    type: 'number',
    group: 'basic',
    defaultValue: 6,
    min: 0,
    max: 40,
    step: 1,
    unit: 'px',
  },
];
