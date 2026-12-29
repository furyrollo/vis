import type { Project } from '../types/project';
import {
  createDefaultProject,
  createTextLayer,
  createVisualizerLayer,
} from './defaults';

export interface PresetDefinition {
  id: string;
  name: string;
  category: string;
  description: string;
  accent: string;
  build: () => Project;
}

function makeBase(name: string, width = 1920, height = 1080): Project {
  const p = createDefaultProject();
  p.name = name;
  p.width = width;
  p.height = height;
  p.layers = [];
  return p;
}

export const BUILT_IN_PRESETS: PresetDefinition[] = [
  {
    id: 'neon-spectrum',
    name: 'Neon Spectrum',
    category: 'Electronic',
    description: 'Vibrant neon bars with subtle glow on deep indigo',
    accent: '#38bdf8',
    build: () => {
      const p = makeBase('Neon Spectrum');
      const bars = createVisualizerLayer('bars', p.width, p.height, 'Spectrum Bars');
      bars.transform.y = p.height * 0.65;
      bars.transform.width = 1320;
      bars.transform.height = 360;
      bars.appearance.colorMode = 'gradient';
      bars.appearance.gradient = {
        type: 'linear',
        angle: 0,
        stops: [
          { offset: 0, color: '#22d3ee' },
          { offset: 0.5, color: '#818cf8' },
          { offset: 1, color: '#f472b6' },
        ],
      };
      bars.appearance.glow = 22;
      bars.appearance.glowColor = '#818cf8';
      bars.params = { ...bars.params, barCount: 72, barGap: 5, barRadius: 8, capEnabled: true };
      const title = createTextLayer('title', p.width, p.height);
      title.transform.y = p.height * 0.25;
      const artist = createTextLayer('artist', p.width, p.height);
      artist.transform.y = p.height * 0.34;
      p.layers = [bars, title, artist];
      return p;
    },
  },
  {
    id: 'cyber-ring',
    name: 'Cyber Ring',
    category: 'Bass / Trap',
    description: 'Circular bars with seeded radial particles',
    accent: '#ec4899',
    build: () => {
      const p = makeBase('Cyber Ring');
      p.background.gradient = {
        type: 'radial',
        angle: 0,
        stops: [
          { offset: 0, color: '#2e1065' },
          { offset: 0.6, color: '#09090b' },
          { offset: 1, color: '#020617' },
        ],
      };
      const parts = createVisualizerLayer('particles', p.width, p.height, 'Spark Particles');
      parts.transform.y = p.height * 0.5;
      parts.transform.width = 1500;
      parts.transform.height = 900;
      parts.appearance.colorMode = 'frequency';
      parts.appearance.frequencyPalette = 'cyberpunk';
      parts.appearance.glow = 12;
      parts.params = { ...parts.params, count: 120, layout: 'radial', particleSize: 5 };

      const ring = createVisualizerLayer('circular-bars', p.width, p.height, 'Radial Bars');
      ring.transform.y = p.height * 0.5;
      ring.transform.width = 720;
      ring.transform.height = 720;
      ring.appearance.colorMode = 'gradient';
      ring.appearance.gradient = {
        type: 'linear',
        angle: 45,
        stops: [
          { offset: 0, color: '#06b6d4' },
          { offset: 1, color: '#ec4899' },
        ],
      };
      ring.appearance.glow = 24;
      ring.appearance.glowColor = '#ec4899';
      ring.audio.bassPulse = 0.28;

      const title = createTextLayer('title', p.width, p.height);
      title.transform.y = p.height * 0.48;
      title.fontSize = 52;
      const artist = createTextLayer('artist', p.width, p.height);
      artist.transform.y = p.height * 0.54;
      artist.fontSize = 24;
      p.layers = [parts, ring, title, artist];
      return p;
    },
  },
  {
    id: 'sunset-mirror',
    name: 'Sunset Mirror',
    category: 'Pop / Chill',
    description: 'Warm mirrored bars with soft golden glow',
    accent: '#fb923c',
    build: () => {
      const p = makeBase('Sunset Mirror');
      p.background.gradient = {
        type: 'linear',
        angle: 135,
        stops: [
          { offset: 0, color: '#1a0b2e' },
          { offset: 0.5, color: '#3b1138' },
          { offset: 1, color: '#0f172a' },
        ],
      };
      const mb = createVisualizerLayer('mirrored-bars', p.width, p.height, 'Mirror Bars');
      mb.transform.y = p.height * 0.58;
      mb.transform.width = 1380;
      mb.transform.height = 380;
      mb.appearance.colorMode = 'gradient';
      mb.appearance.gradient = {
        type: 'linear',
        angle: 0,
        stops: [
          { offset: 0, color: '#fb7185' },
          { offset: 0.5, color: '#fb923c' },
          { offset: 1, color: '#fde047' },
        ],
      };
      mb.appearance.glow = 20;
      mb.appearance.glowColor = '#fb923c';
      const title = createTextLayer('title', p.width, p.height);
      title.transform.y = p.height * 0.22;
      title.color = '#fff7ed';
      p.layers = [mb, title];
      return p;
    },
  },
  {
    id: 'midnight-wave',
    name: 'Midnight Wave',
    category: 'Ambient / Lo-Fi',
    description: 'Smooth filled wave with gentle trails',
    accent: '#818cf8',
    build: () => {
      const p = makeBase('Midnight Wave');
      p.background.color = '#060814';
      p.background.type = 'color';
      const wave = createVisualizerLayer('filled-wave', p.width, p.height, 'Area Wave');
      wave.transform.y = p.height * 0.62;
      wave.transform.width = 1760;
      wave.transform.height = 420;
      wave.appearance.colorMode = 'gradient';
      wave.appearance.gradient = {
        type: 'linear',
        angle: 0,
        stops: [
          { offset: 0, color: '#38bdf8' },
          { offset: 1, color: '#a78bfa' },
        ],
      };
      wave.appearance.trails = 0.45;
      wave.appearance.glow = 18;
      wave.params = { ...wave.params, mirrored: true, fillOpacity: 0.32, strokeWidth: 4 };
      const title = createTextLayer('title', p.width, p.height);
      title.transform.y = p.height * 0.24;
      const artist = createTextLayer('artist', p.width, p.height);
      artist.transform.y = p.height * 0.32;
      p.layers = [wave, title, artist];
      return p;
    },
  },
  {
    id: 'oscilloscope-pro',
    name: 'Oscilloscope',
    category: 'Synth / Tech',
    description: 'Crisp mint waveform line on dark matte background',
    accent: '#34d399',
    build: () => {
      const p = makeBase('Oscilloscope');
      p.background.type = 'color';
      p.background.color = '#04110f';
      const line = createVisualizerLayer('line', p.width, p.height, 'Waveform');
      line.transform.y = p.height * 0.56;
      line.transform.width = 1520;
      line.transform.height = 380;
      line.appearance.colorMode = 'solid';
      line.appearance.color = '#34d399';
      line.appearance.glow = 20;
      line.appearance.glowColor = '#10b981';
      line.appearance.trails = 0.55;
      line.params = { ...line.params, mode: 'waveform', points: 140, lineWidth: 5, baseline: true };
      const title = createTextLayer('title', p.width, p.height);
      title.transform.y = p.height * 0.22;
      title.color = '#d1fae5';
      p.layers = [line, title];
      return p;
    },
  },
  {
    id: 'halo-pulse',
    name: 'Halo Pulse',
    category: 'EDM / House',
    description: 'Organic circular waveform ring with dual glow',
    accent: '#60a5fa',
    build: () => {
      const p = makeBase('Halo Pulse');
      p.background.gradient = {
        type: 'radial',
        angle: 0,
        stops: [
          { offset: 0, color: '#0c2340' },
          { offset: 1, color: '#020617' },
        ],
      };
      const ring1 = createVisualizerLayer('circular-line', p.width, p.height, 'Outer Halo');
      ring1.transform.y = p.height * 0.5;
      ring1.transform.width = 760;
      ring1.transform.height = 760;
      ring1.appearance.colorMode = 'gradient';
      ring1.appearance.gradient = {
        type: 'linear',
        angle: 90,
        stops: [
          { offset: 0, color: '#38bdf8' },
          { offset: 1, color: '#c084fc' },
        ],
      };
      ring1.appearance.glow = 30;
      ring1.appearance.trails = 0.5;
      ring1.audio.bassPulse = 0.25;

      const title = createTextLayer('title', p.width, p.height);
      title.transform.y = p.height * 0.48;
      title.fontSize = 48;
      const artist = createTextLayer('artist', p.width, p.height);
      artist.transform.y = p.height * 0.54;
      artist.fontSize = 22;
      p.layers = [ring1, title, artist];
      return p;
    },
  },
  {
    id: 'led-matrix',
    name: 'LED Matrix',
    category: 'Retro / Hip-Hop',
    description: 'Classic studio dot-matrix equalizer',
    accent: '#f59e0b',
    build: () => {
      const p = makeBase('LED Matrix');
      p.background.type = 'color';
      p.background.color = '#0c0a09';
      const dots = createVisualizerLayer('dots', p.width, p.height, 'LED Matrix');
      dots.transform.y = p.height * 0.6;
      dots.transform.width = 1380;
      dots.transform.height = 420;
      dots.appearance.colorMode = 'frequency';
      dots.appearance.frequencyPalette = 'fire';
      dots.appearance.glow = 14;
      dots.appearance.glowColor = '#f59e0b';
      dots.params = { ...dots.params, mode: 'matrix', columns: 42, rows: 14, dotSize: 0.78, spacing: 6 };
      const title = createTextLayer('title', p.width, p.height);
      title.transform.y = p.height * 0.22;
      title.color = '#fef3c7';
      p.layers = [dots, title];
      return p;
    },
  },
  {
    id: 'starfield-drift',
    name: 'Starfield Drift',
    category: 'Space / Synthwave',
    description: 'Deep space starfield rushing to the beat',
    accent: '#a78bfa',
    build: () => {
      const p = makeBase('Starfield Drift');
      p.background.gradient = {
        type: 'radial',
        angle: 0,
        stops: [
          { offset: 0, color: '#1e1b4b' },
          { offset: 1, color: '#000000' },
        ],
      };
      const stars = createVisualizerLayer('particles', p.width, p.height, 'Stars');
      stars.transform.y = p.height * 0.5;
      stars.transform.width = 1920;
      stars.transform.height = 1080;
      stars.appearance.colorMode = 'frequency';
      stars.appearance.frequencyPalette = 'ocean';
      stars.appearance.glow = 10;
      stars.params = { ...stars.params, layout: 'starfield', count: 220, particleSize: 6, speed: 1.2 };

      const line = createVisualizerLayer('line', p.width, p.height, 'Horizon Line');
      line.transform.y = p.height * 0.72;
      line.transform.width = 1200;
      line.transform.height = 180;
      line.appearance.colorMode = 'solid';
      line.appearance.color = '#c4b5fd';
      line.appearance.glow = 20;
      line.params = { ...line.params, mode: 'spectrum', lineWidth: 4 };

      const title = createTextLayer('title', p.width, p.height);
      title.transform.y = p.height * 0.3;
      p.layers = [stars, line, title];
      return p;
    },
  },
  {
    id: 'vertical-reels',
    name: 'Vertical Reels',
    category: 'Shorts / TikTok',
    description: '9:16 portrait layout ready for Reels and Shorts',
    accent: '#f43f5e',
    build: () => {
      const p = makeBase('Vertical Reels', 1080, 1920);
      p.background.gradient = {
        type: 'linear',
        angle: 180,
        stops: [
          { offset: 0, color: '#09090b' },
          { offset: 0.5, color: '#1f1135' },
          { offset: 1, color: '#09090b' },
        ],
      };
      const ring = createVisualizerLayer('circular-bars', p.width, p.height, 'Center Ring');
      ring.transform.x = p.width * 0.5;
      ring.transform.y = p.height * 0.48;
      ring.transform.width = 760;
      ring.transform.height = 760;
      ring.appearance.colorMode = 'gradient';
      ring.appearance.gradient = {
        type: 'linear',
        angle: 0,
        stops: [
          { offset: 0, color: '#f43f5e' },
          { offset: 1, color: '#fb923c' },
        ],
      };
      ring.appearance.glow = 24;

      const bars = createVisualizerLayer('mirrored-bars', p.width, p.height, 'Bottom Wave');
      bars.transform.x = p.width * 0.5;
      bars.transform.y = p.height * 0.8;
      bars.transform.width = 860;
      bars.transform.height = 180;
      bars.appearance.colorMode = 'solid';
      bars.appearance.color = '#fda4af';
      bars.params = { ...bars.params, barCount: 48, barGap: 4 };

      const title = createTextLayer('title', p.width, p.height);
      title.transform.y = p.height * 0.16;
      title.fontSize = 68;
      const artist = createTextLayer('artist', p.width, p.height);
      artist.transform.y = p.height * 0.21;
      artist.fontSize = 32;
      p.layers = [ring, bars, title, artist];
      return p;
    },
  },
  {
    id: 'square-podcast',
    name: 'Square Audio',
    category: 'Instagram / Podcast',
    description: '1080×1080 clean square audiogram style',
    accent: '#2dd4bf',
    build: () => {
      const p = makeBase('Square Audio', 1080, 1080);
      p.background.gradient = {
        type: 'linear',
        angle: 135,
        stops: [
          { offset: 0, color: '#0f172a' },
          { offset: 1, color: '#134e4a' },
        ],
      };
      const mb = createVisualizerLayer('mirrored-bars', p.width, p.height, 'Voice Bars');
      mb.transform.x = p.width * 0.5;
      mb.transform.y = p.height * 0.62;
      mb.transform.width = 820;
      mb.transform.height = 240;
      mb.appearance.colorMode = 'solid';
      mb.appearance.color = '#2dd4bf';
      mb.appearance.glow = 12;
      mb.params = { ...mb.params, barCount: 44, barGap: 6, barRadius: 12 };
      const title = createTextLayer('title', p.width, p.height);
      title.transform.y = p.height * 0.3;
      title.fontSize = 64;
      const artist = createTextLayer('artist', p.width, p.height);
      artist.transform.y = p.height * 0.38;
      artist.fontSize = 28;
      p.layers = [mb, title, artist];
      return p;
    },
  },
  {
    id: 'rainbow-overlay',
    name: 'Rainbow Transparent',
    category: 'Overlay / Alpha',
    description: 'Transparent background rainbow bars ready for video editors',
    accent: '#38bdf8',
    build: () => {
      const p = makeBase('Rainbow Overlay');
      p.background.type = 'transparent';
      const bars = createVisualizerLayer('bars', p.width, p.height, 'Rainbow Bars');
      bars.transform.y = p.height * 0.72;
      bars.transform.width = 1440;
      bars.transform.height = 320;
      bars.appearance.colorMode = 'frequency';
      bars.appearance.frequencyPalette = 'rainbow';
      bars.appearance.glow = 14;
      bars.appearance.glowColor = '#ffffff';
      bars.params = { ...bars.params, barCount: 64, barGap: 5, barRadius: 10 };
      p.layers = [bars];
      return p;
    },
  },
  {
    id: 'minimal-white',
    name: 'Minimal Mono',
    category: 'Minimal',
    description: 'Clean high-contrast monochrome bars with crisp edges',
    accent: '#e4e4e7',
    build: () => {
      const p = makeBase('Minimal Mono');
      p.background.type = 'color';
      p.background.color = '#09090b';
      const bars = createVisualizerLayer('bars', p.width, p.height, 'Mono Bars');
      bars.transform.y = p.height * 0.6;
      bars.transform.width = 1000;
      bars.transform.height = 240;
      bars.appearance.colorMode = 'solid';
      bars.appearance.color = '#f4f4f5';
      bars.appearance.glow = 0;
      bars.params = { ...bars.params, barCount: 48, barGap: 8, barRadius: 2, align: 'center' };
      const title = createTextLayer('title', p.width, p.height);
      title.transform.y = p.height * 0.34;
      title.fontWeight = '700';
      title.fontSize = 56;
      title.letterSpacing = 6;
      title.text = 'MONOCHROME';
      p.layers = [bars, title];
      return p;
    },
  },
  {
    id: 'constellation-mesh',
    name: 'Constellation',
    category: 'Ambient / Chill',
    description: 'Connected seeded particles forming glowing audio constellations',
    accent: '#67e8f9',
    build: () => {
      const p = makeBase('Constellation');
      p.background.gradient = {
        type: 'linear',
        angle: 160,
        stops: [
          { offset: 0, color: '#020617' },
          { offset: 1, color: '#0f172a' },
        ],
      };
      const mesh = createVisualizerLayer('particles', p.width, p.height, 'Constellation');
      mesh.transform.y = p.height * 0.5;
      mesh.transform.width = 1540;
      mesh.transform.height = 820;
      mesh.appearance.colorMode = 'solid';
      mesh.appearance.color = '#67e8f9';
      mesh.appearance.glow = 14;
      mesh.params = {
        ...mesh.params,
        layout: 'rising',
        count: 95,
        particleSize: 5,
        connectLines: true,
        connectDistance: 120,
        speed: 0.7,
      };
      const title = createTextLayer('title', p.width, p.height);
      title.transform.y = p.height * 0.5;
      title.fontSize = 68;
      p.layers = [mesh, title];
      return p;
    },
  },
  {
    id: 'ring-beads',
    name: 'Orbital Beads',
    category: 'Electronic / Chill',
    description: 'Floating circular dot ring with soft ocean palette',
    accent: '#22d3ee',
    build: () => {
      const p = makeBase('Orbital Beads');
      p.background.gradient = {
        type: 'radial',
        angle: 0,
        stops: [
          { offset: 0, color: '#083344' },
          { offset: 1, color: '#020617' },
        ],
      };
      const dots = createVisualizerLayer('dots', p.width, p.height, 'Orbital Dots');
      dots.transform.y = p.height * 0.5;
      dots.transform.width = 780;
      dots.transform.height = 780;
      dots.appearance.colorMode = 'frequency';
      dots.appearance.frequencyPalette = 'ocean';
      dots.appearance.glow = 18;
      dots.params = { ...dots.params, mode: 'ring', columns: 60, dotSize: 0.9 };
      const title = createTextLayer('title', p.width, p.height);
      title.transform.y = p.height * 0.48;
      title.fontSize = 48;
      const artist = createTextLayer('artist', p.width, p.height);
      artist.transform.y = p.height * 0.54;
      artist.fontSize = 24;
      p.layers = [dots, title, artist];
      return p;
    },
  },
];
