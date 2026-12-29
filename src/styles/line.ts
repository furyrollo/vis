import { resolvePaint } from '../core/color';
import type { VisualizerStyleModule } from '../types/project';

export const lineStyle: VisualizerStyleModule = {
  id: 'line',
  name: 'Line',
  description: 'Smooth spectrum or waveform line curve',
  defaultParams: {
    mode: 'spectrum',
    points: 96,
    lineWidth: 4,
    smoothCurve: true,
    amplitude: 0.9,
    baseline: false,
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
      key: 'lineWidth',
      label: 'Line Thickness',
      type: 'number',
      group: 'basic',
      defaultValue: 4,
      min: 1,
      max: 24,
      step: 0.5,
      unit: 'px',
    },
    {
      key: 'points',
      label: 'Detail Points',
      type: 'number',
      group: 'basic',
      defaultValue: 96,
      min: 16,
      max: 256,
      step: 1,
    },
    {
      key: 'amplitude',
      label: 'Amplitude',
      type: 'number',
      group: 'basic',
      defaultValue: 0.9,
      min: 0.2,
      max: 2,
      step: 0.05,
    },
    {
      key: 'smoothCurve',
      label: 'Smooth Curve',
      type: 'boolean',
      group: 'advanced',
      defaultValue: true,
    },
    {
      key: 'baseline',
      label: 'Show Baseline',
      type: 'boolean',
      group: 'advanced',
      defaultValue: false,
    },
  ],
  defaultTransform: {
    width: 1280,
    height: 320,
  },
  draw({ ctx, layer, frame, width, height, getBins }) {
    const p = layer.params;
    const mode = String(p.mode ?? 'spectrum');
    const points = Math.max(8, Math.min(256, Math.round(Number(p.points ?? 96))));
    const lineWidth = Math.max(0.5, Number(p.lineWidth ?? 4));
    const smooth = Boolean(p.smoothCurve ?? true);
    const amp = Number(p.amplitude ?? 0.9);
    const showBaseline = Boolean(p.baseline);

    const left = -width * 0.5;
    const stepX = width / Math.max(1, points - 1);
    const pts: Array<{ x: number; y: number }> = [];

    if (mode === 'waveform') {
      const wf = frame.waveform;
      for (let i = 0; i < points; i++) {
        const idx = Math.min(wf.length - 1, Math.floor((i / Math.max(1, points - 1)) * (wf.length - 1)));
        const val = wf[idx] * layer.audio.sensitivity * amp;
        pts.push({ x: left + i * stepX, y: Math.max(-height * 0.5, Math.min(height * 0.5, -val * height * 0.45)) });
      }
    } else {
      const bins = getBins(points);
      for (let i = 0; i < points; i++) {
        const val = Math.min(1.15, bins[i] * amp);
        pts.push({ x: left + i * stepX, y: height * 0.5 - val * height });
      }
    }

    const paint = resolvePaint(ctx, layer.appearance, width, height);
    ctx.strokeStyle = paint;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (showBaseline) {
      ctx.save();
      ctx.globalAlpha *= 0.25;
      ctx.lineWidth = Math.max(1, lineWidth * 0.4);
      ctx.beginPath();
      const by = mode === 'waveform' ? 0 : height * 0.5;
      ctx.moveTo(left, by);
      ctx.lineTo(left + width, by);
      ctx.stroke();
      ctx.restore();
    }

    if (pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    if (smooth) {
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i].x + pts[i + 1].x) * 0.5;
        const my = (pts[i].y + pts[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
      }
      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
    } else {
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
    }
    ctx.stroke();
  },
};
