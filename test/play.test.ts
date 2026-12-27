import { afterAll, beforeAll, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkDemoScript } from "../src/tools/demo.ts";
import { changeComments, newestRecording, playPage, readComments, readPlayable } from "../src/tools/play.ts";
import { replayReport } from "../src/tools/replay.ts";
import { useFontDir } from "../src/toybox/graphics.ts";
import { bridge } from "../src/web/bridge.ts";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { unpackAppBytes } from "../src/web/bundle.ts";
import { launcher } from "../src/web/launch.ts";
import type { Comment } from "../src/web/recording.ts";
import { fingerAt, shownInputs } from "../src/web/shown-inputs.ts";
import { type Action, Deck, type Entry, validateTape } from "../src/web/tape.ts";
import { sharedPrg } from "./fixtures.ts";

const CLI = join(import.meta.dir, "..", "src", "cli.ts");
const tmp = mkdtempSync(join(tmpdir(), "mj-play-test-"));
const demo = join(tmp, "a demo.zip");
const SCRIPT = 'wait 700ms; press enter; tap 200 200; hold up 700ms; drag 100 100 300 300 200ms; swipe up; tilt 0 100 -900; state battery 40; heading 1; wait 1500ms; suspend 300ms; wait 1s';
let prg = "";

const mj = (...args: string[]) => Bun.spawnSync([process.execPath, CLI, ...args]);

beforeAll(() => {
  prg = sharedPrg("fixtures/basic");
  const made = mj("run", prg, SCRIPT, "--demo", demo, "--name", "Trail </script><b>", "--quiet");
  if (made.exitCode !== 0) throw new Error(made.stderr.toString() + made.stdout.toString());
}, 120_000);
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

test("a scripted run saved with --demo replays to the same screens", () => {
  const r = replayReport(demo);
  try {
    expect(r.checks!.of).toBeGreaterThan(5);
    expect(r.checks!.same).toBe(r.checks!.of);
    expect(r.reachedMs).toBe(r.stoppedAtMs);
  } finally { r.dispose(); }
});

test("playing at any pace shows the same frames, and never runs ahead of the clock it follows", () => {
  const { app, tapes: { "launch-1.zip": saved } } = readPlayable(demo), fonts = join(tmp, "fonts");
  mkdirSync(fonts);
  const launch = launcher(unpackAppBytes(app), fonts, writeFileSync);
  useFontDir(fonts);
  const { tape, end } = saved!, deck = new Deck(launch);
  let playedToUs = 0;
  const run = deck.replay(tape, end, undefined, undefined, () => playedToUs);
  for (let turn = 0; !run.next().done; turn++) {
    if (turn > 100_000) throw new Error("the replay never ends");
    const sim = deck.sim(0);
    if (!sim || sim.clock < playedToUs) continue;
    expect(sim.clock - playedToUs).toBeLessThan(500_000);
    playedToUs += 1000 + (turn % 7) * 9000;
  }
  expect(playedToUs).toBeGreaterThanOrEqual(end.clockUs);
  expect(deck.marks.length).toBeGreaterThan(5);
  expect(deck.marks.every((m) => m.same)).toBe(true);
  expect([deck.sim(0)!.clock, deck.sim(0)!.frameCount]).toEqual([end.clockUs, end.frame]);
});

test("--demo refuses what it can't record, before it runs", () => {
  for (const step of ["relaunch", "glance out/g.png", "restore start", "2: press enter", "storage set level 3", "phone off", "replay move.csv"]) expect(() => checkDemoScript(`wait 1s; ${step}`)).toThrow("--demo");
  checkDemoScript("wait 1s; storage level; inspect view; until /ready/ 3s");
  const out = join(tmp, "no.zip");
  for (const [args, message] of [[["--demo", out, "--boost", "2"], "--boost"], [["--demo", "out.mp4"], ".zip"], [["--demo", out, "--peer", prg], "--peer"], [["--demo", out, "--phone"], "--web routes.json"]] as const) {
    const r = mj("run", prg, "wait 1s", ...args);
    expect(r.exitCode).toBe(1);
    expect(r.stderr.toString()).toContain(message);
  }
  expect(existsSync(out)).toBe(false);
});

test("a run that crashes or fails a check still leaves its recording", () => {
  const out = join(tmp, "failed.zip"), r = mj("run", prg, "wait 1s; expect log /never printed/", "--demo", out, "--quiet");
  expect(r.exitCode).toBe(1);
  expect(readPlayable(out).recording.voiceMs).toBeGreaterThan(900);
});

test("a played page holds the recording as text, and one written to a file can't reach any network", async () => {
  const page = await playPage(demo);
  expect(page).not.toContain("</script><b>");
  expect(page).toContain("connect-src 'none'");
  expect(page).toContain("Trail &#60;/script&#62;");
  expect(await playPage(demo, { token: "secret", name: "" })).toContain("connect-src 'self'");
}, 30_000);

