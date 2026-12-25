import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FFMPEG_HINT } from "../../src/sim/record.ts";
import { encodeWav } from "../../src/sim/sound.ts";
import { SONGS, type Bar, type Song } from "./songs.ts";
import { add, bass, biquad, DRUMS, glass, guitar, hz, organ, RATE, scratch, voice } from "./synth.ts";

const ROOT = import.meta.dir;
const AUDIO = join(ROOT, "resources/audio"), CHARTS = join(ROOT, "resources/charts");
const PREVIEW = join(ROOT, "../../out/second-hands");
const WINDOW = 0.12, HARD_WINDOW = 0.1;
// A clip outlasts its note by the window, by how early the tap may have started it, and by two slow frames.
const TAIL = 2 * WINDOW + 0.08;
const KBPS = 32;
const LEAD_IN = 0.35;
const CAPTION_LEAD = 1.5;
const LANE = { STRUM: 3 };
// Normal leaves the quick notes to play by themselves. Hard gives you all that two windows leave room for.
const HARD_GAP = 2 * HARD_WINDOW + 0.005;
const MIN_GAP: Record<string, number> = { Shop: 0.5, Rattle: 0.36, Under: 0.4, Quartz: 0.4, Last: 0.42 };

type Pluck = { at: number; pitches: string[]; seconds: number };
type Note = Pluck & { lane: number; hold: boolean; extras: Pluck[] };
type Event = { at: number; key: string; render: () => Float32Array; gain: number };

const parse = (part: string | undefined) => (part ?? "").split(",").filter(Boolean).map((t) => {
  const [step, pitches, length, flags = ""] = t.split(":");
  if (!pitches || !length || Number.isNaN(Number(step))) throw new Error(`bad note "${t}"`);
  return { step: Number(step), pitches: pitches.split("+"), length: Number(length), flags };
});

function read(song: Song, hard: boolean) {
  const notes: Note[] = [], band: Event[] = [], traps: { at: number; lane: number }[] = [], beats: number[] = [];
  const sections: { at: number; caption: string; leaves: number }[] = [];
  let at = LEAD_IN;
  const bars: { bar: Bar; bpm: number }[] = [{ bar: song.intro, bpm: song.sections[0]!.bpm }];
  const starts = new Map<number, Song["sections"][number]>();
  for (const s of song.sections) { starts.set(bars.length, s); for (const bar of s.bars) bars.push({ bar, bpm: s.bpm }); }
  bars.forEach(({ bar, bpm }, index) => {
    const step = 60 / bpm / 4, section = starts.get(index);
    if (section) sections.push({ at, caption: section.caption ?? "", leaves: section.leaves ?? -1 });
    for (let b = 0; b < 4; b++) beats.push(at + b * 4 * step);
    const event = (s: number, key: string, gain: number, render: () => Float32Array) => band.push({ at: at + s * step, key, gain, render });
    const D = bar.d ?? {};
    const levels = { k: 1.2, s: 0.95, h: 0.4, c: 0.6, t: 0.8, w: 0.65 };
    for (const [part, gain] of Object.entries(levels)) {
      const line = D[part as keyof typeof levels];
      if (line && line.length !== 16) throw new Error(`${song.id}: drum bar "${line}" isn't 16 steps`);
      [...(line ?? "")].forEach((c, s) => { if (c !== ".") event(s, part + c, c === "o" ? gain * 0.4 : gain, () => DRUMS[part]!); });
    }
    for (const n of parse(bar.b)) event(n.step, `b${n.pitches}${n.length * step}`, 0.42, () => bass(n.pitches[0]!, n.length * step * 0.92));
    for (const n of parse(bar.o)) event(n.step, `o${n.pitches}${n.length * step}`, 0.17, () => organ(n.pitches, n.length * step));
    for (const n of parse(bar.v)) event(n.step, `v${n.pitches}${n.length * step}`, 0.75, () => voice(n.pitches[0]!, n.length * step * 0.97, n.step));
    for (const n of parse(bar.q)) event(n.step, `q${n.pitches}${n.length * step}`, 0.3, () => glass(n.pitches[0]!, n.length * step));
    const written = parse(bar.g);
    const heard = [...new Set(written.map((n) => hz(n.pitches.at(-1)!)))].sort((a, b) => a - b);
    for (const n of written) {
      const pluck: Pluck = { at: at + n.step * step, pitches: n.pitches, seconds: n.length * step };
      const last = notes.at(-1);
      const nearTrap = (bar.traps ?? "").split(",").filter(Boolean).some((t) => Math.abs(Number(t.split(":")[0]) - n.step) < 1);
      if (last && (nearTrap || (!hard && n.flags.includes("~")) || pluck.at - last.at < (hard ? HARD_GAP : MIN_GAP[song.id]!) - 0.001)) { last.extras.push(pluck); continue; }
      if (!last && n.flags.includes("~")) throw new Error(`${song.id}: a lick can't come before the first note`);
      const rank = heard.indexOf(hz(n.pitches.at(-1)!));
      const lane = n.flags.includes("S") ? LANE.STRUM : heard.length === 1 ? 1 : Math.min(2, Math.floor((rank / (heard.length - 1)) * 2.99));
      notes.push({ ...pluck, lane, hold: n.flags.includes("h"), extras: [] });
    }
    for (const t of (bar.traps ?? "").split(",").filter(Boolean)) {
      const [s, lane] = t.split(":").map(Number);
      traps.push({ at: at + s! * step, lane: lane! });
    }
    at += 16 * step;
  });
  for (const t of traps) for (const n of notes) {
    if (Math.abs(n.at - t.at) < 0.001) throw new Error(`${song.id}: a crystal sits on a note at ${t.at.toFixed(2)} s`);
  }
  return { notes, band, traps, beats, sections, end: at };
}

