export const RATE = 24000;
const TAU = 2 * Math.PI;
const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export function hz(name: string): number {
  const m = /^([A-G]#?)(\d)$/.exec(name);
  if (!m) throw new Error(`bad pitch ${name}`);
  return 440 * 2 ** ((NAMES.indexOf(m[1]!) + 12 * (Number(m[2]) + 1) - 69) / 12);
}

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return (s / 0xffffffff) * 2 - 1;
  };
}

type Kind = "lp" | "hp" | "bp" | "peak";
export function biquad(x: Float32Array, kind: Kind, f: number, q = 0.707, db = 0): Float32Array {
  const w = (TAU * f) / RATE, c = Math.cos(w), al = Math.sin(w) / (2 * q), a = 10 ** (db / 40);
  const [b0, b1, b2, a0, a1, a2] =
    kind === "lp" ? [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al]
    : kind === "hp" ? [(1 + c) / 2, -1 - c, (1 + c) / 2, 1 + al, -2 * c, 1 - al]
    : kind === "bp" ? [al, 0, -al, 1 + al, -2 * c, 1 - al]
    : [1 + al * a, -2 * c, 1 - al * a, 1 + al / a, -2 * c, 1 - al / a];
  const out = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i]!, y = (b0! * v + b1! * x1 + b2! * x2 - a1! * y1 - a2! * y2) / a0!;
    x2 = x1; x1 = v; y2 = y1; y1 = y; out[i] = y;
  }
  return out;
}

export function add(to: Float32Array, from: Float32Array, atSeconds: number, gain = 1) {
  const at = Math.round(atSeconds * RATE);
  for (let i = Math.max(0, -at); i < from.length && at + i < to.length; i++) to[at + i]! += from[i]! * gain;
}

// Karplus-Strong: a burst of noise as long as one wave, averaged round and round.
function pluck(f: number, seconds: number, seed: number): Float32Array {
  const next = rng(seed), n = Math.ceil((seconds + 0.06) * RATE), out = new Float32Array(n);
  const period = RATE / f - 0.5, size = Math.floor(period), frac = period - size;
  const line = new Float32Array(size + 1);
  let low = 0;
  for (let i = 0; i <= size; i++) { low += (next() - low) * 0.55; line[i] = low; }
  const pick = Math.max(1, Math.floor(size * 0.17)), burst = line.slice();
  for (let i = 0; i <= size; i++) line[i] = burst[i]! - burst[(i + size + 1 - pick) % (size + 1)]!;
  const keep = 0.001 ** (1 / (f * 3.2));
  let at = 0, last = 0;
  for (let i = 0; i < n; i++) {
    const a = line[at]!, b = line[(at + 1) % (size + 1)]!;
    const v = a * frac + b * (1 - frac);
    out[i] = a;
    line[at] = keep * (0.5 * v + 0.5 * last);
    last = v;
    at = (at + 1) % (size + 1);
  }
  const off = seconds * RATE;
  for (let i = Math.floor(off); i < n; i++) out[i]! *= Math.exp(-(i - off) / (0.012 * RATE));
  return out;
}

export function guitar(notes: { at: number; pitches: string[]; seconds: number }[], seconds: number, drive: number): Float32Array {
  const dry = new Float32Array(Math.ceil(seconds * RATE));
  for (const note of notes) note.pitches.forEach((p, i) => add(dry, pluck(hz(p), note.seconds, 7919 * (i + 1) + Math.round(hz(p) * 10)), note.at + i * 0.006, 0.9 / Math.sqrt(note.pitches.length)));
  let x = biquad(dry, "hp", 120);
  x = biquad(x, "peak", 900, 0.8, 5);
  x = x.map((v) => Math.tanh(v * drive * 1.6) / Math.tanh(drive * 0.9 + 0.6));
  x = biquad(biquad(x, "lp", 4600), "peak", 2400, 1, 4);
  const echo = Math.round(0.21 * RATE);
  for (let i = echo; i < x.length; i++) x[i]! += x[i - echo]! * 0.16;
  return x;
}

export function scratch(): Float32Array {
  const next = rng(99), x = new Float32Array(Math.round(0.09 * RATE));
  for (let i = 0; i < x.length; i++) x[i] = next() * Math.exp(-i / (0.018 * RATE)) * (1 + 0.6 * Math.sin((TAU * 310 * i) / RATE));
  return biquad(x, "bp", 1300, 1.1);
}

