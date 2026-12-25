// Synthesises the engine, the wind and the signals, and writes the resource list.
// bun demos/skylark/art/sounds.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { encodeWav } from "../../../src/sim/sound.ts";

const RATE = 16000, PEAK = 0.62, BANDS = 6, ENGINE_S = 4.05, ALARM_S = 1.55;
const APP = join(import.meta.dir, ".."), DIR = join(APP, "resources", "audio");

function noise(seed: number) {
  let s = seed;
  return () => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
}

function save(name: string, seconds: number, sample: (t: number, u: number) => number, fadeS = 0.004, peak = PEAK) {
  const n = Math.round(seconds * RATE);
  const out = Float32Array.from({ length: n }, (_, i) => sample(i / RATE, i / n));
  const loudest = out.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9), fade = RATE * fadeS;
  writeFileSync(join(DIR, `${name}.wav`), encodeWav(out.map((v, i) => (v / loudest) * peak * Math.min(1, i / fade, (n - 1 - i) / fade)), RATE));
}

// Four big cylinders, two of them firing each turn, and two propeller blades beating the air.
function engine(revs: number, load: number, wind: number, seed: number) {
  const hiss = noise(seed), gale = noise(seed + 9);
  let turn = 0, low = 0, ring = 0, ringV = 0, rush = 0, rushV = 0;
  return (t: number) => {
    turn += (revs * (1 + 0.004 * Math.sin(t * 9 + seed))) / 60 / RATE;
    const beat = (turn * 2) % 1, uneven = 1 + 0.22 * Math.sin(2 * Math.PI * (turn % 1)) + 0.12 * Math.sin(Math.PI * turn);
    const bang = Math.exp(-beat * (6 - 2.5 * load)) * uneven - 0.3;
    low += (bang + hiss() * 0.08 - low) * (0.16 + 0.22 * load);
    ringV += (low - ring) * 0.05 - ringV * 0.1;
    ring += ringV;
    const blades = Math.pow(0.5 + 0.5 * Math.sin(4 * Math.PI * turn), 3) - 0.3;
    rushV += (gale() * 0.6 - rush) * 0.12 - rushV * 0.3;
    rush += rushV;
    return Math.tanh((low * 1.4 + ring * 1.2 + blades * 0.45 * load) * (1.1 + load)) * (1 - 0.35 * wind) + rush * (0.14 + 0.9 * wind) * (1 + 0.25 * Math.sin(t * 5.1 + seed));
  };
}

function bells(notes: [number, number][], decay: number) {
  return (t: number) => notes.reduce((sum, [f, at]) => sum + (t < at ? 0 : (Math.sin(2 * Math.PI * f * (t - at)) + 0.35 * Math.sin(4 * Math.PI * f * (t - at))) * Math.exp(-(t - at) * decay)), 0);
}

mkdirSync(DIR, { recursive: true });
const names: string[] = [];
for (const [kind, wind, seed] of [["hold", 0, 100], ["again", 0, 200], ["windy", 0.8, 300], ["windyAgain", 0.8, 400]] as const) {
  for (let band = 0; band < BANDS; band++) {
    save(`${kind}${band}`, ENGINE_S, engine(780 + band * 330, 0.25 + band * 0.14, wind, seed + band * 7), 0.02, 0.34 + band * 0.055);
    names.push(`${kind}${band}`);
  }
}
for (const [name, seed] of [["stall", 500], ["stallAgain", 600]] as const) {
  const under = engine(1100, 0.4, 0.5, seed);
  let phase = 0;
  save(name, ALARM_S, (t) => {
    phase += 910 / RATE;
    return under(t) * 0.5 + Math.tanh(4 * Math.sin(2 * Math.PI * phase)) * (t % 0.34 < 0.22 ? 0.55 : 0);
  }, 0.01);
  names.push(name);
}
save("gate", 0.55, bells([[1046.5, 0], [1568, 0.07], [2093, 0.14]], 7));
save("missed", 0.35, bells([[392, 0], [311, 0.1]], 9));
const grass = noise(5), thud = noise(8), foam = noise(11);
let a = 0, b = 0, w = 0;
save("touch", 0.5, (t) => Math.sin(2 * Math.PI * 78 * t) * Math.exp(-t * 16) * 1.3 + (a += (grass() - a) * 0.4) * Math.exp(-t * 5) * 1.1);
save("crash", 0.8, (t) => (b += (thud() - b) * 0.25) * 3 * Math.exp(-t * 6) + Math.sin(2 * Math.PI * 70 * t) * Math.exp(-t * 11) + thud() * 0.8 * Math.exp(-t * 26));
save("splash", 0.9, (t) => (w += (foam() - w) * (0.6 - 0.5 * Math.min(1, t * 1.6))) * Math.min(1, t * 30) * Math.exp(-t * 3.6) * 2);
save("landed", 1.3, bells([[523.3, 0], [659.3, 0.12], [784, 0.24], [1046.5, 0.36]], 4));
save("silence", 0.05, () => 0);
names.push("gate", "missed", "touch", "crash", "splash", "landed");
const id = (n: string) => n[0]!.toUpperCase() + n.slice(1);
writeFileSync(join(DIR, "audio.xml"), `<resources>\n    <audios>\n${[...names, "silence"].map((n) => `        <audio id="${id(n)}" filename="${n}.wav"/>`).join("\n")}\n    </audios>\n</resources>\n`);
writeFileSync(join(APP, "source", "Clips.mc"), `// Written by art/sounds.ts.
import Toybox.Lang;

// By kind of engine sound, then by revs, then the signals.
function clips() as Array<ResourceId> {
    return [${names.map((n) => `Rez.Audios.${id(n)}`).join(", ")}] as Array<ResourceId>;
}
`);
