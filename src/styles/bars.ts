import { resolvePaint } from '../core/color';
import type { VisualizerStyleModule } from '../types/project';
import { BAR_BASIC_SETTINGS, roundedRectPath } from './schema';

export const barsStyle: VisualizerStyleModule = {
  id: 'bars',
  name: 'Bars',
  description: 'Classic vertical spectrum analyzer bars',
  defaultParams: {
    barCount: 64,
    barWidthRatio: 0.72,
    barGap: 4,
    barRadius: 6,
    minHeight: 4,
    align: 'bottom',
    capEnabled: false,
    capHeight: 4,
    capOffset: 6,
    power: 1.15,
  },
  settings: [
    ...BAR_BASIC_SETTINGS,
    {
      key: 'align',
      label: 'Alignment',
      type: 'select',
      group: 'basic',
      defaultValue: 'bottom',
      options: [
        { label: 'Bottom', value: 'bottom' },
        { label: 'Center', value: 'center' },
        { label: 'Top', value: 'top' },
      ],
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
      defaultValue: 1.15,
      min: 0.4,
      max: 3,
      step: 0.05,
    },
    {
      key: 'capEnabled',
      label: 'Peak Caps',
      type: 'boolean',
      group: 'advanced',
      defaultValue: false,
    },
    {
      key: 'capHeight',
      label: 'Cap Height',
      type: 'number',
      group: 'advanced',
      defaultValue: 4,
      min: 1,
      max: 16,
      step: 1,
      unit: 'px',
    },
    {
      key: 'capOffset',
      label: 'Cap Offset',
      type: 'number',
      group: 'advanced',
      defaultValue: 6,
      min: 0,
      max: 32,
      step: 1,
      unit: 'px',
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
    const minH = Math.max(0, Number(p.minHeight ?? 4));
    const align = String(p.align ?? 'bottom');
    const power = Math.max(0.3, Number(p.power ?? 1.15));
    const capEnabled = Boolean(p.capEnabled);
    const capH = Math.max(1, Number(p.capHeight ?? 4));
    const capOff = Math.max(0, Number(p.capOffset ?? 6));

    const bins = getBins(count);
    const totalGap = gap * (count - 1);
    const slotW = (width - totalGap) / count;
    const barW = Math.max(1, slotW * widthRatio);
    const slotOffset = (slotW - barW) * 0.5;
    const left = -width * 0.5;
    const top = -height * 0.5;

    const singlePaint =
      layer.appearance.colorMode === 'frequency'
        ? null
        : resolvePaint(ctx, layer.appearance, width, height);

    if (singlePaint) {
      ctx.fillStyle = singlePaint;
      ctx.beginPath();
    }

    for (let i = 0; i < count; i++) {
      const mag = Math.pow(Math.max(0, Math.min(1.2, bins[i])), power);
      const bh = Math.max(minH, Math.min(height, mag * height));
      const x = left + i * (slotW + gap) + slotOffset;
      let y = top + height - bh;
      if (align === 'center') y = -bh * 0.5;
      else if (align === 'top') y = top;

      if (!singlePaint) {
        ctx.fillStyle = resolvePaint(ctx, layer.appearance, width, height, i / Math.max(1, count - 1));
        ctx.beginPath();
      }
      roundedRectPath(ctx, x, y, barW, bh, radius);
      if (capEnabled) {
        const cy = align === 'top' ? y + bh + capOff : y - capOff - capH;
        roundedRectPath(ctx, x, cy, barW, capH, Math.min(radius, capH * 0.5));
      }
      if (!singlePaint) ctx.fill();
    }

    if (singlePaint) ctx.fill();
  },
};
