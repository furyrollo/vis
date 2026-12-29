import { hexToRgba, resolvePaint } from '../core/color';
import type { VisualizerStyleModule } from '../types/project';

export const circularLineStyle: VisualizerStyleModule = {
  id: 'circular-line',
  name: 'Circular Line',
  description: 'Closed radial audio ring with smooth curves and optional glow fill',
  defaultParams: {
    points: 108,
    radiusRatio: 0.28,
    amplitudeRatio: 0.2,
    lineWidth: 4,
    fillOpacity: 0.18,
    mirrorRadial: true,
    rotationOffset: -90,
  },
  settings: [
    {
      key: 'points',
      label: 'Detail Points',
      type: 'number',
      group: 'basic',
      defaultValue: 108,
      min: 24,
      max: 240,
      step: 2,
    },
    {
      key: 'radiusRatio',
      label: 'Base Radius',
      type: 'number',
      group: 'basic',
      defaultValue: 0.28,
      min: 0.12,
      max: 0.45,
      step: 0.01,
    },
    {
      key: 'lineWidth',
      label: 'Line Thickness',
      type: 'number',
      group: 'basic',
      defaultValue: 4,
      min: 1,
      max: 20,
      step: 0.5,
      unit: 'px',
    },
    {
      key: 'fillOpacity',
      label: 'Inner Fill Opacity',
      type: 'number',
      group: 'basic',
      defaultValue: 0.18,
      min: 0,
      max: 0.9,
      step: 0.02,
    },
    {
      key: 'amplitudeRatio',
      label: 'Wave Amplitude',
      type: 'number',
      group: 'advanced',
      defaultValue: 0.2,
      min: 0.04,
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
    const count = Math.max(12, Math.min(256, Math.round(Number(p.points ?? 108))));
    const baseSize = Math.min(width, height);
    const radius = baseSize * Math.max(0.08, Math.min(0.45, Number(p.radiusRatio ?? 0.28)));
    const amp = baseSize * Math.max(0.04, Math.min(0.45, Number(p.amplitudeRatio ?? 0.2)));
    const lineWidth = Math.max(0.5, Number(p.lineWidth ?? 4));
    const fillOpacity = Math.max(0, Math.min(1, Number(p.fillOpacity ?? 0.18)));
    const mirror = Boolean(p.mirrorRadial ?? true);
    const startRad = (Number(p.rotationOffset ?? -90) * Math.PI) / 180;

    const sampleCount = mirror ? Math.ceil(count / 2) : count;
    const bins = getBins(sampleCount);
    const pts: Array<{ x: number; y: number }> = [];

    for (let i = 0; i < count; i++) {
      const binIdx = mirror
        ? i < sampleCount
          ? i
          : Math.max(0, count - 1 - i)
        : i;
      const mag = Math.min(1.2, bins[Math.min(sampleCount - 1, binIdx)]);
      const r = radius + mag * amp;
      const angle = startRad + (i / count) * Math.PI * 2;
      pts.push({ x: Math.cos(angle) * r, y: Math.sin(angle) * r });
    }

    if (pts.length < 3) return;
    const paint = resolvePaint(ctx, layer.appearance, width, height, 0.5, 0, 0);

    ctx.beginPath();
    const firstMidX = (pts[pts.length - 1].x + pts[0].x) * 0.5;
    const firstMidY = (pts[pts.length - 1].y + pts[0].y) * 0.5;
    ctx.moveTo(firstMidX, firstMidY);
    for (let i = 0; i < pts.length; i++) {
      const next = pts[(i + 1) % pts.length];
      const mx = (pts[i].x + next.x) * 0.5;
      const my = (pts[i].y + next.y) * 0.5;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    ctx.closePath();

    if (fillOpacity > 0.01) {
      const prevAlpha = ctx.globalAlpha;
      ctx.globalAlpha = prevAlpha * fillOpacity;
      ctx.fillStyle =
        layer.appearance.colorMode === 'solid'
          ? hexToRgba(layer.appearance.color, 1)
          : paint;
      ctx.fill();
      ctx.globalAlpha = prevAlpha;
    }

    ctx.strokeStyle = paint;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  },
};
