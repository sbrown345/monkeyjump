import { afterAll, expect, spyOn, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseClock } from "../src/session.ts";
import { voiceMoment } from "../src/tools/replay.ts";
import { bridge } from "../src/web/bridge.ts";
import { type Recording, watchTimeAt } from "../src/web/recording.ts";
import { VoiceRecording } from "../src/web/voice.ts";

const tmp = mkdtempSync(join(tmpdir(), "mj-recording-test-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const PAUSED_THEN_RESTARTED: Recording = {
  mj: 1, app: "Trail: Run!", device: "watch", voiceMs: 20_000,
  launches: [
    { report: "launch-1.zip", clock: [[0, 5000], [4000, 9000], [8000, 9000], [10_000, 11_000]] },
    { report: "launch-2.zip", clock: [[10_100, 0], [20_000, 9900]] },
  ],
};

test("a time in the voice finds the launch and its watch time, through a pause and a restart", () => {
  const at = (ms: number) => watchTimeAt(PAUSED_THEN_RESTARTED, ms);
  expect(at(0)).toEqual({ report: "launch-1.zip", watchMs: 5000 });
  expect(at(2000)).toEqual({ report: "launch-1.zip", watchMs: 7000 });
  expect(at(6000)).toEqual({ report: "launch-1.zip", watchMs: 9000 });
  expect(at(10_050)).toEqual({ report: "launch-1.zip", watchMs: 11_000 });
  expect(at(12_100)).toEqual({ report: "launch-2.zip", watchMs: 2000 });
  expect(at(20_000)).toEqual({ report: "launch-2.zip", watchMs: 9900 });
  expect(() => at(20_001)).toThrow("0:20 long");
});

test("a voice time reads as minutes and seconds or as a duration", () => {
  expect(["3:42", "0:07.5", "12:00", "90s"].map(parseClock)).toEqual([222_000, 7500, 720_000, 90_000]);
  for (const wrong of ["3:75", "-1s", "soon"]) expect(() => parseClock(wrong)).toThrow("bad duration");
});

test("a recording can't send a replay outside its folder", () => {
  const folder = join(tmp, "odd");
  mkdirSync(folder);
  expect(() => voiceMoment(folder, 0)).toThrow("isn't a recording");
  writeFileSync(join(folder, "recording.json"), JSON.stringify({ ...PAUSED_THEN_RESTARTED, launches: [{ report: "../launch-1.zip", clock: [[0, 0]] }] }));
  expect(() => voiceMoment(folder, 0)).toThrow("can't be trusted");
});

test("mj serve keeps a recording only from its own page, in a private folder", async () => {
  const root = join(tmp, "recordings"), { server, browserToken, cleanup } = bridge(0, () => "", {}, undefined, root);
  const url = server.url.origin;
  const send = (files: Record<string, string>, token: string = browserToken, origin = url) => {
    const form = new FormData();
    for (const [name, text] of Object.entries(files)) form.append(name, new File([text], name));
    return fetch(`${url}/recording?token=${token}`, { method: "POST", body: form, headers: { Origin: origin } });
  };
  const files = { "voice.wav": "RIFF", "recording.json": JSON.stringify(PAUSED_THEN_RESTARTED), "RECORDING.md": "#", "launch-1.zip": "PK" };
  try {
    expect((await send(files, "wrong")).status).toBe(403);
    expect((await send(files, browserToken, "https://elsewhere.test")).status).toBe(403);
    expect((await send({ ...files, "../escape": "no" })).status).toBe(400);
    expect((await send({ "recording.json": "{}" })).status).toBe(400);
    const saved = await send(files);
    expect(saved.status).toBe(200);
    const { path } = await saved.json() as { path: string };
    expect(path).toMatch(/recordings\/[\d-]+-trail-run$/);
    expect(readdirSync(root)).toHaveLength(1);
    expect(readdirSync(path).sort()).toEqual(Object.keys(files).sort());
    expect(readFileSync(join(path, "voice.wav"), "utf8")).toBe("RIFF");
    expect([statSync(path).mode & 0o777, statSync(join(path, "voice.wav")).mode & 0o777]).toEqual([0o700, 0o600]);
  } finally { cleanup(); server.stop(true); }
});

test("the microphone turns off when a recording can't start or can't keep the inputs", async () => {
  const before = { MediaRecorder: globalThis.MediaRecorder, window: globalThis.window, mediaDevices: navigator.mediaDevices };
  let live = 0, refuses = "";
  class FakeRecorder extends EventTarget {
    state = "inactive";
    constructor(readonly stream: MediaStream) { super(); if (refuses === "construct") throw new Error("no recorder"); }
    start() { if (refuses === "start") throw new Error("no start"); this.state = "recording"; queueMicrotask(() => this.dispatchEvent(new Event("start"))); }
    stop() { this.state = "inactive"; queueMicrotask(() => this.dispatchEvent(new Event("stop"))); }
  }
  const getUserMedia = async () => { live++; return { getTracks: () => [{ stop: () => { live--; } }] }; };
  Object.assign(globalThis, { MediaRecorder: FakeRecorder, window: globalThis });
  Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia }, configurable: true });
  let ended = 0;
  const hooks = { app: "x", device: "x", watchMs: () => 0, inputs: () => { throw new Error("out of memory"); }, ended: () => { ended++; } };
  try {
    for (refuses of ["construct", "start"]) await expect(VoiceRecording.start(hooks)).rejects.toThrow("no ");
    expect(live).toBe(0);
    refuses = "";
    const recording = await VoiceRecording.start(hooks);
    expect(live).toBe(1);
    const startedMs = performance.now(), now = spyOn(performance, "now");
    try {
      now.mockReturnValue(startedMs + 5100);
      recording.tick();
      now.mockReturnValue(startedMs + 25_100);
      recording.startAnotherPart();
      await Bun.sleep(1);
      expect([live, ended]).toEqual([0, 1]);
      await expect(recording.save("")).rejects.toThrow("from 0:05 to 0:25 couldn't be saved: out of memory");
    } finally { now.mockRestore(); }
  } finally {
    VoiceRecording.release();
    Object.assign(globalThis, { MediaRecorder: before.MediaRecorder, window: before.window });
    Object.defineProperty(navigator, "mediaDevices", { value: before.mediaDevices, configurable: true });
  }
});
