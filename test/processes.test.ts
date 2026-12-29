import { beforeAll, expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { decodePNG } from "../src/gfx/canvas.ts";
import { Session, StepError } from "../src/session.ts";
import { processReport, readable } from "../src/sim/processes.ts";
import { sharedPrg } from "./fixtures.ts";

const ROOT = join(import.meta.dir, "..");
let PRG = "", BASIC = "", SERVICE = "";
const tmp = mkdtempSync(join(tmpdir(), "mj-processes-"));

beforeAll(() => {
  PRG = sharedPrg("fixtures/processes");
  BASIC = sharedPrg("fixtures/basic");
  SERVICE = sharedPrg("fixtures/service");
}, 240_000);

function run(steps: string[], storage: Record<string, unknown> = {}, process: "app" | "glance" | "background" = "app") {
  const s = new Session(PRG, { storage, process });
  s.start();
  for (const step of steps) s.step(step);
  return { s, lines: s.sim.log.map((l) => l.text) };
}

test("a registered temporal event runs the service, which hands its data and storage change to the open app", () => {
  const { s, lines } = run(["wait 2s"]);
  expect(s.sim.crash).toBeNull();
  expect(lines).toEqual(["start", "now 1794909600", "[background] start", "[background] service run 1, free true", "[background] stop", "storage changed, runs 1", "data {runs=>1}"]);
  expect(s.sim.sys.runs.map((r) => [r.ended, readable(r.data)])).toEqual([["exit", { runs: 1 }]]);
  expect(s.sim.sys.runs[0]!.limitBytes).toBe(s.sim.profile.memory.background!);
  expect(s.sim.sys.runs[0]!.peakBytes).toBeLessThan(s.sim.sys.runs[0]!.limitBytes);
  expect(s.sim.sys.wakeRequests.map((w) => w.text)).toEqual(["open me"]);
  expect(s.sim.sys.notifications.map((n) => [n.from, n.title, n.subTitle, n.body, n.data, n.actions.map((a) => a.label)])).toEqual([["background", "Proc", "run 1", "the body", 1, ["Open", "Later"]]]);
});

test("a service publishes complications, and what an update leaves out stays", () => {
  const { s } = run(["wait 2s", "expect complication /^0: run 1$/", "expect no complication /^1:/", "close", "wait 10m", "expect complication /^0: run 2$/"]);
  expect(s.sim.sys.published.get(0)).toEqual({ value: "run 2", shortLabel: "RUNS" });
  expect(() => s.step("expect complication /run 9/")).toThrow("no complication line matches /run 9/; the last 1 of 1:\n    0: run 2");
});

test("the event repeats at its interval, with the app open and with it closed", () => {
  const { s, lines } = run(["wait 11m", "close", "wait 10m"]);
  expect(lines.filter((l) => l.startsWith("[background] service run"))).toEqual(["[background] service run 1, free true", "[background] service run 2, free true", "[background] service run 3, free true"]);
  expect(lines.filter((l) => l.startsWith("data"))).toEqual(["data {runs=>1}", "data {runs=>2}"]);
  expect(readable(s.sim.sys.pendingData?.data)).toEqual({ runs: 3 });
});

test("the event comes at its time on the watch's clock after the clock is changed, with the app open or closed", () => {
  const runs = (...steps: string[]) => run(["wait 2s", ...steps]).lines.filter((l) => l.startsWith("[background] service run")).length;
  for (const closed of [[], ["close"]]) {
    expect(runs(...closed, "state time 2026-11-17T10:09:55Z", "wait 10s")).toBe(2);
    expect(runs(...closed, "state time 2026-11-17T09:50:00Z", "wait 15m")).toBe(1);
    expect(runs(...closed, "state time 2026-11-17T09:50:00Z", "wait 21m")).toBe(2);
  }
});

test("data a service left while the app was closed arrives after onStart, and the watch's clock has gone on", () => {
  const { lines } = run(["close", "wait 10m", "open 1s"]);
  expect(lines.slice(0, 3)).toEqual(["start", "data {runs=>2}", "now 1794910200"]);
});

test("the background step runs the service now, and reports how it ended", () => {
  const { s } = run(["wait 1s"]);
  expect(s.step("background")).toMatchObject({ ended: "Background.exit", data: { runs: 2 }, notifications: 1 });
  const hang = run(["wait 1s"], { mode: "hang" });
  expect(hang.s.sim.sys.runs[0]!.ended).toBe("timeout");
  expect(hang.s.sim.warnings.some((w) => w.kind === "background" && /30 s/.test(w.text))).toBe(true);
});

test("a service or glance that touches code not marked for it stops with Illegal Access, and the app runs on", () => {
  const { s, lines } = run(["wait 1s", "glance " + join(tmp, "unmarked.png")], { mode: "unmarked" });
  expect(s.sim.crash).toBeNull();
  expect(lines).toContain("[background] Illegal Access (Out of Bounds): Failed invoking <symbol>: Unmarked isn't loaded in the background process (mark it (:background))");
  expect(lines).toContain("[glance] Illegal Access (Out of Bounds): Failed invoking <symbol>: Unmarked isn't loaded in the glance process (mark it (:glance))");
  expect(s.sim.sys.crashes.map((c) => [c.process, c.crash.stack[0]])).toEqual([["background", "ProcService.onTemporalEvent (source/ProcApp.mc:65)"], ["glance", "ProcGlance.onUpdate (source/ProcApp.mc:101)"]]);
});

test("a service is held to the background's memory, not the app's", () => {
  const { s } = run(["wait 1s"], { mode: "big" });
  expect(s.sim.crash).toBeNull();
  expect(s.sim.sys.crashes.map((c) => [c.process, c.crash.kind])).toEqual([["background", "Out Of Memory Error"]]);
});

test("an interval under five minutes is refused", () => {
  const { s, lines } = run(["wait 1s"], { mode: "short" });
  expect(lines[1]).toMatch(/^refused: .*less than 5 minutes/);
  expect(s.sim.sys.runs).toEqual([]);
});

test("the glance step draws the glance in its own box and saves it", () => {
  const png = join(tmp, "glance.png");
  const { s, lines } = run(["wait 1s", "glance " + png]);
  const box = s.sim.profile.glance!;
  expect(lines.slice(-3)).toEqual(["[glance] start", `[glance] glance ${box.width}x${box.height}`, "[glance] stop"]);
  const img = decodePNG(new Uint8Array(require("node:fs").readFileSync(png)));
  expect([img.w, img.h]).toEqual([box.width, box.height]);
  expect(img.px.some((p) => (p & 0xff) > 0xf0)).toBe(true);
});

test("selecting a notification's action reaches the app, and so does dismissing it", () => {
  const { lines } = run(["wait 1s", "notification select later", "background", "wait 100ms", "notification dismiss"]);
  expect(lines.filter((l) => l.startsWith("message"))).toEqual(["message 2 later 1", "message 1 null 2"]);
});

test("a session can run the glance or the service as its own process", () => {
  const glance = run(["wait 500ms"], { runs: 7 }, "glance");
  expect(glance.s.sim.views.map((v) => v.view.cls.name)).toEqual(["ProcGlance"]);
  expect(glance.s.sim.screen.w).toBe(glance.s.sim.profile.glance!.width);
  const service = run(["wait 500ms"], { runs: 7 }, "background");
  expect(service.lines).toEqual(["start", "service run 8, free true", "stop"]);
  expect(service.s.sim.exited).toBe(true);
});

test("storage set and delete change what every process reads", () => {
  const { s, lines } = run(["wait 1s", 'storage set runs 40', 'storage set mode "hang"', "background", "storage delete mode", "background"]);
  expect(lines.filter((l) => l.startsWith("[background] service run"))).toEqual(["[background] service run 1, free true", "[background] service run 41, free true", "[background] service run 42, free true"]);
  expect(s.sim.sys.runs.map((r) => r.ended)).toEqual(["exit", "timeout", "exit"]);
  expect(s.step("storage runs")).toBe("42");
  expect(() => s.step("storage set runs {oops")).toThrow(/the value is JSON/);
});

test("an app with nothing marked for the background has no service to run", () => {
  const s = new Session(BASIC, {}).start();
  expect(() => s.step("background")).toThrow(/no \(:background\) code/);
});

test("expect stops a run that isn't where the script says, and sheet joins its screenshots", () => {
  const { s } = run(["wait 1s", "shot " + join(tmp, "a.png"), "glance " + join(tmp, "b.png")]);
  expect(s.step("expect /^data/")).toEqual({ ok: true, line: "data {runs=>1}" });
  expect(s.step("expect storage /runs=1/")).toMatchObject({ ok: true });
  expect(s.step("expect notification /Proc: run 1/")).toMatchObject({ ok: true });
  expect(s.step("expect no /Error/")).toEqual({ ok: true });
  expect(() => s.step("expect /no such line/")).toThrow(/no log line matches \/no such line\//);
  expect(() => s.step("expect no /^data/")).toThrow(/a log line matches/);
  let failed: unknown;
  try {
    s.run("expect app.missing == 1; wait 1s");
  } catch (e) {
    failed = e;
  }
  expect(failed).toBeInstanceOf(StepError);
  expect((failed as StepError).message).toContain("app.missing == 1 is false");
  const sheet = s.step("sheet " + join(tmp, "sheet.png") + " 2") as { path: string; shots: number };
  expect(sheet.shots).toBe(2);
  const img = decodePNG(new Uint8Array(require("node:fs").readFileSync(sheet.path)));
  expect(img.w).toBeGreaterThan(2 * s.sim.profile.width);
});

test("a service gets no Timer: the SDK keeps it out of the background", () => {
  const { s } = run(["wait 1s"], { mode: "timer" });
  expect(s.sim.crash).toBeNull();
  expect(s.sim.sys.crashes.map((c) => [c.process, c.crash.kind, c.crash.detail])).toEqual([["background", "Symbol Not Found Error", "Timer.Timer: the SDK keeps it out of a background process (disableBackground in api.mir)"]]);
});

test("Storage hands back a copy: changing what was stored, or what was read, changes nothing stored", () => {
  expect(run(["wait 1s"], { mode: "alias" }).lines).toContain("[background] alias 1");
});

test("a glance that returns null is the watch's default glance, not a crash", () => {
  const { s } = run(["wait 1s", "glance " + join(tmp, "none.png")], { mode: "noglance" });
  expect(s.sim.sys.crashes).toEqual([]);
  expect(s.sim.warnings.some((w) => /default glance/.test(w.text))).toBe(true);
});

test("a closed app opened from its notification is started with the action's data, or the notification's own", () => {
  expect(run(["wait 1s", "close", "notification select later"]).lines).toContain("start from notification later");
  expect(run(["wait 1s", "close", "notification open"]).lines).toContain("start from notification 1");
});

test("run alone, a service that never exits is stopped at 30 s and one that exits says how", () => {
  const alone = (storage: Record<string, unknown>, wait: string) => processReport(run([wait], storage, "background").s.sim)!;
  const { s, lines } = run(["wait 1s"], {}, "background"), at = (line: string) => s.sim.log[lines.indexOf(line)]!.ms;
  expect(processReport(s.sim)!.ended).toBe("Background.exit");
  expect(s.sim.warnings.filter((w) => w.kind === "hazard")).toEqual([]);
  expect(processReport(s.sim)!.ranMs).toBeGreaterThan(at("stop") - at("service run 1, free true"));
  expect(alone({ mode: "hang" }, "wait 5s").ended).toMatch(/^still running/);
  expect(alone({ mode: "hang" }, "wait 40s")).toMatchObject({ ended: "stopped at the 30 s limit", ranMs: 30000 });
});

test("a glance reads what the watch measures now, not what it measured when the app started", () => {
  const prg = join(tmp, "Steps.prg"), built = buildCold(join(ROOT, "demos", "steps"), { out: prg });
  if (!built.ok) throw new Error(built.raw);
  const glanceAfter = (...steps: string[]) => {
    const png = join(tmp, "steps.png"), s = new Session(prg);
    s.start();
    for (const step of [...steps, `glance ${png}`]) s.step(step);
    expect(s.sim.crash).toBeNull();
    return Bun.hash(readFileSync(png));
  };
  expect(glanceAfter("wait 1s", "state steps 6420")).not.toBe(glanceAfter("wait 1s"));
});

function serve(steps: string[], storage: Record<string, unknown> = {}) {
  const s = new Session(SERVICE, { storage, phone: { routes: [{ url: "https://sync.test/data", json: { n: 5 } }] } });
  s.start();
  for (const step of steps) s.step(step);
  const ran = () => s.sim.sys.runs.map((r) => r.data);
  return { s, ran, lines: () => s.sim.log.map((l) => l.text), warned: () => s.sim.warnings.filter((w) => w.kind === "background").map((w) => w.text) };
}

test("a script can start the service for each thing that starts one on a watch", () => {
  const { ran, lines, warned } = serve(["background steps", "background sleep", "background wake", "background activity 1 3", 'background message {"a": "x  y"}', "wait 1s"]);
  expect(ran()).toEqual(["steps", "sleep", "wake", "activity 1 3", "message {a=>x  y}"]);
  expect(lines()).toContain("data message {a=>x  y}");
  expect(warned()).toEqual([]);
});

test("a service started for something the app didn't ask for runs with a warning, and a wrong name is an error", () => {
  const { s, ran, warned } = serve(["background steps"], { ask: false });
  expect(ran()).toEqual(["steps"]);
  expect(warned()).toEqual([expect.stringContaining("hasn't called Background.registerForStepsEvent()")]);
  expect(() => s.step("background walk")).toThrow('expected one of temporal, steps, sleep, wake, activity, message, goal, signin, got "walk"');
  expect(() => s.step("background message {")).toThrow("expected JSON");
  expect(() => s.step("background activity run")).toThrow("SPORT_*");
  expect(() => s.step("background steps 5")).toThrow('got "steps 5"');
});

test("steps, a saved activity and the user's bedtime start the service by themselves, with the app open or closed", () => {
  const open = serve(["state steps 999", "wait 1s"]);
  expect(open.ran()).toEqual([]);
  for (const step of ["state steps 1000", "state steps 1900", "call app.record", "wait 1s", "state profile.sleepTime 10:01", "state profile.wakeTime 10:02", "wait 5m"]) open.s.step(step);
  expect(open.ran()).toEqual(["steps", "activity 1 3", "sleep", "wake"]);
  expect(open.lines().filter((l) => l.startsWith("data"))).toEqual(["data steps", "data activity 1 3", "data sleep", "data wake"]);

  const closed = serve(["wait 1s", "close", "state steps 1000", "wait 24h"]);
  expect(closed.ran()).toEqual(["steps", "sleep", "wake"]);
  closed.s.step("open");
  closed.s.step("state steps 2000");
  closed.s.step("wait 1s");
  expect(closed.ran()).toEqual(["steps", "sleep", "wake", "steps"]);
  expect(closed.lines()[0]).toBe("data wake");

  expect(serve(["state steps 5000", "call app.record", "wait 24h"], { ask: false }).ran()).toEqual([]);
});

test("reaching a goal starts the service once, for the goals the app asked for", () => {
  const { s, ran, warned } = serve(["state steps 9999", "state steps 12000", "state steps 13000", "state floorsClimbed 12", "background goal minutes", "wait 1s"]);
  expect(ran().filter((data) => String(data).startsWith("goal"))).toEqual(["goal 2", "goal 0"]);
  expect(warned()).toEqual([]);
  s.step("background goal floors");
  expect(warned()).toEqual([expect.stringContaining("for floors")]);
  expect(() => s.step("background goal swimming")).toThrow("steps, floors, minutes");
});

const PHONE = { phone: { routes: [] } };
function signIn(steps: string[], storage: Record<string, unknown> = {}) {
  const s = new Session(SERVICE, { storage, ...PHONE }).start();
  const ran = steps.map((step) => s.step(step));
  return { s, ran, lines: () => s.sim.log.map((l) => l.text).filter((l) => !l.startsWith("web ")), runs: () => s.sim.sys.runs.map((r) => r.data) };
}
const ANSWER = "signin http://localhost/?code=ab%20c&state=x&more=1";

test("signin gives the app only the values it asked for, under its own names", () => {
  const { s, ran, lines } = signIn(["call app.signIn", "signin", ANSWER, "wait 1s"]);
  expect(ran[1]).toEqual({ open: "https://accounts.example.com/authorize?client_id=demo&scope=read%20write&redirect_uri=http%3A%2F%2Flocalhost", endsOn: "http://localhost", needs: ["state", "code"] });
  expect(ran[2]).toEqual({ gave: ["state", "code"] });
  expect(lines()).toEqual(["signed in 200 {myState=>x, myCode=>ab c}"]);
  expect(() => s.step(ANSWER)).toThrow("hasn't asked for a sign-in");
});

test("Toybox.Authentication signs in too, and reads the values after a #", () => {
  expect(signIn(["call app.authenticate", "signin connectiq://oauth#access_token=tt&expires=3", "wait 1s"]).lines()).toEqual(["authenticated {token=>tt}"]);
});

test("a sign-in nobody hears starts the service, or waits for the app to ask", () => {
  expect(signIn(["call app.askToSignIn", ANSWER, "wait 1s"]).runs()).toEqual(["signed in ab c"]);
  const closed = signIn(["call app.signIn", "close", ANSWER, "open"]);
  expect([closed.runs(), closed.lines()]).toEqual([["signed in ab c"], ["data signed in ab c"]]);
  const waits = signIn(["call app.signIn", "close", ANSWER, "open"], { ask: false });
  expect([waits.runs(), waits.lines()]).toEqual([[], []]);
  waits.s.step("call app.signIn");
  waits.s.step("wait 1s");
  expect(waits.lines()).toEqual(["signed in 200 {myState=>x, myCode=>ab c}"]);
});

test("an address that can't be the answer is refused, and the sign-in still waits", () => {
  const { s, lines } = signIn(["call app.signIn"]);
  expect(() => s.step("signin code=1")).toThrow("paste the whole address, starting with http://localhost");
  expect(() => s.step("signin https://accounts.example.com/authorize?code=1")).toThrow("isn't the page the sign-in ends on");
  expect(() => s.step("signin http://localhost?error=access_denied")).toThrow("(state, code). It says: access_denied");
  s.step("phone off");
  expect(() => s.step(ANSWER)).toThrow("no phone is connected");
  s.step("phone on");
  s.step(ANSWER);
  s.step("wait 1s");
  expect(lines()).toHaveLength(1);
});

test("an app that stops asking gets no more events", () => {
  const { ran, lines } = serve(["call app.forget", "state steps 5000", "wait 1s"]);
  expect(lines()).toEqual(["steps false, wake true"]);
  expect(ran()).toEqual([]);
});

test("a phone app's message starts the service when the app is closed, and waits for the app when it has none", () => {
  const asks = serve(['message {"n": 1}', "wait 1s", "close"]);
  expect(asks.s.step('message {"n": 2}')).toMatchObject({ service: { ended: "Background.exit", data: "message {n=>2}" } });
  expect(asks.lines()).toEqual(["message {n=>1}"]);
  asks.s.step("open");
  expect(asks.lines()).toEqual(["data message {n=>2}"]);

  const without = serve(["wait 1s", "close"], { ask: false });
  expect(without.s.step('message {"n": 3}')).toMatchObject({ waiting: 1 });
  without.s.step("open");
  expect(without.lines()).toEqual(["message {n=>3}"]);
  expect(without.ran()).toEqual([]);
});

test("what the app asked for survives a checkpoint", () => {
  const { s, ran } = serve(["wait 1s", "close", "open", "checkpoint asked", "close", "restore asked", "state steps 1000", "wait 1s"]);
  expect(s.sim.exited).toBe(false);
  expect(ran()).toEqual(["steps"]);
});

test("startSync closes the app and runs it in sync mode, and what that saved is there at the next launch", () => {
  const { s, lines } = serve(["wait 1s", "call app.sync", "wait 5s"], { sync: "fetch" });
  expect(lines()).toEqual(["asked", "stop", "[sync] stop"]);
  expect(s.sim.exited).toBe(true);
  expect(s.sim.sys.syncs).toEqual([{ atMs: expect.any(Number), ranMs: expect.any(Number), message: "Fetching", progress: [100], ended: "complete", error: null }]);
  s.step("open");
  s.step("expect storage /got 200 {n=>5}/");
});

test("a sync that fails, is stopped, isn't needed or never ends says so", () => {
  const ends = (sync: string, ...before: string[]) => {
    const { s, lines } = serve(["wait 1s", ...before, "call app.sync", "wait 1s"], { sync });
    const { progress, ended, error } = s.sim.sys.syncs[0]!;
    return { progress, ended, error, lines: lines(), warned: s.sim.warnings.filter((w) => w.kind === "sync").length };
  };
  const closes = ["asked", "stop"], closed = [...closes, "[sync] stop"];
  expect(ends("fail")).toEqual({ progress: [25, 50, 75], ended: "failed", error: "no room", lines: closed, warned: 0 });
  expect(ends("hang", "sync stop 2500ms")).toEqual({ progress: [25, 50], ended: "stopped", error: null, lines: [...closes, "[sync] cancelled", "[sync] stop"], warned: 0 });
  expect(ends("no")).toEqual({ progress: [], ended: "not needed", error: null, lines: closed, warned: 0 });
  expect(ends("hang")).toEqual({ progress: [25, 50, 75, 100], ended: "unfinished", error: null, lines: closed, warned: 1 });
});

test("exitTo closes the app and names the one it opens, and an id with no app throws", () => {
  const events: string[] = [], s = new Session(sharedPrg("fixtures/complications")).start();
  s.sim.sys.onEvent = (e) => events.push(e.text);
  s.step("wait 1s");
  s.step("call view.leave 18");
  s.step("wait 100ms");
  expect(events).toEqual(["the app closes to open Heart Rate"]);
  expect(s.sim.exited).toBe(true);
  s.step("open");
  expect(s.step("call view.leave 0")).toMatchObject({ crash: expect.stringContaining("Invalid complication id to launch") });
});
