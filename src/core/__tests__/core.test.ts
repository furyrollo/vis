import { describe, expect, it } from 'vitest';
import { createSeededRng, hashSeed, seededValue } from '../random';
import {
  computeAudioFrameAt,
  computeRawAudioFrame,
  fft,
  generateSampleAudioFrame,
  sampleFrequencyBins,
  type PcmAudioData,
} from '../fft';
import { createDefaultProject, createVisualizerLayer } from '../defaults';
import { render } from '../renderer';
import { STYLES } from '../../styles';
import { BUILT_IN_PRESETS } from '../presets';
import { encodeWavFromChannels } from '../wav';

function createMockCtx() {
  const calls: string[] = [];
  const gradientStub = { addColorStop: () => {} };
  const ctx = {
    save: () => calls.push('save'),
    restore: () => calls.push('restore'),
    clearRect: () => calls.push('clearRect'),
    fillRect: () => calls.push('fillRect'),
    beginPath: () => calls.push('beginPath'),
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    quadraticCurveTo: () => {},
    arc: () => {},
    rect: () => {},
    roundRect: () => {},
    clip: () => {},
    fill: () => calls.push('fill'),
    stroke: () => calls.push('stroke'),
    translate: () => {},
    rotate: () => {},
    scale: () => {},
    fillText: () => calls.push('fillText'),
    strokeText: () => {},
    drawImage: () => {},
    createLinearGradient: () => gradientStub,
    createRadialGradient: () => gradientStub,
    set fillStyle(_v: unknown) {},
    set strokeStyle(_v: unknown) {},
    set globalAlpha(_v: number) {},
    set globalCompositeOperation(_v: string) {},
    set shadowBlur(_v: number) {},
    set shadowColor(_v: string) {},
    set shadowOffsetX(_v: number) {},
    set shadowOffsetY(_v: number) {},
    set lineWidth(_v: number) {},
    set lineCap(_v: string) {},
    set lineJoin(_v: string) {},
    set font(_v: string) {},
    set textAlign(_v: string) {},
    set textBaseline(_v: string) {},
    set letterSpacing(_v: string) {},
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

describe('Core Architecture', () => {
  it('seeded RNG produces repeatable sequences', () => {
    const a = createSeededRng(12345);
    const b = createSeededRng(12345);
    const seqA = Array.from({ length: 10 }, () => a());
    const seqB = Array.from({ length: 10 }, () => b());
    expect(seqA).toEqual(seqB);
    expect(seededValue(42, 7)).toBe(seededValue(42, 7));
    expect(hashSeed(1, 2, 3)).toBe(hashSeed(1, 2, 3));
  });

  it('FFT identifies a 440 Hz sine wave peak accurately', () => {
    const fftSize = 2048;
    const sampleRate = 44100;
    const freq = 440;
    const samples = new Float32Array(sampleRate);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = Math.sin((2 * Math.PI * freq * i) / sampleRate);
    }
    const pcm: PcmAudioData = { samples, sampleRate, duration: 1 };
    const frame = computeRawAudioFrame(pcm, 0.5, fftSize);
    let peakBin = 0;
    let peakVal = -1;
    for (let i = 1; i < frame.spectrum.length; i++) {
      if (frame.spectrum[i] > peakVal) {
        peakVal = frame.spectrum[i];
        peakBin = i;
      }
    }
    const detectedHz = (peakBin * sampleRate) / fftSize;
    expect(Math.abs(detectedHz - freq)).toBeLessThan(30);
    expect(peakVal).toBeGreaterThan(0.8);
  });

  it('computeAudioFrameAt is deterministic at exact timestamps', () => {
    const sampleRate = 44100;
    const samples = new Float32Array(sampleRate);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = Math.sin((2 * Math.PI * 120 * i) / sampleRate) * 0.8;
    }
    const pcm: PcmAudioData = { samples, sampleRate, duration: 1 };
    const f1 = computeAudioFrameAt(pcm, 0.4, 0.65);
    const f2 = computeAudioFrameAt(pcm, 0.4, 0.65);
    expect(Array.from(f1.spectrum)).toEqual(Array.from(f2.spectrum));
    expect(f1.bass).toBeCloseTo(f2.bass, 6);
  });

  it('sampleFrequencyBins respects bin count and sensitivity', () => {
    const frame = generateSampleAudioFrame(1.5, 'balanced');
    const bins1 = sampleFrequencyBins(frame, 32, 40, 12000, 1);
    const bins2 = sampleFrequencyBins(frame, 32, 40, 12000, 2);
    expect(bins1.length).toBe(32);
    expect(bins2[4]).toBeGreaterThanOrEqual(bins1[4]);
  });

  it('fft() handles impulse cleanly', () => {
    const re = new Float32Array([1, 0, 0, 0, 0, 0, 0, 0]);
    const im = new Float32Array(8);
    fft(re, im);
    for (let i = 0; i < 8; i++) {
      expect(re[i]).toBeCloseTo(1, 5);
      expect(im[i]).toBeCloseTo(0, 5);
    }
  });
});

