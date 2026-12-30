#!/usr/bin/env bun

import { linkOptions } from "./sim/phone.ts";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { buildAsync, type Diag } from "./build/build.ts";
import { findingLine, lintRelease, lintReport } from "./lint/lint.ts";
import { lintStoreSize } from "./lint/store-size.ts";
import { checkPerfBaseline, perfBaseline } from "./lint/perf-baseline.ts";
import { enrichPrg } from "./prg/debugxml.ts";
import { disasm } from "./prg/disasm.ts";
import { parsePrg, type Prg } from "./prg/reader.ts";
import { FrameTrace, type TraceFiles } from "./sim/frame-trace.ts";
import { PerfTrace } from "./sim/perf-trace.ts";
import { processReport, readable } from "./sim/processes.ts";
import { detectFindings, findingCounts, type Finding } from "./sim/findings.ts";
import { Recorder, videoFps } from "./sim/record.ts";
import { formatCrash, parseAssumptions, parseClock, parseDuration, Session, splitSteps, StepError, type StepResult, writeTimeline } from "./session.ts";
import { costBehind, COSTS, formatButtons, formatCost, formatTier, loadProfile, olderTimings, similarDevices, timingsFrom, type Cost } from "./sim/profile.ts";
import { firmwareNotice, type Timings } from "./device/firmware.ts";
import type { RepeatedRead } from "./lint/repeats.ts";
import type { Saving } from "./lint/savings.ts";
import type { WatchProfile } from "./tools/prf.ts";
import type { ProfileReport } from "./tools/prof.ts";
import { PROFILE_GROUPS, type ProfileCost, type ProfileRow } from "./sim/prof.ts";
import { boostText, parseBoost } from "./sim/boost.ts";
import { FullPool } from "./sim/pool.ts";
import { ASSUMED_PREFIX, assumedText, type AssumedFn } from "./sim/assume.ts";
import { chooseDevice, deviceNote, releaseJungle, staleSource } from "./app/project.ts";
import { oldNotice, update } from "./app/update.ts";
import { LayerExport, parseMargin, parseSplit } from "./tools/layers.ts";
import { checkArgs, CliError, type FailureCode, parseArgs, suggest } from "./cli-args.ts";
import { topics, renderHelp, children } from "./cli-help.ts";

function linkFlags(flags: Record<string, string | boolean>) {
  return linkOptions({ web: flags.web ? String(flags.web) : undefined, phone: !!flags.phone, lte: !!flags.lte, allowHttp: !!flags["allow-http"] });
}

function appFlags(flags: Record<string, string | boolean>) {
  if (flags.glance && flags.background) throw new Error("--glance and --background are two processes: pick one");
  return {
    ciq: flags.ciq as string | undefined,
    storageFile: flags.storage ? resolve(flags.storage as string) : undefined,
    storage: typeof flags.seed === "string" ? (JSON.parse(readFileSync(flags.seed, "utf8")) as Record<string, unknown>) : undefined,
    process: flags.glance ? ("glance" as const) : flags.background ? ("background" as const) : ("app" as const),
    logFile: !flags["no-log-file"],
    ...linkFlags(flags),
    mic: flags.mic ? resolve(String(flags.mic)) : undefined,
    activityFile: flags.activity ? resolve(String(flags.activity)) : undefined,
    bleFile: flags.ble ? resolve(String(flags.ble)) : undefined,
    wallClock: !!flags["wall-clock"],
    watch: stateFlag(flags.state),
  };
}

function stateFlag(v: string | boolean | undefined): [string, string][] | undefined {
  if (typeof v !== "string") return undefined;
  return v.split(";").filter((p) => p.trim()).map((p) => {
    const m = /^\s*([^=\s]+)\s*=\s*(.+?)\s*$/.exec(p);
    if (!m) throw new Error(`--state: expected key=value, got ${JSON.stringify(p)}`);
    return [m[1]!, m[2]!];
  });
}

const errorLine = (e: Diag) => `error ${e.file ? `${e.file}:${e.line}: ` : ""}${e.message}${e.hint ? `\n      ${e.hint}` : ""}`;

async function buildFlag(dir: string, device: string, flags: Record<string, string | boolean>): Promise<string | undefined> {
  if (!flags.build) return undefined;
  const b = await buildAsync(dir, { device, release: !!flags.release });
  if (b.ok) return b.prg;
  if (flags.json) throw new CliError("BUILD_FAILED", b.errors.map((e) => `${e.file ? `${e.file}:${e.line}: ` : ""}${e.message}`).join("\n") || b.raw, `Try mj build ${dir}`);
  for (const e of b.errors) console.error(errorLine(e));
  if (!b.errors.length) console.error(b.raw);
  console.error("mj: --build failed");
  process.exit(1);
}

async function buildEach(target: string, devices: string[], how: { release: boolean; tryDevice: boolean }): Promise<Record<string, string>> {
  if (!existsSync(join(target, "monkey.jungle"))) throw new Error(`--device with more than one watch needs the app's folder, because a PRG is built for one watch (${target} has no monkey.jungle)`);
  const dir = mkdtempSync(join(tmpdir(), "mj-web-")), prgs: Record<string, string> = {};
  process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
  for (const device of devices) {
    const b = await buildAsync(target, { ...how, device, out: join(dir, device, "app.prg") });
    if (!b.ok) throw new Error(`${target} didn't build for ${device}:\n${b.errors.map((e) => `${e.file ? `${e.file}:${e.line}: ` : ""}${e.message}`).join("\n") || b.raw}${how.tryDevice ? "" : "\n(--try builds for a watch that manifest.xml doesn't list)"}`);
    prgs[device] = b.prg;
  }
  return prgs;
}

function wholeFlag(name: string, v: string | boolean, min: number): number {
  const n = Number(v);
  if (typeof v !== "string" || !/^\d+$/.test(v) || !Number.isSafeInteger(n) || n < min) throw new Error(`--${name} takes a whole number of at least ${min} (got ${v})`);
  return n;
}

function profFileFlag(flags: Record<string, string | boolean>, name: string): string | undefined {
  const v = flags[name];
  if (v === undefined) return undefined;
  if (typeof v !== "string" || !v) throw new Error(`--${name} requires a file path`);
  return v;
}

function profLimitFlag(flags: Record<string, string | boolean>, name: string, fallback: number): number {
  const v = flags[name];
  if (v === undefined) return fallback;
  const n = Number(v);
  if (typeof v !== "string" || !v.trim() || !Number.isFinite(n) || n < 0) throw new Error(`--${name} takes a nonnegative number`);
  return n;
}

function printSuite(r: Awaited<ReturnType<typeof import("./tools/perf-suite.ts").runSuite>>) {
  console.log(`${"scenario".padEnd(28)} ${"code ms".padStart(9)} ${"was".padStart(9)} ${"p95 ms".padStart(8)} ${"frames".padStart(6)} ${"watch ms".padStart(9)}  result`);
  for (const s of r.results) {
    const p = s.profile;
    const cell = (v: number | undefined, w: number) => (v === undefined ? "" : v.toFixed(1)).padStart(w);
    console.log(`${s.name.padEnd(28)} ${cell(p?.totals.totalMs, 9)} ${cell(s.baselineMs, 9)} ${cell(p?.frameP95Ms, 8)} ${String(p?.frames ?? "").padStart(6)} ${cell(p?.watchMs, 9)}  ${s.status}${s.error ? `: ${s.error.split("\n")[0]}` : ""}`);
    const found = p?.findings?.length ? Object.entries(findingCounts(p.findings)) : [];
    if (found.length) console.log(`    findings: ${found.map(([k, n]) => `${k} ${n}`).join(", ")}`);
    if (p?.assumed) console.log(`    hypothetical: ${assumedText(p.assumed)}`);
    for (const g of s.regressions) {
      const num = (v: number) => (g.unit === "findings" ? String(v) : v.toFixed(3));
      const was = g.baseline === undefined ? "new" : `was ${num(g.baseline)}`;
      console.log(`    ${g.key}  ${num(g.current)} ${g.unit} (${was}, limit ${num(g.limit)})`);
    }
  }
  const verb = r.results.some((s) => s.status === "written") ? `wrote baselines to ${r.baselines}` : r.ok ? "all scenarios within their baselines" : "performance suite failed";
  console.log(`\n${verb}: ${r.results.length} scenarios on ${r.workers} workers in ${(r.wallMs / 1000).toFixed(1)} s`);
}

function omitted(count: number, one: string, many = one + "s") {
  if (count > 0) console.log(`  … ${count} ${count === 1 ? one : many} omitted (use --full to show all)`);
}

function simulationLog(full: boolean) {
  const headSize = 30, tailSize = 10;
  const tail: string[] = [];
  let count = 0;
  return {
    print(line: string) {
      if (full || ++count <= headSize) return console.log(line);
      tail.push(line);
      if (tail.length > tailSize) tail.shift();
    },
    flush() {
      omitted(count - headSize - tail.length, "log entry", "log entries");
      for (const line of tail) console.log(line);
      count = 0;
      tail.length = 0;
    },
  };
}

function frameCount(n: number) {
  return n === 1 ? "1 frame" : `${n} frames`;
}

function printFindings(f: { frames: number; found: Finding[] } | undefined, scope: string, full: boolean) {
  if (!f) return;
  if (!f.found.length) {
    console.log(`  findings: none over ${frameCount(f.frames)} ${scope}`);
    return;
  }
  console.log(`  findings over ${frameCount(f.frames)} ${scope}:`);
  const shown = full ? f.found : f.found.slice(0, 5);
  for (const x of shown) {
    const cost = x.msPerFrame !== undefined ? `, ${x.msPerFrame} ms each, ${x.totalMs} ms in all` : "";
    console.log(`    ${x.kind} ${x.count}${cost}${x.where ? `  at ${x.where}` : ""}`);
    console.log(`      ${x.detail}`);
    console.log(`      fix: ${x.fix}`);
  }
  omitted(f.found.length - shown.length, "finding");
}

function printAssumed(assumed: readonly AssumedFn[] | undefined) {
  if (assumed) console.log(`  hypothetical: ${assumedText(assumed)}`);
}

function printTrace(t: TraceFiles, full: boolean) {
  const { split } = t;
  console.log(`trace ${t.path}: ${t.frames} frames timed, the slowest ${t.kept} with call and draw spans, ${t.screenshots} screenshots`);
  printAssumed(t.assumed);
  console.log(`  per frame: work ${split.workMs.toFixed(2)} ms, present ${split.presentMs.toFixed(2)} ms, floor wait ${split.floorWaitMs.toFixed(2)} ms; ${split.workBound} bound by work, ${split.floorBound} by the frame floor`);
  const shown = full ? t.pngs : t.pngs.slice(0, 5);
  for (const p of shown) console.log(`  frame ${p}`);
  omitted(t.pngs.length - shown.length, "frame path");
}

