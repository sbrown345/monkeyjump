import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { buildCold } from "../build/build.ts";
import { deviceRun } from "../device/mtp.ts";
import { Font } from "../gfx/font.ts";
import { expandGridLines, fitCosts, kv, parseProbeLog, sameFirmware, type LoopResult, type OpCounts, type ProbeLog, type WatchFirmware } from "../probe/fit.ts";
import { opClass } from "../sim/op-class.ts";
import { burstAudioMissing, burstCellNames } from "../probe/burst.ts";
import { frameGroups } from "../probe/frames.ts";
import { CARD_MS, OPS_BUDGET, PROBE_DIR, probeBuildId, RISKY, RISKY_DIR, ROOT, setProbeDevice, WATCHDOG_SHARE, writeProbeProject, writeRiskyProject } from "../probe/gen.ts";
import { openProbe } from "../probe/open.ts";
import { probeSuite } from "../probe/suites.ts";
import { Session } from "../session.ts";
import { OP_COUNT } from "../vm/vm.ts";
import { BENCHES } from "../lab/benches.ts";
import { SPEED_COSTS } from "../lab/speedfit.ts";
import { DECODE_COST, DEFAULT_DEVICE, WATCH_LOG_KB, keptFromFirmware, loadProfile, olderTimings, type Cost } from "../sim/profile.ts";
import { isPrimNative } from "../sim/sim.ts";

const PRG = join(PROBE_DIR, "bin", "MJProbe.prg");
// Both compile passes go here; PRG is replaced only once a build passes the
// simulator checks, so `probe push` never picks up a rejected binary.
const STAGE = join(PROBE_DIR, "bin", "stage", "MJProbe.prg");
// Copy of the build last pushed to the watch: `probe read` fits against it
// even if probe/bin has been rebuilt since.
const PUSHED = join(ROOT, "out", "probe-pushed", "MJProbe.prg");
// Loop names in the order the PRG compiled them (its l0, l1, ... functions).
const loopNamesOf = (prg: string): string[] | undefined => (existsSync(prg + ".loops.json") ? JSON.parse(readFileSync(prg + ".loops.json", "utf8")) : undefined);
export function probeBuild(build: string): { prg: string; loops: string[] } | null {
  const prg = [PUSHED, PRG].find((p) => existsSync(p) && buildIdOf(p) === build);
  const loops = prg && loopNamesOf(prg);
  return loops ? { prg, loops } : null;
}
const buildIdOf = (prg: string) => (existsSync(prg + ".build") ? readFileSync(prg + ".build", "utf8").trim() : undefined);
const ranBuild = (log: { info: string[] }) => log.info.map((l) => /build ([0-9a-f]+)/.exec(l)?.[1]).find(Boolean);
const RISKY_PRG = join(RISKY_DIR, "bin", "MJRisk.prg");
// Room for a crash and its resume, and for the watch printing longer values than this simulator.
const LOG_BUDGET_KB = 96;

function compile(dir: string, out: string, device: string) {
  const r = buildCold(dir, { device, out, release: true });
  if (!r.ok) {
    console.log(r.errors.map((e) => `${e.file}:${e.line}: ${e.message}`).join("\n") || r.raw);
    throw new Error(`compile failed for ${dir}`);
  }
  return r;
}

// Run one probe step function directly in the simulator and count what it
// did. Only the timed region counts: from just after the first getTimer()
// (t0) to just after the last one (the final t1), which is what the watch's
// "t1 - t0" covers. Setup, the final loop test and the result array are
// outside it, so per-unit counts don't depend on how many passes ran.
export function measureLoops(prg: string, names?: string[], device: string = DEFAULT_DEVICE): Map<string, OpCounts & { passes: number; opsPerPass: number }> {
  const suite = probeSuite(device);
  const loopNames = names ?? loopNamesOf(prg) ?? suite.loops.map((l) => l.name);
  const { sim, view } = openProbe(prg, device);
  // Cheap snapshots (getTimer runs every pass): counters, not maps. Keep
  // only the first and the latest.
  type Snap = { h: Float64Array; timers: number; natives: number; c: number; a: number; w: number; sw: number; am: number; px: number };
  let timers = 0, natives = 0;
  let snaps: Snap[] = [];
  const snap = (): Snap => ({ h: sim.vm.opHist.slice(), timers, natives, c: sim.strConcats, a: sim.callArgs, w: sim.wideArith, sw: sim.scopeWalks, am: sim.appModuleGets, px: sim.pixelsDrawn });
  const orig = sim.afterNative.bind(sim);
  sim.afterNative = (fn) => {
    orig(fn);
    if (fn.name === "getTimer") {
      timers++;
      const s = snap();
      if (snaps.length < 2) snaps.push(s);
      else snaps[1] = s;
    } else if (!isPrimNative(fn)) natives++;
  };
  const out = new Map<string, OpCounts & { passes: number; opsPerPass: number }>();
  loopNames.forEach((name, i) => {
    const t = suite.loops.find((l) => l.name === name);
    if (!t) return; // a loop this source no longer has
    snaps = [];
    // Each loop starts from a fresh screen Dc, as each probe step does on the
    // watch: no clip or colours left over from the previous loop.
    sim.screenDc.reset();
    const r = sim.callback(`l${i}`, () => sim.invoke(view, `l${i}`, [sim.screenDc.obj()])) as any[];
    if (sim.crash) throw new Error(`probe loop ${t.name} crashed in the simulator: ${sim.crash.kind} ${sim.crash.detail}`);
    if (snaps.length < 2) throw new Error(`probe loop ${t.name}: no timed region (getTimer called ${snaps.length}x)`);
    const a = snaps[0]!, b = snaps[snaps.length - 1]!;
    const h0 = a.h, c0 = a.c;
    const units = Math.max(1, Number(r?.[0] ?? 1));
    const passes = units / (t.op ? t.unroll ?? 8 : 8);
    const classes: Record<string, number> = {};
    let ops = 0;
    for (let k = 0; k < OP_COUNT; k++) {
      const d = b.h[k]! - h0[k]!;
      if (!d) continue;
      ops += d;
      const c = opClass(k);
      classes[c] = (classes[c] ?? 0) + d / units;
    }
    const getTimer = (b.timers - a.timers) / units;
    out.set(t.name, { classes, strConcat: (b.c - c0) / units, natives: (b.natives - a.natives) / units, getTimer, callArgs: (b.a - a.a) / units, wideArith: (b.w - a.w) / units, scopeWalks: (b.sw - a.sw) / units, appModuleGets: (b.am - a.am) / units, pixels: (b.px - a.px) / units, passes, opsPerPass: ops / passes });
  });
  return out;
}

