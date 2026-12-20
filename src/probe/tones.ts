import type { Note, Pcm } from "../sim/sound.ts";

export const TONE_COUNT = 19;
export const TONE_MARKER: Note = { hz: 1000, ms: 300 };
export const TONE_END: Note[] = [{ hz: 500, ms: 200 }, { hz: 2000, ms: 200 }];
export const TONE_FIRST_MS = 2000;
export const TONE_SLOT_MS = 3000;

export interface ToneCapture {
  markerAtMs: number | null;
  tones: Note[][];
  end: Note[];
  noise: number;
}

const FRAME_MS = 10;
const SAME_PITCH = 0.06;

type Frame = { loud: boolean; hz: number };

function frames(pcm: Pcm): { frames: Frame[]; noise: number } {
  const len = Math.round((pcm.rate * FRAME_MS) / 1000);
  const n = Math.floor(pcm.samples.length / len);
  const rms = Array.from({ length: n }, (_, f) => {
    let sum = 0;
    for (let i = f * len; i < (f + 1) * len; i++) sum += pcm.samples[i]! ** 2;
    return Math.sqrt(sum / len);
  });
  const sorted = [...rms].sort((a, b) => a - b);
  const noise = sorted[Math.floor(n * 0.2)] ?? 0;
  const peak = sorted[n - 1] ?? 0;
  const threshold = Math.max(noise * 6, peak * 0.03, 1e-4);
  const out = rms.map((r, f): Frame => {
    if (r < threshold) return { loud: false, hz: 0 };
    const from = f * len, to = Math.min(pcm.samples.length, from + 2 * len);
    const h = 0.3 * r;
    let armed = false, first = -1, last = -1, count = 0;
    for (let i = from + 1; i < to; i++) {
      const a = pcm.samples[i - 1]!, b = pcm.samples[i]!;
      if (b < -h) armed = true;
      if (armed && a <= 0 && b > 0) {
        const at = i - 1 + -a / (b - a);
        if (first < 0) first = at;
        last = at;
        count++;
        armed = false;
      }
    }
    return { loud: true, hz: count >= 2 ? ((count - 1) * pcm.rate) / (last - first) : 0 };
  });
  return { frames: out, noise };
}

function notesIn(fs: Frame[], from: number, to: number): Note[] {
  const notes: Note[] = [];
  for (let f = Math.max(0, from); f < Math.min(fs.length, to); f++) {
    const fr = fs[f]!;
    const hz = fr.loud ? fr.hz : 0;
    const cur = notes.at(-1);
    if (cur && (hz === 0 ? cur.hz === 0 : cur.hz > 0 && Math.abs(hz - cur.hz) / cur.hz < SAME_PITCH)) {
      if (hz > 0) cur.hz += (hz - cur.hz) / (cur.ms / FRAME_MS + 1);
      cur.ms += FRAME_MS;
    } else notes.push({ hz, ms: FRAME_MS });
  }
  const kept = notes.filter((n) => n.ms > FRAME_MS || n.hz === 0);
  while (kept[0]?.hz === 0) kept.shift();
  while (kept.at(-1)?.hz === 0) kept.pop();
  const merged: Note[] = [];
  for (const n of kept) {
    const prev = merged.at(-1);
    if (prev && (prev.hz === 0) === (n.hz === 0) && (n.hz === 0 || Math.abs(n.hz - prev.hz) / prev.hz < SAME_PITCH)) prev.ms += n.ms;
    else merged.push({ ...n });
  }
  return merged.map((n) => ({ hz: Math.round(n.hz / 10) * 10, ms: n.ms }));
}

// The page plays its marker, then TONE_COUNT tones TONE_SLOT_MS apart from
// TONE_FIRST_MS, then TONE_END; slots are cut relative to the marker's onset.
export function analyseTones(pcm: Pcm): ToneCapture {
  const { frames: fs, noise } = frames(pcm);
  const markerFrames = TONE_MARKER.ms / FRAME_MS / 2;
  let marker = -1;
  for (let f = 0; f + markerFrames < fs.length && marker < 0; f++) {
    const run = fs.slice(f, f + markerFrames);
    if (run.every((x) => x.loud && Math.abs(x.hz - TONE_MARKER.hz) / TONE_MARKER.hz < SAME_PITCH)) marker = f;
  }
  if (marker < 0) return { markerAtMs: null, tones: [], end: [], noise };
  const at = (ms: number) => marker + Math.round(ms / FRAME_MS);
  const slot = (startMs: number) => notesIn(fs, at(startMs - 200), at(startMs + TONE_SLOT_MS - 300));
  return {
    markerAtMs: marker * FRAME_MS,
    tones: Array.from({ length: TONE_COUNT }, (_, i) => slot(TONE_FIRST_MS + i * TONE_SLOT_MS)),
    end: slot(TONE_FIRST_MS + TONE_COUNT * TONE_SLOT_MS),
    noise,
  };
}
