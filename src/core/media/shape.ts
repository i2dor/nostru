import type { Bytes } from './clean';

const BARS = 64; // NIP-A0: less than 100 are enough

// How loud it is along the way, for the drawing that everyone sees before they listen. 0 to 100.
export function barsOf(samples: Float32Array, count = BARS): number[] {
  const step = samples.length / count;
  const loud = Array.from({ length: count }, (_, i) => {
    let sum = 0;
    const from = Math.floor(i * step), to = Math.max(from + 1, Math.floor((i + 1) * step));
    for (let at = from; at < to && at < samples.length; at++) sum += samples[at] ** 2;
    return Math.sqrt(sum / (to - from));
  });
  const most = Math.max(...loud);
  return loud.map(bar => (most > 0 ? Math.round((bar / most) * 100) : 0));
}

export interface Shape { seconds: number; waveform: number[] }

// Opens the recording the way that listeners will. null when Chrome cannot: the post is fine without.
export async function shapeOf(bytes: Bytes): Promise<Shape | null> {
  try {
    const sound = await new OfflineAudioContext(1, 1, 16_000).decodeAudioData(bytes.slice().buffer);
    return { seconds: sound.duration, waveform: barsOf(sound.getChannelData(0)) };
  } catch {
    return null;
  }
}