function runWholeProbe(prg: string, device: string) {
  const s = new Session(prg, { deviceId: device });
  s.start();
  s.sim.runUntil(s.sim.clock + 1200e6, () => s.sim.log.some((l) => l.text === "#I done"));
  return s;
}

export function printProbeCompare(watchText: string, simText: string, device: string) {
  const suite = probeSuite(device);
  const log = parseProbeLog(watchText, suite.gridCaseNames);
  const sim = parseProbeLog(simText, suite.gridCaseNames);
  const pred = new Map(sim.loops.map((r) => [r.name, r.usPerUnit]));
  console.log(`${"test".padEnd(34)} ${"watch µs".padStart(10)} ${"mj µs".padStart(10)}  mj/watch`);
  for (const r of log.loops) {
    const p = pred.get(r.name);
    const ratio = p ? p / r.usPerUnit : NaN;
    const flag = Math.abs(Math.log(ratio)) > Math.log(1.5) ? "  <-- off" : "";
    console.log(`${r.name.padEnd(34)} ${r.usPerUnit.toFixed(1).padStart(10)} ${(p ?? NaN).toFixed(1).padStart(10)}  ${ratio.toFixed(2)}${flag}`);
  }
  console.log("\nasync / one-off (watch | mj):");
  const keys = new Set([...Object.keys(log.async), ...Object.keys(log.once)]);
  for (const k of keys) {
    const w = [...(log.async[k] ?? []), ...(log.once[k] ?? [])];
    const m = [...(sim.async[k] ?? []), ...(sim.once[k] ?? [])];
    for (let i = 0; i < Math.max(w.length, m.length); i++) console.log(`${k.padEnd(20)} ${w[i] ?? "-"}\n${"".padEnd(20)} ${m[i] ?? "-"}`);
  }
}

async function buildProbe(device: string) {
  setProbeDevice(device);
  const suite = probeSuite(device);
  rmSync(join(PROBE_DIR, "bin", "stage"), { recursive: true, force: true });
  writeProbeProject(undefined, device);
  compile(PROBE_DIR, STAGE, device);
  // Pass 2: budget every loop by its measured bytecodes per pass.
  const m = measureLoops(STAGE, suite.loops.map((l) => l.name), device);
  const passes = new Map<string, number>();
  for (const [name, c] of m) passes.set(name, Math.max(2, Math.floor(OPS_BUDGET / Math.max(1, c.opsPerPass))));
  writeProbeProject(passes, device);
  const r = compile(PROBE_DIR, STAGE, device);
  const s = runWholeProbe(STAGE, device);
  const limit = s.sim.profile.watchdogCount;
  const worst = s.sim.maxCb;
  console.log(`compiled ${STAGE} in ${r.ms} ms: ${suite.loops.length} loops + once/async tests + ${suite.cards.length} cards`);
  console.log(`simulated run: ${(s.sim.clock / 1e6).toFixed(0)} s watch time, worst callback ${worst.ops} bytecodes (${Math.round((worst.ops / limit) * 100)}% of the ${limit} watchdog) in ${worst.label}`);
  if (s.sim.crash) throw new Error(`the probe crashes in the simulator: ${s.sim.crash.kind}: ${s.sim.crash.detail} (${s.sim.crash.stack[0]})`);
  if (!s.sim.log.some((l) => l.text === "#I done")) throw new Error("the probe did not finish in the simulator");
  if (worst.ops > limit * WATCHDOG_SHARE) throw new Error(`refusing to build: a callback uses ${worst.ops} bytecodes, over ${WATCHDOG_SHARE * 100}% of the watchdog`);
  s.sim.runUntil(s.sim.clock + 1800e6, () => s.sim.log.some((l) => l.text === "#B all done"));
  if (!s.sim.log.some((l) => l.text === "#B all done")) throw new Error("the benches did not finish in the simulator");
  const simLog = s.sim.log.map((l) => l.text).join("\n");
  const expanded = expandGridLines(simLog, suite.gridCaseNames);
  const frames = parseProbeLog(simLog, suite.gridCaseNames).async.frameBank ?? [];
  for (const { format, w, h, names } of frameGroups(suite.width, suite.height, suite.hasAudio)) {
    const row = frames.map(kv).find(r => r.format === format && Number(r.pixels) === w * h);
    if (["load", "first", "repeat", "gaps"].some(key => row?.[key]?.split(",").length !== (key === "gaps" ? 2 * names.length - 1 : names.length))) {
      throw new Error(`frameBank missed ${format} ${w}×${h} timings in the simulator`);
    }
  }
  for (const [grid, names] of Object.entries(suite.gridCaseNames)) {
    const got = [...expanded.matchAll(new RegExp(`^#A ${grid} (\\S+) n=`, "gm"))].map((m) => m[1]);
    if (got.length !== names.length || got.some((n, i) => n !== names[i])) throw new Error(`${grid} printed ${got.length} of ${names.length} cases in the simulator, or out of order`);
  }
  const logBytes = simLog.length + 1;
  console.log(`log of one run: ${(logBytes / 1024).toFixed(0)} KB (the watch keeps ${WATCH_LOG_KB} KB, and this build may print ${LOG_BUDGET_KB})`);
  if (logBytes > LOG_BUDGET_KB * 1024) throw new Error(`refusing to build: one run prints ${(logBytes / 1024).toFixed(0)} KB, over the ${LOG_BUDGET_KB} KB budget. The watch keeps only the last ${WATCH_LOG_KB} KB, so the run's start would be lost: print less (grids go through gridResult, ten to a line)`);
  // Passed: publish the PRG, its debug info and its build id together.
  copyFileSync(STAGE, PRG);
  copyFileSync(STAGE + ".debug.xml", PRG + ".debug.xml");
  writeFileSync(PRG + ".loops.json", JSON.stringify(suite.loops.map((l) => l.name)) + "\n");
  writeFileSync(PRG + ".device", device + "\n");
  writeFileSync(PRG + ".build", probeBuildId(readFileSync(join(PROBE_DIR, "source", "Probe.mc"), "utf8")) + "\n");
  console.log(`published ${PRG} (build ${readFileSync(PRG + ".build", "utf8").trim()})`);
}

