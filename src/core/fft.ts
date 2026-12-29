import type { AudioFrame } from '../types/project';

export const DEFAULT_FFT_SIZE = 2048;

/**
 * In-place radix-2 Cooley-Tukey FFT.
 * re and im must have power-of-2 length.
 */
export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  if (n <= 1) return;

  // Bit-reversal permutation
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }

  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wlenRe = Math.cos(ang);
    const wlenIm = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      for (let j = 0; j < half; j++) {
        const uRe = re[i + j];
        const uIm = im[i + j];
        const vRe = re[i + j + half] * wRe - im[i + j + half] * wIm;
        const vIm = re[i + j + half] * wIm + im[i + j + half] * wRe;
        re[i + j] = uRe + vRe;
        im[i + j] = uIm + vIm;
        re[i + j + half] = uRe - vRe;
        im[i + j + half] = uIm - vIm;
        const nextWRe = wRe * wlenRe - wIm * wlenIm;
        wIm = wRe * wlenIm + wIm * wlenRe;
        wRe = nextWRe;
      }
    }
  }
}

const hannCache = new Map<number, Float32Array>();

function getHannWindow(size: number): Float32Array {
  let w = hannCache.get(size);
  if (!w) {
    w = new Float32Array(size);
    for (let i = 0; i < size; i++) {
      w[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (size - 1)));
    }
    hannCache.set(size, w);
  }
  return w;
}

/**
 * Decoded mono PCM samples used for exact-timestamp FFT analysis.
 * Easily transferable to Web Workers without needing AudioBuffer on the worker thread.
 */
export interface PcmAudioData {
  samples: Float32Array;
  sampleRate: number;
  duration: number;
}

export function extractMonoPcm(buffer: AudioBuffer): PcmAudioData {
  const { length, numberOfChannels, sampleRate, duration } = buffer;
  const mono = new Float32Array(length);
  if (numberOfChannels === 1) {
    mono.set(buffer.getChannelData(0));
  } else {
    for (let ch = 0; ch < numberOfChannels; ch++) {
      const data = buffer.getChannelData(ch);
      const scale = 1 / numberOfChannels;
      for (let i = 0; i < length; i++) {
        mono[i] += data[i] * scale;
      }
    }
  }
  return { samples: mono, sampleRate, duration };
}

function bandEnergy(
  spectrum: Float32Array,
  sampleRate: number,
  fftSize: number,
  minHz: number,
  maxHz: number,
): number {
  const binHz = sampleRate / fftSize;
  const start = Math.max(1, Math.floor(minHz / binHz));
  const end = Math.min(spectrum.length - 1, Math.ceil(maxHz / binHz));
  if (end <= start) return 0;
  let sum = 0;
  for (let i = start; i <= end; i++) {
    sum += spectrum[i];
  }
  return Math.min(1, sum / (end - start + 1));
}

/**
 * Compute raw AudioFrame directly from PCM data at an exact timestamp.
 * Both preview and export call this exact function so results match 1:1.
 */
export function computeRawAudioFrame(
  pcm: PcmAudioData,
  time: number,
  fftSize = DEFAULT_FFT_SIZE,
): AudioFrame {
  const { samples, sampleRate } = pcm;
  const half = fftSize >> 1;
  const re = new Float32Array(fftSize);
  const im = new Float32Array(fftSize);
  const window = getHannWindow(fftSize);

  const centerIdx = Math.floor(time * sampleRate);
  const startIdx = centerIdx - half;

  let rmsSum = 0;
  for (let i = 0; i < fftSize; i++) {
    const idx = startIdx + i;
    const s = idx >= 0 && idx < samples.length ? samples[idx] : 0;
    re[i] = s * window[i];
    rmsSum += s * s;
  }

  fft(re, im);

  const spectrum = new Float32Array(half);
  const minDb = -80;
  const maxDb = -10;
  const invDbRange = 1 / (maxDb - minDb);
  const norm = 2 / fftSize;

  for (let i = 0; i < half; i++) {
    const mag = Math.hypot(re[i], im[i]) * norm;
    const db = mag > 1e-7 ? 20 * Math.log10(mag) : minDb;
    const v = (db - minDb) * invDbRange;
    spectrum[i] = v < 0 ? 0 : v > 1 ? 1 : v;
  }

  // Waveform snapshot (512 samples centered around time)
  const waveLen = 512;
  const waveform = new Float32Array(waveLen);
  const waveStart = centerIdx - (waveLen >> 1);
  for (let i = 0; i < waveLen; i++) {
    const idx = waveStart + i;
    waveform[i] = idx >= 0 && idx < samples.length ? samples[idx] : 0;
  }

  const energy = Math.min(1, Math.sqrt(rmsSum / fftSize) * 2.5);
  const bass = bandEnergy(spectrum, sampleRate, fftSize, 20, 180);
  const mid = bandEnergy(spectrum, sampleRate, fftSize, 180, 2000);
  const high = bandEnergy(spectrum, sampleRate, fftSize, 2000, 16000);

  return {
    time,
    spectrum,
    sampleRate,
    fftSize,
    waveform,
    energy,
    bass,
    mid,
    high,
  };
}

/**
 * Compute smoothed AudioFrame deterministically at an exact timestamp by blending
 * a short causal window of past frames using exponential decay.
 * Because it depends only on (pcm, time, smoothing), seeking and exporting produce
 * identical frames with zero state drift.
 */