test("comments are kept in time order, each with the command for its moment, which a page doesn't show", async () => {
  changeComments(demo, { add: { atMs: 2500, text: " too slow " } });
  const both = changeComments(demo, { add: { atMs: 1200, text: "nice" } });
  expect(both.map((c) => [c.at, c.text])).toEqual([["0:01", "nice"], ["0:02", "too slow"]]);
  expect(both[1]!.replay).toBe(`mj replay '${demo}' --at 2.5s "shot out/moment.png"`);
  expect(changeComments(demo, { remove: both[0]!.id }).map((c) => c.text)).toEqual(["too slow"]);
  expect(readComments(demo)).toHaveLength(1);
  const page = await playPage(demo);
  expect(page).toContain("too slow");
  expect(page).not.toContain(tmp);
  for (const wrong of [{}, { add: { atMs: -1, text: "x" } }, { add: { atMs: 1, text: " " } }]) expect(() => changeComments(demo, wrong)).toThrow();
});

test("the server plays recordings by name, and takes comments only from its own page", async () => {
  const root = join(tmp, "recordings"), folder = join(root, "2026-01-02-trail");
  expect(() => newestRecording(root)).toThrow("no recordings");
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "launch-1.zip"), readFileSync(demo));
  writeFileSync(join(folder, "recording.json"), JSON.stringify({ mj: 1, app: "Trail", device: "watch", voiceMs: 2000, launches: [{ report: "launch-1.zip", clock: [[0, 500], [2000, 2500]] }] }));
  expect(newestRecording(root)).toBe(folder);
  const { server, browserToken, cleanup } = bridge(0, () => "home", {}, undefined, root), url = server.url.origin;
  const say = (token: string, name: string, origin = url) => fetch(`${url}/comments?token=${token}&play=${name}`, { method: "POST", headers: { Origin: origin }, body: JSON.stringify({ add: { atMs: 61_500, text: "here" } }) });
  try {
    expect(await (await fetch(`${url}/play/2026-01-02-trail`)).text()).toContain("<title>Trail recording</title>");
    for (const name of ["", "missing", "..%2F2026-01-02-trail"]) expect((await fetch(`${url}/play/${name}`)).status).toBe(404);
    expect((await say("wrong", "2026-01-02-trail")).status).toBe(403);
    expect((await say(browserToken, "2026-01-02-trail", "https://elsewhere.test")).status).toBe(403);
    expect((await say(browserToken, "")).status).toBe(404);
    expect((await say(browserToken, "../2026-01-02-trail")).status).toBe(404);
    const [kept] = await (await say(browserToken, "2026-01-02-trail")).json() as Comment[];
    expect(kept!.replay).toContain("--voice 1:01.5");
    expect(readComments(folder)).toEqual([kept!]);
  } finally { cleanup(); server.stop(true); }
}, 30_000);

test("a recording that names a file outside its folder isn't played", () => {
  const folder = join(tmp, "odd");
  mkdirSync(folder);
  writeFileSync(join(folder, "recording.json"), JSON.stringify({ mj: 1, app: "x", device: "x", voiceMs: 1, launches: [{ report: "../a demo.zip", clock: [[0, 0]] }] }));
  expect(() => readPlayable(folder)).toThrow("isn't a recording this mj can play");
});

test("the player shows held buttons and the finger, and a quick tap long enough to see", () => {
  const { presses, touches } = shownInputs([
    [0, 0, 0, "press", "esc"], [0, 0, 1_000_000, "release", "esc"], [0, 0, 2_000_000, "hold", "up", 100],
    [0, 0, 3_000_000, "touch", 10, 10], [0, 0, 4_000_000, "move", 30, 50], [0, 0, 5_000_000, "lift"], [0, 0, 6_000_000, "drag", [[0, 0], [100, 0]], 1000],
  ]);
  expect(presses).toEqual([{ key: "back", fromUs: 0, toUs: 1_000_000 }, { key: "up", fromUs: 2_000_000, toUs: 2_250_000 }]);
  expect(touches.map((t) => [t.fromUs, t.toUs])).toEqual([[3_000_000, 5_000_000], [6_000_000, 7_000_000]]);
  expect(fingerAt(touches[0]!, 3_500_000)).toEqual({ x: 20, y: 30 });
  expect(fingerAt(touches[1]!, 6_250_000)).toEqual({ x: 25, y: 0 });
});

test("a recording's folder can't pull in a file from elsewhere", () => {
  const secret = join(tmp, "secret.txt"), recording = JSON.stringify({ mj: 1, app: "x", device: "x", voiceMs: 1, launches: [{ report: "launch-1.zip", clock: [[0, 0]] }] });
  writeFileSync(secret, "private");
  for (const name of ["voice.wav", "launch-1.zip", "recording.json", "comments.json"]) {
    const folder = join(tmp, `linked-${name}`);
    mkdirSync(folder);
    if (name !== "launch-1.zip") writeFileSync(join(folder, "launch-1.zip"), readFileSync(demo));
    if (name !== "recording.json") writeFileSync(join(folder, "recording.json"), recording);
    symlinkSync(secret, join(folder, name));
    expect(() => { readPlayable(folder); readComments(folder); }).toThrow("can't be trusted");
  }
  const folder = join(tmp, "not-sound");
  mkdirSync(folder);
  for (const [name, bytes] of [["launch-1.zip", readFileSync(demo)], ["recording.json", recording], ["voice.wav", "private"]] as const) writeFileSync(join(folder, name), bytes);
  expect(() => readPlayable(folder)).toThrow("isn't a WAV");
});

