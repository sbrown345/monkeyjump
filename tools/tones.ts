import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { TONE_COUNT, TONE_END, TONE_FIRST_MS, TONE_SLOT_MS, analyseTones } from "../src/probe/tones.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";
import { decodeWav, TONE_NOTES, type Note } from "../src/sim/sound.ts";

const ROOT = join(import.meta.dir, "..");
const TONE_NAMES = ["KEY", "START", "STOP", "MSG", "ALERT_HI", "ALERT_LO", "LOUD_BEEP", "INTERVAL_ALERT", "ALARM", "RESET", "LAP", "CANARY", "TIME_ALERT", "DISTANCE_ALERT", "FAILURE", "SUCCESS", "POWER", "LOW_BATTERY", "ERROR"];
const RECORD_RATE = 48000;

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? undefined : args[i + 1];
};
const device = flag("device") ?? DEFAULT_DEVICE;
const write = args.includes("--write");
const show = (notes: Note[]) => (notes.length ? notes.map((n) => (n.hz ? `${n.hz} Hz ${n.ms} ms` : `rest ${n.ms} ms`)).join(", ") : "silent");

async function record(): Promise<string> {
  // ffmpeg's avfoundation input drops about 12% of the Mac microphone's samples (20 s asked, 17.6 s written), which moves every tone off its slot.
  const rec = Bun.which("rec");
  if (!rec) throw new Error("sox's rec isn't on PATH. Run the same command inside `nix shell nixpkgs#sox -c …`, or `brew install sox`.");
  const seconds = Number(flag("seconds") ?? 90);
  const dir = join(ROOT, "out", "device-logs");
  mkdirSync(dir, { recursive: true });
  const path = join(dir, `tones-${new Date().toISOString().replace(/[:.]/g, "-")}.wav`);
  const mic = flag("mic");
  console.log(`recording ${seconds} s from ${mic ?? "the default microphone"}: press START on MJ Probe's page 19 now, with the watch next to the Mac`);
  const input = mic ? ["-t", "coreaudio", mic] : ["-d"];
  const proc = Bun.spawn(["sox", "-q", ...input, "-c", "1", "-r", String(RECORD_RATE), "-b", "16", path, "trim", "0", String(seconds)], { stderr: "inherit" });
  if ((await proc.exited) !== 0 || !existsSync(path)) throw new Error("sox could not record (is the microphone allowed for this terminal app?)");
  console.log(`saved ${path}`);
  return path;
}

const cmd = args[0];
if (cmd !== "record" && cmd !== "analyse") {
  console.log("usage: bun tools/tones.ts record [--seconds 90] [--mic NAME] [--write] | analyse <file.wav> [--write]");
  process.exit(2);
}
const wav = cmd === "record" ? await record() : args[1]!;
const pcm = decodeWav(new Uint8Array(readFileSync(wav)));
if (!pcm) throw new Error(`${wav} is not a PCM WAV file`);
const cap = analyseTones(pcm);
if (cap.markerAtMs === null) {
  console.log(`no ${TONE_COUNT}-tone run found (noise level ${cap.noise.toFixed(4)}). If the watch played nothing, its tones setting is off: playTone is silent then.`);
  process.exit(1);
}
console.log(`marker at ${(cap.markerAtMs / 1000).toFixed(2)} s; slots every ${TONE_SLOT_MS} ms from +${TONE_FIRST_MS} ms; noise level ${cap.noise.toFixed(4)}`);
cap.tones.forEach((notes, i) => console.log(`${String(i).padStart(2)} TONE_${TONE_NAMES[i]!.padEnd(15)} ${show(notes)}`));
console.log(`end marker (expected ${show(TONE_END)}): ${show(cap.end)}`);
const silent = cap.tones.filter((t) => !t.length).length;
if (silent) console.log(`${silent} tones were silent or too quiet to measure: mj keeps its stand-ins for those`);
if (write) {
  const file = join(ROOT, "profiles", `${device}.json`);
  const profile = JSON.parse(readFileSync(file, "utf8"));
  const toneNotes: Record<string, Note[]> = {};
  cap.tones.forEach((notes, i) => {
    if (notes.length) toneNotes[i] = notes;
  });
  profile.facts = { ...profile.facts, toneNotes, toneNotesFrom: `${basename(wav)}: the watch through the Mac's microphone (tools/tones.ts); stand-ins ${Object.keys(TONE_NOTES).length - Object.keys(toneNotes).length} left` };
  writeFileSync(file, JSON.stringify(profile, null, 2));
  console.log(`wrote ${Object.keys(toneNotes).length} tones to ${file} (facts.toneNotes)`);
}