function printProfileRows({ totals, rows }: { totals: ProfileCost; rows: ProfileRow[] }, top: number, delta = false) {
  const cell = (ms: number) => `${delta && ms > 0 ? "+" : ""}${ms.toFixed(3)}`.padStart(10);
  console.log("     Total  Bytecode    Native  ms/frame");
  for (const { key, totalMs, bytecodeMs, nativeMs } of [...rows.slice(0, top), { key: "All", ...totals }]) {
    console.log(`${cell(totalMs)}${cell(bytecodeMs)}${cell(nativeMs)}  ${key}`);
  }
}

function printOnWatch(watch: WatchProfile, mj: ProfileReport, top: number) {
  console.log(`\nOn the watch (${watch.part}, firmware ${watch.firmware}): ${watch.frames} frames in ${watch.seconds.toFixed(1)} s of profile`);
  if (watch.full) console.log("The file is full: the watch stopped recording at 5 MB, and the app ran on without it.");
  console.log("The profile leaves out waits, such as for the GPU, and counts a little of the profiler's own time in every call. mj's native time has the waits in it.");
  const inMj = new Map(mj.rows.map((row) => [row.key, row.totalMs]));
  const cells = (...values: string[]) => values.map((value) => value.padStart(10)).join("");
  console.log(`${cells("Watch", "Code", "Native", "Calls", "mj")}  ms/frame`);
  for (const row of watch.functions.slice(0, top)) console.log(`${cells(row.totalMs.toFixed(3), row.codeMs.toFixed(3), row.nativeMs.toFixed(3), row.callsPerFrame.toFixed(1), inMj.get(row.key)?.toFixed(3) ?? "-")}  ${row.key}`);
  console.log(`${cells(watch.totalMs.toFixed(3), "", "", "", mj.totals.totalMs.toFixed(3))}  All`);
  console.log(`\n${cells("Watch", "Calls", "µs/call")}  built-in functions`);
  for (const row of watch.natives.slice(0, top)) console.log(`${cells(row.totalMs.toFixed(3), row.callsPerFrame.toFixed(1), row.usPerCall.toFixed(1))}  ${row.key}`);
}

const WORTH_CACHING_MS = 0.05;

function printRepeatedReads(repeats: RepeatedRead[]) {
  const worth = repeats.filter(({ msPerFrame }) => msPerFrame >= WORTH_CACHING_MS).slice(0, 5);
  if (!worth.length) return;
  console.log("\nRead again although nothing wrote to it in between: keep it in a local (up to this many ms/frame)");
  for (const r of worth) console.log(`${r.msPerFrame.toFixed(3).padStart(10)}  ${r.function} ${r.name}  ${r.file}${r.lines.length ? `:${r.lines.join(",")}` : ""}`);
}

const WORTH_CHANGING_MS = 0.2;

function printSavings(savings: Saving[]) {
  const worth = savings.filter(({ msPerFrame }) => msPerFrame >= WORTH_CHANGING_MS).slice(0, 8);
  if (!worth.length) return;
  console.log("\nWorth a try in the source (up to this many ms/frame, and only if the app still draws the same)");
  for (const kind of new Set(worth.map((s) => s.kind))) {
    const rows = worth.filter((s) => s.kind === kind);
    console.log(`  ${kind}: ${rows[0]!.advice}`);
    for (const s of rows) console.log(`${s.msPerFrame.toFixed(3).padStart(10)}  ${s.function} ${s.name}  ${s.file}${s.lines.length ? `:${s.lines.join(",")}` : ""}`);
  }
}

function typecheckFlag(v: string | boolean | undefined): number | undefined {
  if (v === undefined) return undefined;
  if (typeof v !== "string" || !/^[0-3]$/.test(v)) throw new Error(`--typecheck takes 0, 1, 2 or 3 (got ${v})`);
  return Number(v);
}

function loadPrgFor(target: string, device: string) {
  const path = Session.resolvePrg(target);
  const prg = parsePrg(new Uint8Array(readFileSync(path)));
  enrichPrg(prg, path, device);
  return { path, prg };
}

function printFirmwareNotice(timings: Timings) {
  const notice = firmwareNotice(timings);
  if (notice) console.log(notice);
}

const BUFFERS_WORTH_LISTING = 0.25;
const BUFFER_LINES = 8;

function printPerf(p: any, full: boolean, costs: Record<string, Cost> = COSTS) {
  console.log(`\nperf (last ${frameCount(p.frames)}, watch time${p.assumed || parseBoost(process.env.MJ_BOOST) ? ", hypothetical" : ""}):`);
  printAssumed(p.assumed);
  console.log(`  timings from ${timingsFrom(p)}`);
  console.log(`  fps ${p.frames < 2 ? "n/a (need two frames)" : p.fps}   frame ms p50 ${p.frameMs.p50}  p95 ${p.frameMs.p95}  max ${p.frameMs.max}`);
  console.log(`  ops/frame ${p.opsPerFrame}   worst frame ${p.watchdog.worstFrameOps} of ${p.watchdog.limit} watchdog`);
  const leaked = (bytes: number) => (bytes ? `, ${Math.ceil(bytes / 1024)} KB of it leaked` : "");
  console.log(`  memory ~${Math.round(p.memory.usedApprox / 1024)} KB of ${Math.round(p.memory.limit / 1024)} KB${leaked(p.memory.leaked)}`);
  const pool = p.graphicsPool;
  if (pool.peak && pool.limit) console.log(`  graphics pool peak ${(pool.peak / 1048576).toFixed(1)} of ${(pool.limit / 1048576).toFixed(1)} MB${leaked(pool.leaked)}`);
  const { bytes, by } = pool.buffers;
  if (pool.limit && bytes >= pool.limit * BUFFERS_WORTH_LISTING) {
    console.log(`  the most BufferedBitmaps at once, ${(bytes / 1048576).toFixed(1)} MB:`);
    for (const b of by.slice(0, BUFFER_LINES)) console.log(`    ${(b.bytes / 1048576).toFixed(2).padStart(5)} MB  ${String(b.count).padStart(4)}  ${b.at}`);
    if (by.length > BUFFER_LINES) console.log(`    and ${by.length - BUFFER_LINES} more places`);
  }
  console.log(`  ms per frame:`);
  for (const [k, v] of Object.entries(p.msPerFrame)) {
    const cost = k === "bytecode" ? costs["op.simple"] ?? costs.bytecode : costBehind(costs, k);
    const src = cost?.source ?? "";
    const borrowed = p.costsFrom !== p.device;
    const older = cost?.olderFirmware;
    const label = k.startsWith(ASSUMED_PREFIX) ? "assumed" : src === "watch" ? (borrowed ? `measured on ${p.costsFrom}` : "measured") + (older ? ` on firmware ${older}` : "") : src ? "estimate" : "";
    console.log(`    ${k.padEnd(30)} ${String(v).padStart(8)}  ${label}`);
  }
  if (p.costsFrom !== p.device) console.log(`  all of it is a guess: ${p.device} has no probe runs, so these are the ${p.costsFrom}'s costs (mj lab push --device ${p.device} measures it)`);
  else if (p.estimatedShare !== undefined) console.log(`  ${Math.round(p.estimatedShare * 100)}% of frame time comes from estimated (unmeasured) costs: run \`mj probe\` to measure them`);
  printFindings(p.findings, "since launch", full);
}

function versionLine(): string {
  const root = resolve(import.meta.dir, "..");
  const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { version: string };
  const git = (...args: string[]) => Bun.spawnSync(["git", "-C", root, ...args]).stdout.toString().trim();
  const commit = git("rev-parse", "--short", "HEAD") || "unknown";
  const dirty = git("status", "--porcelain") ? "+dirty" : "";
  return `monkeyjump ${version} ${commit}${dirty} ${root}`;
}

