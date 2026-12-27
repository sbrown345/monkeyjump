import { beforeAll, describe, expect, test } from "bun:test";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildAsync } from "../src/build/build.ts";
import { lint } from "../src/lint/lint.ts";
import { enrichPrg } from "../src/prg/debugxml.ts";
import { parsePrg } from "../src/prg/reader.ts";
import { Session } from "../src/session.ts";
import { linkOptions } from "../src/sim/phone.ts";
import { DEFAULT_DEVICE, loadProfile, type Profile } from "../src/sim/profile.ts";
import { encodeWav } from "../src/sim/sound.ts";
import { Speaker } from "../src/web/speaker.ts";
import { sharedPrg } from "./fixtures.ts";

let PRG = "";
const tmp = mkdtempSync(join(tmpdir(), "mj-voice-"));
const tone = (rate: number, secs: number, amp: number) => Float32Array.from({ length: rate * secs }, (_, i) => amp * Math.sin((2 * Math.PI * 440 * i) / rate));

beforeAll(() => {
  PRG = sharedPrg("fixtures/voice");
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

const watchThatPlaysStreamsAndBareSound = (): Profile => {
  const p = loadProfile();
  return { ...p, facts: { ...p.facts, streamsSilent: false, bareSoundRefused: false } };
};

async function voiceApp(name: string, source: string) {
  const dir = join(tmp, name);
  cpSync(join(import.meta.dir, "..", "fixtures", "voice"), dir, { recursive: true, filter: (from) => !/bin$/.test(from) });
  for (const file of readdirSync(join(dir, "source"))) rmSync(join(dir, "source", file));
  writeFileSync(join(dir, "source", "VoiceApp.mc"), source);
  const built = await buildAsync(dir, {});
  if (!built.ok) throw new Error(built.raw);
  return built.prg;
}

function playInPage(s: Session, forMs: number, before: (ms: number) => boolean | void) {
  const played: { atS: number; lengthS: number }[] = [], page = { nowS: 0 };
  class Node { gain = {}; buffer: { duration: number } | null = null; connect() {} stop() {} start(atS: number) { played.push({ atS, lengthS: this.buffer!.duration }); } }
  class Context { state = "running"; destination = {}; get currentTime() { return page.nowS; } createBufferSource() { return new Node(); } createBuffer(_: number, n: number, rate: number) { return { duration: n / rate, copyToChannel() {} }; } }
  const real = { AudioContext: globalThis.AudioContext, GainNode: globalThis.GainNode };
  Object.assign(globalThis, { AudioContext: Context, GainNode: Node });
  try {
    const speaker = new Speaker();
    speaker.wake();
    s.start();
    for (let ms = 0; ms < forMs && !before(ms); ms += 40) {
      s.sim.runFor(40);
      page.nowS = ms / 1000;
      speaker.play(s.sim);
    }
  } finally {
    Object.assign(globalThis, real);
  }
  return played;
}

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

  test("a web page plays the whole stream, each piece from where the last one ends", () => {
    const s = new Session(PRG, { ...linkOptions({ web: join(tmp, "routes.json"), lte: true }), mic: join(tmp, "mic.wav"), profile: watchThatPlaysStreamsAndBareSound() });
    const played = playInPage(s, 14_000, () => s.sim.log.some((l) => l.text === "state 0"));
    expect(played.length).toBeGreaterThan(1);
    expect(played.reduce((n, p) => n + p.lengthS, 0)).toBeCloseTo(1, 3);
    for (const [i, p] of played.slice(1).entries()) expect(p.atS).toBeCloseTo(played[i]!.atS + played[i]!.lengthS, 6);
  });

  test("a web page plays each launch's own generated sound, though every launch numbers its sounds the same", async () => {
    const played: number[] = [];
    class Node { gain = {}; buffer: { samples: number } | null = null; connect() {} stop() {} start() { played.push(this.buffer!.samples); } }
    class Context { state = "running"; currentTime = 0; destination = {}; createBufferSource() { return new Node(); } createBuffer(_: number, samples: number) { return { samples, copyToChannel() {} }; } }
    const real = { AudioContext: globalThis.AudioContext, GainNode: globalThis.GainNode };
    Object.assign(globalThis, { AudioContext: Context, GainNode: Node });
    try {
      const speaker = new Speaker(), s = new Session(PRG, { logFile: false }).start();
      speaker.wake();
      for (const samples of [500, 1000]) {
        s.relaunch();
        const sym = s.sim.addDynamicClip({ format: { container: 0, codec: 0, hz: 8000, channels: 1 }, parts: [encodeWav(new Float32Array(samples), 8000)] });
        s.sim.sounds = [{ kind: "clip", atUs: 0, sym, fromMs: 0 }];
        speaker.play(s.sim);
        await Bun.sleep(1);
      }
    } finally { Object.assign(globalThis, real); }
    expect(played).toEqual([500, 1000]);
  });

  test("the stream plays for as long as its PCM lasts", () => {
    const { s } = run({ lte: true, mic: true });
    const at = (text: string, nth = 0) => s.sim.log.filter((l) => l.text === text)[nth]!.ms;
    expect(at("state 0") - at("state 1")).toBeGreaterThan(950);
    expect(at("state 0") - at("state 1")).toBeLessThan(1150);
    expect(at("state 0", 1) - at("state 1", 1)).toBeCloseTo(1000, -1);
  });

  test("a window that filled while the app was busy is still delivered when stop() comes next", async () => {
    const prg = await voiceApp("late", `import Toybox.Application;
import Toybox.Audio;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;
class VoiceApp extends Application.AppBase {
    var mBusy as Timer.Timer = new Timer.Timer();
    var mStop as Timer.Timer = new Timer.Timer();
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new WatchUi.View()]; }
    function onStart(state) {
        var fmt = {:containerFormat => Audio.CONTAINER_WAV, :codec => Audio.CODEC_LPCM, :frequency => Audio.FREQ_8_KHZ, :channels => Audio.CHANNEL_MONO};
        Audio.Capture.initializeAudioCapture(self, {:format => fmt, :windowSize => 8044, :windowFilledBehavior => Audio.Capture.WINDOW_FILLED_CONTINUE});
        Audio.Capture.start();
        mBusy.start(method(:work), 480, false);
        mStop.start(method(:stopCapture), 520, false);
    }
    function work() as Void { for (var t = System.getTimer(); System.getTimer() - t < 60;) {} }
    function stopCapture() as Void { Audio.Capture.stop(); }
    function onData(bytes as ByteArray) as Void { System.println(bytes.size()); }
    function onError(err) as Void { System.println("error " + err); }
    function onComplete() as Void { System.println("complete"); }
}
`);
    const { sim } = new Session(prg, { mic: join(tmp, "mic.wav") }).start();
    sim.runFor(2000);
    expect(sim.crash).toBeNull();
    const said = sim.log.map((l) => l.text);
    expect(said).toEqual(["8044", expect.any(String), "complete"]);
    expect(Number(said[1])).toBeGreaterThan(44);
    expect(Number(said[1])).toBeLessThan(2000);
  });

  test("a paused DynamicAudioSource or stream resumes where it stopped", async () => {
    const prg = await voiceApp("resume", `import Toybox.Application;
import Toybox.Audio;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;
const FORMAT = {:containerFormat => Audio.CONTAINER_WAV, :codec => Audio.CODEC_LPCM, :frequency => Audio.FREQ_8_KHZ, :channels => Audio.CHANNEL_MONO};
class VoiceApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new PlayView()]; }
}
class Tone extends Audio.Output.StreamingAudioSource {
    var mLeft as Number = 40000;
    function initialize() { StreamingAudioSource.initialize({:bufferSize => 8000, :format => FORMAT}); }
    function onReadyForData(free as Number) as Void {
        mLeft -= append(new [free < mLeft ? free : mLeft]b);
        if (mLeft == 0) { end(); }
    }
}
class PlayView extends WatchUi.View {
    function initialize() { View.initialize(); Audio.Output.registerStateChangeHandler(method(:onState)); }
    function onState(state as Audio.Output.PlaybackState) as Void { System.println(state); }
    function dynamic() as Void {
        var builder = new Audio.Output.DynamicAudioSourceBuilder({:format => FORMAT});
        builder.append(new [40000]b);
        Audio.Output.play(builder.complete(), null);
    }
    function stream() as Void { Audio.Output.play(new Tone(), null); }
    function pause() as Void { Audio.Output.pause(); }
    function resume() as Void { Audio.Output.resume(); }
    function position() as Void { System.println(Audio.Output.getPosition()); }
}
`);
    const SOUND_MS = 2500;
    for (const source of ["dynamic", "stream"]) for (const pauses of [1, 20]) {
      const s = new Session(prg, { profile: watchThatPlaysStreamsAndBareSound() }).start();
      s.run(`call view.${source}; ${`wait ${pauses === 1 ? 1000 : 30}ms; call view.pause; wait 1s; call view.resume; `.repeat(pauses)}wait 4s`);
      expect(s.sim.crash).toBeNull();
      const states = s.sim.log.map((l) => ({ state: Number(l.text), ms: l.ms }));
      expect(states.map((l) => l.state), source).toEqual([1, ...Array.from({ length: pauses }, () => [2, 1]).flat(), 0]);
      const playingMs = states.reduce((sum, l, i) => sum + (l.state === 1 ? states[i + 1]!.ms - l.ms : 0), 0);
      expect(Math.abs(playingMs - SOUND_MS), `${source}, ${pauses} pauses: ${playingMs} ms`).toBeLessThan(200);
    }
    const asked = new Session(prg, {}).start();
    delete asked.sim.profile.facts?.audioPositionReadsZero;
    asked.run("call view.stream; wait 1010ms; call view.pause; wait 1s; call view.resume; call view.position");
    expect(asked.sim.log.at(-1)!.text).toMatch(/^10\d\d$/);
    const s = new Session(prg, { profile: watchThatPlaysStreamsAndBareSound() });
    const played = playInPage(s, 6000, (ms) => { if (ms === 0) s.run("call view.stream"); if (ms === 1000) s.run("call view.pause"); if (ms === 2000) s.run("call view.resume"); });
    expect(played.filter((p) => p.atS >= 2).reduce((n, p) => n + p.lengthS, 0)).toBeCloseTo(1.5, 1);
  }, 60_000);

  test("a fenix 9 Pro plays Opus built at run time, refuses sound without a header, plays a stream in silence, and fills its storage", async () => {
    const page = (granule: number, body: number[]) => {
      const b = new Uint8Array(28 + body.length);
      b.set(new TextEncoder().encode("OggS"));
      new DataView(b.buffer).setBigUint64(6, BigInt(granule), true);
      b.set([1, body.length], 26);
      b.set(body, 28);
      return [...b];
    };
    const opus = [...page(0, [...new TextEncoder().encode("OpusHead"), 1, 1, 0x38, 1, 0x80, 0xbb, 0, 0, 0, 0, 0]), ...page(312 + 48000 * 1.5, [1, 2, 3])];
    const prg = await voiceApp("watch", `import Toybox.Application;
import Toybox.Audio;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;
class VoiceApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new PlayView()]; }
}
class Quiet extends Audio.Output.StreamingAudioSource {
    function initialize() { StreamingAudioSource.initialize({:bufferSize => 8000, :format => {:containerFormat => Audio.CONTAINER_WAV, :codec => Audio.CODEC_LPCM, :frequency => Audio.FREQ_8_KHZ, :channels => Audio.CHANNEL_MONO}}); }
    function onReadyForData(free as Number) as Void { append(new [800]b); end(); }
}
class PlayView extends WatchUi.View {
    function initialize() { View.initialize(); Audio.Output.registerStateChangeHandler(method(:onState)); }
    function onState(state as Audio.Output.PlaybackState) as Void { System.println(state); }
    function whole(container, codec, bytes as ByteArray) as Void {
        var builder = new Audio.Output.DynamicAudioSourceBuilder({:format => {:containerFormat => container, :codec => codec, :frequency => Audio.FREQ_24_KHZ, :channels => Audio.CHANNEL_MONO}});
        builder.append(bytes);
        try { Audio.Output.play(builder.complete(), null); } catch (e) { System.println(e.getErrorMessage()); }
    }
    function opus() as Void { whole(Audio.CONTAINER_OGG, Audio.CODEC_OPUS, [${opus.join(", ")}]b); }
    function bare() as Void { whole(Audio.CONTAINER_WAV, Audio.CODEC_LPCM, new [800]b); }
    function stream() as Void { Audio.Output.play(new Quiet(), null); }
    function fill() as Void {
        var n = 0;
        try { while (n < 400) { Application.Storage.setValue(n, new [30000]b); n++; } }
        catch (e instanceof Lang.StorageFullException) { System.println(n); }
        Application.Storage.deleteValue(0);
        Application.Storage.setValue("again", new [29000]b);
    }
}
`);
    const s = new Session(prg, {}).start(), said = () => s.sim.log.splice(0);
    s.run("call view.opus; wait 3s");
    const [began, ended] = said();
    expect([began!.text, ended!.text]).toEqual(["1", "0"]);
    expect(ended!.ms - began!.ms).toBeCloseTo(1500, -1);
    expect(s.sim.sounds.length).toBe(1);
    s.run("call view.bare; wait 1s");
    expect(said().map((l) => l.text)).toEqual(["Expected an object of type Toybox.Audio.AudioSource"]);
    s.run("call view.stream; wait 1s");
    expect(said().map((l) => l.text)).toEqual(["1", "0"]);
    expect(s.sim.sounds.length).toBe(1);
    expect(s.sim.warnings.some((w) => w.text.includes("StreamingAudioSource makes no sound"))).toBe(true);
    s.run("call view.fill");
    expect(said().map((l) => l.text)).toEqual(["348"]);
    expect(s.sim.crash).toBeNull();
  }, 60_000);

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
    const timed = (wallClock: boolean, watchMs: number) => {
      const t0 = performance.now();
      const s = new Session(PRG, { ...linkOptions({ web: join(tmp, "routes.json"), lte: true }), wallClock });
      s.start();
      s.sim.runFor(watchMs);
      return { realMs: performance.now() - t0, clockMs: s.sim.clock / 1000 };
    };
    const held = timed(true, 1500), free = timed(false, 60_000);
    expect(held.realMs).toBeGreaterThanOrEqual(held.clockMs - 5);
    expect(free.realMs).toBeLessThan(free.clockMs / 2);
  });
});