// Keeps the old firmware's profile beside the new one and prints what moved, before the refit overwrites it.
function reportFirmwareChange(device: string, prev: { measuredOn: WatchFirmware; raw?: { loops?: LoopResult[] } }, log: ProbeLog) {
  const was = prev.measuredOn, now = log.firmware!;
  const keep = join(ROOT, "profiles", `${device}.firmware-${was.firmware}.json`);
  if (!existsSync(keep)) writeFileSync(keep, JSON.stringify(prev, null, 2));
  const before = new Map((prev.raw?.loops ?? []).map((l) => [l.name, l.usPerUnit]));
  const moved = log.loops.flatMap((l) => {
    const b = before.get(l.name);
    return b ? [{ name: l.name, before: b, after: l.usPerUnit, ratio: l.usPerUnit / b }] : [];
  });
  const ratios = moved.map((m) => m.ratio).sort((a, b) => a - b);
  const median = ratios[Math.floor(ratios.length / 2)] ?? NaN;
  console.log(`\n# FIRMWARE CHANGED: the profile was fitted on firmware ${was.firmware} (Connect IQ ${was.ciq}), this run is ${now.firmware} (Connect IQ ${now.ciq})`);
  console.log(`# the ${was.firmware} profile is kept in ${keep}`);
  console.log(`# ${moved.length} loop tests in both: median after/before ${median.toFixed(2)}; moved more than 15% (watch runs differ ~5%):`);
  for (const m of moved.filter((m) => Math.abs(Math.log(m.ratio)) > Math.log(1.15)).sort((a, b) => b.ratio - a.ratio)) {
    console.log(`#   ${m.name.padEnd(40)} ${m.before.toFixed(1).padStart(9)} -> ${m.after.toFixed(1).padStart(9)} µs  ${m.ratio.toFixed(2)}x`);
  }
  console.log("");
}

const FITTED_SECTIONS = ["fontPx", "memSizes", "limits"] as const;
type Fitted = Record<(typeof FITTED_SECTIONS)[number], Record<string, unknown>>;
type Carried = Record<string, Partial<Record<keyof Fitted, string[]>>>;

export function carriedOver(prev: { measuredOn?: WatchFirmware; olderFirmware?: Carried } & Partial<Fitted>, fresh: Fitted, firmwareChanged: boolean): Carried | undefined {
  const out: Carried = {};
  const listed = new Set<string>();
  const keep = (firmware: string, sec: keyof Fitted, keys: string[]) => {
    const left = keys.filter((k) => !(k in fresh[sec]) && !listed.has(`${sec}.${k}`));
    for (const k of left) listed.add(`${sec}.${k}`);
    if (left.length) (out[firmware] ??= {})[sec] = left;
  };
  for (const [firmware, secs] of Object.entries(prev.olderFirmware ?? {})) for (const sec of FITTED_SECTIONS) keep(firmware, sec, secs[sec] ?? []);
  if (firmwareChanged && prev.measuredOn) for (const sec of FITTED_SECTIONS) keep(prev.measuredOn.firmware, sec, Object.keys(prev[sec] ?? {}));
  return Object.keys(out).length ? out : undefined;
}

type Once = Record<string, string[]>;

// Bytes each heap test used. The allocator sometimes takes a whole block inside one, on a different test each run, and
// never gives a test less than it needs: the least over the runs on one firmware is the test's own.
export function leastHeap(once: Once, before?: Once): Record<string, number> {
  const tests = (o: Once) => Object.entries({ ...(o.memory ?? []).map(kv).find((x) => x.obj200), ...(o.memSizes ?? []).map(kv)[0] }).map(([k, v]) => [k, Number(v)] as const).filter(([, v]) => Number.isFinite(v));
  const out: Record<string, number> = Object.fromEntries(tests(once));
  for (const [k, v] of before ? tests(before) : []) if (k in out) out[k] = Math.min(out[k]!, v);
  return out;
}

// MJ Film measures decoding by packing, size and content; the probe has a few images of each. On the film's firmware its numbers stay.
export function filmCosts(prev: { costs?: Record<string, Cost>; facts?: { decodeFirmware?: string } }, firmware: string | undefined): Record<string, Cost> {
  if (!firmware || prev.facts?.decodeFirmware !== firmware) return {};
  return Object.fromEntries([...Object.values(DECODE_COST), "Resource.redecode"].flatMap((k) => (prev.costs?.[k] ? [[k, prev.costs[k]]] : [])));
}

