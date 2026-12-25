// Synthesises the gun, the foot falls and the crowd. bun demos/floodlit/tools/sounds.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { encodeWav } from "../../../src/sim/sound.ts";

const RATE = 16000, DIR = join(import.meta.dir, "..", "resources", "audio"), PACES = [3.4, 4.4, 5.4, 6.8], MARGIN_S = 0.03;

function noise(seed: number) {
  let s = seed;
  return () => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
}

function save(name: string, seconds: number, sample: (t: number) => number) {
  const n = Math.round(seconds * RATE), fade = RATE * MARGIN_S;
  writeFileSync(join(DIR, `${name}.wav`), encodeWav(Float32Array.from({ length: n }, (_, i) => Math.tanh(sample(i / RATE)) * Math.min(1, i / 40, (n - 1 - i) / fade)), RATE));
}

// Many voices at once: noise in two bands, as loud as the number of them shouting, which drifts.
function crowd(seed: number) {
  const air = noise(seed), drift = noise(seed + 3);
  let low = 0, v = 0, high = 0, w = 0, swell = 0;
  return () => {
    const x = air();
    v += (x - low) * 0.07 - v * 0.10; low += v;
    w += (x - high) * 0.28 - w * 0.22; high += w;
    swell += (drift() - swell) * 0.0008;
    return (low * 0.35 + high * 0.16) * (1 + 9 * swell);
  };
}

function foot(seed: number) {
  const grit = noise(seed);
  return (t: number) => (t < 0 ? 0 : (Math.sin(2 * Math.PI * (120 - 260 * t) * t) * Math.exp(-t * 42) + grit() * 0.45 * Math.exp(-t * 90)) * 0.9);
}

mkdirSync(DIR, { recursive: true });
const names: string[] = [];
[0.22, 0.5].forEach((loud, half) => PACES.forEach((pace, kind) => [0, 1].forEach((copy) => {
  const people = crowd(11 + 8 * half + 2 * kind + copy), feet = [foot(1), foot(2), foot(3)];
  names.push(`steps${8 * half + 2 * kind + copy}`);
  save(names.at(-1)!, 1.0, (t) => people() * loud + feet.reduce((sum, f, i) => sum + f(t - i / pace) * (i === 1 ? 0.8 : 1), 0));
})));
const bang = noise(4), after = crowd(40), roar = crowd(50), murmur = crowd(60);
save("gun", 0.9, (t) => bang() * 1.8 * Math.exp(-t * 24) + Math.sin(2 * Math.PI * 85 * t) * 1.2 * Math.exp(-t * 16) + bang() * 0.12 * Math.exp(-t * 5) + after() * 0.5 * Math.min(1, t * 2));
save("cheer", 2.8, (t) => roar() * 0.95 * Math.min(1, 0.5 + t) * (t > 1.2 ? Math.exp(-(t - 1.2) * 0.7) : 1));
save("crowd", 1.75, () => murmur() * 0.2);
save("silence", 0.05, () => 0);
names.push("gun", "cheer", "crowd", "silence");
writeFileSync(join(DIR, "audio.xml"), `<resources>\n    <audios>\n${names.map((n) => `        <audio id="${n[0]!.toUpperCase()}${n.slice(1)}" filename="${n}.wav"/>`).join("\n")}\n    </audios>\n</resources>\n`);
