// Synthesises the engine, the tyres and the race's signals, and writes the resource list.
// bun demos/switchback/art/sounds.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { encodeWav } from "../../../src/sim/sound.ts";

const RATE = 16000, PEAK = 0.62, BANDS = 6, REDLINE = 7600, ENGINE_S = 1.45, WINDY = [4, 5];
const APP = join(import.meta.dir, ".."), DIR = join(APP, "resources", "audio");

function noise(seed: number) {
  let s = seed;
  return () => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
}

function save(name: string, seconds: number, sample: (t: number, u: number) => number, fadeS = 0.004) {
  const n = Math.round(seconds * RATE);
  const out = Float32Array.from({ length: n }, (_, i) => sample(i / RATE, i / n));
  const loudest = out.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9), fade = RATE * fadeS;
  writeFileSync(join(DIR, `${name}.wav`), encodeWav(out.map((v, i) => (v / loudest) * PEAK * Math.min(1, i / fade, (n - 1 - i) / fade)), RATE));
}

// Air rushing past. The higher it is let through, the brighter it sounds.
function gale(seed: number) {
  const hiss = noise(seed);
  let a = 0, b = 0;
  return (bright: number) => {
    a += (hiss() - a) * (0.25 + bright);
    b += (a - b) * 0.03;
    return (a - b) * 2.2;
  };
}

// Four cylinders, two of them firing each turn, a little unevenly. The exhaust rings above the note.
function engine(from: number, to: number, load: number, squeal: number, seed: number, wind = 0) {
  const air = gale(seed + 3);
  const hiss = noise(seed), tyre = noise(seed + 9);
  let turn = 0, low = 0, ring = 0, ringV = 0, cry = 0, wobble = 0;
  return (t: number) => {
    const revs = from + (to - from) * Math.min(1, t / 1.25);
    turn += revs / 60 / RATE;
    const beat = (turn * 2) % 1, uneven = 1 + 0.18 * Math.sin(2 * Math.PI * (turn % 1)) + 0.1 * Math.sin(Math.PI * turn);
    const bang = Math.exp(-beat * (7 - 3 * load)) * uneven - 0.28;
    low += (bang + hiss() * 0.10 * (0.4 + load) - low) * (0.22 + 0.3 * load);
    ringV += (low - ring) * 0.09 - ringV * 0.12;
    ring += ringV;
    wobble += (tyre() - wobble) * 0.004;
    cry += (2 * Math.PI * (1050 + 2600 * wobble + 60 * Math.sin(t * 31))) / RATE;
    const scream = (Math.sin(cry) + 0.55 * Math.sin(cry * 1.507) + 0.3 * tyre()) * squeal * Math.min(1, t * 9);
    return Math.tanh((low * 1.6 + ring * 1.1) * (1.1 + load)) * (squeal ? 0.55 : 1) + scream + air(0.10 + 0.10 * Math.sin(t * 5)) * wind;
  };
}

function bells(notes: [number, number][], decay: number) {
  return (t: number) => notes.reduce((sum, [f, at]) => sum + (t < at ? 0 : (Math.sin(2 * Math.PI * f * (t - at)) + 0.35 * Math.sin(4 * Math.PI * f * (t - at))) * Math.exp(-(t - at) * decay)), 0);
}

mkdirSync(DIR, { recursive: true });
const names: string[] = [];
for (const [kind, load, climb, squeal] of [["rise", 1, 1.25, 0], ["hold", 0.75, 0, 0], ["fall", 0.15, -1.1, 0], ["skid", 0.4, -0.3, 0.5], ["again", 0.75, 0, 0]] as const) {
  for (let band = 0; band < BANDS; band++) {
    const from = Math.max(1300, ((band + (kind === "rise" ? 0.25 : 0.5)) * REDLINE) / BANDS), to = Math.min(REDLINE, Math.max(1200, from + (climb * REDLINE) / BANDS));
    save(`${kind}${band}`, ENGINE_S, engine(from, to, load, squeal, 100 + band * 7), 0.012);
    names.push(`${kind}${band}`);
  }
}
// In the top two bands of revs the car is fast enough for wind, which is louder in the higher one.
for (const [kind, load, climb] of [["windrise", 1, 1.25], ["windhold", 0.75, 0], ["windagain", 0.75, 0]] as const) {
  for (const band of WINDY) {
    const from = ((band + (climb ? 0.25 : 0.5)) * REDLINE) / BANDS;
    save(`${kind}${band}`, ENGINE_S, engine(from, Math.min(REDLINE, from + (climb * REDLINE) / BANDS), load, 0, 100 + band * 7, band === 4 ? 0.35 : 0.65), 0.012);
    names.push(`${kind}${band}`);
  }
}
// Something close goes by: air that swells, then falls in pitch, over the engine.
for (const band of WINDY) {
  const run = engine(((band + 0.5) * REDLINE) / BANDS, ((band + 0.5) * REDLINE) / BANDS, 0.75, 0, 100 + band * 7, 0.3), air = gale(77);
  save(`whoosh${band}`, 0.62, (t) => run(t) * 0.8 + air(t < 0.2 ? 0.45 : Math.max(0.02, 0.45 - (t - 0.2) * 1.3)) * 2.4 * Math.exp(-(((t - 0.2) / (t < 0.2 ? 0.09 : 0.2)) ** 2)), 0.012);
  names.push(`whoosh${band}`);
}
save("count", 0.3, bells([[660, 0]], 9));
save("go", 0.6, bells([[1320, 0], [1980, 0.01]], 5));
const crunch = noise(5);
let body = 0;
save("crash", 0.5, (t) => (body += (crunch() - body) * 0.25) * 3 * Math.exp(-t * 9) + Math.sin(2 * Math.PI * 95 * t) * Math.exp(-t * 14) + crunch() * 0.7 * Math.exp(-t * 30));
save("lap", 0.5, bells([[880, 0], [1174.7, 0.09], [1760, 0.18]], 8));
save("end", 1.4, bells([[523.3, 0], [659.3, 0.14], [784, 0.28], [1046.5, 0.42], [1318.5, 0.6]], 4));
save("silence", 0.05, () => 0);
names.push("count", "go", "crash", "lap", "end");
const id = (n: string) => n[0]!.toUpperCase() + n.slice(1);
writeFileSync(join(DIR, "audio.xml"), `<resources>\n    <audios>\n${[...names, "silence"].map((n) => `        <audio id="${id(n)}" filename="${n}.wav"/>`).join("\n")}\n    </audios>\n</resources>\n`);
writeFileSync(join(APP, "source", "Clips.mc"), `// Written by art/sounds.ts.
import Toybox.Lang;

// By kind of engine sound, then by revs, then the signals.
function clips() as Array<ResourceId> {
    return [${names.map((n) => `Rez.Audios.${id(n)}`).join(", ")}] as Array<ResourceId>;
}
`);