test("a report can't put its own markup in the page through the watch's size", () => {
  const files = unzipSync(readFileSync(demo)), app = unzipSync(files["app.zip"]!), info = JSON.parse(strFromU8(app["app.json"]!));
  info.profile.width = "1}</style><script>";
  const odd = join(tmp, "markup.zip");
  writeFileSync(odd, zipSync({ ...files, "app.zip": zipSync({ ...app, "app.json": strToU8(JSON.stringify(info)) }) }));
  expect(() => readPlayable(odd)).toThrow("no real screen size");
});

test("two recordings that end alike keep their comments apart", async () => {
  const ids = [];
  for (const key of ["up", "down"]) {
    const out = join(tmp, `${key}.zip`);
    expect(mj("run", prg, `wait 1s; press ${key}; wait 1s`, "--demo", out, "--quiet").exitCode).toBe(0);
    ids.push(/"id":"(\w{64})"/.exec(await playPage(out))![1]);
  }
  expect(ids[0]).not.toBe(ids[1]);
});

test("a demo keeps what the app's background service does after it closes", () => {
  const out = join(tmp, "closed.zip"), made = mj("run", sharedPrg("fixtures/processes"), "wait 100ms; close; wait 11m; storage runs", "--demo", out, "--json");
  const { status, steps } = JSON.parse(made.stdout.toString()) as { status: { watchMs: number }; steps: { output: unknown }[] };
  const r = replayReport(out);
  try {
    expect(steps.at(-1)!.output).toBe("2");
    expect(r.session.run("storage runs")[0]!.output).toBe("2");
    expect(r.reachedMs).toBeCloseTo(status.watchMs, 0);
    expect(r.reachedMs).toBeGreaterThan(660_000);
  } finally { r.dispose(); }
  const early = replayReport(out, { atMs: 60_000 });
  try {
    expect(early.session.run("storage runs")[0]!.output).not.toBe("2");
    expect(early.reachedMs).toBeCloseTo(60_000, 0);
  } finally { early.dispose(); }
  const { app, tapes: { "launch-1.zip": saved } } = readPlayable(out), fonts = join(tmp, "closed-fonts");
  mkdirSync(fonts);
  const deck = new Deck(launcher(unpackAppBytes(app), fonts, writeFileSync));
  useFontDir(fonts);
  let playedToUs = 60_000_000;
  const run = deck.replay(saved!.tape, saved!.end, undefined, undefined, () => playedToUs);
  for (let i = 0; i < 2000; i++) run.next();
  expect(deck.sim(0)!.clock).toBe(60_000_000);
  playedToUs = Infinity;
  for (let i = 0; !run.next().done; i++) if (i > 2000) throw new Error("the replay never ends");
  expect(deck.sim(0)!.clock).toBe(saved!.end.clockUs);
}, 60_000);

test("a recording can't set a date the watch's clock can't count from", () => {
  const { tapes: { "launch-1.zip": saved } } = readPlayable(demo), { tape, end } = saved!;
  validateTape(tape, end);
  for (const s of [1e25, -1, NaN, "2026"]) expect(() => validateTape([...tape, [0, 0, 0, "epoch", s]], end)).toThrow("invalid date");
  expect(() => validateTape([[0, 0, 0, "open", { epochS: 1e25 }]], end)).toThrow("invalid date");
  expect(() => validateTape([...tape, [0, 0, 0, "drag", [[0, 0], [9, 9]], 1e25]], end)).toThrow("invalid time");
});

test("inputs that leave a closed app's clock stuck don't hang a replay", () => {
  const out = join(tmp, "stuck.zip");
  expect(mj("run", sharedPrg("fixtures/processes"), "wait 100ms; close; wait 11m", "--demo", out, "--quiet").exitCode).toBe(0);
  const { app, tapes: { "launch-1.zip": saved } } = readPlayable(out), { tape, end } = saved!, fonts = join(tmp, "stuck-fonts");
  mkdirSync(fonts);
  useFontDir(fonts);
  const quit = tape.findIndex((e) => e[3] === "quit"), [seat, ticks, clockUs] = tape[quit]!;
  const inserts: Action[][] = [[["set", "time", "1" + "0".repeat(25)]], [["set", "time", "-1" + "0".repeat(25)]], [["glance"], ["start"]]];
  for (const actions of inserts) {
    const changed: Entry[] = [...tape.slice(0, quit), ...actions.map((a): Entry => [seat, ticks, clockUs, ...a]), ...tape.slice(quit)];
    validateTape(changed, end);
    const deck = new Deck(launcher(unpackAppBytes(app), fonts, writeFileSync)), run = deck.replay(changed, end);
    for (let i = 0; !run.next().done; i++) if (i > 2000) throw new Error(`${actions[0]!.join(" ")} never ends`);
  }
}, 60_000);
