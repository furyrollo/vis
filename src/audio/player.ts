/**
 * Web Audio playback engine backed by a decoded AudioBuffer.
 * Preview visualization NEVER uses AnalyserNode — it reads the exact same
 * offline FFT function on the mono PCM extracted from this AudioBuffer,
 * keeping preview and export 1:1 identical.
 */
export class AudioPlayer {
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;
  private buffer: AudioBuffer | null = null;
  private startedAtCtxTime = 0;
  private startOffset = 0;
  private playing = false;
  private volume = 0.85;
  private trimStart = 0;
  private trimEnd = 0;
  private onEndedCb: (() => void) | null = null;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = this.volume;
      this.gain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  async decodeFile(file: File): Promise<AudioBuffer> {
    const ctx = this.ensureContext();
    const arrayBuffer = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    this.setBuffer(decoded);
    return decoded;
  }

  setBuffer(buffer: AudioBuffer): void {
    this.stopSource();
    this.buffer = buffer;
    this.trimStart = 0;
    this.trimEnd = buffer.duration;
    this.startOffset = 0;
    this.playing = false;
  }

  getBuffer(): AudioBuffer | null {
    return this.buffer;
  }

  setTrim(start: number, end: number): void {
    const dur = this.buffer?.duration ?? 0;
    this.trimStart = Math.max(0, Math.min(start, dur));
    this.trimEnd = Math.max(this.trimStart, Math.min(end, dur));
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.gain) this.gain.gain.value = this.volume;
  }

  setOnEnded(cb: (() => void) | null): void {
    this.onEndedCb = cb;
  }

  private stopSource(): void {
    if (this.source) {
      this.source.onended = null;
      try {
        this.source.stop();
      } catch {
        // already stopped
      }
      this.source.disconnect();
      this.source = null;
    }
  }

  async play(fromTime?: number): Promise<void> {
    if (!this.buffer) return;
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    this.stopSource();

    const target = fromTime !== undefined ? fromTime : this.startOffset;
    const clampedStart =
      target < this.trimStart || target >= this.trimEnd - 0.05 ? this.trimStart : target;
    const remaining = Math.max(0, this.trimEnd - clampedStart);
    if (remaining <= 0.01) return;

    const src = ctx.createBufferSource();
    src.buffer = this.buffer;
    src.connect(this.gain!);
    src.onended = () => {
      if (this.source === src && this.playing) {
        this.playing = false;
        this.startOffset = this.trimStart;
        this.onEndedCb?.();
      }
    };

    this.source = src;
    this.startOffset = clampedStart;
    this.startedAtCtxTime = ctx.currentTime;
    this.playing = true;
    src.start(0, clampedStart, remaining);
  }

  pause(): number {
    if (!this.playing) return this.startOffset;
    const t = this.getCurrentTime();
    this.stopSource();
    this.startOffset = t;
    this.playing = false;
    return t;
  }

  seek(time: number): void {
    const dur = this.buffer?.duration ?? 0;
    const clamped = Math.max(0, Math.min(dur, time));
    this.startOffset = clamped;
    if (this.playing) {
      void this.play(clamped);
    }
  }

  getCurrentTime(): number {
    if (!this.playing || !this.ctx) return this.startOffset;
    const elapsed = Math.max(0, this.ctx.currentTime - this.startedAtCtxTime);
    const t = this.startOffset + elapsed;
    return Math.min(this.trimEnd || this.buffer?.duration || t, t);
  }

  isPlaying(): boolean {
    return this.playing;
  }

  dispose(): void {
    this.stopSource();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

export const audioPlayer = new AudioPlayer();
