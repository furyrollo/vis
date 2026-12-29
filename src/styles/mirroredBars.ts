import { resolvePaint } from '../core/color';
import type { VisualizerStyleModule } from '../types/project';
import { BAR_BASIC_SETTINGS, roundedRectPath } from './schema';

export const mirroredBarsStyle: VisualizerStyleModule = {
  id: 'mirrored-bars',
  name: 'Mirrored Bars',
  description: 'Symmetric bars expanding above and below a center axis',
  defaultParams: {
    barCount: 64,
    barWidthRatio: 0.72,
    barGap: 4,
    barRadius: 6,
    centerGap: 6,
    minHeight: 4,
    power: 1.1,
    lowerOpacity: 0.65,
  },
  settings: [
    ...BAR_BASIC_SETTINGS,
    {
      key: 'centerGap',
      label: 'Center Gap',
      type: 'number',
      group: 'basic',
      defaultValue: 6,
      min: 0,
      max: 60,
      step: 1,
      unit: 'px',
    },
    {
      key: 'lowerOpacity',
      label: 'Lower Half Opacity',
      type: 'number',
      group: 'advanced',
      defaultValue: 0.65,
      min: 0.1,
      max: 1,
      step: 0.05,
    },
    {
      key: 'minHeight',
      label: 'Min Height',
      type: 'number',
      group: 'advanced',
      defaultValue: 4,
      min: 0,
      max: 40,
      step: 1,
      unit: 'px',
    },
    {
      key: 'power',
      label: 'Curve Power',
      type: 'number',
      group: 'advanced',
      defaultValue: 1.1,
      min: 0.4,
      max: 3,
      step: 0.05,
    },
  ],
  defaultTransform: {
    width: 1200,
    height: 360,
  },
  draw({ ctx, layer, width, height, getBins }) {
    const p = layer.params;
    const count = Math.max(4, Math.min(256, Math.round(Number(p.barCount ?? 64))));
    const gap = Math.max(0, Number(p.barGap ?? 4));
    const widthRatio = Math.max(0.1, Math.min(1, Number(p.barWidthRatio ?? 0.72)));
    const radius = Math.max(0, Number(p.barRadius ?? 6));
    const centerGap = Math.max(0, Number(p.centerGap ?? 6));
    const minH = Math.max(0, Number(p.minHeight ?? 4));
    const power = Math.max(0.3, Number(p.power ?? 1.1));
    const lowerOpacity = Math.max(0.05, Math.min(1, Number(p.lowerOpacity ?? 0.65)));

    const bins = getBins(count);
    const totalGap = gap * (count - 1);
    const slotW = (width - totalGap) / count;
    const barW = Math.max(1, slotW * widthRatio);
    const slotOffset = (slotW - barW) * 0.5;
    const left = -width * 0.5;
    const halfH = Math.max(10, (height - centerGap) * 0.5);
    const prevAlpha = ctx.globalAlpha;

    const singlePaint =
      layer.appearance.colorMode === 'frequency'
        ? null
        : resolvePaint(ctx, layer.appearance, width, height);

    for (let pass = 0; pass < 2; pass++) {
      ctx.globalAlpha = pass === 0 ? prevAlpha : prevAlpha * lowerOpacity;
      if (singlePaint) {
        ctx.fillStyle = singlePaint;
        ctx.beginPath();
      }
      for (let i = 0; i < count; i++) {
        const mag = Math.pow(Math.max(0, Math.min(1.2, bins[i])), power);
        const bh = Math.max(minH, Math.min(halfH, mag * halfH));
        const x = left + i * (slotW + gap) + slotOffset;
        const y = pass === 0 ? -centerGap * 0.5 - bh : centerGap * 0.5;
        if (!singlePaint) {
          ctx.fillStyle = resolvePaint(ctx, layer.appearance, width, height, i / Math.max(1, count - 1));
          ctx.beginPath();
        }
        roundedRectPath(ctx, x, y, barW, bh, radius);
        if (!singlePaint) ctx.fill();
      }
      if (singlePaint) ctx.fill();
    }
    ctx.globalAlpha = prevAlpha;
  },
};