function master(x: Float32Array, level: number): Float32Array {
  return biquad(x, "peak", 1800, 0.6, 2).map((v) => Math.tanh(v * 1.25 * level) * 0.9);
}

function fade(x: Float32Array, inSeconds: number) {
  const a = inSeconds * RATE, z = 0.012 * RATE;
  for (let i = 0; i < x.length; i++) x[i]! *= Math.min(1, a ? i / a : 1, (x.length - 1 - i) / z);
  return x;
}

type Clip = { name: string; pcm: Float32Array };

async function bakeSong(song: Song, tmp: string) {
  const { band, end } = read(song, false);
  const seconds = end + 1.6;
  const cache = new Map<string, Float32Array>();
  const stem = new Float32Array(Math.ceil(seconds * RATE));
  for (const e of band) {
    let pcm = cache.get(e.key);
    if (!pcm) cache.set(e.key, (pcm = e.render()));
    add(stem, pcm, e.at, e.gain);
  }
  const warm = biquad(stem, "hp", 70);
  const clips = new Map<string, Clip>();
  const hash = (parts: unknown) => createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 16);
  // What can be heard between two times: the same answer means the same clip.
  const heard = (from: number, to: number) => band.filter((e) => e.at < to && e.at + cache.get(e.key)!.length / RATE > from).map((e) => [e.key, Math.round((e.at - from) * 500)]);
  let used = 0;
  const clip = (key: unknown, render: () => Float32Array, avoid: string[]): string => {
    for (const twin of ["a", "b", "c"]) {
      const id = hash([song.id, key, twin]);
      if (avoid.includes(id)) continue;
      if (!clips.has(id)) clips.set(id, { name: `${song.id}${used++}`, pcm: master(render(), song.level) });
      return id;
    }
    throw new Error("no twin left");
  };
  const levels = [false, true].map((hard) => bakeLevel(hard));

  function bakeLevel(hard: boolean) {
  const { notes, traps, beats, sections } = read(song, hard), ideal = warm.slice(), window = hard ? HARD_WINDOW : WINDOW;
  const cut = (from: number, to: number) => warm.slice(Math.round(from * RATE), Math.round(to * RATE));
  const first = notes[0]!;
  const introId = clip(["intro"], () => fade(cut(0, first.at + TAIL), 0.004), []);
  let before = [introId];
  const rows = notes.map((n, i) => {
    const next = notes[i + 1]?.at ?? seconds - TAIL;
    const to = next + TAIL, plucks = [n, ...n.extras].map((p) => ({ at: p.at - n.at, pitches: p.pitches, seconds: p.seconds }));
    const mine = guitar(plucks, Math.min(to - n.at, (plucks.at(-1)!.at + plucks.at(-1)!.seconds) + 0.35), song.drive);
    add(ideal, mine, n.at, 0.45);
    const hit = clip([heard(n.at, to), plucks, Math.round((to - n.at) * 500)], () => { const x = cut(n.at, to); add(x, mine, 0, 0.45); return fade(x, 0.0008); }, before);
    const from = n.at + window;
    const miss = clip(["miss", heard(from, to), Math.round((to - from) * 500)], () => { const x = cut(from, to); add(x, scratch(), 0, 0.5); return fade(x, 0.002); }, [...before, hit]);
    before = [hit, miss];
    return { n, hit, miss };
  });

  const order = [...new Set([introId, ...rows.flatMap((r) => [r.hit, r.miss])])], indexOf = new Map(order.map((id, i) => [id, i]));
  const ms = (s: number) => Math.round(s * 1000);
  const chart = {
    title: song.title,
    window: ms(window),
    end: ms(end),
    intro: indexOf.get(introId),
    at: rows.map((r) => ms(r.n.at)),
    lane: rows.map((r) => r.n.lane),
    hold: rows.map((r) => (r.n.hold ? ms(r.n.seconds * 0.85) : 0)),
    hit: rows.map((r) => indexOf.get(r.hit)),
    miss: rows.map((r) => indexOf.get(r.miss)),
    trapAt: traps.map((t) => ms(t.at)),
    trapLane: traps.map((t) => t.lane),
    beats: beats.map(ms),
    sectionAt: sections.map((s) => ms(s.at)),
    leaves: sections.map((s) => s.leaves),
    // Advice comes before the notes it is about, and a farewell as its player goes.
    captionAt: sections.filter((s) => s.caption).map((s, i) => (s.leaves >= 0 ? ms(s.at) : i === 0 && s === sections[0] ? 0 : ms(s.at - CAPTION_LEAD))),
    captions: sections.filter((s) => s.caption).map((s) => s.caption),
  };
  writeFileSync(join(CHARTS, `${song.id.toLowerCase()}${hard ? "_hard" : ""}.json`), JSON.stringify(chart));
  if (!hard) writeFileSync(join(PREVIEW, `${song.id}.wav`), encodeWav(master(ideal, song.level), RATE));
  console.log(`${song.title}, ${hard ? "hard" : "normal"}: ${notes.length} notes (${(notes.length / (end - first.at)).toFixed(2)}/s), lanes ${[0, 1, 2, 3].map((l) => rows.filter((r) => r.n.lane === l).length).join("/")}, ${order.length} clips`);
  return { id: `${song.id}${hard ? "Hard" : ""}`, names: order.map((id) => clips.get(id)!.name) };
  }

  const ffmpeg = Bun.which("ffmpeg");
  if (!ffmpeg) throw new Error(`${FFMPEG_HINT}.`);
  const made = [...clips.values()], queue = [...made];
  await Promise.all(Array.from({ length: 16 }, async () => {
    for (let c = queue.pop(); c; c = queue.pop()) {
      const wav = join(tmp, `${c.name}.wav`);
      writeFileSync(wav, encodeWav(c.pcm, RATE));
      const p = Bun.spawn([ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-i", wav, "-c:a", "libopus", "-b:a", `${KBPS}k`, "-vbr", "constrained", "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact", join(AUDIO, `${c.name}.ogg`)], { stderr: "pipe" });
      if ((await p.exited) !== 0) throw new Error(`ffmpeg failed on ${c.name}: ${await new Response(p.stderr).text()}`);
    }
  }));

  const bytes = made.reduce((sum, c) => sum + Bun.file(join(AUDIO, `${c.name}.ogg`)).size, 0);
  console.log(`${song.title}: ${end.toFixed(1)} s, ${made.length} clips, ${(bytes / 1024).toFixed(0)} KB`);
  return { names: made.map((c) => c.name), levels };
}

if (import.meta.main) {
  for (const dir of [AUDIO, CHARTS, PREVIEW]) mkdirSync(dir, { recursive: true });
  for (const f of readdirSync(AUDIO)) rmSync(join(AUDIO, f));
  const tmp = mkdtempSync(join(tmpdir(), "second-hands-"));
  try {
    const baked = [];
    for (const song of SONGS) baked.push(await bakeSong(song, tmp));
    writeFileSync(join(AUDIO, "audio.xml"), `<resources>\n    <audios>\n${baked.flatMap((b) => b.names).map((n) => `        <audio id="${n}" filename="${n}.ogg"/>`).join("\n")}\n    </audios>\n</resources>\n`);
    writeFileSync(join(CHARTS, "charts.xml"), `<resources>\n${SONGS.flatMap((s) => [["", ""], ["Hard", "_hard"]].map(([id, file]) => `    <jsonData id="Chart${s.id}${id}" filename="${s.id.toLowerCase()}${file}.json"/>`)).join("\n")}\n</resources>\n`);
    const functions = baked.flatMap((b) => b.levels).map((b) => `    function clips${b.id}() as Array<ResourceId> {\n        return [\n${b.names.map((n) => `            Rez.Audios.${n}`).join(",\n")}\n        ] as Array<ResourceId>;\n    }`).join("\n\n");
    writeFileSync(join(ROOT, "source/Clips.mc"), `import Toybox.Lang;\n\n// Written by bake-songs.ts.\nmodule Clips {\n${functions}\n}\n`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
