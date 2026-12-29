import { useEffect, useMemo } from 'react';
import { Pause, Play, Scissors, Upload, Volume2 } from 'lucide-react';
import { audioPlayer } from '../audio/player';
import { extractMonoPcm } from '../core/fft';
import { useProjectStore } from '../store/useProjectStore';

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function Timeline() {
  const project = useProjectStore((s) => s.project);
  const audioBuffer = useProjectStore((s) => s.audioBuffer);
  const pcmData = useProjectStore((s) => s.pcmData);
  const isPlaying = useProjectStore((s) => s.isPlaying);
  const currentTime = useProjectStore((s) => s.currentTime);
  const volume = useProjectStore((s) => s.volume);
  const setAudioData = useProjectStore((s) => s.setAudioData);
  const setIsPlaying = useProjectStore((s) => s.setIsPlaying);
  const setCurrentTime = useProjectStore((s) => s.setCurrentTime);
  const setTrim = useProjectStore((s) => s.setTrim);
  const setVolume = useProjectStore((s) => s.setVolume);
  const showToast = useProjectStore((s) => s.showToast);

  useEffect(() => {
    audioPlayer.setOnEnded(() => {
      setIsPlaying(false);
      setCurrentTime(useProjectStore.getState().project.audioMeta?.trimStart ?? 0);
    });
    return () => audioPlayer.setOnEnded(null);
  }, [setIsPlaying, setCurrentTime]);

  const handleUpload = async (file: File) => {
    try {
      showToast(`Decoding ${file.name}…`);
      const buffer = await audioPlayer.decodeFile(file);
      const pcm = extractMonoPcm(buffer);
      setAudioData(file, buffer, pcm);
      audioPlayer.setTrim(0, buffer.duration);
      showToast(`Loaded "${file.name}" (${formatTime(buffer.duration)})`);
    } catch {
      showToast('Could not decode audio. Try MP3, WAV, M4A, or OGG.');
    }
  };

  const togglePlay = async () => {
    if (!audioBuffer) return;
    if (isPlaying) {
      const t = audioPlayer.pause();
      setIsPlaying(false);
      setCurrentTime(t);
    } else {
      await audioPlayer.play(currentTime);
      setIsPlaying(true);
    }
  };

  const duration = audioBuffer?.duration ?? 0;
  const trimStart = project.audioMeta?.trimStart ?? 0;
  const trimEnd = project.audioMeta?.trimEnd ?? duration;

  // Lightweight waveform bars for the timeline scrubber
  const waveBars = useMemo(() => {
    if (!pcmData) return [];
    const count = 120;
    const step = Math.max(1, Math.floor(pcmData.samples.length / count));
    const bars: number[] = [];
    for (let i = 0; i < count; i++) {
      let peak = 0;
      const start = i * step;
      const end = Math.min(pcmData.samples.length, start + step);
      const stride = Math.max(1, Math.floor((end - start) / 40));
      for (let j = start; j < end; j += stride) {
        const v = Math.abs(pcmData.samples[j]);
        if (v > peak) peak = v;
      }
      bars.push(Math.max(0.08, Math.min(1, peak)));
    }
    return bars;
  }, [pcmData]);

  return (
    <footer className="timeline">
      <div className="timeline-controls">
        <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
          <Upload size={14} />
          <span className="hide-sm">{audioBuffer ? 'Replace Audio' : 'Upload Audio'}</span>
          <input
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleUpload(f);
              e.target.value = '';
            }}
          />
        </label>

        <button
          className="btn btn-primary btn-icon"
          disabled={!audioBuffer}
          onClick={() => void togglePlay()}
          title={isPlaying ? 'Pause' : 'Play'}
          aria-label={isPlaying ? 'Pause' : 'Play'}
        >
          {isPlaying ? <Pause size={16} /> : <Play size={16} />}
        </button>

        <div className="timecode mono">
          {formatTime(currentTime)} <span className="muted">/ {formatTime(duration)}</span>
        </div>
      </div>

      <div className="timeline-track">
        {!audioBuffer ? (
          <div className="timeline-empty">
            No audio loaded — showing live sample shape. Upload MP3, WAV, M4A, or OGG (files stay 100% on your device).
          </div>
        ) : (
          <div className="scrubber-wrap">
            <div className="waveform-bg" aria-hidden>
              {waveBars.map((h, i) => {
                const pos = (i / waveBars.length) * duration;
                const inTrim = pos >= trimStart && pos <= trimEnd;
                const played = pos <= currentTime;
                return (
                  <span
                    key={i}
                    className={`wf-bar ${inTrim ? '' : 'is-trimmed'} ${played ? 'is-played' : ''}`}
                    style={{ height: `${Math.round(h * 100)}%` }}
                  />
                );
              })}
            </div>
            <input
              type="range"
              className="scrubber-range"
              min={0}
              max={duration}
              step={0.05}
              value={currentTime}
              onChange={(e) => {
                const t = Number(e.target.value);
                setCurrentTime(t);
                audioPlayer.seek(t);
              }}
              aria-label="Seek timeline"
            />
          </div>
        )}
      </div>

      <div className="timeline-right">
        {audioBuffer && (
          <div className="trim-controls" title="Trim export range (seconds)">
            <Scissors size={13} className="muted" />
            <input
              type="number"
              className="number-input compact"
              min={0}
              max={Math.max(0, trimEnd - 0.1)}
              step={0.5}
              value={Number(trimStart.toFixed(1))}
              onChange={(e) => {
                const s = Number(e.target.value);
                setTrim(s, trimEnd);
                audioPlayer.setTrim(s, trimEnd);
              }}
            />
            <span className="muted tiny">–</span>
            <input
              type="number"
              className="number-input compact"
              min={trimStart + 0.1}
              max={duration}
              step={0.5}
              value={Number(trimEnd.toFixed(1))}
              onChange={(e) => {
                const en = Number(e.target.value);
                setTrim(trimStart, en);
                audioPlayer.setTrim(trimStart, en);
              }}
            />
          </div>
        )}

        <div className="volume-wrap hide-sm">
          <Volume2 size={14} className="muted" />
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={volume}
            onChange={(e) => {
              const v = Number(e.target.value);
              setVolume(v);
              audioPlayer.setVolume(v);
            }}
            aria-label="Volume"
          />
        </div>
      </div>
    </footer>
  );
}
