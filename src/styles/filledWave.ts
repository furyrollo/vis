import { hexToRgba, resolvePaint } from '../core/color';
import type { VisualizerStyleModule } from '../types/project';

export const filledWaveStyle: VisualizerStyleModule = {
  id: 'filled-wave',
  name: 'Filled Wave',
  description: 'Layered area wave with soft fill and crisp top stroke',
  defaultParams: {
    mode: 'spectrum',
    points: 84,
    fillOpacity: 0.42,
    strokeWidth: 3,
    mirrored: true,
    amplitude: 0.85,
  },
  settings: [
    {
      key: 'mode',
      label: 'Signal Source',
      type: 'select',
      group: 'basic',
      defaultValue: 'spectrum',
      options: [
        { label: 'Frequency Spectrum', value: 'spectrum' },
        { label: 'Waveform', value: 'waveform' },
      ],
    },
    {
      key: 'points',
      label: 'Detail Points',
      type: 'number',
      group: 'basic',
      defaultValue: 84,
      min: 16,
      max: 200,
      step: 1,
    },
    {
      key: 'fillOpacity',
      label: 'Fill Opacity',
      type: 'number',
      group: 'basic',
      defaultValue: 0.42,
      min: 0.05,
      max: 1,
      step: 0.05,
    },
    {
      key: 'strokeWidth',
      label: 'Edge Thickness',
      type: 'number',
      group: 'basic',
      defaultValue: 3,
      min: 0,
      max: 16,
      step: 0.5,
      unit: 'px',
    },
    {
      key: 'mirrored',
      label: 'Symmetric Wave',
      type: 'boolean',
      group: 'advanced',
      defaultValue: true,
    },
    {
      key: 'amplitude',
      label: 'Amplitude',
      type: 'number',
      group: 'advanced',
      defaultValue: 0.85,
      min: 0.2,
      max: 2,
      step: 0.05,
    },
  ],
  defaultTransform: {
    width: 1280,
    height: 360,
  },
  draw({ ctx, layer, frame, width, height, getBins }) {
    const p = layer.params;
    const mode = String(p.mode ?? 'spectrum');
    const points = Math.max(8, Math.min(220, Math.round(Number(p.points ?? 84))));
    const fillOpacity = Math.max(0, Math.min(1, Number(p.fillOpacity ?? 0.42)));
    const strokeWidth = Math.max(0, Number(p.strokeWidth ?? 3));
    const mirrored = Boolean(p.mirrored ?? true);
    const amp = Number(p.amplitude ?? 0.85);

    const left = -width * 0.5;
    const stepX = width / Math.max(1, points - 1);
    const topPts: Array<{ x: number; y: number }> = [];
    const botPts: Array<{ x: number; y: number }> = [];

    if (mode === 'waveform') {
      const wf = frame.waveform;
      for (let i = 0; i < points; i++) {
        const idx = Math.min(wf.length - 1, Math.floor((i / Math.max(1, points - 1)) * (wf.length - 1)));
        const val = Math.abs(wf[idx]) * layer.audio.sensitivity * amp;
        const h = Math.min(height * 0.48, val * height * 0.48);
        const x = left + i * stepX;
        topPts.push({ x, y: -h });
        botPts.push({ x, y: mirrored ? h : 0 });
      }
    } else {
      const bins = getBins(points);
      for (let i = 0; i < points; i++) {
        const val = Math.min(1.1, bins[i] * amp);
        const x = left + i * stepX;
        if (mirrored) {
          const h = Math.max(3, val * height * 0.48);
          topPts.push({ x, y: -h });
          botPts.push({ x, y: h });
        } else {
          const h = Math.max(3, val * height * 0.95);
          topPts.push({ x, y: height * 0.5 - h });
          botPts.push({ x, y: height * 0.5 });
        }
      }
    }

    const paint = resolvePaint(ctx, layer.appearance, width, height);

    ctx.beginPath();
    ctx.moveTo(topPts[0].x, topPts[0].y);
    for (let i = 1; i < topPts.length - 1; i++) {
      const mx = (topPts[i].x + topPts[i + 1].x) * 0.5;
      const my = (topPts[i].y + topPts[i + 1].y) * 0.5;
      ctx.quadraticCurveTo(topPts[i].x, topPts[i].y, mx, my);
    }
    ctx.lineTo(topPts[topPts.length - 1].x, topPts[topPts.length - 1].y);

    for (let i = botPts.length - 1; i >= 0; i--) {
      if (mirrored && i > 0 && i < botPts.length - 1) {
        const mx = (botPts[i].x + botPts[i - 1].x) * 0.5;
        const my = (botPts[i].y + botPts[i - 1].y) * 0.5;
        ctx.quadraticCurveTo(botPts[i].x, botPts[i].y, mx, my);
      } else {
        ctx.lineTo(botPts[i].x, botPts[i].y);
      }
    }
    ctx.closePath();

    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevAlpha * fillOpacity;
    ctx.fillStyle =
      layer.appearance.colorMode === 'solid'
        ? hexToRgba(layer.appearance.color, 1)
        : paint;
    ctx.fill();
    ctx.globalAlpha = prevAlpha;

    if (strokeWidth > 0) {
      ctx.strokeStyle = paint;
      ctx.lineWidth = strokeWidth;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(topPts[0].x, topPts[0].y);
      for (let i = 1; i < topPts.length - 1; i++) {
        const mx = (topPts[i].x + topPts[i + 1].x) * 0.5;
        const my = (topPts[i].y + topPts[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(topPts[i].x, topPts[i].y, mx, my);
      }
      ctx.lineTo(topPts[topPts.length - 1].x, topPts[topPts.length - 1].y);
      ctx.stroke();
    }
  },
};
