import { resolvePaint } from '../core/color';
import { createSeededRng } from '../core/random';
import type { VisualizerStyleModule } from '../types/project';

/**
 * Fully deterministic seeded particle field.
 * Particle positions are computed purely from (layer.seed, time, audioEnergy)
 * so preview, seeking, and video export render the exact same particles every time.
 */
export const particlesStyle: VisualizerStyleModule = {
  id: 'particles',
  name: 'Particles',
  description: 'Seeded audio-reactive particle field (100% repeatable)',
  defaultParams: {
    count: 140,
    layout: 'radial',
    particleSize: 6,
    speed: 1.0,
    spread: 0.9,
    connectLines: false,
    connectDistance: 95,
  },
  settings: [
    {
      key: 'layout',
      label: 'Pattern',
      type: 'select',
      group: 'basic',
      defaultValue: 'radial',
      options: [
        { label: 'Radial Burst', value: 'radial' },
        { label: 'Rising Field', value: 'rising' },
        { label: 'Starfield', value: 'starfield' },
      ],
    },
    {
      key: 'count',
      label: 'Particle Count',
      type: 'number',
      group: 'basic',
      defaultValue: 140,
      min: 20,
      max: 400,
      step: 5,
    },
    {
      key: 'particleSize',
      label: 'Base Size',
      type: 'number',
      group: 'basic',
      defaultValue: 6,
      min: 1.5,
      max: 24,
      step: 0.5,
      unit: 'px',
    },
    {
      key: 'speed',
      label: 'Speed',
      type: 'number',
      group: 'basic',
      defaultValue: 1.0,
      min: 0.1,
      max: 4,
      step: 0.05,
    },
    {
      key: 'spread',
      label: 'Spread',
      type: 'number',
      group: 'advanced',
      defaultValue: 0.9,
      min: 0.2,
      max: 1.2,
      step: 0.05,
    },
    {
      key: 'connectLines',
      label: 'Constellation Lines',
      type: 'boolean',
      group: 'advanced',
      defaultValue: false,
    },
    {
      key: 'connectDistance',
      label: 'Link Distance',
      type: 'number',
      group: 'advanced',
      defaultValue: 95,
      min: 30,
      max: 220,
      step: 5,
      unit: 'px',
    },
  ],
  defaultTransform: {
    width: 1100,
    height: 620,
  },
  draw({ ctx, layer, frame, time, width, height, getBins }) {
    const p = layer.params;
    const count = Math.max(10, Math.min(500, Math.round(Number(p.count ?? 140))));
    const layout = String(p.layout ?? 'radial');
    const baseSize = Math.max(1, Number(p.particleSize ?? 6));
    const speed = Math.max(0.05, Number(p.speed ?? 1));
    const spread = Math.max(0.1, Number(p.spread ?? 0.9));
    const connectLines = Boolean(p.connectLines);
    const connectDist = Math.max(20, Number(p.connectDistance ?? 95));

    const rng = createSeededRng(layer.seed || 1337);
    const bins = getBins(32);
    const energy = Math.min(1.2, (frame.bass * 0.6 + frame.energy * 0.4) * layer.audio.sensitivity);
    const maxR = Math.min(width, height) * 0.5 * spread;

    const coords: Array<{ x: number; y: number; r: number; alpha: number; freqT: number }> = [];

    for (let i = 0; i < count; i++) {
      const s1 = rng();
      const s2 = rng();
      const s3 = rng();
      const s4 = rng();
      const binIdx = Math.floor(s3 * bins.length);
      const binVal = Math.min(1.2, bins[binIdx]);
      const freqT = binIdx / Math.max(1, bins.length - 1);

      let x = 0;
      let y = 0;
      let life = 0;

      if (layout === 'rising') {
        const cycle = (s2 + time * speed * (0.12 + s4 * 0.18)) % 1;
        life = cycle;
        const sway = Math.sin(time * speed * 1.4 + s1 * Math.PI * 2) * (18 + binVal * 26);
        x = (s1 - 0.5) * width * spread + sway;
        y = height * 0.5 - cycle * height;
      } else if (layout === 'starfield') {
        const angle = s1 * Math.PI * 2;
        const z = ((s2 - time * speed * (0.22 + s4 * 0.18)) % 1 + 1) % 1;
        life = 1 - z;
        const dist = (1 / (z + 0.18) - 0.8) * maxR * 0.35;
        x = Math.cos(angle) * dist * (width / Math.max(1, Math.min(width, height))) * 0.7;
        y = Math.sin(angle) * dist;
      } else {
        // radial burst
        const angle = s1 * Math.PI * 2 + time * speed * 0.15 * (s4 > 0.5 ? 1 : -1);
        const cycle = (s2 + time * speed * (0.15 + s4 * 0.25)) % 1;
        life = cycle;
        const r = (0.15 + cycle * 0.9 + binVal * 0.22 + energy * 0.14) * maxR;
        x = Math.cos(angle) * r;
        y = Math.sin(angle) * r;
      }

      const fade = Math.sin(life * Math.PI);
      const r = Math.max(1, baseSize * (0.45 + s4 * 0.65) * (0.55 + binVal * 1.05));
      const alpha = Math.max(0.08, Math.min(1, fade * (0.45 + binVal * 0.6)));
      coords.push({ x, y, r, alpha, freqT });
    }

    const singlePaint =
      layer.appearance.colorMode === 'frequency'
        ? null
        : resolvePaint(ctx, layer.appearance, width, height);

    const prevAlpha = ctx.globalAlpha;

    if (connectLines) {
      const distSq = connectDist * connectDist;
      ctx.lineWidth = 1;
      ctx.strokeStyle = singlePaint ?? resolvePaint(ctx, layer.appearance, width, height, 0.5);
      for (let i = 0; i < coords.length; i++) {
        for (let j = i + 1; j < coords.length; j++) {
          const dx = coords[i].x - coords[j].x;
          const dy = coords[i].y - coords[j].y;
          const d2 = dx * dx + dy * dy;
          if (d2 < distSq) {
            const strength = 1 - Math.sqrt(d2) / connectDist;
            ctx.globalAlpha = prevAlpha * strength * 0.35;
            ctx.beginPath();
            ctx.moveTo(coords[i].x, coords[i].y);
            ctx.lineTo(coords[j].x, coords[j].y);
            ctx.stroke();
          }
        }
      }
    }

    for (let i = 0; i < coords.length; i++) {
      const c = coords[i];
      ctx.globalAlpha = prevAlpha * c.alpha;
      ctx.fillStyle = singlePaint ?? resolvePaint(ctx, layer.appearance, width, height, c.freqT);
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = prevAlpha;
  },
};
