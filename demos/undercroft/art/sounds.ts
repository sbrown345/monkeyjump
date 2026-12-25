// Synthesises the sounds, and writes source/Clips.mc, which lists them.
// bun demos/undercroft/art/sounds.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { encodeWav } from "../../../src/sim/sound.ts";

const RATE = 16000;
const APP = join(import.meta.dir, "..");
const DIR = join(APP, "resources", "audio");
type Voice = (t: number, u: number) => number;
type Clip = { name: string; seconds: number; loud: number; voice: Voice };
// Quieter news first: a sound can't cut short one that comes after it here.
const clips: Clip[] = [];

function noise(seed: number) {
  let s = seed;
  return () => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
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

function sweep(from: number, to: number, rate: number) {
  let phase = 0;
  return (t: number) => Math.sin((phase += (2 * Math.PI * (to + (from - to) * Math.exp(-t * rate))) / RATE));
}

function bells(notes: [number, number][], decay: number): Voice {
  return (t) => notes.reduce((sum, [f, at]) => sum + (t < at ? 0 : (Math.sin(2 * Math.PI * f * (t - at)) + 0.3 * Math.sin(2 * Math.PI * f * 2.76 * (t - at))) * Math.exp(-(t - at) * decay)), 0);
}

// The stone answers: a few late, duller copies.
function room(voice: Voice, wet: number, dull: number): Voice {
  const past = new Float32Array(RATE * 4);
  let n = 0, low = 0;
  return (t, u) => {
    const at = (s: number) => (n >= s * RATE ? past[Math.floor(n - s * RATE)]! : 0);
    low += (at(0.061) * 0.5 + at(0.097) * 0.42 + at(0.151) * 0.34 - low) * dull;
    const out = voice(t, u) + low * wet;
    past[n++] = out;
    return out;
  };
}

function clip(name: string, seconds: number, loud: number, voice: Voice) {
  clips.push({ name, seconds, loud, voice });
}

const pulse = (t: number, at: number, decay: number) => (t < at ? 0 : Math.exp(-(t - at) * decay));

function drip(from: number, second: number): Voice {
  const a = sweep(from, from * 1.7, 30), b = sweep(from * 1.3, from * 2.1, 26);
  return room((t) => a(t) * pulse(t, 0, 38) + (t > second ? b(t - second) * pulse(t, second, 45) * 0.5 : 0), 1.1, 0.4);
}

function boot(seed: number, scuff: number): Voice {
  const grit = band(seed, 0.08, 0.5), heel = sweep(150, 62, 30);
  return room((t) => heel(t) * pulse(t, 0, 34) * 1.2 + grit() * (pulse(t, 0, 40) * 0.8 + scuff * pulse(t, 0.07, 30)), 0.6, 0.25);
}

// The blind one drags a foot. The nearer, the brighter.
function drag(seed: number, bright: number): Voice {
  const scrape = band(seed, 0.03, bright), foot = sweep(95, 40, 14), rattle = band(seed + 5, 0.2, Math.min(0.9, bright * 2));
  return room((t, u) => foot(t) * pulse(t, 0, 13) + scrape() * 2.4 * Math.sin(Math.PI * Math.min(1, Math.max(0, (u - 0.2) / 0.7))) ** 2 + rattle() * 0.4 * pulse(t, 0.02, 30), 0.8, bright * 0.7);
}

// The one that sees ticks like cooling metal, and breathes in.
function tick(seed: number, bright: number): Voice {
  const breath = band(seed, 0.05, bright), snap = band(seed + 9, 0.25, Math.min(0.95, bright * 2.4));
  const beats = [0, 0.055, 0.1, 0.13, 0.19];
  return room((t, u) => snap() * 2.6 * beats.reduce((sum, at) => sum + pulse(t, at, 150), 0) + breath() * 1.3 * Math.max(0, u - 0.25) ** 1.5 * (u < 0.92 ? 1 : (1 - u) * 12), 0.7, bright);
}

clip("drip", 0.75, 0.3, drip(900, 0.21));
clip("plink", 0.7, 0.26, drip(1350, 0.33));
const wind = band(77, 0.012, 0.05);
clip("moan", 1.9, 0.3, (t, u) => (wind() * 4 + 0.16 * Math.sin(2 * Math.PI * (74 + 7 * Math.sin(t * 2.1)) * t)) * Math.sin(Math.PI * u) ** 1.5);
const pad = band(41, 0.05, 0.22);
clip("soft", 0.14, 0.12, (t) => pad() * pulse(t, 0, 32));
clip("boot", 0.34, 0.45, boot(11, 0.3));
clip("heel", 0.34, 0.42, boot(29, 0.5));
const dull = sweep(120, 55, 20);
clip("bump", 0.25, 0.4, (t) => dull(t) * pulse(t, 0, 16));
const sigh = band(51, 0.06, 0.32);
clip("breath", 1.3, 0.3, (_, u) => sigh() * (Math.sin(Math.PI * Math.min(1, u / 0.42)) ** 2 + 0.7 * Math.sin(Math.PI * Math.max(0, (u - 0.5) / 0.5)) ** 2));
const spark = band(61, 0.2, 0.95), flare = band(67, 0.05, 0.4);
clip("strike", 0.55, 0.5, (t) => spark() * (pulse(t, 0, 60) + 0.7 * pulse(t, 0.1, 25)) + flare() * 1.6 * (t > 0.12 ? Math.min(1, (t - 0.12) * 14) * pulse(t, 0.12, 7) : 0));
const puff = band(71, 0.04, 0.3);
clip("snuff", 0.4, 0.4, (_, u) => puff() * Math.sin(Math.PI * u ** 0.5) ** 2);
const leaf = band(73, 0.25, 0.9);
clip("paper", 0.4, 0.35, (t) => leaf() * (0.4 + 0.6 * Math.sin(t * 74) ** 2) * pulse(t, 0, 7));
clip("oil", 0.5, 0.4, (t) => [0, 0.09, 0.17, 0.27].reduce((sum, at, i) => sum + (t < at ? 0 : Math.sin(2 * Math.PI * (340 + i * 70 + (t - at) * 1500) * (t - at)) * pulse(t, at, 30)), 0));
clip("key", 0.8, 0.45, bells([[1480, 0], [1975, 0.07], [1318, 0.16], [1760, 0.22]], 13));
clip("locked", 0.45, 0.5, room((t) => bells([[210, 0], [170, 0.12], [205, 0.2]], 24)(t, 0), 0.6, 0.4));
clip("tickFar", 0.6, 0.2, tick(301, 0.1));
clip("dragFar", 0.75, 0.24, drag(201, 0.07));
clip("tickMid", 0.65, 0.42, tick(311, 0.24));
clip("dragMid", 0.75, 0.5, drag(211, 0.16));
let groan = 0;
const hinge = band(83, 0.1, 0.4);
clip("creak", 0.95, 0.55, room((t, u) => {
  groan += (2 * Math.PI * (190 + 90 * Math.sin(u * 5) + 26 * Math.sin(t * 60))) / RATE;
  return (Math.tanh(Math.sin(groan) * 3) * 0.5 * (0.5 + 0.5 * Math.sin(t * 130)) + hinge() * 0.5) * Math.sin(Math.PI * u) ** 0.6;
}, 0.7, 0.5));
clip("tickNear", 0.7, 0.75, tick(321, 0.42));
clip("dragNear", 0.8, 0.85, drag(221, 0.38));
const hiss = band(93, 0.08, 0.6);
clip("notice", 0.9, 0.8, room((t, u) => (hiss() * 1.4 + Math.tanh(3 * Math.sin(2 * Math.PI * (70 + 120 * u * u) * t)) * 0.35) * u ** 1.4 * (u > 0.93 ? (1 - u) * 14 : 1), 0.6, 0.5));
let shriek = 0;
const rasp = band(97, 0.1, 0.8);
clip("lunge", 0.85, 1, (t, u) => {
  shriek += (2 * Math.PI * (520 + 420 * Math.sin(Math.PI * u) + 60 * Math.sin(t * 190))) / RATE;
  return Math.tanh(Math.sin(shriek) * 2 + Math.sin(shriek * 1.51) * 1.5 + rasp() * 2.4) * Math.min(1, u * 6) * (1 - u) ** 0.5;
});
clip("climb", 1.4, 0.55, room((t) => [0, 0.3, 0.6, 0.88, 1.14].reduce((sum, at, i) => sum + (t < at ? 0 : Math.sin(2 * Math.PI * (92 - i * 6) * (t - at)) * pulse(t, at, 26) * (1 - i * 0.14)), 0) , 0.7, 0.3));
const last = sweep(300, 32, 2.2), crush = band(103, 0.02, 0.25);
clip("caught", 1.6, 1, (t, u) => Math.tanh(last(t) * 3 + crush() * 3 * pulse(t, 0, 5)) * (1 - u) ** 1.4);
clip("dawn", 2.2, 0.55, bells([[392, 0], [493.9, 0.3], [587.3, 0.6], [784, 0.95], [987.8, 1.3]], 2.4));
clip("silence", 0.05, 1, () => 0);

mkdirSync(DIR, { recursive: true });
for (const { name, seconds, loud, voice } of clips) {
  const n = Math.round(seconds * RATE);
  const out = Float32Array.from({ length: n }, (_, i) => voice(i / RATE, i / n));
  const most = out.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9);
  const fade = RATE * 0.004;
  writeFileSync(join(DIR, `${name}.wav`), encodeWav(out.map((v, i) => (v / most) * 0.8 * loud * Math.min(1, i / fade, (n - 1 - i) / fade)), RATE));
}
const id = (name: string) => name[0]!.toUpperCase() + name.slice(1);
writeFileSync(join(DIR, "audio.xml"), `<resources>\n    <audios>\n${clips.map(({ name }) => `        <audio id="${id(name)}" filename="${name}.wav"/>\n`).join("")}    </audios>\n</resources>\n`);
writeFileSync(join(APP, "source", "Clips.mc"), `// Written by art/sounds.ts. A sound can't cut short one that comes after it here.
import Toybox.Lang;

enum { CUE_NONE = -1, ${clips.map(({ name }) => `CUE_${name.replace(/[A-Z]/g, "_$&").toUpperCase()}`).join(", ")} }

const CUE_MS = [${clips.map(({ seconds }) => Math.round(seconds * 1000)).join(", ")}] as Array<Number>;

function clips() as Array<ResourceId> {
    return [${clips.map(({ name }) => `Rez.Audios.${id(name)}`).join(", ")}] as Array<ResourceId>;
}
`);