async function testBuild(target: string, device: string, wanted: boolean, tryDevice: boolean): Promise<Prg | undefined> {
  const project = existsSync(join(target, "monkey.jungle"));
  const marked = project && [...new Bun.Glob("**/*.mc").scanSync({ cwd: target })].some((file) => /\(\s*:test\s*\)/.test(readFileSync(join(target, file), "utf8")));
  if (!marked) {
    if (wanted) throw new Error(`--tests needs the app's folder with (:test) functions in it (${project ? "it has none" : `${target} isn't one`})`);
    return undefined;
  }
  const dir = mkdtempSync(join(tmpdir(), "mj-web-tests-"));
  const built = await buildAsync(target, { device, out: join(dir, "tests.prg"), extraArgs: ["--unit-test"], tryDevice });
  const prg = built.ok ? new Session(built.prg, { deviceId: device }).sim.prg : undefined;
  rmSync(dir, { recursive: true, force: true });
  if (prg) return prg;
  const why = built.errors.map((e) => `${e.file ?? ""}:${e.line ?? ""} ${e.message}`).join("\n") || built.raw;
  if (wanted) throw new Error(`the app's tests didn't build:\n${why}`);
  console.error(`warning [tests] the page has no tests, because they didn't build:\n${why}`);
  return undefined;
}

const APP_COMMANDS = new Set(["verify", "check", "build", "run", "shot", "record", "perf", "prof", "lint", "disasm", "test", "diff", "web", "serve"]);
const RUNS_A_PRG = new Set(["verify", "run", "shot", "record", "perf", "prof", "lint", "disasm", "diff", "web"]);

const DEMO_FLAGS = new Set(["demo", "build", "release", "device", "for", "seed", "state", "ciq", "web", "mic", "name", "garmin-fonts", "json", "quiet", "full", "budget", "timeline"]);

function existingPrg(target: string): string | undefined {
  try {
    return Session.resolvePrg(target);
  } catch {
    return undefined;
  }
}

function unknownCommand(path: string, parent = ""): never {
  const near = suggest(path, children(parent).filter((key) => key !== "script"));
  throw new CliError("UNKNOWN_COMMAND", `unknown command ${path}${near ? ` (did you mean mj ${near}?)` : ""}`, `Try mj help ${near ?? parent}`.trim());
}

function helpPath(words: string[], strict: boolean) {
  let path = "";
  for (const word of words) {
    if (word.startsWith("-")) break;
    const next = path ? path + " " + word : word;
    if (next !== "all" && !Object.hasOwn(topics, next)) {
      if (strict || (children(path).length && !topics[path]?.takesIds)) unknownCommand(next, path);
      break;
    }
    path = next;
  }
  return path;
}

const [command, ...rest] = process.argv.slice(2);
const cmd = command === "--version" ? "version" : command;
const helpHint = cmd && Object.hasOwn(topics, cmd) ? `Try mj help ${cmd}` : "Try mj help";

function failure(code: FailureCode, message: string, hint = helpHint) {
  return { code, message, hint };
}

function stepFailure(failed: StepError) {
  return { ...failure("STEP_FAILED", failed.message, "Try mj help script"), error: failed.message };
}

async function main() {
  if (!cmd || cmd === "help" || cmd === "--help" || cmd === "-h") {
    console.log(renderHelp(helpPath(rest, true)));
    return;
  }
  if (rest.includes("--help") || rest.includes("-h")) {
    console.log(renderHelp(helpPath([cmd, ...rest], false)));
    return;
  }
  if (!rest.length && (cmd === "probe" || cmd === "device")) {
    console.log(renderHelp(cmd));
    return;
  }
  if (cmd === "script") throw new CliError("USAGE", "Pass the script to mj run", "Try mj help script");
  if (!Object.hasOwn(topics, cmd)) unknownCommand(cmd);
  const { pos, flags } = parseArgs(rest);
  const usage = () => new CliError("USAGE", `usage: ${topics[cmd]!.usage}`);
  if (pos[0] && children(cmd).length) helpPath([cmd, ...pos], false);
  if (flags.port !== undefined && !["serve", "live", "notes", "play"].includes(cmd)) throw new Error("--port requires mj serve, mj live, mj notes or mj play");
  if (flags.session !== undefined && cmd !== "live") throw new Error("--session requires mj live");
  let fps: number | undefined;
  if (flags.fps !== undefined) {
    if (cmd !== "record" || !pos[1]?.toLowerCase().endsWith(".mp4")) throw new Error("--fps requires mj record with .mp4 output");
    fps = videoFps(wholeFlag("fps", flags.fps, 1));
  }
  checkArgs(cmd, pos, flags);
  const json = !!flags.json;
  const old = process.env.NODE_ENV === "test" || process.env.MJ_NO_UPDATE_CHECK || cmd === "update" ? null : oldNotice();
  if (old) console.error(old);
  const target = APP_COMMANDS.has(cmd) ? pos[0] ?? "." : undefined;
  const devices = cmd === "web" && typeof flags.device === "string" ? [...new Set(flags.device.split(",").map((d) => d.trim()).filter(Boolean))] : [];
  const choice = chooseDevice(target, devices[0] ?? (flags.device as string | undefined), {
    jungle: typeof flags.jungle === "string" ? resolve(flags.jungle) : flags.release && target !== undefined ? releaseJungle(target) : undefined,
    prg: target !== undefined && RUNS_A_PRG.has(cmd) && !flags.build && devices.length < 2 ? existingPrg(target) : undefined,
  });
  const device = choice.device;
  const note = deviceNote(choice);
  if (note && !json && !flags.quiet) console.error(note);
  if (flags.boost !== undefined) process.env.MJ_BOOST = String(flags.boost);
  const boost = parseBoost(process.env.MJ_BOOST);
  if (boost && !json && !flags.quiet) console.error(`hypothetical device: ${boostText(boost)}`);
  const assume = flags.assume === undefined ? undefined : parseAssumptions(String(flags.assume));
  switch (cmd) {
    case "version":
      console.log(versionLine());
      return;
    case "update":
      console.log(update());
      return;
    case "doctor": {
      const { doctor } = await import("./app/doctor.ts");
      const checks = await doctor(pos[0]);
      if (json) console.log(JSON.stringify(checks, null, 2));
      else {
        const w = Math.max(...checks.map((c) => c.name.length));
        for (const c of checks) {
          console.log(`${c.status.padEnd(4)}  ${c.name.padEnd(w)}  ${c.detail}`);
          if (c.fix) console.log(`${" ".repeat(w + 8)}fix: ${c.fix}`);
        }
        const failed = checks.filter((c) => c.status === "fail").length;
        const warned = checks.filter((c) => c.status === "warn").length;
        console.log(failed ? `\n${failed} problem${failed === 1 ? "" : "s"} to fix` : warned ? `\nmj works; ${warned} warning${warned === 1 ? "" : "s"} above` : "\nall good");
      }
      process.exitCode = checks.some((c) => c.status === "fail") ? 1 : 0;
      return;
    }
    case "new": {
      if (!pos[0]) throw usage();
      if (flags.from !== undefined) {
        if (flags.type !== undefined || flags.device !== undefined) throw new Error("--from keeps the demo's type and watches: leave out --type and --device, and edit manifest.xml for other watches");
        const { remixDemo } = await import("./app/remix.ts");
        const app = remixDemo(pos[0], String(flags.from), flags.name as string | undefined);
        if (json) return console.log(JSON.stringify(app, null, 2));
        const at = relative(process.cwd(), app.dir) || ".";
        console.log(`made ${app.title} from the ${app.from} demo in ${at}, with its own app IDs, for ${app.devices.join(", ")}`);
        if (app.leftOut.length) console.log(`left in demos/${app.from}: ${app.leftOut.join(", ")} (scripts and source art that only run inside monkeyjump)`);
        console.log(`\nnext:\n  cd ${at}\n  mj build .\n  mj run . "wait 2s; shot out/start.png"\n  mj web . out/${app.name}.html --build --release`);
        return;
      }
      const { newApp, nextRunCommand } = await import("./app/new.ts");
      const app = newApp(pos[0], {
        name: flags.name as string | undefined,
        type: flags.type as "watchapp" | "watchface" | "datafield" | "glance" | undefined,
        devices: typeof flags.device === "string" ? flags.device.split(",").map((d) => d.trim()).filter(Boolean) : undefined,
      });
      if (json) console.log(JSON.stringify(app, null, 2));
      else {
        const at = relative(process.cwd(), app.dir) || ".";
        const cmds = nextRunCommand(app.name, app.type);
        console.log(`made ${app.name}${app.type === "watchapp" ? "" : ` (${app.type})`} for ${app.devices.join(", ")} in ${at}:`);
        for (const d of app.devices) {
          const p = loadProfile(d);
          console.log(`  watch ${p.name} (${p.id}): ${p.width}x${p.height} ${p.round ? "round" : "rect"} ${p.display.toUpperCase()}, ${p.touch ? "touch" : "no touch"}, buttons: ${formatButtons(p.buttons)}`);
        }
        for (const f of app.files) console.log(`  ${f}`);
        console.log(`\nnext:\n  cd ${at}\n  mj build .\n  ${cmds.run}\n  ${cmds.perf}`);
      }
      return;
    }
    case "build": {
      const tc = typecheckFlag(flags.typecheck);
      const r = await buildAsync(pos[0] ?? ".", {
        device,
        release: !!flags.release,
        cold: !!flags.cold,
        profile: !!flags.profile,
        tryDevice: !!flags.try,
        typecheck: tc,
        jungle: typeof flags.jungle === "string" ? resolve(flags.jungle) : undefined,
        out: typeof flags.out === "string" ? resolve(flags.out) : undefined,
      });
      const findings = r.ok ? [...lintStoreSize(statSync(r.prg).size, loadProfile(device)), ...(flags.release ? lintRelease(loadPrgFor(r.prg, device).prg) : [])] : [];
      if (json) console.log(JSON.stringify({ ...r, raw: undefined, findings, ...(!r.ok && failure("BUILD_FAILED", r.errors[0]?.message ?? "Compilation failed", "Check errors or run mj doctor")) }, null, 2));
      else {
        for (const e of r.errors) console.log(errorLine(e));
        for (const w of r.warnings.slice(0, 20)) console.log(`warn  ${w.file}:${w.line}: ${w.message}`);
        for (const f of findings) console.log(findingLine(f));
        console.log(r.ok ? `built ${r.prg} in ${r.ms} ms${r.warm ? " (warm)" : ""}` : `build failed (${r.ms} ms)`);
        if (!r.ok && !r.errors.length) console.log(r.raw);
      }
      process.exit(r.ok ? 0 : 1);
    }
    case "export": {
      const { exportForStore, ExportBuildError, setUpStore, STORE_ENVS, uploadSteps } = await import("./app/store.ts");
      const target = pos[0] ?? ".";
      if (flags.setup) {
        if (flags.env !== undefined || flags.pictures !== undefined) throw new CliError("USAGE", `--setup and --${flags.env !== undefined ? "env" : "pictures"} are separate runs`, "Try mj help export");
        const s = setUpStore(target, flags.name as string | undefined);
        if (json) console.log(JSON.stringify(s, null, 2));
        else {
          console.log(`${s.created ? "wrote" : "already set up in"} ${s.file}\n  prod  ${s.config.prod.id}  from ${relative(process.cwd(), s.manifest)}\n  beta  ${s.config.beta.id}  "${s.config.beta.name}"\n  key   ${s.key}`);
          if (/debug/i.test(basename(s.manifest))) console.log(`warn  that is a debug manifest. If the public app should have another ID, delete ${s.file}, add a release.jungle that names its manifest, and run --setup again before the first upload`);
          console.log("Commit store.json: it holds no secret. Back up the key somewhere else, and never commit it: without it, Garmin takes no more updates to this app.");
        }
        return;
      }
      const { checkPictures } = await import("./app/store-pictures.ts");
      const art = typeof flags.pictures === "string" ? checkPictures(flags.pictures) : null;
      if (art && flags.env === undefined) {
        if (json) console.log(JSON.stringify(art, null, 2));
        else {
          for (const w of art.warnings) console.log(`warn  ${w}`);
          console.log(`checked ${art.pictures.length} ${art.pictures.length === 1 ? "picture" : "pictures"}: ${art.pictures.join(", ")}`);
        }
        return;
      }
      const env = STORE_ENVS.find((e) => e === flags.env);
      if (!env) throw new CliError("USAGE", `--env takes beta or prod${typeof flags.env === "string" ? ` (got ${flags.env})` : ""}`, "Try mj help export");
      try {
        const e = await exportForStore(target, env);
        e.warnings.push(...art?.warnings ?? []);
        if (json) console.log(JSON.stringify(e, null, 2));
        else {
          for (const w of e.warnings) console.log(`warn  ${w}`);
          console.log(`exported ${e.iq} (${(e.bytes / 2 ** 20).toFixed(1)} MB) in ${(e.ms / 1000).toFixed(0)} s`);
          console.log(`  ${env}  "${e.name}"  app ID ${e.id}`);
          console.log(`  watches: ${e.watches.map((w) => `${w.device}${w.parts > 1 ? ` (${w.parts} hardware versions)` : ""}`).join(", ")}\n`);
          console.log(uploadSteps(e));
        }
      } catch (e) {
        if (e instanceof ExportBuildError) throw new CliError("BUILD_FAILED", e.message, `Try mj build ${target} --release`);
        throw e;
      }
      return;
    }
    case "perf-suite": {
      if (!pos[0]) throw usage();
      const { runSuite } = await import("./tools/perf-suite.ts");
      const r = await runSuite(pos[0], {
        jobs: flags.jobs === undefined ? undefined : wholeFlag("jobs", flags.jobs, 1),
        only: flags.only as string | undefined,
        write: !!flags.write,
        device: flags.device as string | undefined,
      });
      if (json) console.log(JSON.stringify(r, null, 2));
      else printSuite(r);
      process.exitCode = r.ok ? 0 : 1;
      return;
    }
    case "prof": {
      if (!pos[0]) throw usage();
      const { captureProfile, readProfile, compareProfiles, checkRatchet, writeRatchet } = await import("./tools/prof.ts");
      const by = PROFILE_GROUPS.find((group) => group === (flags.by ?? "fn"));
      if (!by) throw new Error("--by takes fn, line or op");
      const comparePath = profFileFlag(flags, "compare");
      const ratchetPath = profFileFlag(flags, "ratchet");
      if (flags["write-ratchet"] && !ratchetPath) throw new Error("--write-ratchet requires --ratchet FILE");
      if (assume && ratchetPath) throw new Error("--assume makes a hypothetical run: it can't be checked against a ratchet or written to one (--compare works)");
      const watchPath = profFileFlag(flags, "watch");
      if (watchPath && by !== "fn") throw new Error("--watch compares functions: leave --by out");
      const prf = watchPath ? (await import("./tools/prf.ts")).readPrf(readFileSync(watchPath)) : undefined;
      const compareBase = comparePath ? readProfile(comparePath, by) : undefined;
      const ratchetBase = ratchetPath && !flags["write-ratchet"] ? readProfile(ratchetPath, "fn") : undefined;
      const limits = {
        percent: profLimitFlag(flags, "tolerance-pct", 5),
        ms: profLimitFlag(flags, "tolerance-ms", 0.2),
        newMs: profLimitFlag(flags, "new-threshold-ms", 0.2),
      };
      const top = wholeFlag("top", flags.top ?? "20", 1);
      const script = pos.slice(1).join(" ");
      const measure = flags.measure === undefined ? undefined : String(flags.measure);
      const frames = flags.frames === undefined ? (script || measure !== undefined ? undefined : 1) : wholeFlag("frames", flags.frames, 1);
      const built = await buildFlag(pos[0], device, flags);
      const s = new Session(built ?? Session.resolvePrg(pos[0]), {
        deviceId: device,
        ...appFlags(flags),
        profileCode: frames === undefined && measure === undefined,
        assume,
      }).start();
      try {
        const report = captureProfile(s, { script, frames, measure });
        const profile = report(by);
        const comparison = compareBase ? compareProfiles(profile, compareBase) : undefined;
        const functionProfile = () => by === "fn" ? profile : report("fn");
        const ratchet = ratchetBase ? checkRatchet(functionProfile(), ratchetBase, limits) : undefined;
        if (ratchetPath && flags["write-ratchet"]) writeRatchet(ratchetPath, functionProfile());
        const onWatch = prf && report.onWatch(prf);
        const repeats = report.repeatedReads();
        const savings = report.possibleSavings();
        if (json) console.log(JSON.stringify({ ...profile, comparison, ratchet, watch: onWatch, repeatedReads: repeats, possibleSavings: savings }, null, 2));
        else {
          console.log(`${profile.frames} frames over ${profile.watchMs.toFixed(2)} ms watch time (timings from ${timingsFrom(s.sim.profile)})`);
          printFirmwareNotice(s.sim.profile);
          printAssumed(profile.assumed);
          printProfileRows(profile, top);
          printRepeatedReads(repeats);
          printSavings(savings);
          if (onWatch) printOnWatch(onWatch, profile, top);
          if (comparison) {
            if (compareBase?.timingsFrom !== profile.timingsFrom) console.log(`the baseline's timings are from ${compareBase?.timingsFrom ?? "a profile that didn't record its firmware"}: part of the difference can be mj's timings, not your code`);
            console.log(`\nChange from ${comparePath}`);
            printProfileRows(comparison, top, true);
          }
          if (flags["write-ratchet"]) console.log(`wrote ${ratchetPath}`);
          if (ratchet) {
            console.log(ratchet.ok ? "performance ratchet passed" : "performance ratchet failed");
            for (const row of ratchet.regressions) {
              const before = row.baselineMs === undefined ? "new function" : `was ${row.baselineMs.toFixed(3)}`;
              console.log(`  ${row.key}  ${row.totalMs.toFixed(3)} ms/frame (${before}, limit ${row.limitMs.toFixed(3)})`);
            }
          }
        }
        if (ratchet && !ratchet.ok) process.exitCode = 1;
      } catch (e) {
        if (!s.sim.crash) throw e;
        if (json) console.log(JSON.stringify({ crash: s.sim.crash, ...failure("APP_CRASH", formatCrash(s.sim.crash)) }));
        else console.error(formatCrash(s.sim.crash));
        process.exitCode = s.sim.crash.kind === "Not Implemented in mj" ? 4 : 2;
      }
      return;
    }
    case "live": {
      if (!pos.length) throw usage();
      const port = flags.port === undefined ? 3000 : wholeFlag("port", flags.port, 1);
      if (port > 65535) throw new Error("--port must be between 1 and 65535");
      if (flags.session !== undefined && (typeof flags.session !== "string" || !flags.session)) throw new Error("--session requires an ID");
      const { live } = await import("./web/live.ts");
      return live(pos.join(" "), port, flags.session);
    }
    case "notes": {
      if (!pos.length) throw usage();
      const port = flags.port === undefined ? 3000 : wholeFlag("port", flags.port, 1), forMs = parseDuration(String(flags.for ?? "20s"));
      if (!(forMs >= 0)) throw new Error("--for takes how long to wait, such as --for 30m");
      const { notes } = await import("./web/notes-cli.ts");
      return notes(pos, { port, json, forMs, ...(flags.at !== undefined && { atMs: parseDuration(String(flags.at)) }) });
    }
    case "serve": {
      if (!pos[0]) throw usage();
      if (flags.device === true || !device || device.includes(",")) throw new Error("--device takes one watch ID");
      const port = flags.port === undefined ? 3000 : wholeFlag("port", flags.port, 0);
      if (port > 65535) throw new Error("--port must be between 0 and 65535");
      const { serveApp } = await import("./web/serve.ts");
      serveApp(resolve(pos[0]), port, device, !!flags.controller);
      return;
    }
    case "web": {
      if (!pos[0] || !/\.html?$/i.test(pos[1] ?? "")) throw usage();
      const built = devices.length > 1 || flags.try ? await buildEach(pos[0], devices.length ? devices : [device], { release: !!flags.release, tryDevice: !!flags.try }) : null;
      const prgPath = built?.[device] ?? (await buildFlag(pos[0], device, flags)) ?? Session.resolvePrg(pos[0], !!flags.release);
      const stale = built || flags.build ? null : staleSource(pos[0], prgPath);
      if (stale) console.error(`warning [stale] ${stale} is newer than ${prgPath}: this exports the old build (mj build ${pos[0]}, or pass --build)`);
      if (flags["no-source"] && (!flags.debug || flags.tests)) throw new Error("--no-source goes with --debug, and not with --tests, whose build holds the app's names");
      const { ownRoutes, parseControls, readSettings, SETTINGS_FILE, watchCount, webAddress } = await import("./web/settings.ts");
      const own = join(resolve(pos[0]), SETTINGS_FILE), page = flags.page !== undefined ? resolve(String(flags.page)) : existsSync(own) ? own : undefined;
      const saved = page ? readSettings(page) : {};
      if (page && saved.web && flags.web === undefined) flags.web = ownRoutes(page, saved.web);
      const { ciq, storage, watch, phone, mic } = appFlags(flags);
      const play = (id: string, prg: string, script: string) => {
        const s = new Session(prg, { deviceId: id, ciq, storage, watch, phone, mic }).start();
        s.run(script);
        if (!s.sim.crash) return s;
        if (json) console.log(JSON.stringify({ crash: s.sim.crash, ...failure("APP_CRASH", formatCrash(s.sim.crash)) }));
        else console.error(`${built ? `on ${id}: ` : ""}${formatCrash(s.sim.crash)}`);
        process.exit(2);
      };
      const s = play(device, prgPath, pos.slice(2).join(" ") || "wait 1s"), others = devices.slice(1).map((id) => play(id, built![id]!, "wait 1s").sim);
      const testsFor = async (id: string) => {
        const prg = (flags.debug || flags.tests) && !flags["no-source"] ? await testBuild(pos[0]!, id, !!flags.tests, !!flags.try) : undefined;
        return prg && { prg, run: !!flags.tests };
      };
      const tests = await testsFor(device), more = [];
      for (const sim of others) more.push({ sim, tests: await testsFor(sim.profile.id) });
      const { exportWeb } = await import("./web/export.ts");
      const chosen = {
        ...saved,
        ...(flags.get !== undefined && { get: webAddress("--get", String(flags.get)) }),
        ...(flags.url !== undefined && { url: webAddress("--url", String(flags.url)) }),
        ...(flags.watches !== undefined && { watches: watchCount("--watches", Number(flags.watches)) }),
        ...(flags.tilt && { tilt: true }),
        ...((flags.webmcp || flags["no-webmcp"]) && { webmcp: !flags["no-webmcp"] }),
        controls: { ...saved.controls, ...(flags.controls !== undefined && parseControls(String(flags.controls), ...[s.sim, ...others].map((sim) => sim.profile))) },
      };
      const targetPath = resolve(pos[0]);
      const sourceDir = (() => {
        if (statSync(targetPath).isDirectory()) return targetPath;
        const dir = dirname(prgPath);
        const candidates = [dir, dirname(dir), dirname(dirname(dir))];
        return candidates.find((c) => existsSync(join(c, "monkey.jungle")) || existsSync(join(c, "manifest.xml"))) ?? null;
      })();
      const made = await exportWeb(s.sim, pos[1]!, {
        ...(process.env.MJ_SERVE_TOKEN && { squeeze: 1 as const, keepIn: process.env.MJ_KEEP_BUILDS }),
        title: typeof flags.name === "string" ? flags.name : saved.title ?? basename(built ? targetPath : prgPath).replace(/\.prg$/i, ""),
        page: chosen,
        garminFonts: !!flags["garmin-fonts"],
        debug: !!flags.debug || !!flags.tests,
        noSource: !!flags["no-source"],
        split: !!flags.split,
        tests,
        link: phone,
        ciq,
        storage,
        mic,
        watch,
        sourceDir,
      }, more);
      if (json) console.log(JSON.stringify(made, null, 2));
      else {
        console.log(`wrote ${made.path} (${(made.bytes / 1e6).toFixed(1)} MB)`);
        if (others.length) console.log(`it plays on ${made.devices.map((d) => `${d.name} (${(d.bytes / 1e6).toFixed(1)} MB)`).join(", ")}: its menu picks one, and #watch=${others[0]!.profile.id} in the address opens on that one`);
        for (const file of made.beside) console.log(`wrote ${file}, the app: host it beside the page. The page can't read it when opened from disk`);
        if (made.card) console.log(`wrote ${made.card}, the link preview: host it beside the page`);
        if (phone?.routes?.length) console.log(`the page answers ${phone.routes.length} web ${phone.routes.length === 1 ? "address" : "addresses"} from your routes file, and anyone with the page can read those replies`);
        if (phone?.oauth && Object.keys(phone.oauth).length) console.log("the page holds OAuth reply values from your routes file, and anyone with the page can read them");
        if (made.microphone === "recording") console.log("the page's microphone hears your --mic recording, and anyone with the page can take that file out of it");
        if (made.microphone === "silent") console.log("the app can record, and the page's microphone hears silence: --mic voice.wav gives it a recording");
        if (made.sourceFiles) console.log(`the page holds your source code (${made.sourceFiles} ${made.sourceFiles === 1 ? "file" : "files"}) for its DevTools: for a page to publish, add --no-source, or leave out --debug and --tests`);
        if ((flags.debug || flags.tests) && !flags["no-source"] && saved.devtools !== undefined) console.log("the page runs the app's own devtools.js as page code: add --no-source to leave it out");
        if (flags["no-source"] && saved.devtools !== undefined) console.log("the app's own DevTools tabs stay out with --no-source");
        if (made.hiddenTilt && !flags.debug) console.log("the app reads the accelerometer: --tilt puts a tilt control on the page, and --debug has one in DevTools");
        if (made.watches) console.log("warning: the page can link two watches over a simulated ANT radio, which nobody has compared with two real watches");
        for (const f of made.standIns) console.log(`${f.font} is Garmin's, so the page draws it with ${f.drawnWith} (text keeps its height, and digits their width)`);
        if (made.garminFonts.length) console.log(`the page contains Garmin's ${made.garminFonts.join(", ")}: Garmin's SDK licence forbids hosting its files, so keep this page to yourself`);
      }
      return;
    }
    case "play": {
      const [asked, out] = pos;
      if (out !== undefined && (!/\.html?$/i.test(out) || flags.port !== undefined)) throw usage();
      const { newestRecording, playPage } = await import("./tools/play.ts");
      const { RECORDINGS } = await import("./web/save-recording.ts");
      const path = resolve(asked ?? newestRecording(RECORDINGS));
      const html = await playPage(path);
      if (out !== undefined) {
        mkdirSync(dirname(resolve(out)), { recursive: true });
        writeFileSync(out, html);
        console.log(`wrote ${resolve(out)} (${(html.length / 1e6).toFixed(1)} MB): open it in a browser. It holds the app and everything in the recording`);
        return;
      }
      const port = flags.port === undefined ? 0 : wholeFlag("port", flags.port, 0);
      if (port > 65535) throw new Error("--port must be between 0 and 65535");
      const { bridge } = await import("./web/bridge.ts");
      const { server, browserToken, cleanup } = bridge(port, () => playPage(path, { token: browserToken, name: "" }), {}, undefined, undefined, path);
      process.on("exit", cleanup);
      for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => process.exit());
      console.log(`Playing ${path}\nWatch it at ${server.url} (add #t=0:42 to start there). The link works while this runs. Ctrl+C stops it`);
      return;
    }
    case "replay": {
      if (!pos[0]) throw usage();
      const { readReport, replayReport, voiceMoment } = await import("./tools/replay.ts");
      const newer = typeof flags.app === "string" ? flags.app : undefined;
      if (flags.app !== undefined && !newer) throw new Error("--app takes the app's folder or .prg");
      const quiet = json || !!flags.quiet;
      const log = simulationLog(!!flags.full);
      if (flags.voice !== undefined && flags.at !== undefined) throw new Error("--voice and --at both choose the moment. Pass one");
      const folder = !!statSync(pos[0], { throwIfNoEntry: false })?.isDirectory();
      if (folder !== (flags.voice !== undefined)) throw new Error(folder ? `${pos[0]} is a folder. For a voice recording add --voice 3:42, or name one of its launch-N.zip files` : "--voice takes the folder of a recording from mj serve");
      const spoken = folder ? voiceMoment(pos[0], parseClock(String(flags.voice))) : undefined;
      const recording = spoken?.path ?? pos[0], atMs = spoken?.atMs ?? (flags.at === undefined ? undefined : parseDuration(String(flags.at)));
      const targetDevice = flags.build && flags.device === undefined ? readReport(recording).saved.device : device;
      const buildOf = async (dir: string) => {
        const built = await buildFlag(dir, targetDevice, flags), prg = built || Session.resolvePrg(dir), stale = built ? null : staleSource(dir, prg);
        if (stale) console.error(`warning [stale] ${stale} is newer than ${prg}: this replays on the old build (mj build ${dir}, or pass --build)`);
        return prg;
      };
      const from = typeof flags.from === "string" ? flags.from : undefined;
      if (flags.from !== undefined && !from) throw new Error("--from takes the folder or .prg of the build to compare with");
      if (flags.compare === undefined && from) throw new Error("--from needs --compare out.png, the picture of both builds");
      if (flags.compare !== undefined) {
        if (typeof flags.compare !== "string" || !flags.compare.endsWith(".png")) throw new Error("--compare takes the picture to write, such as --compare out.png");
        if (!newer) throw new Error("--compare needs --app, the build to put on the right");
        if (pos.length > 1 || flags.draws) throw new Error("--compare can't run script steps or list draws. Leave out --compare for those");
        const { compareReplay, comparisonText } = await import("./tools/replay-compare.ts");
        const c = compareReplay(recording, { app: await buildOf(newer), ...(from && { from: await buildOf(from) }), atMs, image: flags.compare });
        const crash = c.right.crash ?? c.freely.crash;
        if (json) console.log(JSON.stringify({ ...c, ...(crash && failure("APP_CRASH", formatCrash(crash))) }, null, 1));
        else {
          console.log(comparisonText(c));
          if (c.left.crash) console.log(`\nleft: ${formatCrash(c.left.crash)}`);
          if (crash) console.log(`\nright: ${formatCrash(crash)}`);
        }
        process.exit(crash ? crash.kind === "Not Implemented in mj" ? 4 : 2 : 0);
      }
      const prgPath = newer && await buildOf(newer);
      const r = replayReport(recording, {
        app: prgPath, atMs, draws: !!flags.draws,
        ...(!quiet && { onPrint: (watch, ms, text) => log.print(`[${ms.toFixed(1).padStart(8)} ms] ${watch ? `${watch + 1}: ` : ""}${text}`) }),
      });
      process.on("exit", () => r.dispose());
      const { session: s, checks } = r, seconds = (ms: number) => `${(ms / 1000).toFixed(2)} s`;
      const ended = s.status();
      let results: StepResult[], failed: StepError | null = null;
      try {
        results = s.run(pos.slice(1).join(" "));
      } catch (e) {
        if (!(e instanceof StepError)) throw e;
        results = e.results;
        failed = e;
      } finally {
        log.flush();
      }
      const steps = results.filter((x) => x.output !== null && x.output !== undefined);
      if (json) console.log(JSON.stringify({ app: r.saved.app, device: r.saved.device, build: r.build, builtAgainAtMs: r.builtAgainAtMs, replayed: ended, checks, ...(!failed && s.sim.crash && failure("APP_CRASH", formatCrash(s.sim.crash))), ...(failed && stepFailure(failed)), steps, shots: s.shots, status: s.status(), log: s.sim.log, warnings: s.sim.warnings, ...(r.draws && { draws: r.draws }) }, null, 1));
      else {
        console.log(`replayed ${r.saved.app} on ${newer ? r.build : "the report's own build"}: ${seconds(r.reachedMs)}, frame ${ended.frames}, on ${ended.views.join(" > ") || "no view"}`);
        for (const ms of r.builtAgainAtMs) console.log(`the app changed to a new build at ${seconds(ms)}, and so did this replay`);
        if (checks?.of) console.log(checks.firstOtherMs === undefined ? `the screen matched the page at all ${checks.of} checks` : `warning: the screen first differs from the page's at ${seconds(checks.firstOtherMs)} (${checks.same} of ${checks.of} checks match), so this may not be the player's frame`);
        if (newer) console.log("the same inputs can lead another build somewhere else. Add --compare out.png to see what differs");
        if (r.reachedMs < r.stoppedAtMs) console.log(`the app stopped before the recording's end at ${seconds(r.stoppedAtMs)}`);
        for (const { step, output } of steps) if (!step.startsWith("log")) console.log(`> ${step}: ${typeof output === "string" ? output : JSON.stringify(output)}`);
        for (const w of s.sim.warnings) console.log(`warning [${w.kind}] ${w.text}`);
        if (s.sim.crash) console.log("\n" + formatCrash(s.sim.crash));
        if (r.draws) console.log("\n" + r.draws);
      }
      if (failed && !json) console.error(`mj: ${failed.message}\nTry mj help script`);
      process.exit(failed ? 1 : s.sim.crash ? s.sim.crash.kind === "Not Implemented in mj" ? 4 : 2 : 0);
    }
    case "run":
    case "shot":
    case "record":
    case "perf": {
      const outArg = cmd === "shot" || cmd === "record";
      if (!pos[0] || (outArg && !pos[1])) throw usage();
      const built = await buildFlag(pos[0], device, flags);
      const prgPath = built ?? Session.resolvePrg(pos[0]);
      const stale = flags.build ? null : staleSource(pos[0], prgPath);
      if (stale) console.error(`warning [stale] ${stale} is newer than ${prgPath}: this runs the old build (mj build ${pos[0]}, or pass --build)`);
      const shotPath = cmd === "shot" ? pos[1] : undefined;
      const recordPath = cmd === "record" ? resolve(pos[1]!) : undefined;
      const budgetMs = flags.budget === undefined ? undefined : Number(flags.budget);
      if (budgetMs !== undefined && !(budgetMs > 0)) throw new Error(`--budget takes frame milliseconds, e.g. --budget 33.3 (got ${flags.budget})`);
      const script = (outArg ? pos.slice(2) : pos.slice(1)).join(" ");
      if (flags.trace === true) throw new Error("--trace takes a file path");
      if (flags["trace-frames"] !== undefined && !flags.trace) throw new Error("--trace-frames needs --trace");
      if (flags["trace-from"] !== undefined && !flags.trace) throw new Error("--trace-from needs --trace");
      const tracePath = typeof flags.trace === "string" ? resolve(flags.trace) : undefined;
      const traceFrom = flags["trace-from"] === undefined ? 0 : parseDuration(String(flags["trace-from"]));
      if (!Number.isFinite(traceFrom) || traceFrom < 0) throw new Error("--trace-from takes a watch duration, such as 3s");
      const frameTrace = tracePath ? new FrameTrace(wholeFlag("trace-frames", flags["trace-frames"] ?? "24", 1), traceFrom * 1000) : undefined;
      const fullPool = flags["full-pool-at"] === undefined ? undefined : new FullPool(wholeFlag("full-pool-at", flags["full-pool-at"], 1));
      const wantsPerf = cmd === "perf" || splitSteps(script).some((step) => /^perf(?:\s|$)/.test(step));
      if (flags.demo !== undefined) {
        const extra = Object.keys(flags).filter((f) => !DEMO_FLAGS.has(f));
        if (cmd !== "run" || typeof flags.demo !== "string" || !/\.zip$/i.test(flags.demo)) throw new Error("--demo takes a .zip file to write, and goes with mj run");
        if (extra.length) throw new Error(`a --demo recording can't hold --${extra.join(", --")}${flags.phone || flags.lte ? ". Give the app its web replies with --web routes.json" : ""}`);
        if (wantsPerf) throw new Error("--demo doesn't time code: run perf without it");
      }
      const startOnTape = async () => {
        const { checkDemoScript, startDemo } = await import("./tools/demo.ts");
        const { readSettings, SETTINGS_FILE } = await import("./web/settings.ts");
        checkDemoScript(script);
        const { ciq, storage, watch, phone, mic } = appFlags(flags), own = join(resolve(pos[0]!), SETTINGS_FILE), saved = existsSync(own) ? readSettings(own) : {};
        const title = typeof flags.name === "string" ? flags.name : saved.title ?? basename(prgPath).replace(/\.prg$/i, "");
        return startDemo(prgPath, { title, controls: saved.controls, deviceId: device, ciq, storage, watch, phone, mic, garminFonts: !!flags["garmin-fonts"] });
      };
      const demo = flags.demo === undefined ? undefined : await startOnTape();
      const s = demo?.session ?? new Session(prgPath, {
        frameTrace,
        perfTrace: frameTrace?.perf ?? (wantsPerf ? new PerfTrace() : undefined),
        deviceId: device,
        ...appFlags(flags),
        profileCode: wantsPerf,
        assume,
        fullPool,
      });
      const peerArgs = typeof flags.peer === "string" ? flags.peer.split(",").filter(Boolean) : [];
      const peers = peerArgs.map((p) => s.addPeer(resolve(p) === resolve(pos[0]!) ? prgPath : Session.resolvePrg(p)));
      const log = simulationLog(!!flags.full || !!flags["wall-clock"]);
      const activities: string[] = [];
      [s, ...peers].forEach(({ sim }, i) => {
        sim.onActivitySaved = ({ name, bytes }) => {
          const path = resolve("out/activities", i ? name.replace(/\.fit$/, `-watch${i + 1}.fit`) : name);
          mkdirSync(dirname(path), { recursive: true });
          writeFileSync(path, bytes);
          activities.push(path);
          if (!json) log.print(`saved the activity to ${path}`);
        };
      });
      if (!json && !flags.quiet) {
        const ts = (ms: number) => ((s.totalWatchMs() - s.sim.nowMs()) + ms).toFixed(1).padStart(8);
        peers.forEach((p, i) => (p.sim.onPrint = (l) => log.print(`[${l.ms.toFixed(1).padStart(8)} ms] ${i + 2}: ${l.text}`)));
        s.sim.sys.onEvent = (e) => log.print(`[${ts(e.ms)} ms] ${e.text}`);
        s.sim.onPrint = (l) => log.print(`[${ts(l.ms)} ms] ${l.text}`);
        s.sim.onWeb = (r) => log.print(`[${ts(r.ms)} ms] web ${r.op} ${r.url} -> ${r.code}${r.bytes ? ` (${r.bytes} B)` : ""} [${r.from}]`);
        s.sim.onTransmit = (message) => log.print(`[${ts(s.sim.nowMs())} ms] to the phone app: ${message}`);
        s.onEntry = (e) => {
          if (e.kind !== "watch" && e.kind !== "break") return;
          log.flush();
          if (e.kind === "watch") console.log(`[${ts(e.t)} ms] watch ${e.path} = ${e.value}`);
          else console.log(`[${ts(e.t)} ms] break ${e.at} #${e.hit} in ${e.stack[0]?.split(" ")[1] ?? "?"}: ${Object.entries(e.locals).map(([k, v]) => `${k}=${v}`).join(" ")}`);
        };
      }
      const timelinePath = flags.timeline ? resolve(String(flags.timeline)) : undefined;
      if (timelinePath) s.debugger().recording = true;
      const maxFrames = flags.frames ? Number(flags.frames) : 600;
      const recorder = recordPath ? new Recorder(s.sim, maxFrames, dirname(recordPath)).attach() : null;
      if (recorder) s.whyNoRelaunch = "mj record films one launch, so its script can't open the app again. Record each launch on its own: --storage FILE keeps what the app saved for the next one";
      const fromUs = recorder && flags.from !== undefined ? parseDuration(String(flags.from)) * 1000 : undefined;
      if (flags.layers === true) throw new Error("--layers takes a folder");
      if (flags.layers !== undefined && !recordPath?.toLowerCase().endsWith(".mp4")) throw new Error("--layers requires mj record with .mp4 output");
      if (flags.layers !== undefined && (peers.length || frameTrace)) throw new Error("--layers can't be combined with --peer or --trace");
      for (const flag of ["by", "margin", "values"]) if (flags[flag] !== undefined && flags.layers === undefined) throw new Error(`--${flag} needs --layers`);
      const layers = recorder && flags.layers !== undefined ? new LayerExport(s.sim, resolve(String(flags.layers)), {
        fps: fps ?? 30, split: parseSplit(flags.by === undefined ? undefined : String(flags.by)), margin: parseMargin(flags.margin === undefined ? undefined : String(flags.margin)), values: String(flags.values ?? "").split(",").filter(Boolean), fromUs, stopped: () => recorder.capped,
      }) : null;
      const t0 = performance.now();
      let results: StepResult[];
      let failed: StepError | null = null;
      try {
        s.start();
        results = s.run(script);
        if (fullPool && !fullPool.refused) throw new Error(`--full-pool-at ${flags["full-pool-at"]}: the app made only ${fullPool.made} BufferedBitmap${fullPool.made === 1 ? "" : "s"}`);
        if (fullPool?.refused && !json) console.log(`graphics memory was full for BufferedBitmap ${fullPool.refused.n}: ${fullPool.refused.at}`);
        const forArg = flags.for === undefined ? undefined : String(flags.for);
        const forMs = forArg === undefined ? (script ? 0 : 1000) : /^[\d.]+$/.test(forArg) ? Number(forArg) * 1000 : parseDuration(forArg);
        if (!Number.isFinite(forMs) || forMs < 0) throw new Error(`bad --for "${forArg}" (use 3s, 500ms, 2m or plain seconds)`);
        if (forMs && !s.sim.crash) s.sim.runFor(forMs);
      } catch (e) {
        if (!(e instanceof StepError)) throw e;
        results = e.results;
        failed = e;
      } finally {
        log.flush();
      }
      if (demo) {
        const file = demo.save(String(flags.demo)), say = json ? console.error : console.log;
        say(`saved ${file}: mj play ${file} opens it in a browser`);
        if (demo.standIns.length) say(`${demo.standIns.join(", ")} ${demo.standIns.length === 1 ? "is" : "are"} drawn with Roboto in this run and its recording. --garmin-fonts keeps Garmin's, for a file you don't publish`);
        if (demo.garminFonts.length) say(`it contains Garmin's ${demo.garminFonts.join(", ")}: keep it to yourself`);
      }
      if (failed) {
        if (tracePath) frameTrace?.write(tracePath, s.sim.profile, s.sim.assumptions());
        if (timelinePath) writeTimeline(timelinePath, s.debug!.entries);
        if (json) console.log(JSON.stringify({ ...stepFailure(failed), status: s.status(), crash: s.sim.crash, log: s.sim.log, warnings: s.sim.warnings, steps: results.filter((r) => r.output !== null) }, null, 1));
        else for (const r of results) if (r.output !== null && r.output !== undefined && !r.step.startsWith("log")) console.log(`> ${r.step}: ${JSON.stringify(r.output)}`);
        if (!json) console.error(`mj: ${failed.message}\nTry mj help script`);
        process.exit(1);
      }
      if (shotPath) s.shot(shotPath);
      if (recorder && recordPath) {
        recorder.detach();
        if (fromUs !== undefined) recorder.startAt(fromUs);
        const split = layers?.finish(s.sim, recorder.endUs);
        const r = await recorder.write(recordPath, { audio: !!flags.audio, fps });
        const sheetInfo = typeof flags.sheet === "string" ? recorder.writeSheet(resolve(flags.sheet)) : null;
        if (!json) {
          const sound = r.sound ? `; sound: ${r.sound.clips} clip${r.sound.clips === 1 ? "" : "s"}, ${r.sound.tones} tone${r.sound.tones === 1 ? "" : "s"}${r.sound.mutedTones ? ` (${r.sound.mutedTones} silent: the watch's tones setting is off)` : ""}${r.sound.undecoded ? `, ${r.sound.undecoded} clips not WAV PCM and left silent` : ""}` : "";
          console.log(`recorded ${r.frames} frames (${(r.watchMs / 1000).toFixed(1)} s watch time${r.capped ? `, stopped at --frames ${maxFrames}: raise --frames to record the rest` : ""}${sound}) to ${r.files.join(", ")}`);
          if (sheetInfo) console.log(`contact sheet (${sheetInfo.frames} frames, ${sheetInfo.cols}x${sheetInfo.rows}) to ${sheetInfo.path}`);
          if (split) console.log(`${split.layers.length} layers of ${split.images.length} pictures at ${split.fps} fps to ${resolve(String(flags.layers))}${split.stacked.pixelsOff ? `; stacked, up to ${split.stacked.pixelsOff} pixels of a frame differ, by ${split.stacked.worstChannel} of 255 at most` : "; stacked, they match the recording"}`);
          if (r.note) console.log(r.note);
        }
      }
      const trace = tracePath ? frameTrace?.write(tracePath, s.sim.profile, s.sim.assumptions()) : undefined;
      const perf = { ...s.sim.perf(), ...(cmd === "perf" ? { findings: s.findings() } : {}) };
      const traceFindings = frameTrace && { frames: frameTrace.view().frames.length, found: detectFindings(frameTrace.view(), s.sim.profile) };
      const hostMs = performance.now() - t0;
      const budget = budgetMs === undefined ? undefined : { ms: budgetMs, p95: perf.frameMs.p95, ok: perf.frames > 0 && perf.frameMs.p95 <= budgetMs };
      if (timelinePath) writeTimeline(timelinePath, s.debug!.entries);
      const crashes = [s, ...peers].flatMap(({ sim }) => [sim.crash, ...sim.sys.crashes.map((c) => c.crash)]).filter((c): c is NonNullable<typeof c> => !!c);
      const primaryCrash = crashes.find((c) => c.kind === "Not Implemented in mj") ?? crashes[0];
      const exitCode = primaryCrash?.kind === "Not Implemented in mj" ? 4 : primaryCrash ? 2 : budget && !budget.ok ? 1 : 0;
      if (json) {
        console.log(
          JSON.stringify(
            {
              ...(primaryCrash ? failure("APP_CRASH", formatCrash(primaryCrash)) : budget && !budget.ok ? failure("BUDGET_EXCEEDED", perf.frames ? `Frame p95 exceeded ${budget.ms} ms` : "No frames drawn") : {}),
              status: s.status(),
              crash: s.sim.crash,
              log: s.sim.log,
              warnings: s.sim.warnings,
              steps: results.filter((r) => r.output !== null),
              shots: s.shots,
              ...(peers.length ? { peers: peers.map((p, i) => ({ watch: i + 2, status: p.status(), crash: p.sim.crash, log: p.sim.log, warnings: p.sim.warnings, shots: p.shots, ...(p.sim.sys.crashes.length ? { processCrashes: p.sim.sys.crashes } : {}) })) } : {}),
              ...(activities.length ? { activities } : {}),
              ...(s.sim.webLog.length ? { web: s.sim.webLog } : {}),
              ...(s.sim.notes.length ? { notes: s.sim.notes } : {}),
              ...(processReport(s.sim) ? { process: processReport(s.sim) } : {}),
              ...(s.sim.sys.runs.length ? { background: readable(s.sim.sys.runs) } : {}),
              ...(s.sim.sys.syncs.length ? { syncs: s.sim.sys.syncs } : {}),
              ...(s.sim.sys.crashes.length ? { processCrashes: s.sim.sys.crashes } : {}),
              ...(s.sim.sys.notifications.length ? { notifications: readable(s.sim.sys.notifications) } : {}),
              ...(s.sim.sys.wakeRequests.length ? { wakeRequests: s.sim.sys.wakeRequests } : {}),
              ...(timelinePath ? { timeline: timelinePath } : {}),
              ...(trace ? { trace: { ...trace, findings: traceFindings?.found } } : {}),
              timingsFrom: timingsFrom(s.sim.profile),
              ...(firmwareNotice(s.sim.profile) ? { oldTimings: firmwareNotice(s.sim.profile) } : {}),
              perf: cmd === "perf" ? { ...perf, hotspots: s.sim.hotspots() } : perf,
              hostMs: Math.round(hostMs),
              ...(budget ? { budget } : {}),
            },
            null,
            1,
          ),
        );
      } else {
        for (const r of results) if (r.output !== null && r.output !== undefined && !(Array.isArray(r.output) && !r.output.length)) {
          if (r.step.startsWith("perf")) printPerf(r.output, !!flags.full, s.sim.profile.costs);
          else if (!r.step.startsWith("log")) console.log(`> ${r.step}: ${JSON.stringify(r.output)}`);
        }
        const own = processReport(s.sim);
        if (own) console.log(own.process === "glance" ? `glance: ${own.memory}` : `background service: ${own.ended}${own.ranMs === undefined ? "" : ` after ${own.ranMs} ms`}, ${own.memory}`);
        if (s.sim.crash) console.log("\n" + formatCrash(s.sim.crash));
        for (const c of s.sim.sys.crashes) console.log(`\nIn the app's ${c.process} process:\n` + formatCrash(c.crash));
        for (const w of s.sim.warnings) console.log(`warning [${w.kind}] ${w.text}`);
        peers.forEach((p, i) => {
          if (p.sim.crash) console.log(`\nWatch ${i + 2}:\n` + formatCrash(p.sim.crash));
          for (const c of p.sim.sys.crashes) console.log(`\nIn the ${c.process} process on watch ${i + 2}:\n` + formatCrash(c.crash));
          for (const w of p.sim.warnings) console.log(`warning [${w.kind}] watch ${i + 2}: ${w.text}`);
          for (const shot of p.shots) console.log(`screenshot ${shot}`);
        });
        if (cmd === "perf") {
          printPerf(perf, !!flags.full, s.sim.profile.costs);
          const h = s.sim.hotspots(10);
          const relAt = (at: string) => {
            const m = /^(.*):(\d+)$/.exec(at);
            if (!m) return at;
            const r = relative(process.cwd(), m[1]!);
            return r && !r.startsWith("..") ? `${r}:${m[2]}` : at;
          };
          console.log("  slowest source lines (watch ms, whole run):");
          for (const l of h.lines) console.log(`    ${l.totalMs.toFixed(2)} (${l.bytecodeMs.toFixed(2)} bytecode, ${l.nativeMs.toFixed(2)} native)  ${relAt(l.at)}`);
        }
        for (const p of s.shots) console.log(`screenshot ${p}`);
        if (trace) {
          printTrace(trace, !!flags.full);
          printFindings(traceFindings, "in the trace", !!flags.full);
        }
        if (timelinePath) console.log(`timeline ${s.debug!.entries.length} entries to ${timelinePath}`);
        const totalMs = s.totalWatchMs();
        const launchNote = s.launches > 1 ? ` across ${s.launches} launches` : "";
        console.log(`\n${totalMs.toFixed(0)} ms watch time${launchNote}, ${s.sim.frameCount} frames, simulated in ${hostMs.toFixed(0)} ms`);
        if (cmd !== "perf") console.log(`timings from ${timingsFrom(s.sim.profile)}`);
        printFirmwareNotice(s.sim.profile);
        if (budget) console.log(perf.frames ? `budget ${budget.ms} ms: frame p95 ${budget.p95} ms, ${budget.ok ? "within" : "over"}` : `budget ${budget.ms} ms: no frames drawn, so nothing to check`);
        printAssumed(s.sim.assumptions());
      }
      process.exit(exitCode);
    }
    case "lint": {
      if (!pos[0]) throw usage();
      const { prg } = loadPrgFor(pos[0], device);
      const prof = loadProfile(device);
      const { findings, perf } = lintReport(prg, { ciq: (flags.ciq as string) ?? prof.ciqVersion, profile: prof, stackReport: !!flags["stack-report"] });
      const baselineFlag = flags["perf-baseline"];
      if (baselineFlag === true) throw new Error("--perf-baseline takes a file path");
      const write = !!flags["write-perf-baseline"];
      const baselineFile = typeof baselineFlag === "string" ? baselineFlag : undefined;
      const outputFile = baselineFile ?? "perf-lint.json";
      let regressions: typeof findings = [];
      if (baselineFile || write) {
        const baseline = perfBaseline(prof.id, perf);
        if (write) await Bun.write(outputFile, JSON.stringify(baseline, null, 2) + "\n");
        else regressions = checkPerfBaseline(baseline, await Bun.file(outputFile).json());
      }
      const f = [...regressions, ...findings];
      if (json) console.log(JSON.stringify(f, null, 2));
      else {
        for (const x of f) console.log(findingLine(x));
        if (!f.length) console.log("no findings");
        if (write) console.log(`wrote ${outputFile}`);
      }
      if (regressions.length) process.exitCode = 1;
      return;
    }
    case "has": {
      const { formatAppHasReport, formatHasReport, HAS_EXIT, HAS_USAGE, hasAppReport, hasReport, parseHasQuery } = await import("./api/lookup.ts");
      for (const [k, v] of Object.entries(flags)) {
        if (!["app", "device", "ciq", "json"].includes(k)) throw new Error(`mj has takes no --${k}\n${HAS_USAGE}`);
        if (k !== "json" && typeof v !== "string") throw new Error(`--${k} takes a value\n${HAS_USAGE}`);
      }
      if (flags.ciq !== undefined && !/^\d+\.\d+\.\d+$/.test(String(flags.ciq))) throw new Error(`--ciq takes an API level such as 5.2.0 (got ${flags.ciq})`);
      if (typeof flags.app === "string") {
        const prgPath = Session.resolvePrg(flags.app);
        const appDevice = flags.device ? String(flags.device) : chooseDevice(flags.app, undefined, { prg: prgPath }).device;
        const r = hasAppReport(prgPath, { device: appDevice, ciq: flags.ciq as string | undefined });
        console.log(json ? JSON.stringify(r, null, 2) : formatAppHasReport(r));
        process.exitCode = r.missingInMj.length ? 4 : r.unavailable.length ? 3 : 0;
        return;
      }
      const r = hasReport(parseHasQuery(pos), { device, ciq: flags.ciq as string | undefined });
      console.log(json ? JSON.stringify(r, null, 2) : formatHasReport(r));
      process.exitCode = HAS_EXIT[r.verdict];
      return;
    }
    case "docs": {
      if (!pos.length) throw usage();
      const { docsFor, formatDocs } = await import("./api/docs.ts");
      const page = docsFor(pos.join(" "), { device, cwd: process.cwd() });
      console.log(json ? JSON.stringify(page, null, 2) : formatDocs(page, !!flags.full));
      if (page.kind === "search" && !page.apis.length && !page.ours.length && !page.garmin.length) process.exitCode = 2;
      return;
    }
    case "eval": {
      const source = pos.length === 1 && pos[0] === "-" ? await Bun.stdin.text() : pos.join(" ");
      if (!source.trim()) throw usage();
      const forMs = flags.for === undefined ? undefined : parseDuration(String(flags.for));
      if (forMs !== undefined && !(forMs > 0)) throw new Error(`--for takes a watch duration, such as 2s (got ${flags.for})`);
      const { evaluate, formatEval } = await import("./tools/eval.ts");
      const r = await evaluate(source, { device, forMs, out: flags.out as string | undefined, typecheck: typecheckFlag(flags.typecheck) });
      if (json) console.log(JSON.stringify({ ...r, ...(r.errors.length ? failure("BUILD_FAILED", r.errors[0]!.message) : r.crash ? failure("APP_CRASH", r.crash) : {}) }, null, 2));
      else if (r.errors.length) for (const e of r.errors) console.log(errorLine(e));
      else console.log(formatEval(r, device));
      process.exitCode = r.exitCode;
      return;
    }
    case "check": {
      const { check, formatCheck } = await import("./tools/check.ts");
      const count = (name: string) => (flags[name] === undefined ? undefined : wholeFlag(name, flags[name], 1));
      const r = await check(pos[0] ?? ".", { device, secs: count("secs"), jobs: count("jobs"), full: !!flags.full, spec: flags.spec === undefined ? undefined : String(flags.spec) });
      console.log(json ? JSON.stringify(r, null, 2) : formatCheck(r, false));
      process.exitCode = r.ok ? 0 : 1;
      return;
    }
    case "disasm": {
      if (!pos[0]) throw usage();
      const { prg } = loadPrgFor(pos[0], device);
      let text = disasm(prg);
      if (flags.fn) {
        const want = String(flags.fn);
        const blocks = text.split(/\n(?=; )/);
        text = blocks.filter((b) => new RegExp(`^; \\S+ ${want}$`, "m").test(b.split("\n")[0]!)).join("\n");
      }
      console.log(text);
      return;
    }
    case "test": {
      const { printWatches, runOnWatches, runUnitTests, testWatches, nearWatchdog } = await import("./tools/test.ts");
      const how = {
        filter: flags.filter as string | undefined,
        jobs: flags.jobs !== undefined ? wholeFlag("jobs", flags.jobs, 1) : undefined,
        logFile: !flags["no-log-file"],
        typecheck: typecheckFlag(flags.typecheck),
      };
      if (typeof flags.device === "string" && (flags.device === "all" || flags.device.includes(","))) {
        if (flags.prg) throw new Error("--prg is a build for one watch: leave it out to test on several, and mj builds for each");
        const watches = testWatches(pos[0] ?? ".", flags.device);
        if (!watches.length) throw new Error("--device names no watches");
        const all = await runOnWatches(pos[0] ?? ".", watches, how);
        if (json) console.log(JSON.stringify(all, null, 2));
        else printWatches(all);
        process.exitCode = all.ok ? 0 : 1;
        return;
      }
      const r = await runUnitTests(pos[0] ?? ".", { ...how, device, prg: flags.prg ? resolve(flags.prg as string) : undefined });
      if (json) console.log(JSON.stringify(r, null, 2));
      else {
        if (r.setupError) console.log(r.setupError);
        const w = Math.max(4, ...r.results.map((t) => t.name.length));
        for (const t of r.results) {
          const near = nearWatchdog(device, t.ops);
          console.log(`${t.status.padEnd(5)} ${t.name.padEnd(w)} ${t.watchMs.toFixed(1).padStart(8)} ms watch${near ? `  (${near})` : ""}`);
          if (t.status !== "PASS") {
            console.log(`      ${t.assertion ? "assert: " : ""}${t.detail ?? ""}${t.where ? ` at ${t.where}` : ""}`);
            for (const l of t.log.slice(-5)) console.log(`      | ${l}`);
          }
        }
        if (!r.setupError) console.log(`\n${r.ok ? "PASSED" : "FAILED"} (passed=${r.passed}, failed=${r.failed}, errors=${r.errors}): ${r.results.length} tests on ${r.jobs} workers in ${(r.ms / 1000).toFixed(1)} s${r.build ? ` (build ${(r.build.ms / 1000).toFixed(1)} s)` : ""}`);
      }
      process.exitCode = r.ok ? 0 : 1;
      return;
    }
    case "verify": {
      const { printVerify, saveFiles, saveVerify, specFor, verify } = await import("./tools/verify.ts");
      const at = pos[0] ?? ".";
      const prg = (await buildFlag(at, device, flags)) ?? Session.resolvePrg(at);
      const count = (name: string, min: number) => (flags[name] === undefined ? undefined : wholeFlag(name, flags[name], min));
      if (flags.storage !== undefined && !(typeof flags.storage === "string" && existsSync(flags.storage))) throw new Error(`--storage: no file ${flags.storage} (mj verify only reads it, to start every run from that save)`);
      const saves = [flags.storage, flags.saves].filter((at) => typeof at === "string").flatMap(saveFiles);
      const r = await verify({
        prg,
        device,
        sim: { ...appFlags({ ...flags, seed: false, storage: false }), deviceId: device },
        specFile: specFor(at, flags.spec === undefined ? undefined : String(flags.spec)),
        actions: typeof flags.actions === "string" ? splitSteps(flags.actions) : undefined,
        depth: count("depth", 0),
        walkLength: count("walk", 0),
        secs: count("secs", 1),
        jobs: count("jobs", 1),
        seed: count("seed", 0),
        saves,
        fullPool: !!flags["full-pool"],
      });
      const out = saveVerify(r, prg, flags.out as string | undefined);
      if (json) console.log(JSON.stringify(r, null, 2));
      else printVerify(r, prg, out);
      process.exitCode = r.ok ? 0 : 1;
      return;
    }
    case "fuzz": {
      if (pos[0] === "watch") {
        const { fuzzWatchCli } = await import("./tools/fuzzwatch.ts");
        await fuzzWatchCli(flags);
        return;
      }
      if (pos[0] === "app") {
        const { fuzzAppCli } = await import("./tools/fuzzapp.ts");
        await fuzzAppCli(flags);
        return;
      }
      const { fuzzCli } = await import("./tools/fuzz.ts");
      await fuzzCli(flags);
      return;
    }
    case "diff": {
      const { diffWithGarmin } = await import("./tools/diff.ts");
      const script = pos.slice(1).join(" ") || undefined;
      if (script && !flags["garmin-from"] && !json && !flags.quiet) {
        console.error("warning [diff] Garmin's simulator runs no script: the script ran in mj only; pass --garmin-from FILE to compare against a saved transcript");
      }
      const r = await diffWithGarmin(Session.resolvePrg(pos[0] ?? "."), {
        device,
        secs: Number(flags.secs ?? 8),
        garminFrom: typeof flags["garmin-from"] === "string" ? resolve(flags["garmin-from"]) : undefined,
        script,
      });
      if (json) console.log(JSON.stringify(r, null, 2));
      else {
        console.log(r.summary);
        for (const d of r.diffs.slice(0, 40)) console.log(d);
        if (flags.show) {
          console.log("\ncompared lines:");
          for (const l of r.mj) console.log(`  ${l}`);
        }
      }
      process.exit({ identical: 0, differ: 1, "prefix-match": 3, "no-garmin-output": 4 }[r.outcome]);
    }
    case "similar": {
      if (!pos[0]) throw usage();
      const res = similarDevices(pos[0]);
      if (json) console.log(JSON.stringify(res, null, 2));
      else {
        const t = res.target;
        console.log(`${t.name ?? t.id} (${t.id}): ${t.width}x${t.height} ${t.round ? "round" : "rect"}, ${t.touch ? "touch" : "no touch"}, buttons: ${t.buttons.join(", ") || "none"}`);
        if (!res.matches.length) console.log("no installed watches to compare");
        else {
          console.log("nearest installed watches:");
          for (const m of res.matches) {
            const diff = m.differences.length ? `  [${m.differences.join("; ")}]` : "  [exact hardware match]";
            console.log(`  ${m.id.padEnd(20)} ${`${m.width}x${m.height}`.padEnd(9)} ${(m.round ? "round" : "rect").padEnd(6)} ${m.display.toUpperCase().padEnd(6)} ${m.touch ? "touch   " : "no touch"}  ${m.buttons.join(", ")}${diff}`);
          }
        }
      }
      return;
    }
    case "profile": {
      const p = loadProfile(device);
      const { costs, fonts, ...rest } = p;
      if (json) console.log(JSON.stringify(p, null, 2));
      else {
        console.log(`${p.name} (${p.id})  ${p.width}x${p.height} ${p.round ? "round" : "rect"} ${p.bpp}bpp ${p.display.toUpperCase()}, ${p.touch ? "touch" : "no touch"}`);
        console.log(`buttons: ${formatButtons(p.buttons)}`);
        console.log(`timings from ${timingsFrom(p)} (${formatTier(p.timingTier)})`);
        printFirmwareNotice(p);
        const older = olderTimings(costs);
        if (older.length) console.log(`  except ${older.join(", ")}, not measured again since`);
        const guessed = Object.values(costs).filter((c) => c.source !== "watch").length;
        if (guessed) console.log(`  ${guessed} of ${Object.keys(costs).length} are estimates, marked below`);
        console.log(`Garmin's SDK files describe firmware ${p.firmware} (Connect IQ ${p.ciqVersion})`);
        console.log(`watchdog ${p.watchdogCount} bytecodes/callback, memory ${JSON.stringify(p.memory)}`);
        void rest;
        void fonts;
        console.log("\ncosts (µs):");
        for (const [k, c] of Object.entries(costs)) console.log(`  ${formatCost(k, c)}`);
      }
      return;
    }
    case "device": {
      const { deviceCli } = await import("./device/mtp.ts");
      await deviceCli(pos, flags);
      return;
    }
    case "probe": {
      const { probeCli } = await import("./tools/probe.ts");
      await probeCli(pos, flags);
      return;
    }
    case "lab": {
      const { labCli } = await import("./lab/lab.ts");
      await labCli(pos, flags);
      return;
    }
    default:
      unknownCommand(cmd);
  }
}

main().catch((e) => {
  const message = e instanceof Error ? e.message : String(e);
  const info = e instanceof CliError ? failure(e.code, message, e.hint) : e instanceof StepError ? stepFailure(e) : failure("COMMAND_FAILED", message);
  if (rest.includes("--json")) console.log(JSON.stringify(info));
  else console.error(`mj: ${message}\n${info.hint}`);
  if (process.env.MJ_DEBUG) console.error(e);
  process.exit(1);
});
