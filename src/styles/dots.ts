import { resolvePaint } from '../core/color';
import type { VisualizerStyleModule } from '../types/project';

export const dotsStyle: VisualizerStyleModule = {
  id: 'dots',
  name: 'Dots',
  description: 'Frequency-reactive glowing dot matrix or floating beads',
  defaultParams: {
    columns: 48,
    rows: 12,
    dotSize: 0.72,
    mode: 'matrix',
    spacing: 6,
    power: 1.05,
  },
  settings: [
    {
      key: 'mode',
      label: 'Layout Mode',
      type: 'select',
      group: 'basic',
      defaultValue: 'matrix',
      options: [
        { label: 'LED Matrix', value: 'matrix' },
        { label: 'Floating Beads', value: 'beads' },
        { label: 'Ring Dots', value: 'ring' },
      ],
    },
    {
      key: 'columns',
      label: 'Columns / Count',
      type: 'number',
      group: 'basic',
      defaultValue: 48,
      min: 8,
      max: 128,
      step: 1,
    },
    {
      key: 'rows',
      label: 'Rows',
      type: 'number',
      group: 'basic',
      defaultValue: 12,
      min: 3,
      max: 32,
      step: 1,
    },
    {
      key: 'dotSize',
      label: 'Dot Size',
      type: 'number',
      group: 'basic',
      defaultValue: 0.72,
      min: 0.2,
      max: 1.2,
      step: 0.02,
    },
    {
      key: 'spacing',
      label: 'Spacing',
      type: 'number',
      group: 'advanced',
      defaultValue: 6,
      min: 0,
      max: 24,
      step: 1,
      unit: 'px',
    },
    {
      key: 'power',
      label: 'Curve Power',
      type: 'number',
      group: 'advanced',
      defaultValue: 1.05,
      min: 0.4,
      max: 2.5,
      step: 0.05,
    },
  ],
  defaultTransform: {
    width: 1180,
    height: 360,
  },
  draw({ ctx, layer, width, height, getBins }) {
    const p = layer.params;
    const mode = String(p.mode ?? 'matrix');
    const cols = Math.max(4, Math.min(160, Math.round(Number(p.columns ?? 48))));
    const rows = Math.max(2, Math.min(40, Math.round(Number(p.rows ?? 12))));
    const sizeRatio = Math.max(0.15, Math.min(1.5, Number(p.dotSize ?? 0.72)));
    const spacing = Math.max(0, Number(p.spacing ?? 6));
    const power = Math.max(0.3, Number(p.power ?? 1.05));

    const bins = getBins(cols);
    const singlePaint =
      layer.appearance.colorMode === 'frequency'
        ? null
        : resolvePaint(ctx, layer.appearance, width, height);

    if (mode === 'ring') {
      const baseSize = Math.min(width, height);
      const baseR = baseSize * 0.28;
      const maxAmp = baseSize * 0.18;
      const maxDotR = Math.max(2, ((2 * Math.PI * baseR) / cols) * 0.42 * sizeRatio);

      for (let i = 0; i < cols; i++) {
        const mag = Math.pow(Math.max(0, Math.min(1.2, bins[i])), power);
        const angle = -Math.PI / 2 + (i / cols) * Math.PI * 2;
        const r = baseR + mag * maxAmp;
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * r;
        const dr = Math.max(2, maxDotR * (0.4 + mag * 0.75));
        ctx.fillStyle = singlePaint ?? resolvePaint(ctx, layer.appearance, width, height, i / Math.max(1, cols - 1));
        ctx.beginPath();
        ctx.arc(x, y, dr, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    const slotW = (width - spacing * (cols - 1)) / cols;
    const left = -width * 0.5;
    const top = -height * 0.5;

    if (mode === 'beads') {
      const baseR = Math.max(2, slotW * 0.48 * sizeRatio);
      for (let i = 0; i < cols; i++) {
        const mag = Math.pow(Math.max(0, Math.min(1.2, bins[i])), power);
        const x = left + i * (slotW + spacing) + slotW * 0.5;
        const y = top + height - Math.max(baseR, mag * (height - baseR));
        const dr = Math.max(2, baseR * (0.45 + mag * 0.65));
        ctx.fillStyle = singlePaint ?? resolvePaint(ctx, layer.appearance, width, height, i / Math.max(1, cols - 1));
        ctx.beginPath();
        ctx.arc(x, y, dr, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    // LED Matrix mode
    const slotH = (height - spacing * (rows - 1)) / rows;
    const dotR = Math.max(1.5, Math.min(slotW, slotH) * 0.45 * sizeRatio);

    if (singlePaint) {
      ctx.fillStyle = singlePaint;
      ctx.beginPath();
    }
    for (let i = 0; i < cols; i++) {
      const mag = Math.pow(Math.max(0, Math.min(1, bins[i])), power);
      const activeRows = Math.max(1, Math.round(mag * rows));
      const x = left + i * (slotW + spacing) + slotW * 0.5;
      if (!singlePaint) {
        ctx.fillStyle = resolvePaint(ctx, layer.appearance, width, height, i / Math.max(1, cols - 1));
        ctx.beginPath();
      }
      for (let r = 0; r < activeRows; r++) {
        const y = top + height - (r * (slotH + spacing) + slotH * 0.5);
        ctx.moveTo(x + dotR, y);
        ctx.arc(x, y, dotR, 0, Math.PI * 2);
      }
      if (!singlePaint) ctx.fill();
    }
    if (singlePaint) ctx.fill();
  },
};