describe('Styles & Renderer', () => {
  it('registers all 8 required visualizer styles with settings schemas', () => {
    expect(STYLES.length).toBe(8);
    const ids = STYLES.map((s) => s.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'bars',
        'mirrored-bars',
        'line',
        'filled-wave',
        'circular-bars',
        'circular-line',
        'dots',
        'particles',
      ]),
    );
    for (const style of STYLES) {
      expect(style.settings.length).toBeGreaterThan(0);
    }
  });

  it('renders every visualizer style cleanly via pure render()', () => {
    const frame = generateSampleAudioFrame(2.2, 'drop');
    for (const style of STYLES) {
      const project = createDefaultProject();
      project.layers = [createVisualizerLayer(style.id, project.width, project.height)];
      const { ctx, calls } = createMockCtx();
      render(ctx, project, frame, 2.2);
      expect(calls).toContain('clearRect');
      expect(calls.some((c) => c === 'fill' || c === 'stroke')).toBe(true);
    }
  });

  it('transparent background mode skips background fillRect', () => {
    const project = createDefaultProject();
    project.background.type = 'transparent';
    project.layers = [];
    const { ctx, calls } = createMockCtx();
    render(ctx, project, generateSampleAudioFrame(0, 'balanced'), 0);
    expect(calls).toContain('clearRect');
    expect(calls).not.toContain('fillRect');
  });

  it('forceBackground transparent skips background even when project has solid background', () => {
    const project = createDefaultProject();
    project.background.type = 'color';
    project.background.color = '#123456';
    project.layers = [];
    const { ctx, calls } = createMockCtx();
    render(ctx, project, generateSampleAudioFrame(0, 'balanced'), 0, undefined, {
      forceBackground: { type: 'transparent' },
    });
    expect(calls).not.toContain('fillRect');
  });
});

describe('Presets & WAV Export', () => {
  it('provides at least 12 valid built-in presets that all render cleanly', () => {
    expect(BUILT_IN_PRESETS.length).toBeGreaterThanOrEqual(12);
    const frame = generateSampleAudioFrame(1.0, 'balanced');
    for (const preset of BUILT_IN_PRESETS) {
      const p = preset.build();
      expect(p.version).toBe(1);
      expect(p.width).toBeGreaterThan(0);
      expect(p.height).toBeGreaterThan(0);
      expect(p.layers.length).toBeGreaterThan(0);
      const { ctx } = createMockCtx();
      expect(() => render(ctx, p, frame, 1.0)).not.toThrow();
    }
  });

  it('encodes valid RIFF/WAVE header for PCM channels', () => {
    const sr = 44100;
    const ch0 = new Float32Array(sr);
    const ch1 = new Float32Array(sr);
    for (let i = 0; i < sr; i++) {
      ch0[i] = Math.sin((2 * Math.PI * 440 * i) / sr) * 0.5;
      ch1[i] = ch0[i];
    }
    const wav = encodeWavFromChannels([ch0, ch1], sr, 0, 1);
    const header = String.fromCharCode(wav[0], wav[1], wav[2], wav[3]);
    const waveTag = String.fromCharCode(wav[8], wav[9], wav[10], wav[11]);
    expect(header).toBe('RIFF');
    expect(waveTag).toBe('WAVE');
    expect(wav.byteLength).toBe(44 + sr * 2 * 2);
  });
});
