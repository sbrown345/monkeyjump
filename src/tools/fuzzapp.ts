// mj fuzz app: random sequences of view, timer and storage calls, run by a timer in short episodes. Each tick prints the
// callbacks it caused, in order, and both simulators must print the same.

import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildAsync } from "../build/build.ts";
import { ROOT } from "../probe/gen.ts";
import { Session } from "../session.ts";
import { DEFAULT_DEVICE } from "../sim/profile.ts";
import { knownDifferences, restartGarminSim, runInGarmin } from "./diff.ts";
import { rng, type Rng } from "./fuzz.ts";

const TICK_MS = 250, STEPS_PER_EPISODE = 6, SETTLING_TICKS = 2, SHRINK_ROUNDS = 3;
const DIR = join(ROOT, "out", "fuzz", "app");

interface Episode { id: number; steps: string[] }
type Trace = Map<string, string>; // "episode.tick" to what it printed
interface Finding { steps: string[]; tick: number; garmin: string; mj: string }

const VALUES = ["1", "-5l", "2.5", "1.0e30d", "'c'", "\"text\"", "\"\"", "true", "null", "[1, \"a\", null]", "[]", "{\"k\" => [1, 2]}", "{1 => 2.5}", ":sym", "[:sym]", "[1, 2]b", "{\"n\" => null}", "[[1], [[2l]]]"];
const KEYS = ["\"a\"", "\"b\"", "1", "2.5", "3l", "'c'", "true", "\"\"", ":sym", "null"];

function call(r: Rng): string {
  return r.pick([
    () => "ru();", () => "ru(); ru();", () => "push(-1);", () => "swap(-1);", () => "pop();",
    () => `after(${r.int(2)}, ${r.pick([50, 60, 100, 150])}, ${r.pick(["false", "true"])});`, () => `cancel(${r.int(2)});`,
    () => `put(${r.pick(KEYS)}, ${r.pick(VALUES)});`, () => `get(${r.pick(KEYS)});`, () => `drop(${r.pick(KEYS)});`,
  ])();
}

function step(r: Rng, hooks: string[]): string {
  const hooked = () => {
    hooks.push(`${r.pick(["L", "S", "U", "H"])}${call(r)}`);
    return `@${hooks.length - 1}@`;
  };
  return r.pick([
    () => call(r), () => call(r), () => "push(-1);", () => `push(${hooked()});`, () => `swap(${hooked()});`,
    () => `${call(r)} ${call(r)}`, () => "push(-1); push(-1);", () => "pop(); pop();", () => "pop(); push(-1);", () => "clearAll();",
  ])();
}

