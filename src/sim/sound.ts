export type Note = { hz: number; ms: number };

export type SoundEvent =
  | { atUs: number; kind: "clip"; sym: number; fromMs: number }
  | { atUs: number; kind: "halt" }
  | { atUs: number; kind: "tone"; notes: Note[]; muted: boolean };

export type Pcm = { rate: number; samples: Float32Array };

// Garmin doesn't publish what the built-in TONE_* sound like; these are
// stand-ins until the profile has facts.toneNotes (tools/tones.ts records
// the watch through the Mac's microphone).
const BEEP = (hz: number, ms = 120): Note[] => [{ hz, ms }];
export const TONE_NOTES: Record<number, Note[]> = {
  0: BEEP(2000, 30),
  1: [{ hz: 1500, ms: 100 }, { hz: 2000, ms: 150 }],
  2: [{ hz: 2000, ms: 100 }, { hz: 1500, ms: 150 }],
  3: [{ hz: 2400, ms: 80 }, { hz: 0, ms: 60 }, { hz: 2400, ms: 80 }],
  4: BEEP(3000, 200),
  5: BEEP(1000, 200),
  6: BEEP(2600, 400),
  7: [{ hz: 2400, ms: 150 }, { hz: 0, ms: 80 }, { hz: 2400, ms: 150 }],
  8: [{ hz: 2800, ms: 150 }, { hz: 0, ms: 80 }, { hz: 2800, ms: 150 }, { hz: 0, ms: 80 }, { hz: 2800, ms: 150 }],
  9: BEEP(1800, 150),
  10: BEEP(2200, 200),
  11: [{ hz: 3000, ms: 60 }, { hz: 3500, ms: 60 }, { hz: 4000, ms: 60 }],
  12: BEEP(2400, 250),
  13: BEEP(2400, 250),
  14: [{ hz: 1200, ms: 150 }, { hz: 800, ms: 300 }],
  15: [{ hz: 1500, ms: 100 }, { hz: 2000, ms: 100 }, { hz: 2500, ms: 200 }],
  16: BEEP(1500, 300),
  17: [{ hz: 1000, ms: 150 }, { hz: 0, ms: 80 }, { hz: 1000, ms: 150 }],
  18: BEEP(600, 300),
};

const [RIFF, WAVE, FMT, DATA] = ["RIFF", "WAVE", "fmt ", "data"].map((id) => new DataView(new TextEncoder().encode(id).buffer).getUint32(0));

export function decodeWav(file: Uint8Array): Pcm | null {
  const dv = new DataView(file.buffer, file.byteOffset, file.byteLength);
  if (file.byteLength < 12 || dv.getUint32(0) !== RIFF || dv.getUint32(8) !== WAVE) return null;
  let format = 0, channels = 0, rate = 0, bits = 0;
  let p = 12;
  while (p + 8 <= file.byteLength) {
    const id = dv.getUint32(p), size = dv.getUint32(p + 4, true), body = p + 8;
    if (id === FMT) {
      format = dv.getUint16(body, true);
      channels = dv.getUint16(body + 2, true);
      rate = dv.getUint32(body + 4, true);
      bits = dv.getUint16(body + 14, true);
    } else if (id === DATA) {
      if (format !== 1 || !channels || !rate || (bits !== 8 && bits !== 16)) return null;
      const bytesPerFrame = (bits / 8) * channels;
      const n = Math.floor(Math.min(size, file.byteLength - body) / bytesPerFrame);
      const samples = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        let sum = 0;
        for (let c = 0; c < channels; c++) {
          const at = body + i * bytesPerFrame + c * (bits / 8);
          sum += bits === 8 ? (dv.getUint8(at) - 128) / 128 : dv.getInt16(at, true) / 32768;
        }
        samples[i] = sum / channels;
      }
      return { rate, samples };
    }
    p = body + size + (size & 1);
  }
  return null;
}

const TONE_LEVEL = 0.25;

// One Audio.Output source at a time: a clip plays until it ends or the next
// clip or halt. Tones mix on top.
export function mixSoundtrack(events: SoundEvent[], fromUs: number, toUs: number, clip: (sym: number) => Pcm | null, rate = 22050): Float32Array {
  const out = new Float32Array(Math.max(0, Math.round(((toUs - fromUs) / 1e6) * rate)));
  const index = (us: number) => Math.round(((us - fromUs) / 1e6) * rate);
  const sources = events.filter((e) => e.kind !== "tone");
  sources.forEach((e, i) => {
    if (e.kind !== "clip") return;
    const pcm = clip(e.sym);
    if (!pcm) return;
    const start = index(e.atUs), next = sources[i + 1];
    const end = Math.min(out.length, next ? index(next.atUs) : out.length);
    const step = pcm.rate / rate, skip = (e.fromMs / 1000) * pcm.rate;
    for (let o = Math.max(0, start); o < end; o++) {
      const s = skip + (o - start) * step, k = Math.floor(s);
      if (k + 1 >= pcm.samples.length) break;
      out[o]! += pcm.samples[k]! + (pcm.samples[k + 1]! - pcm.samples[k]!) * (s - k);
    }
  });
  for (const e of events) {
    if (e.kind !== "tone" || e.muted) continue;
    let o = index(e.atUs);
    for (const n of e.notes) {
      const len = Math.round((n.ms / 1000) * rate);
      for (let i = 0; i < len; i++, o++) {
        if (o < 0 || o >= out.length || n.hz <= 0) continue;
        out[o]! += ((i * n.hz) / rate) % 1 < 0.5 ? TONE_LEVEL : -TONE_LEVEL;
      }
    }
  }
  return out;
}

const OPUS_GRANULE_RATE = 48000;

// Ogg Opus: the last page's granule position counts 48 kHz samples, less the
// header's pre-skip (RFC 7845).
export function oggOpusDurationUs(file: Uint8Array): number | undefined {
  const text = new TextDecoder("latin1").decode(file);
  const head = text.indexOf("OpusHead"), last = text.lastIndexOf("OggS");
  if (head < 0 || last < 0 || last + 14 > file.length) return undefined;
  const dv = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const granule = Number(dv.getBigUint64(last + 6, true));
  return ((granule - dv.getUint16(head + 10, true)) / OPUS_GRANULE_RATE) * 1e6;
}

export function encodeWav(samples: Float32Array, rate: number): Uint8Array {
  const buf = new Uint8Array(44 + samples.length * 2);
  const dv = new DataView(buf.buffer);
  const tag = (at: number, s: string) => [...s].forEach((ch, i) => dv.setUint8(at + i, ch.charCodeAt(0)));
  tag(0, "RIFF");
  dv.setUint32(4, 36 + samples.length * 2, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true);
  dv.setUint32(28, rate * 2, true);
  dv.setUint16(32, 2, true);
  dv.setUint16(34, 16, true);
  tag(36, "data");
  dv.setUint32(40, samples.length * 2, true);
  samples.forEach((v, i) => dv.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, v)) * 32767), true));
  return buf;
}
