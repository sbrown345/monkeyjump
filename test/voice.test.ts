import { beforeAll, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { lint } from "../src/lint/lint.ts";
import { enrichPrg } from "../src/prg/debugxml.ts";
import { parsePrg } from "../src/prg/reader.ts";
import { Session } from "../src/session.ts";
import { linkOptions } from "../src/sim/phone.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";
import { encodeWav } from "../src/sim/sound.ts";

const DIR = join(import.meta.dir, "..", "fixtures", "voice");
const PRG = join(DIR, "bin", "Voice.prg");
const tmp = mkdtempSync(join(tmpdir(), "mj-voice-"));
const tone = (rate: number, secs: number, amp: number) => Float32Array.from({ length: rate * secs }, (_, i) => amp * Math.sin((2 * Math.PI * 440 * i) / rate));

beforeAll(() => {
  const newest = Math.max(...readdirSync(join(DIR, "source")).map((p) => statSync(join(DIR, "source", p)).mtimeMs), statSync(join(DIR, "manifest.xml")).mtimeMs);
  if (!existsSync(PRG) || statSync(PRG).mtimeMs < newest) {
    const r = buildCold(DIR, { out: PRG });
    if (!r.ok) throw new Error(r.raw);
  }
  writeFileSync(join(tmp, "mic.wav"), encodeWav(tone(16000, 2, 0.5), 16000));
  writeFileSync(join(tmp, "reply.wav"), encodeWav(tone(8000, 1, 0.4), 8000));
  writeFileSync(join(tmp, "routes.json"), JSON.stringify({ routes: [{ url: "https://voice.test/up", method: "POST", json: { ok: true } }, { url: "https://voice.test/reply.wav", file: "reply.wav" }] }));
}, 120_000);

const run = (o: { lte?: boolean; mic?: boolean }) => {
  const s = new Session(PRG, { ...linkOptions({ web: join(tmp, "routes.json"), lte: o.lte }), mic: o.mic ? join(tmp, "mic.wav") : undefined });
  s.start();
  s.sim.runFor(14_000);
  return { s, lines: s.sim.log.map((l) => l.text) };
};

describe("voice fixture: LTE, microphone, streamed audio", () => {
  test("records, uploads over LTE, streams the reply and plays it", () => {
    const { s, lines } = run({ lte: true, mic: true });
    expect(s.sim.crash).toBeNull();
    expect(lines.slice(0, 5)).toEqual(["lte connected=false code=4", "lte connected=true code=null", "supported true", "window 8000", "capturing true"]);
    const data = lines.filter((l) => l.startsWith("data "));
    expect(data.slice(0, 2).map((l) => l.split(" ")[1])).toEqual(["8000", "8000"]);
    expect(data.every((l) => Number(l.split(" ")[3]) > 16000)).toBe(true);
    expect(lines).toContain("reply 200 16044");
    expect(lines.filter((l) => l === "up 200").length).toBe(data.length);
    expect(lines.filter((l) => l.startsWith("ready ")).length).toBeGreaterThan(3);
    expect(lines.filter((l) => l.startsWith("state "))).toEqual(["state 1", "state 0", "state 1", "state 0"]);
    expect(lines.at(-1)).toBe("done");
    expect(s.sim.webLog.every((r) => r.from === "route over lte")).toBe(true);
  });

  test("each window is a WAV file of its own, header included in :windowSize", () => {
    const windows = run({ lte: true, mic: true }).lines.filter((l) => l.startsWith("data ")).map((l) => l.split(" "));
    expect(windows[0]![7]).toBe("7956");
    expect(windows.every((w) => w[5] === "true" && Number(w[7]) === Number(w[1]) - 44)).toBe(true);
    const heardMs = windows.reduce((n, w) => n + Number(w[7]), 0) / 16;
    expect(heardMs).toBeGreaterThanOrEqual(1200);
    expect(heardMs).toBeLessThan(1220);
  });

  test("the stream plays for as long as its PCM lasts", () => {
    const { s } = run({ lte: true, mic: true });
    const at = (text: string, nth = 0) => s.sim.log.filter((l) => l.text === text)[nth]!.ms;
    expect(at("state 0") - at("state 1")).toBeGreaterThan(950);
    expect(at("state 0") - at("state 1")).toBeLessThan(1150);
    expect(at("state 0", 1) - at("state 1", 1)).toBeCloseTo(1000, -1);
  });

  test("without --mic the microphone hears silence", () => {
    const { lines, s } = run({ lte: true });
    expect(lines.filter((l) => l.startsWith("data ")).every((l) => l.includes(" peak 0 "))).toBe(true);
    expect(s.sim.warnings.some((w) => w.text.includes("--mic"))).toBe(true);
  });

  test("without --lte the modem stays off and nothing is recorded", () => {
    const { lines } = run({});
    expect(lines).toEqual(["lte connected=false code=0"]);
  });

  test("lint wants AudioInput for Audio.Capture", () => {
    const prg = parsePrg(new Uint8Array(readFileSync(PRG)));
    enrichPrg(prg, PRG, DEFAULT_DEVICE);
    expect(lint(prg, { ciq: "6.0.3" }).filter((f) => f.rule === "permission")).toEqual([]);
  });
});

describe("--wall-clock", () => {
  test("holds watch time to the wall clock, and leaves it alone without the flag", () => {
    const timed = (wallClock: boolean) => {
      const s = new Session(PRG, { ...linkOptions({ web: join(tmp, "routes.json"), lte: true }), wallClock });
      s.start();
      const t0 = performance.now();
      s.sim.runFor(1500);
      return performance.now() - t0;
    };
    expect(timed(true)).toBeGreaterThanOrEqual(1400);
    expect(timed(false)).toBeLessThan(1000);
  });
});