function tone(seconds: number, f: (t: number) => number): Float32Array {
  return Float32Array.from({ length: Math.ceil(seconds * RATE) }, (_, i) => f(i / RATE));
}

// The watch's speaker has no low end, so the bass carries its tune in the harmonics from 300 Hz up.
export function bass(pitch: string, seconds: number): Float32Array {
  const f = hz(pitch);
  let x = tone(seconds + 0.05, (t) => {
    let v = 0;
    for (let h = 1; h <= 10; h++) v += (Math.sin(TAU * f * h * t) / h) * Math.exp(-t * (0.8 + h * 0.9));
    return Math.tanh(v * 2.2) * Math.min(1, t / 0.004) * (t > seconds ? Math.exp(-(t - seconds) / 0.012) : 1);
  });
  x = biquad(x, "peak", 700, 0.9, 6);
  return biquad(x, "lp", 2600);
}

export function organ(pitches: string[], seconds: number): Float32Array {
  const bars = [[0.5, 0.5], [1, 1], [1.5, 0.35], [2, 0.7], [3, 0.4], [4, 0.35], [6, 0.12]] as const;
  const x = tone(seconds + 0.06, (t) => {
    let v = 0;
    const spin = 1 + 0.0035 * Math.sin(TAU * 6.1 * t);
    for (const p of pitches) for (const [m, g] of bars) v += Math.sin(TAU * hz(p) * m * t * 1 + (spin - 1) * 40) * g;
    const env = Math.min(1, t / 0.015) * (t > seconds ? Math.exp(-(t - seconds) / 0.015) : 1);
    return Math.tanh(v * 0.35) * env * (0.82 + 0.18 * Math.sin(TAU * 6.1 * t));
  });
  return biquad(x, "hp", 200);
}

export function voice(pitch: string, seconds: number, seed: number): Float32Array {
  const f = hz(pitch) , next = rng(seed + 5);
  let phase = 0;
  const src = tone(seconds + 0.08, (t) => {
    const vib = 1 + 0.009 * Math.sin(TAU * 5.4 * t) * Math.min(1, t / 0.35) - 0.05 * Math.exp(-t / 0.03);
    phase = (phase + (f * vib) / RATE) % 1;
    return (1 - 2 * phase + 0.05 * next()) * Math.min(1, t / 0.04) * (t > seconds ? Math.exp(-(t - seconds) / 0.025) : 1);
  });
  const out = new Float32Array(src.length);
  for (const [freq, q, g] of [[760, 7, 1], [1180, 9, 0.75], [2700, 10, 0.4], [3400, 10, 0.2]] as const) {
    const band = biquad(src, "bp", freq, q);
    for (let i = 0; i < out.length; i++) out[i]! += band[i]! * g;
  }
  return out;
}

export function glass(pitch: string, seconds: number): Float32Array {
  const f = hz(pitch);
  return tone(seconds + 0.35, (t) => (Math.sin(TAU * f * t + 1.6 * Math.exp(-t * 18) * Math.sin(TAU * f * 3.5 * t)) * Math.exp(-t * 9)) * Math.min(1, t / 0.002));
}

const noise = (seconds: number, seed: number, decay: number) => {
  const next = rng(seed);
  return tone(seconds, (t) => next() * Math.exp(-t / decay));
};
const mix = (a: Float32Array, b: Float32Array, g = 1) => { const out = a.slice(); add(out, b, 0, g); return out; };

export const DRUMS: Record<string, Float32Array> = {
  k: mix(tone(0.28, (t) => Math.tanh(2.5 * Math.sin(TAU * (52 * t + (190 / 30) * (1 - Math.exp(-t * 30))))) * Math.exp(-t * 13)), biquad(noise(0.02, 3, 0.004), "hp", 1500), 0.7),
  s: mix(tone(0.22, (t) => Math.sin(TAU * (195 * t + 3 * (1 - Math.exp(-t * 40)))) * Math.exp(-t * 22)), biquad(noise(0.24, 17, 0.06), "hp", 1400), 0.9),
  h: biquad(noise(0.06, 23, 0.014), "hp", 6500),
  c: biquad(noise(1.3, 31, 0.33), "hp", 4200),
  t: tone(0.3, (t) => Math.sin(TAU * (120 * t + 2.6 * (1 - Math.exp(-t * 22)))) * Math.exp(-t * 11)),
  w: mix(biquad(noise(0.03, 41, 0.004), "bp", 3200, 3), tone(0.05, (t) => Math.sin(TAU * 2100 * t) * Math.exp(-t * 160)), 0.5),
};
