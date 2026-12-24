import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { encodeWav } from "../../src/sim/sound.ts";

const RATE = 16000;
const DIR = join(import.meta.dir, "resources", "audio");
const PEAK = 0.55;

function noise(seed: number) {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    return (s / 0x7fffffff) * 2 - 1;
  };
}

function save(name: string, seconds: number, sample: (t: number, u: number) => number) {
  const n = Math.round(seconds * RATE);
  const out = Float32Array.from({ length: n }, (_, i) => sample(i / RATE, i / n));
  const loudest = out.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9);
  const fade = RATE * 0.004;
  writeFileSync(join(DIR, `${name}.wav`), encodeWav(out.map((v, i) => (v / loudest) * PEAK * Math.min(1, i / fade, (n - 1 - i) / fade)), RATE));
}

function sweep(from: number, to: number, rate: number) {
  let phase = 0;
  return (t: number) => Math.sin((phase += (2 * Math.PI * (to + (from - to) * Math.exp(-t * rate))) / RATE));
}

function band(seed: number, low: number, high: number) {
  const next = noise(seed);
  let fast = 0, slow = 0;
  return () => {
    const x = next();
    fast += (x - fast) * high;
    slow += (x - slow) * low;
    return fast - slow;
  };
}

mkdirSync(DIR, { recursive: true });

for (const [name, pitch, seed] of [["shot_a", 1500, 11], ["shot_b", 1380, 29]] as const) {
  const zap = sweep(pitch, 380, 22), spark = band(seed, 0.2, 0.8);
  save(name, 0.2, (t) => zap(t) * Math.exp(-t * 16) + spark() * 0.8 * Math.exp(-t * 60));
}
const air = band(47, 0.15, 0.5);
save("swing", 0.16, (_, u) => air() * Math.sin(Math.PI * u) ** 2);
const stone = band(83, 0.08, 0.3);
save("door", 0.6, (t, u) => stone() * (0.55 + 0.45 * Math.sin(2 * Math.PI * 19 * t)) * Math.sin(Math.PI * u) ** 0.5);
const howl = sweep(820, 210, 6), breath = band(131, 0.1, 0.4);
save("kill", 0.34, (t, u) => (Math.tanh(howl(t) * 2.5) * 0.6 + breath()) * (1 - u) ** 1.5);
save("pickup", 0.26, (t) => {
  const bell = (f: number, at: number) => (t < at ? 0 : (Math.sin(2 * Math.PI * f * (t - at)) + 0.3 * Math.sin(4 * Math.PI * f * (t - at))) * Math.exp(-(t - at) * 16));
  return bell(880, 0) + bell(1318.5, 0.08);
});
const thud = sweep(620, 160, 24), slap = band(197, 0.1, 0.6);
save("hurt", 0.22, (t) => Math.tanh(thud(t) * 3) * 0.8 * Math.exp(-t * 12) + slap() * Math.exp(-t * 35));
save("silence", 0.05, () => 0);
