import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { encodeWav } from "../../../src/sim/sound.ts";

const RATE = 16000;
const DIR = join(import.meta.dir, "..", "resources", "audio");
const PEAK = 0.6;

function noise(seed: number) {
  let s = seed;
  return () => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
}

function save(name: string, seconds: number, sample: (t: number, u: number) => number) {
  const n = Math.round(seconds * RATE);
  const out = Float32Array.from({ length: n }, (_, i) => sample(i / RATE, i / n));
  const loudest = out.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9);
  const fade = RATE * 0.003;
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

function bells(notes: [number, number][], decay: number) {
  return (t: number) => notes.reduce((sum, [f, at]) => sum + (t < at ? 0 : (Math.sin(2 * Math.PI * f * (t - at)) + 0.3 * Math.sin(4 * Math.PI * f * (t - at))) * Math.exp(-(t - at) * decay)), 0);
}

mkdirSync(DIR, { recursive: true });

const crack = band(11, 0.05, 0.9), boom = sweep(420, 90, 26);
save("shot", 0.26, (t) => Math.tanh(crack() * 4 * Math.exp(-t * 28) + boom(t) * 1.5 * Math.exp(-t * 15)));
const click = band(17, 0.2, 0.9);
save("empty", 0.09, (t) => click() * (Math.exp(-t * 120) + Math.exp(-Math.abs(t - 0.045) * 200)));
const spit = sweep(260, 900, 9), hiss = band(23, 0.1, 0.5);
save("spit", 0.28, (t, u) => (Math.tanh(spit(t) * 2) * 0.5 + hiss()) * Math.sin(Math.PI * u) ** 0.7);
const grunt = sweep(240, 120, 14), rasp = band(31, 0.04, 0.3);
save("pain", 0.2, (t) => (Math.tanh(grunt(t) * 4) * 0.7 + rasp() * 0.8) * Math.exp(-t * 14));
const howl = sweep(560, 70, 7), burst = band(131, 0.03, 0.35);
save("kill", 0.5, (t, u) => (Math.tanh(howl(t) * 3) * 0.6 + burst() * 1.6 * Math.exp(-t * 6)) * (1 - u) ** 1.3);
const thud = sweep(300, 80, 24), slap = band(197, 0.1, 0.6);
save("hurt", 0.24, (t) => Math.tanh(thud(t) * 3) * Math.exp(-t * 12) + slap() * Math.exp(-t * 35));
const motor = band(83, 0.05, 0.25);
save("door", 0.6, (t, u) => (motor() + 0.35 * Math.sign(Math.sin(2 * Math.PI * 62 * t))) * Math.sin(Math.PI * u) ** 0.5);
save("pickup", 0.24, bells([[784, 0], [1174.7, 0.07]], 17));
save("key", 0.55, bells([[659.3, 0], [880, 0.09], [1318.5, 0.18]], 9));
save("locked", 0.3, (t) => Math.sign(Math.sin(2 * Math.PI * 110 * t)) * (t % 0.15 < 0.09 ? 1 : 0));
save("clear", 1.1, bells([[523.3, 0], [659.3, 0.12], [784, 0.24], [1046.5, 0.36], [1568, 0.5]], 5));
const fall = sweep(330, 45, 2.6);
save("dead", 1.1, (t, u) => Math.tanh(fall(t) * 3) * (0.7 + 0.3 * Math.sin(2 * Math.PI * 9 * t)) * (1 - u));
const thump = sweep(190, 60, 20), rush = band(211, 0.06, 0.7), whine = sweep(300, 1250, 3);
save("launch", 0.75, (t, u) => Math.tanh(thump(t) * 3) * Math.exp(-t * 16) + (rush() * 2.4 + whine(t) * 0.12) * Math.min(1, t * 14) * (1 - u) ** 1.4);
const blast = sweep(150, 30, 7), roar = band(223, 0.008, 0.16), snap = band(227, 0.1, 0.9);
save("boom", 1, (t, u) => Math.tanh((blast(t) * 2.2 * Math.exp(-t * 4) + roar() * 6 * Math.exp(-t * 3.4) + snap() * 3 * Math.exp(-t * 40)) * 1.4) * (1 - u) ** 0.8);
const latch = band(229, 0.15, 0.8);
save("swap", 0.24, (t) => latch() * (Math.exp(-t * 90) + 1.3 * Math.exp(-Math.abs(t - 0.13) * 110)) + 0.5 * Math.sin(2 * Math.PI * 190 * t) * Math.exp(-Math.abs(t - 0.13) * 60));
const chimes = bells([[392, 0.03], [587.3, 0.1], [784, 0.17]], 13);
save("rockets", 0.42, (t) => latch() * 0.8 * Math.exp(-t * 60) + chimes(t));
const dying = sweep(210, 28, 2.2), relay = band(233, 0.15, 0.9);
save("power", 1, (t, u) => (Math.tanh(dying(t) * 2.5) * (0.75 + 0.25 * Math.sign(Math.sin(2 * Math.PI * 11 * t))) + relay() * 3 * Math.exp(-t * 45)) * (1 - u) ** 0.7);
save("silence", 0.05, () => 0);