// The watch and Garmin's simulator differ after a push and a pop in one callback (docs/accuracy.md), so no step does both.
const cancelsItsPush = (code: string) => /(push|swap)\(.*pop\(/.test(code);
// Garmin's simulator gives two or three onUpdates, at random, for a requestUpdate next to a transition.
const racesItsUpdate = (code: string) => /\bru\(/.test(code) && /(push|swap|pop)\(/.test(code);

function episode(r: Rng, id: number): Episode {
  const steps: string[] = [];
  while (steps.length < STEPS_PER_EPISODE) {
    const hooks: string[] = [], code = step(r, hooks);
    const whole = code.replace(/@(\d+)@/g, (_m, i: string) => `"${hooks[Number(i)]!.replaceAll('"', "'")}"`);
    if (!cancelsItsPush(whole) && ![code, ...hooks].some(racesItsUpdate)) steps.push(whole);
  }
  return { id, steps };
}

function source(episodes: Episode[]): string {
  const hooks: string[] = [], bodies: string[] = [], ticks: string[] = [];
  const compile = (code: string) => code.replace(/"([LSUH])((?:ru|push|swap|pop|after|cancel|put|get|drop)\([^"]*;)"/g, (_m, when: string, body: string) => {
    hooks.push(`        if (id == ${hooks.length} && when.equals("${when}")) { ${body.replaceAll("'c'", "\u0000").replaceAll("'", '"').replaceAll("\u0000", "'c'")} }`);
    return String(hooks.length - 1);
  });
  for (const e of episodes) {
    e.steps.forEach((code, i) => {
      ticks.push(`"${e.id}.${i}"`);
      bodies.push(compile(code));
    });
    for (let i = 0; i < SETTLING_TICKS; i++) {
      ticks.push(`"${e.id}.end${i}"`);
      bodies.push(i ? "" : "home();");
    }
  }
  const perFunction = 40, groups = Array.from({ length: Math.ceil(bodies.length / perFunction) }, (_, k) => bodies.slice(k * perFunction, (k + 1) * perFunction));
  return `import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

var gTrace = "";
var gDepth = 0;
var gViews = 0;
var gTimers = [null, null];
var gFired = [0, 0];

function tok(t) { gTrace = gTrace + t + " "; }
function letter() { gViews++; return "v" + (gViews % 100); }
function ru() { WatchUi.requestUpdate(); }
function push(hook) { if (gDepth < 5) { gDepth++; WatchUi.pushView(new Sub(letter(), hook), null, WatchUi.SLIDE_IMMEDIATE); } }
function swap(hook) { if (gDepth > 0) { WatchUi.switchToView(new Sub(letter(), hook), null, WatchUi.SLIDE_IMMEDIATE); } }
function pop() { if (gDepth > 0) { gDepth--; WatchUi.popView(WatchUi.SLIDE_IMMEDIATE); } }
function after(i, ms, again) { cancel(i); gFired[i] = 0; gTimers[i] = new Timer.Timer(); gTimers[i].start(new Lang.Method($, i == 0 ? :fired0 : :fired1), ms, again); }
function cancel(i) { if (gTimers[i] != null) { gTimers[i].stop(); gTimers[i] = null; } }
function fired(i) { tok("t" + i); gFired[i]++; if (gFired[i] >= 2) { cancel(i); } }
function fired0() as Void { fired(0); }
function fired1() as Void { fired(1); }
function say(x) { return x instanceof Lang.Dictionary || x instanceof Lang.Array || x instanceof Lang.ByteArray ? x.toString() : "" + x; }
function kind(x) {
    if (x instanceof Lang.Number) { return "N"; }
    if (x instanceof Lang.Long) { return "L"; }
    if (x instanceof Lang.Float) { return "F"; }
    if (x instanceof Lang.Double) { return "D"; }
    if (x instanceof Lang.Char) { return "C"; }
    if (x instanceof Lang.Boolean) { return "B"; }
    return "";
}
function put(k, v) { try { Application.Storage.setValue(k, v); tok("put"); } catch (e) { tok("put!" + e.getErrorMessage()); } }
function get(k) { try { var v = Application.Storage.getValue(k); tok("got:" + kind(v) + say(v)); } catch (e) { tok("got!" + e.getErrorMessage()); } }
function drop(k) { try { Application.Storage.deleteValue(k); tok("del"); } catch (e) { tok("del!" + e.getErrorMessage()); } }
function clearAll() { Application.Storage.clearValues(); }
function home() { cancel(0); cancel(1); while (gDepth > 0) { pop(); } clearAll(); }

function hook(id, when) {
${hooks.join("\n")}
}

class Sub extends WatchUi.View {
    var mName;
    var mHook;
    function initialize(name, hook) { View.initialize(); mName = name; mHook = hook; tok(name + "I"); }
    function did(when) {
        tok(mName + when);
        var h = mHook;
        if (h >= 0 && firesOn(h, when)) { mHook = -1; hook(h, when); }
    }
    function onLayout(dc as Dc) as Void { did("L"); }
    function onShow() as Void { did("S"); }
    function onHide() as Void { did("H"); }
    function onUpdate(dc as Dc) as Void { did("U"); dc.clear(); }
}

const FIRES_ON = "${hooks.map((h) => /equals\("(.)"\)/.exec(h)![1]).join("")}";
function firesOn(h, when) { return FIRES_ON.substring(h, h + 1).equals(when); }

const TICKS = [${ticks.join(", ")}];

${groups.map((g, k) => `function group${k}(i) {\n${g.map((b, i) => `    if (i == ${i}) { ${b} }`).join("\n")}\n}`).join("\n")}

class Root extends WatchUi.View {
    var mTimer = null;
    var mAt = -1;
    function initialize() { View.initialize(); clearAll(); }
    function onShow() as Void {
        tok("rS");
        if (mTimer == null) { mTimer = new Timer.Timer(); mTimer.start(method(:tick), ${TICK_MS}, true); }
    }
    function onHide() as Void { tok("rH"); }
    function onUpdate(dc as Dc) as Void { tok("rU"); dc.clear(); }
    function tick() as Void {
        if (mAt >= 0) { System.println("#" + TICKS[mAt] + " " + gTrace); }
        gTrace = "";
        mAt++;
        if (mAt >= TICKS.size()) { mTimer.stop(); System.println("#END"); return; }
${groups.map((_, k) => `        if (mAt / ${perFunction} == ${k}) { group${k}(mAt % ${perFunction}); }`).join("\n")}
    }
}

class FuzzApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new Root()]; }
}
`;
}

async function build(episodes: Episode[], device: string): Promise<string> {
  mkdirSync(join(DIR, "source"), { recursive: true });
  cpSync(join(ROOT, "fixtures", "semantics", "resources"), join(DIR, "resources"), { recursive: true });
  writeFileSync(join(DIR, "monkey.jungle"), "project.manifest = manifest.xml\nproject.typecheck = 0\n");
  writeFileSync(join(DIR, "manifest.xml"), `<?xml version="1.0"?>
<iq:manifest version="3" xmlns:iq="http://www.garmin.com/xml/connectiq">
    <iq:application id="f0220a1b2c3d4e5f60718293a4b5c6e9" type="watch-app" name="@Strings.AppName" entry="FuzzApp" launcherIcon="@Drawables.LauncherIcon" minApiLevel="5.0.0">
        <iq:products><iq:product id="${device}"/></iq:products>
        <iq:permissions/>
        <iq:languages><iq:language>eng</iq:language></iq:languages>
        <iq:barrels/>
    </iq:application>
</iq:manifest>
`);
  writeFileSync(join(DIR, "source", "Fuzz.mc"), source(episodes));
  const b = await buildAsync(DIR, { device, out: join(DIR, "bin", "Fuzz.prg") });
  if (!b.ok) throw new Error(`the generated app did not build: ${b.errors[0]?.message ?? b.raw.slice(-300)} (${join(DIR, "source", "Fuzz.mc")}:${b.errors[0]?.line ?? "?"})`);
  return b.prg!;
}

function read(lines: string[]): Trace {
  const trace: Trace = new Map();
  for (const l of lines) {
    const m = /^#(\d+\.\w+) (.*)$/.exec(l);
    if (m) trace.set(m[1]!, m[2]!.trim());
  }
  const error = lines.find((l) => l.startsWith("Error: "));
  if (error) trace.set("crash", error.slice(7).trim());
  return trace;
}

interface Both { garmin: Trace; mj: Trace; known: Set<string> }

async function runBoth(episodes: Episode[], device: string): Promise<Both> {
  const prg = await build(episodes, device), ticks = episodes.reduce((n, e) => n + e.steps.length + SETTLING_TICKS, 0), ms = (ticks + 4) * TICK_MS;
  const s = new Session(prg, { deviceId: device }), byLine = knownDifferences(s.sim);
  s.start();
  s.sim.runFor(ms);
  const said = s.sim.log.map((l) => l.text), mj = read(said);
  if (s.sim.crash) mj.set("crash", s.sim.crash.kind);
  const known = new Set([...byLine.keys()].flatMap((at) => /^#(\d+)\./.exec(said[at]!)?.[1] ?? []));
  const secs = Math.ceil((2 * ms) / 1000) + 10;
  let lines = await runInGarmin(prg, device, secs, /^#END/m);
  if (!lines.length) {
    await restartGarminSim();
    lines = await runInGarmin(prg, device, secs, /^#END/m);
  }
  if (!lines.length) throw new Error("Garmin's simulator printed nothing, even after a restart");
  return { garmin: read(lines), mj, known };
}

const ticksOf = (e: Episode) => [...e.steps.keys(), ...Array.from({ length: SETTLING_TICKS }, (_, i) => `end${i}`)].map((t) => `${e.id}.${t}`);

// View names count up through a run, so compare them by their order of appearance in the episode.
function renamed(traces: (string | undefined)[]): string[] {
  const names = new Map<string, string>();
  return traces.map((t) => (t ?? "(no output)").replace(/\bv\d+/g, (v) => names.get(v) ?? names.set(v, `v${names.size + 1}`).get(v)!));
}

function firstDifference(e: Episode, both: Both): Finding | null {
  if (both.known.has(String(e.id))) return null;
  const ticks = ticksOf(e), garmin = renamed(ticks.map((t) => both.garmin.get(t))), mj = renamed(ticks.map((t) => both.mj.get(t)));
  const tick = garmin.findIndex((g, i) => g !== mj[i]);
  return tick < 0 ? null : { steps: e.steps, tick, garmin: garmin[tick]!, mj: mj[tick]! };
}

// The first episode a crash left unfinished on one side, or on both.
const crashedIn = (episodes: Episode[], trace: Trace) => (trace.has("crash") ? episodes.find((e) => ticksOf(e).some((t) => !trace.has(t))) : undefined);

async function shrink(found: Finding[], device: string): Promise<Finding[]> {
  const best = found.slice();
  for (let round = 0; round < SHRINK_ROUNDS; round++) {
    const tries = best.flatMap((f, of) => f.steps.map((_, drop) => ({ of, steps: f.steps.toSpliced(drop, 1) })).filter((t) => t.steps.length));
    const both = await runBoth(tries.map((t, id) => ({ id, steps: t.steps })), device);
    let shorter = false;
    tries.forEach((t, id) => {
      const f = firstDifference({ id, steps: t.steps }, both);
      if (!f || f.garmin === "(no output)" || f.mj === "(no output)" || f.steps.length >= best[t.of]!.steps.length) return;
      best[t.of] = f;
      shorter = true;
    });
    if (!shorter) break;
  }
  return best;
}

export async function fuzzAppCli(flags: Record<string, string | boolean>) {
  const seed = Number(flags.seed ?? Date.now() % 100000), rounds = Number(flags.rounds ?? 3), perRound = Number(flags.episodes ?? 20);
  const device = (flags.device as string) ?? DEFAULT_DEVICE, out = join(ROOT, "out", "fuzz", `app-${seed}`);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const findings: Finding[] = [];
  let compared = 0;
  for (let round = 0; round < rounds; round++) {
    const r = rng(seed * 1000 + round);
    let todo = Array.from({ length: perRound }, (_, id) => episode(r, id));
    const differ: Finding[] = [];
    while (todo.length) {
      const both = await runBoth(todo, device), stops = [crashedIn(todo, both.garmin), crashedIn(todo, both.mj)].filter((e) => e !== undefined);
      const at = Math.min(...stops.map((e) => todo.indexOf(e)), todo.length);
      for (const e of todo.slice(0, at)) {
        compared++;
        const f = firstDifference(e, both);
        if (f) differ.push(f);
      }
      if (at < todo.length) {
        compared++;
        const [g, m] = [both.garmin, both.mj].map((t) => (crashedIn(todo, t) === todo[at] ? `Error: ${t.get("crash")}` : "(goes on)")) as [string, string];
        if (g !== m) findings.push({ steps: todo[at]!.steps, tick: -1, garmin: g, mj: m });
      }
      todo = todo.slice(at + 1);
    }
    findings.push(...(differ.length ? await shrink(differ, device) : []));
    console.log(`round ${round + 1}/${rounds}: ${perRound} episodes, ${differ.length} differ`);
    writeFileSync(join(out, "findings.json"), JSON.stringify({ seed, compared, findings }, null, 2) + "\n");
  }
  const distinct = [...new Map(findings.map((f) => [`${f.garmin}|${f.mj}`, f])).values()];
  for (const f of distinct) console.log(`  DIFF ${f.steps.map((s, i) => (i === f.tick ? `>> ${s}` : s)).join(" | ")}\n    garmin: ${f.garmin}\n    mj:     ${f.mj}`);
  console.log(`\n${compared} episodes compared; ${distinct.length} distinct differences -> ${join(out, "findings.json")}`);
}