export function computeAudioFrameAt(
  pcm: PcmAudioData | null,
  time: number,
  smoothing = 0.65,
  fftSize = DEFAULT_FFT_SIZE,
): AudioFrame {
  if (!pcm) {
    return generateSampleAudioFrame(time, 'balanced', fftSize);
  }
  const s = Math.max(0, Math.min(0.95, smoothing));
  if (s <= 0.01) {
    return computeRawAudioFrame(pcm, time, fftSize);
  }

  // Deterministic causal EMA over up to 4 historical steps (~20ms apart)
  const stepDt = 0.022;
  const taps = s > 0.7 ? 5 : s > 0.4 ? 4 : 3;
  const current = computeRawAudioFrame(pcm, time, fftSize);
  const half = current.spectrum.length;
  const spec = new Float32Array(half);
  let totalWeight = 0;
  let bass = 0;
  let mid = 0;
  let high = 0;
  let energy = 0;

  for (let k = 0; k < taps; k++) {
    const w = Math.pow(s, k);
    const f = k === 0 ? current : computeRawAudioFrame(pcm, Math.max(0, time - k * stepDt), fftSize);
    for (let i = 0; i < half; i++) {
      spec[i] += f.spectrum[i] * w;
    }
    bass += f.bass * w;
    mid += f.mid * w;
    high += f.high * w;
    energy += f.energy * w;
    totalWeight += w;
  }

  const inv = 1 / totalWeight;
  for (let i = 0; i < half; i++) {
    spec[i] *= inv;
  }

  return {
    time,
    spectrum: spec,
    sampleRate: current.sampleRate,
    fftSize,
    waveform: current.waveform,
    energy: energy * inv,
    bass: bass * inv,
    mid: mid * inv,
    high: high * inv,
  };
}

/**
 * Sample logarithmically spaced frequency bins from an AudioFrame.
 */
export function sampleFrequencyBins(
  frame: AudioFrame,
  count: number,
  minFreq: number,
  maxFreq: number,
  sensitivity: number,
): Float32Array {
  const n = Math.max(1, Math.floor(count));
  const out = new Float32Array(n);
  const { spectrum, sampleRate, fftSize } = frame;
  const binHz = sampleRate / fftSize;
  const safeMin = Math.max(20, minFreq);
  const safeMax = Math.min(sampleRate * 0.48, Math.max(safeMin + 20, maxFreq));
  const logMin = Math.log10(safeMin);
  const logMax = Math.log10(safeMax);

  for (let i = 0; i < n; i++) {
    const f0 = Math.pow(10, logMin + ((logMax - logMin) * i) / n);
    const f1 = Math.pow(10, logMin + ((logMax - logMin) * (i + 1)) / n);
    const b0 = Math.max(1, Math.floor(f0 / binHz));
    const b1 = Math.min(spectrum.length - 1, Math.max(b0, Math.ceil(f1 / binHz)));
    let maxVal = 0;
    let sum = 0;
    let cnt = 0;
    for (let b = b0; b <= b1; b++) {
      const v = spectrum[b];
      if (v > maxVal) maxVal = v;
      sum += v;
      cnt++;
    }
    // Blend average and peak for crisp, musical response
    const raw = cnt > 0 ? maxVal * 0.65 + (sum / cnt) * 0.35 : 0;
    const val = raw * sensitivity;
    out[i] = val < 0 ? 0 : val > 1.25 ? 1.25 : val;
  }
  return out;
}

/**
 * Deterministic generated sample shape (used in thumbnail mode when no audio is loaded,
 * or for live idle preview so users immediately see their visualizer).
 */
export function generateSampleAudioFrame(
  time: number,
  shape: 'peak' | 'wave' | 'drop' | 'balanced' = 'balanced',
  fftSize = DEFAULT_FFT_SIZE,
): AudioFrame {
  const half = fftSize >> 1;
  const sampleRate = 44100;
  const spectrum = new Float32Array(half);
  const waveform = new Float32Array(512);

  for (let i = 0; i < half; i++) {
    const t = i / half;
    const logT = Math.log10(1 + t * 99) / 2;
    let base = 0;
    switch (shape) {
      case 'peak':
        base = Math.exp(-Math.pow((logT - 0.35) / 0.25, 2)) * 0.85 + Math.exp(-Math.pow((logT - 0.72) / 0.16, 2)) * 0.48;
        break;
      case 'drop':
        base = (1 - logT * 0.55) * 0.92 * (0.72 + 0.28 * Math.sin(logT * 18 + time * 1.4));
        break;
      case 'wave':
        base = 0.48 + 0.34 * Math.sin(logT * 12 + time * 1.8) + 0.12 * Math.cos(logT * 27 - time * 2.1);
        break;
      case 'balanced':
      default:
        base =
          0.7 * Math.exp(-logT * 2.1) +
          0.25 * Math.sin(logT * 20 + time * 3.2) * Math.sin(logT * 7 - time * 1.6) +
          0.16 * Math.sin(time * 4.5 + logT * 9);
        break;
    }
    const ripple = 0.08 * Math.sin(time * 5.2 + i * 0.13);
    spectrum[i] = Math.max(0.03, Math.min(1, base + ripple));
  }

  for (let i = 0; i < waveform.length; i++) {
    const p = i / waveform.length;
    waveform[i] =
      Math.sin(p * Math.PI * 10 + time * 6) * 0.45 +
      Math.sin(p * Math.PI * 22 - time * 4) * 0.25 +
      Math.sin(p * Math.PI * 4 + time * 2) * 0.2;
  }

  const pulse = 0.5 + 0.5 * Math.sin(time * 2.6 * Math.PI);
  return {
    time,
    spectrum,
    sampleRate,
    fftSize,
    waveform,
    energy: shape === 'drop' ? 0.85 : 0.52 + pulse * 0.22,
    bass: shape === 'drop' ? 0.92 : 0.48 + pulse * 0.32,
    mid: 0.45 + 0.18 * Math.sin(time * 3.1),
    high: 0.32 + 0.15 * Math.cos(time * 4.4),
  };
}