// The same for what MJ Speed measures in whole frames, where the probe has a loop or nothing.
export function speedCosts(prev: { costs?: Record<string, Cost>; facts?: { speedFirmware?: string } }, firmware: string | undefined): Record<string, Cost> {
  if (!firmware || prev.facts?.speedFirmware !== firmware) return {};
  return Object.fromEntries(Object.entries(prev.costs ?? {}).filter(([k]) => k in SPEED_COSTS));
}

function assertLogMatchesPrg(log: { info: string[] }, prg: string) {
  const ran = ranBuild(log);
  const have = buildIdOf(prg);
  if (!ran || !have) return; // older probe builds carry no id
  if (ran !== have) {
    throw new Error(`the watch ran probe build ${ran}, but ${prg} is build ${have}: bytecode counts would not match. Pass --prg with the PRG that was pushed (or push this one and run it again).`);
  }
}

export async function probeCli(pos: string[], flags: Record<string, string | boolean>) {
  const device = (flags.device as string) ?? DEFAULT_DEVICE;
  setProbeDevice(device);
  const sub = pos[0] ?? "help";
  // Rebuild when asked, when missing, or when built for another watch.
  const builtFor = (prg: string) => (existsSync(prg + ".device") ? readFileSync(prg + ".device", "utf8").trim() : DEFAULT_DEVICE);
  const ensure = async () => {
    if (!existsSync(PRG) || flags.rebuild || builtFor(PRG) !== device) await buildProbe(device);
  };
  switch (sub) {
    case "build":
      await buildProbe(device);
      return;
    case "push": {
      await ensure();
      const build = existsSync(PRG + ".build") ? readFileSync(PRG + ".build", "utf8").trim() : "?";
      console.log(`installing MJ Probe build ${build} on the watch...`);
      const r = await deviceRun(["push", PRG]);
      if (!r.ok) throw new Error(`MJ Probe build ${build} was NOT installed: ${r.error ?? JSON.stringify(r)}. The watch still has the previous build.`);
      console.log(`installed MJ Probe build ${build}${r.verified ? " (read back and verified)" : ""}: its first screen shows "build ${build}"`);
      if (r.ok) {
        mkdirSync(join(ROOT, "out", "probe-pushed"), { recursive: true });
        for (const ext of ["", ".debug.xml", ".build", ".loops.json", ".device"]) if (existsSync(PRG + ext)) copyFileSync(PRG + ext, PUSHED + ext);
      }
      console.log(r.ok ? "Unplug, lay the watch face up, open MJ Probe (starts by itself after 5 s, plays a few beeps, vibrates twice, shows test cards), wait for 'done'" + (BENCHES.length ? ` and then for the benches (${BENCHES.map((b) => b.id).join(", ")}) to finish: it says 'ALL DONE' in green` : "") + ", plug in, then: mj lab read" : "push failed");
      return;
    }
    case "sim": {
      await ensure();
      const s = runWholeProbe(PRG, device);
      for (const l of s.sim.log) if (!l.text.startsWith("#.")) console.log(l.text);
      return;
    }
    case "cards": {
      await ensure();
      const suite = probeSuite(device);
      const s = new Session(PRG, { deviceId: device });
      s.start();
      const dir = resolve(String(flags.out ?? "out/cards"));
      mkdirSync(dir, { recursive: true });
      const sim = s.sim;
      // Cards come right after the last async test.
      sim.runUntil(sim.clock + 1200e6, () => sim.log.some((l) => l.text.startsWith("#Q memory afterFormatGrid")));
      // Each card is on screen for CARD_MS; grab it half way through.
      let k = 0;
      while (k < suite.cards.length && !sim.crash) {
        sim.runFor(CARD_MS / 2);
        const path = join(dir, `${String(k + 1).padStart(2, "0")}-${suite.cards[k]!.name}.png`);
        writeFileSync(path, sim.screenshot().toPNG());
        console.log(path);
        sim.runUntil(sim.clock + 10e6, () => sim.log.filter((l) => l.text.startsWith("#C ")).length > k);
        k++;
      }
      return;
    }
    case "read":
    case "compare": {
      let logPath = pos[1];
      if (!logPath) {
        const pulled = (await deviceRun(["logs", "MJPROBE", "out/device-logs"]))?.["GARMIN/Apps/LOGS/MJPROBE.TXT"];
        if (!pulled || typeof pulled !== "object") throw new Error(`could not pull MJPROBE.TXT from the watch (${pulled ?? "no result"}); pass a log path to use a copy pulled earlier`);
        logPath = resolve("out/device-logs/MJPROBE.TXT");
      }
      if (!existsSync(logPath)) throw new Error(`no probe log at ${logPath}`);
      // --prg: the exact build that ran on the watch (bytecode counts must
      // match it); defaults to probe/bin/MJProbe.prg.
      const suite = probeSuite(device);
      const log = parseProbeLog(readFileSync(logPath, "utf8"), suite.gridCaseNames);
      let prg = flags.prg ? resolve(String(flags.prg)) : PRG;
      if (flags.prg) {
        if (!existsSync(prg)) throw new Error(`no PRG at ${prg}`);
      } else {
        // The log names its build: prefer whichever local copy matches.
        const ran = ranBuild(log);
        if (ran && buildIdOf(PRG) !== ran && buildIdOf(PUSHED) === ran) prg = PUSHED;
        else await ensure();
      }
      console.log(`# fitting against ${prg}`);
      for (const i of log.info) console.log(`# ${i}`);
      for (const c of log.crashed) console.log(`# crashed earlier: ${c}`);
      if (log.rejected.length) console.log(`# ignored ${log.rejected.length} loop rows too short to time: ${log.rejected.join(", ")}`);
      if (log.runs > 1) console.log(`# merged ${log.runs} complete runs of this build (fastest run per loop)`);
      if (log.noisy.length) console.log(`# runs disagree by >20% on: ${log.noisy.map((x) => `${x.name} ${x.spread}x`).join(", ")}`);
      const room = log.launch;
      const heapTotal = loadProfile(device).memoryTotal;
      if (room && (room.poolAlive < room.poolTried || (heapTotal && room.totalMemory < heapTotal))) {
        console.log(`# WARNING: this run started with less room than usual (${room.poolAlive} of ${room.poolTried} ${room.poolSide}x${room.poolSide} buffers fit in the graphics pool, app heap ${room.totalMemory} bytes${heapTotal ? ` of ${heapTotal}` : ""}). Another app may have been kept suspended in memory: exit it with BACK, or restart the watch, before a timed run.`);
      }
      if (log.lostStart) throw new Error(`${logPath} has no "#I start" line: the watch keeps only the last ${WATCH_LOG_KB} KB of a log (MJPROBE.TXT plus MJPROBE.BAK), and this run printed more, so its beginning is gone`);
      if (!log.loops.length) throw new Error(`no usable #P lines in ${logPath}`);
      assertLogMatchesPrg(log, prg);
      if (!log.complete && !flags.partial) {
        throw new Error(`the last probe run in ${logPath} did not reach "#I done" (interrupted or crashed). Run MJ Probe to the end, or pass --partial to fit what is there.`);
      }
      if (sub === "compare") {
        console.log("# simulating MJ Probe for the compare table");
        printProbeCompare(readFileSync(logPath, "utf8"), runWholeProbe(prg, device).sim.log.map((l) => l.text).join("\n"), device);
        return;
      }
      // Older builds have no saved loop list: their log prints every loop in order.
      const names = loopNamesOf(prg) ?? log.order;
      if (!loopNamesOf(prg)) console.log(`# no loop list saved with this build: taking the order of the log's ${names.length} loops`);
      const counts = measureLoops(prg, names, device);
      const prof = loadProfile(device);
      const fit = fitCosts(log, counts, { screenPx: prof.width * prof.height, device });
      // Fonts: match each font's em size so its height equals the watch's.
      const fontPx: Record<number, number> = {};
      for (const line of log.once.font ?? []) {
        const m = /^(\d+) h=(\d+)/.exec(line);
        if (!m) continue;
        const i = Number(m[1]), h = Number(m[2]);
        const spec = prof.fonts[i];
        if (!spec || !h) continue;
        const ours = new Font(spec).height;
        fontPx[i] = Math.round(((spec.emPx * h) / ours) * 100) / 100;
      }
      const outFile = join(ROOT, "profiles", `${device}.json`);
      const prev = existsSync(outFile) ? JSON.parse(readFileSync(outFile, "utf8")) : {};
      const firmwareChanged = !!(prev.measuredOn && log.firmware && !sameFirmware(prev.measuredOn, log.firmware));
      const memSizes: Record<string, number> = {};
      const mem = leastHeap(log.once, firmwareChanged ? undefined : prev.facts?.heapLeast ?? prev.raw?.once);
      if (mem.obj200) {
        const per = (k: string, n: number) => Math.max(0, Math.round(Number(mem[k]) / n));
        memSizes.slot = per("array200", 200);
        // array200 is one new [200]: the header is what the slots don't cover
        memSizes.array = Math.max(0, Number(mem.array200) - 200 * memSizes.slot);
        // ProbeThing has one field
        memSizes.object = Math.max(0, per("obj200", 200) - memSizes.slot);
        memSizes.string = Math.max(0, per("str200", 200) - 6);
        memSizes.dictEntry = per("dict100", 100);
        memSizes.boxed = per("longSlots200", 200);
        // a 64x64 createBufferedBitmap and its .get(): two objects plus what
        // each keeps on the app heap. The probe can't split the two; Garmin's
        // simulator charges a kept bitmap alone 148 bytes.
        memSizes.bufferedBitmap = Math.max(0, 148 - memSizes.object);
        if (mem.bufbmp64) memSizes.bufferedBitmapRef = Math.max(0, Number(mem.bufbmp64) - 2 * memSizes.object - memSizes.bufferedBitmap);
      }
      const outer = (n: number) => (memSizes.array ?? 24) + n * (memSizes.slot ?? 5);
      // "a" + i for i < 100: 2.9 characters on average; 40 + 1.9 for the long ones
      if (mem.strShort && mem.strLong) {
        const perChar = (mem.strLong - mem.strShort) / (100 * 39);
        memSizes.string = Math.max(0, Math.round((mem.strShort - outer(100)) / 100 - 2.9 * perChar));
      }
      if (mem.method50) memSizes.method = Math.max(0, Math.round((mem.method50 - outer(50)) / 50));
      const t10 = log.async.timer10?.[0] ? kv(log.async.timer10[0]) : null;
      const limits: Record<string, number> = {};
      if (t10?.mean) limits.minTimerMs = Math.round(Number(t10.mean));
      const memStart = (log.once.memory ?? []).map(kv).find((x) => x.total);
      if (memStart && Number(memStart.total) > 0) limits.memoryTotal = Number(memStart.total);
      mkdirSync(join(ROOT, "profiles"), { recursive: true });
      if (firmwareChanged && !log.complete) throw new Error(`the watch's firmware changed since profiles/${device}.json was fitted (${prev.measuredOn.firmware} -> ${log.firmware!.firmware}): fit a complete run first, not a --partial one`);
      if (firmwareChanged) reportFirmwareChange(device, prev, log);
      const fromFilm = filmCosts(prev, log.firmware?.firmware);
      if (Object.keys(fromFilm).length) console.log(`# kept MJ Film's ${Object.keys(fromFilm).join(", ")}: same firmware, and it measures more sizes and content`);
      const fromSpeed = speedCosts(prev, log.firmware?.firmware);
      if (Object.keys(fromSpeed).length) console.log(`# kept MJ Speed's ${Object.keys(fromSpeed).length} costs: same firmware, and it times whole frames`);
      Object.assign(fit.costs, fromFilm, fromSpeed);
      const costs = { ...(firmwareChanged ? keptFromFirmware(prev.costs ?? {}, prev.measuredOn.firmware) : prev.costs ?? {}), ...fit.costs };
      const carried = carriedOver(prev, { fontPx, memSizes, limits }, firmwareChanged);
      const older = [...olderTimings(costs), ...Object.entries(carried ?? {}).flatMap(([fw, secs]) => Object.entries(secs).map(([sec, ks]) => `${sec} ${ks.join(", ")} (firmware ${fw})`))];
      if (older.length) console.log(`# not measured on this firmware, kept from an older one: ${older.join(", ")}`);
      const merged = {
        ...prev,
        device,
        updated: new Date().toISOString(),
        measuredOn: { ...log.firmware, build: ranBuild(log) },
        olderFirmware: carried,
        info: log.info,
        costs,
        fontPx: { ...(prev.fontPx ?? {}), ...fontPx },
        memSizes: { ...(prev.memSizes ?? {}), ...memSizes },
        limits: { ...(prev.limits ?? {}), ...limits },
        facts: { ...(prev.facts ?? {}), ...fit.facts, ...(mem.obj200 ? { heapLeast: mem } : {}) },
        raw: { loops: log.loops, once: log.once, async: log.async },
      };
      // Device settings the app sees on this watch (user settings included).
      const dev = log.once.device?.[0] ? kv(log.once.device[0]) : null;
      if (dev) merged.facts = { ...merged.facts, deviceSettings: { touch: dev.touch === "true", fontScale: Number(dev.fontScale) || 1, tones: dev.tones === "true" } };
      writeFileSync(outFile, JSON.stringify(merged, null, 2));
      // framePresent: the fit guessed the app's own work in an empty chained
      // frame. Run the probe here with the new costs and move framePresent by
      // the difference, so chained frames match the watch exactly.
      const watchCh = Number(log.async.chainedFrames?.[0] ? kv(log.async.chainedFrames[0]).mean : NaN);
      const mean = (l: { async: Record<string, string[]> }, k: string) => Number(l.async[k]?.[0] ? kv(l.async[k]![0]!).mean : NaN);
      const busyKeys = ["chainedFramesBusy10", "chainedFramesBusy30"];
      // A push fitted together with the Gpu.* costs, or a log with no busy
      // frames, which measures only the floor: keep the earlier push.
      const keepsPush = !firmwareChanged && prev.costs?.frameMin && prev.costs?.framePresent && (!busyKeys.some((k) => Number.isFinite(mean(log, k))) || prev.costs["Gpu.frameStart"]);
      if (Number.isFinite(watchCh) && merged.costs.framePresent && keepsPush) {
        merged.costs.framePresent = prev.costs.framePresent;
        merged.costs.frameMin = { us: Math.round(watchCh * 1000), source: "watch", note: `no frame starts sooner than this after the previous one: near-empty chained frames every ${watchCh} ms` };
        writeFileSync(outFile, JSON.stringify(merged, null, 2));
        console.log(`frame model: kept the push (${prev.costs.framePresent.us} µs), floor ${watchCh} ms`);
      } else if (Number.isFinite(watchCh) && merged.costs.framePresent) {
        console.log("# simulating MJ Probe with the new costs, to calibrate the frame push");
        const simLog = parseProbeLog(runWholeProbe(prg, device).sim.log.map((l) => l.text).join("\n"), suite.gridCaseNames);
        const simCh = Number(simLog.async.chainedFrames?.[0] ? kv(simLog.async.chainedFrames[0]).mean : NaN);
        const busy = busyKeys.map((k) => [mean(log, k), mean(simLog, k)]).filter(([w, s]) => Number.isFinite(w) && Number.isFinite(s));
        if (busy.length && Number.isFinite(simCh)) {
          // Busy frames are above the floor: watch frame - simulated work is
          // the push. The floor is the near-empty chained frame.
          const fp = merged.costs.framePresent;
          const push = busy.reduce((a, [w, s]) => a + (w! - (s! - fp.us / 1000)), 0) / busy.length;
          fp.us = Math.round(Math.max(0, push * 1000));
          fp.note = `frame push on top of the frame's work: busy chained frames ${busy.map(([w]) => w).join(", ")} ms on the watch (calibrated against this simulator's frame work)`;
          merged.costs.frameMin = { us: Math.round(watchCh * 1000), source: "watch", note: `no frame starts sooner than this after the previous one: near-empty chained frames every ${watchCh} ms` };
          writeFileSync(outFile, JSON.stringify(merged, null, 2));
          console.log(`frame model: push ${fp.us} µs on top of work, floor ${watchCh} ms (busy frames watch/sim ${busy.map(([w, s]) => `${w}/${s}`).join(", ")})`);
        } else if (Number.isFinite(simCh)) {
          const fp = merged.costs.framePresent;
          fp.us = Math.round(Math.max(0, fp.us + (watchCh - simCh) * 1000));
          fp.note = `chained near-empty frames every ${watchCh} ms on the watch (calibrated against this simulator's frame work)`;
          writeFileSync(outFile, JSON.stringify(merged, null, 2));
          console.log(`framePresent calibrated: sim chained frame was ${simCh} ms, watch ${watchCh} ms -> ${fp.us} µs`);
        }
      }
      console.log("\nbytecode fit (per loop unit):");
      for (const r of fit.report) console.log(`  ${r}`);
      console.log("\ncosts (µs):");
      for (const [k, c] of Object.entries(fit.costs)) console.log(`  ${k.padEnd(30)} ${String(c.us).padStart(9)} ${c.perVertex ? `+${c.perVertex}/vertex ` : ""}${c.perPixel ? `+${c.perPixel}/px ` : ""}${c.perChar ? `+${c.perChar}/char` : ""}`);
      console.log(`\nfonts px: ${JSON.stringify(fontPx)}\nmemory sizes: ${JSON.stringify(memSizes)}\nlimits: ${JSON.stringify(limits)}`);
      console.log(`\nwrote ${outFile}`);
      return;
    }
    case "risky": {
      const what = pos[1] ?? "build";
      const { standInAudio } = writeRiskyProject(device);
      if (standInAudio) {
        const why = `${burstAudioMissing()}, so audioBurst would play stand-in clips instead of WristDoom's and can't reproduce its crash. Set MJ_RISK_AUDIO_DIR to WristDoom's gen/resources/audio`;
        if (what === "push" && !flags["stand-in-audio"]) throw new Error(`not pushing MJ Risk: ${why}, or pass --stand-in-audio.`);
        console.warn(`[risky] ${why}.`);
      }
      compile(RISKY_DIR, RISKY_PRG, device);
      console.log(`built ${RISKY_PRG}`);
      if (what === "push") {
        const r = await deviceRun(["push", RISKY_PRG]);
        console.log(JSON.stringify(r, null, 2));
        console.log(`On the watch, when you can afford a crash: open MJ Risk, press START for each test (${RISKY.length} of them). Each is meant to crash; reopen MJ Risk after each one. If the watch freezes, restart it from the controls menu's power button (never hold LIGHT: it starts an SOS). Then plug in: mj probe read-risky`);
      }
      return;
    }
    case "read-risky": {
      let logPath = pos[1];
      if (!logPath) {
        await deviceRun(["logs", "MJRISK", "out/device-logs"]);
        logPath = resolve("out/device-logs/MJRISK.TXT");
      }
      if (!existsSync(logPath)) throw new Error(`no risky log at ${logPath}`);
      const lines = readFileSync(logPath, "utf8").split("\n").map((l) => l.trim()).filter((l) => l.startsWith("#R"));
      const lastOk = (re: RegExp) => {
        let v: number | null = null;
        for (const l of lines) {
          const m = re.exec(l);
          if (m) v = Number(m[1]);
        }
        return v;
      };
      // Bytecodes per iteration of the watchdog loop, from the simulator.
      if (!existsSync(RISKY_PRG)) {
        writeRiskyProject(device);
        compile(RISKY_DIR, RISKY_PRG, device);
      }
      const s = new Session(RISKY_PRG, { deviceId: device });
      s.start();
      const view = s.sim.views[0]!.view;
      const h0 = s.sim.vm.opHist.reduce((a, b) => a + b, 0);
      s.sim.callback("wd", () => s.sim.invoke(view, "watchdogStep", []));
      const opsPerIter = (s.sim.vm.opHist.reduce((a, b) => a + b, 0) - h0) / 5000;
      // The watchdog bracket comes from one run of that test (rows after its
      // last "begin"), and only a run that crashed gives an upper bound.
      const wdRun = (() => {
        const start = lines.map((l) => l.startsWith("#R watchdog begin")).lastIndexOf(true);
        if (start < 0) return [] as string[];
        const rest = lines.slice(start + 1);
        const end = rest.findIndex((l) => / begin$/.test(l));
        return end < 0 ? rest : rest.slice(0, end + 1);
      })();
      const inRun = (re: RegExp) => {
        let v: number | null = null;
        for (const l of wdRun) {
          const m = re.exec(l);
          if (m) v = Number(m[1]);
        }
        return v;
      };
      const wdOk = inRun(/^#R watchdog ok (\d+)/);
      const wdCrashed = wdRun.some((l) => l.startsWith("#R watchdog CRASHED"));
      const tried = inRun(/^#R watchdog try (\d+)/);
      const wdTry = wdCrashed && tried !== null && wdOk !== null && tried > wdOk ? tried : wdOk;
      // Progress saved in storage survives crashes that lose the log.
      const tOk = lastOk(/^#R timers ok (\d+)/);
      const depth = Math.max(lastOk(/^#R stack depth (\d+)/) ?? -1, lastOk(/^#R stack reached (\d+)/) ?? -1);
      const memUsed = Math.max(lastOk(/^#R memory chunks \d+ used=(\d+)/) ?? -1, lastOk(/^#R memory reached (\d+)/) ?? -1);
      const wideDepth = Math.max(lastOk(/^#R stackWide depth (\d+)/) ?? -1, lastOk(/^#R stackWide reached (\d+)/) ?? -1);
      // The watch's crash log lists every frame of a stack overflow, which
      // pins the depth exactly (the app's own log only has every 16th level).
      const ciqLog = join(dirname(logPath), "CIQ_LOG.YML");
      const overflows = existsSync(ciqLog) ? stackOverflows(readFileSync(ciqLog, "utf8")) : [];
      const crashedNoLog = (t: string) => lines.some((l) => l.startsWith(`#R ${t} CRASHED`)) && !lines.some((l) => l.startsWith(`#R ${t} begin`));
      const res: Record<string, unknown> = {
        watchdog: wdOk === null ? "not run" : wdTry !== wdOk ? { lastOkIterations: wdOk, failedAt: wdTry, opsPerIteration: round(opsPerIter), limitBetween: [Math.round(wdOk * opsPerIter), Math.round(wdTry! * opsPerIter)] } : { survived: wdOk },
        timers: tOk === null ? "not run" : { maxTimers: tOk, survived: lines.some((l) => l.startsWith("#R timers survived")) },
        stack: depth >= 0 ? { lastDepth: depth, logLost: crashedNoLog("stack") } : crashedNoLog("stack") ? "crashed, log lost (rerun with the new MJ Risk to get the depth)" : "not run",
        stackWide: wideDepth >= 0 ? { lastDepth: wideDepth, logLost: crashedNoLog("stackWide") } : crashedNoLog("stackWide") ? "crashed, log lost" : "not run",
        bigFrame: (() => {
          const ok = lastOk(/^#R bigFrame ok (\d+)/), tried = lastOk(/^#R bigFrame try (\d+)/);
          if (tried === null) return "not run";
          return lines.some((l) => l.startsWith("#R bigFrame survived")) ? { survived: ok } : { lastOkLocals: ok, crashedAtLocals: tried };
        })(),
        stackOverflows: overflows,
        memory: memUsed >= 0 ? { lastUsed: memUsed, logLost: crashedNoLog("memory") } : crashedNoLog("memory") ? "crashed, log lost" : "not run",
        audioBurst: (() => {
          const cells = (re: RegExp) => lines.flatMap((l) => { const m = re.exec(l); return m ? [Number(m[1])] : []; });
          const begun = cells(/^#R audioBurst cell (\d+) begin/), ok = new Set(cells(/^#R audioBurst cell (\d+) ok/));
          const crashed = [...new Set([...cells(/^#R audioBurst reached (\d+)/), ...begun.filter((c) => !ok.has(c) && c !== begun.at(-1))])];
          if (!begun.length && !crashed.length) return "not run";
          const names = burstCellNames();
          return { cellsOk: ok.size, of: names.length, crashedIn: crashed.map((c) => `${c} ${names[c]}`), survived: lines.some((l) => l.startsWith("#R audioBurst survived")) };
        })(),
        lines: lines.length,
      };
      console.log(JSON.stringify(res, null, 2));
      const outFile = join(ROOT, "profiles", `${device}.json`);
      const prev = existsSync(outFile) ? JSON.parse(readFileSync(outFile, "utf8")) : {};
      const limits = { ...(prev.limits ?? {}) };
      const w = res.watchdog as any;
      // The watch brackets the limit between the last loop that survived and
      // the first that tripped. Keep the SDK's number when it falls inside
      // (the watch agrees with it); otherwise take the safe lower bound.
      if (w?.limitBetween) {
        const sdk = loadProfile(device).sdkWatchdogCount;
        const [lo, hi] = w.limitBetween as [number, number];
        limits.watchdogCount = sdk >= lo && sdk <= hi ? sdk : lo;
        w.sdk = sdk;
        w.sdkConsistent = sdk >= lo && sdk <= hi;
      }
      const t = res.timers as any;
      if (t?.maxTimers && !t.survived) limits.maxTimers = t.maxTimers;
      // The watch limits stack memory, not frames. MJ Risk's two recursions
      // (2 locals per frame, and 17) overflowed at 49 and 14 app frames on
      // the fenix 9 Pro, which only fits 3 + locals slots per frame out of
      // ~246 (searched in this simulator, START path included). Refit by hand
      // if these counts change: stackSlots/frameSlots in the profile.
      delete limits.maxCallDepth;
      const small = Math.max(0, ...overflows.map((o) => o.appFrames)), wide = Math.min(Infinity, ...overflows.map((o) => o.appFrames));
      if (small === 49 && wide === 14) Object.assign(limits, { stackSlots: 246, frameSlots: 2 });
      else if (overflows.length) console.log(`kept stackSlots/frameSlots: this CIQ_LOG.YML has overflows at ${[...new Set(overflows.map((o) => o.appFrames))].join(", ")} app frames, not the stack/stackWide pair (49 and 14) the calibration came from. bigFrame checks it: the model runs 220 locals and overflows at 230.`);
      writeFileSync(outFile, JSON.stringify({ ...prev, limits, risky: res }, null, 2));
      console.log(`wrote limits to ${outFile}: ${JSON.stringify(limits)}`);
      return;
    }
    default:
      console.log("usage: mj probe build | push | read [log] | compare [log] | sim | cards | risky build|push [--stand-in-audio] | read-risky [log]");
  }
}

const round = (x: number) => Math.round(x * 100) / 100;

// Stack Overflow entries for MJ Risk in the watch's CIQ_LOG.YML, with the
// number of app frames (pc in app code, below 0x30000000) on the stack.
export function stackOverflows(yml: string): { time: string; appFrames: number; topPc: string }[] {
  const out: { time: string; appFrames: number; topPc: string }[] = [];
  for (const block of yml.split(/^---\s*$/m)) {
    if (!/^Error: .*Stack Overflow/m.test(block) || !/^Filename: MJRISK/m.test(block)) continue;
    const pcs = [...block.matchAll(/- pc: (0x[0-9a-f]+)/gi)].map((m) => parseInt(m[1]!, 16));
    const app = pcs.filter((p) => p < 0x30000000);
    out.push({ time: /^Time: (\S+)/m.exec(block)?.[1] ?? "", appFrames: app.length, topPc: "0x" + (pcs[0] ?? 0).toString(16) });
  }
  return out;
}
