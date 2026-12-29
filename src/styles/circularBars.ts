import { resolvePaint } from '../core/color';
import type { VisualizerStyleModule } from '../types/project';

export const circularBarsStyle: VisualizerStyleModule = {
  id: 'circular-bars',
  name: 'Circular Bars',
  description: 'Radial spectrum bars around a ring',
  defaultParams: {
    barCount: 72,
    radiusRatio: 0.3,
    barLengthRatio: 0.24,
    barWidth: 5,
    barRounding: true,
    innerRing: true,
    mirrorRadial: true,
    rotationOffset: -90,
  },
  settings: [
    {
      key: 'barCount',
      label: 'Bar Count',
      type: 'number',
      group: 'basic',
      defaultValue: 72,
      min: 16,
      max: 180,
      step: 2,
    },
    {
      key: 'radiusRatio',
      label: 'Inner Radius',
      type: 'number',
      group: 'basic',
      defaultValue: 0.3,
      min: 0.12,
      max: 0.48,
      step: 0.01,
    },
    {
      key: 'barWidth',
      label: 'Bar Width',
      type: 'number',
      group: 'basic',
      defaultValue: 5,
      min: 1,
      max: 24,
      step: 0.5,
      unit: 'px',
    },
    {
      key: 'barLengthRatio',
      label: 'Bar Length',
      type: 'number',
      group: 'basic',
      defaultValue: 0.24,
      min: 0.06,
      max: 0.45,
      step: 0.01,
    },
    {
      key: 'mirrorRadial',
      label: 'Symmetric Ring',
      type: 'boolean',
      group: 'advanced',
      defaultValue: true,
    },
    {
      key: 'innerRing',
      label: 'Draw Inner Ring',
      type: 'boolean',
      group: 'advanced',
      defaultValue: true,
    },
    {
      key: 'barRounding',
      label: 'Rounded Tips',
      type: 'boolean',
      group: 'advanced',
      defaultValue: true,
    },
    {
      key: 'rotationOffset',
      label: 'Start Angle',
      type: 'number',
      group: 'advanced',
      defaultValue: -90,
      min: -180,
      max: 180,
      step: 1,
      unit: '°',
    },
  ],
  defaultTransform: {
    width: 640,
    height: 640,
  },
  draw({ ctx, layer, width, height, getBins }) {
    const p = layer.params;
    const count = Math.max(8, Math.min(200, Math.round(Number(p.barCount ?? 72))));
    const baseSize = Math.min(width, height);
    const radius = baseSize * Math.max(0.08, Math.min(0.48, Number(p.radiusRatio ?? 0.3)));
    const maxLen = baseSize * Math.max(0.05, Math.min(0.45, Number(p.barLengthRatio ?? 0.24)));
    const barW = Math.max(1, Number(p.barWidth ?? 5));
    const rounded = Boolean(p.barRounding ?? true);
    const innerRing = Boolean(p.innerRing ?? true);
    const mirror = Boolean(p.mirrorRadial ?? true);
    const startRad = (Number(p.rotationOffset ?? -90) * Math.PI) / 180;

    const sampleCount = mirror ? Math.ceil(count / 2) : count;
    const rawBins = getBins(sampleCount);

    ctx.lineCap = rounded ? 'round' : 'butt';
    ctx.lineWidth = barW;

    const singlePaint =
      layer.appearance.colorMode === 'frequency'
        ? null
        : resolvePaint(ctx, layer.appearance, width, height, undefined, 0, 0);

    if (innerRing) {
      ctx.save();
      ctx.strokeStyle = singlePaint ?? resolvePaint(ctx, layer.appearance, width, height, 0.2);
      ctx.lineWidth = Math.max(1.5, barW * 0.45);
      ctx.globalAlpha *= 0.5;
      ctx.beginPath();
      ctx.arc(0, 0, radius - 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (singlePaint) {
      ctx.strokeStyle = singlePaint;
      ctx.beginPath();
    }

    for (let i = 0; i < count; i++) {
      const binIdx = mirror
        ? i < sampleCount
          ? i
          : Math.max(0, count - 1 - i)
        : i;
      const mag = Math.min(1.15, rawBins[Math.min(sampleCount - 1, binIdx)]);
      const len = Math.max(4, mag * maxLen);
      const angle = startRad + (i / count) * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const x0 = cos * radius;
      const y0 = sin * radius;
      const x1 = cos * (radius + len);
      const y1 = sin * (radius + len);

      if (!singlePaint) {
        const freqT = binIdx / Math.max(1, sampleCount - 1);
        ctx.strokeStyle = resolvePaint(ctx, layer.appearance, width, height, freqT);
        ctx.beginPath();
      }
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      if (!singlePaint) ctx.stroke();
    }

    if (singlePaint) ctx.stroke();
  },
};
