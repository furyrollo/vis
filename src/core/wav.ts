/**
 * Pure TypeScript 16-bit PCM WAV encoder for pairing with PNG sequence exports.
 */
export function encodeWavFromChannels(
  channels: Float32Array[],
  sampleRate: number,
  startTime = 0,
  endTime?: number,
): Uint8Array {
  const numChannels = Math.max(1, channels.length);
  const totalSamples = channels[0]?.length ?? 0;
  const startSample = Math.max(0, Math.min(totalSamples, Math.floor(startTime * sampleRate)));
  const endSample =
    endTime !== undefined
      ? Math.max(startSample, Math.min(totalSamples, Math.ceil(endTime * sampleRate)))
      : totalSamples;
  const numFrames = endSample - startSample;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = startSample; i < endSample; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] ?? 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Uint8Array(buffer);
}

export function extractAudioChannels(
  buffer: AudioBuffer,
): { channels: Float32Array[]; sampleRate: number } {
  const channels: Float32Array[] = [];
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    channels.push(new Float32Array(buffer.getChannelData(ch)));
  }
  return { channels, sampleRate: buffer.sampleRate };
}
