#!/usr/bin/env bun

import { linkOptions } from "./sim/phone.ts";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { buildAsync } from "./build/build.ts";
import { findingLine, lintRelease, lintReport } from "./lint/lint.ts";
import { checkPerfBaseline, perfBaseline } from "./lint/perf-baseline.ts";
import { enrichPrg } from "./prg/debugxml.ts";
import { disasm } from "./prg/disasm.ts";
import { parsePrg, type Prg } from "./prg/reader.ts";
import { FrameTrace, type TraceFiles } from "./sim/frame-trace.ts";
import { PerfTrace } from "./sim/perf-trace.ts";
import { processReport, readable } from "./sim/processes.ts";
import { detectFindings, findingCounts, type Finding } from "./sim/findings.ts";
import { Recorder, videoFps } from "./sim/record.ts";
import { formatCrash, parseAssumptions, parseDuration, Session, splitSteps, StepError, type StepResult, writeTimeline } from "./session.ts";
import { costBehind, COSTS, DEFAULT_DEVICE, formatButtons, formatTier, loadProfile, olderTimings, similarDevices, timingsFrom, type Cost } from "./sim/profile.ts";
import { firmwareNotice, type Timings } from "./device/firmware.ts";
import type { RepeatedRead } from "./lint/repeats.ts";
import type { Saving } from "./lint/savings.ts";
import { PROFILE_GROUPS, type ProfileCost, type ProfileRow } from "./sim/prof.ts";
import { boostText, parseBoost } from "./sim/boost.ts";
import { FullPool } from "./sim/pool.ts";
import { ASSUMED_PREFIX, assumedText, type AssumedFn } from "./sim/assume.ts";
import { chooseDevice, deviceNote, releaseJungle } from "./app/project.ts";
import { LayerExport, parseMargin, parseSplit } from "./tools/layers.ts";

const HELP = `mj - headless fenix 9 Pro simulator for Connect IQ apps

  mj version                                     version, commit and source folder (README.md, docs/, WATCH-PERF.md)
  mj doctor [app dir]                            check the SDK, Java, devices, key, PATH, skill and an app; each problem with its fix
  mj new <dir> [--name Name] [--type watchapp|watchface|datafield|glance] [--device ID[,ID…]]
                                                 a new Connect IQ app: debug and release builds, a perf suite,
                                                 AGENTS.md for coding agents
  mj new <dir> --from DEMO [--name Name]         your own copy of a demo: its name, class, app IDs and PRG are new
  mj build [dir] [--release] [--device ID] [--try] [--cold] [--typecheck 0-3]  compile with monkeyc; warm JVM after the first build
        [--jungle F.jungle] [--out F.prg]       pick the jungle file and where the PRG goes
                                                 (--try builds for an installed device missing from manifest.xml;
                                                 --typecheck 0 for older projects that fail strict type checks)
  mj run <app.prg|dir> [script] [options]        run headless; script steps below
  mj shot <app.prg|dir> <out.png> [script]       run the script, save a screenshot
  mj record <app.prg|dir> <out.png|out.mp4> [script]
                                                 capture up to --frames N app frames (default 600)
                                                 .mp4 with sound needs ffmpeg. --fps N sets the video
                                                 frame rate (1 to 240, default 30).
                                                 .png --audio adds a .wav and a .html page that
                                                 plays the animation and sound together.
                                                 --from 9s starts the recording at that watch time
                                                 --sheet out.png also writes a contact sheet of frames
                                                 --layers DIR also saves what each function draws as its own
                                                 see-through PNGs (.mp4 only). --by line|draw splits it finer,
                                                 --margin 100 keeps what is drawn up to 100 px off the screen,
                                                 --values view.mX,view.mY notes those for every picture
  mj web <app.prg|dir> <out.html> [script] [--build --release]  export the app as one web page that plays it in a browser
                                                 (touch, keyboard and sound). --name sets its title. --controls
                                                 "up=Jump, hold up=Pause, touch=Tap to aim" labels its
                                                 buttons with what they do. --get URL links to where the
                                                 app can be had. web.json in the app's folder, or --page FILE,
                                                 keeps these with a description, links and colours. --url PAGE
                                                 adds a link preview and writes its picture, the screen after
                                                 script. --seed, --state, --mic and --ciq work as for run.
                                                 Garmin's own fonts are drawn as Roboto; --garmin-fonts keeps
                                                 them, for a page you don't publish. An app that uses ANT gets
                                                 a button for a second watch, and --watches 2 opens with both.
                                                 --tilt puts a tilt control beside the watch.
                                                 --device ID,ID… builds the app for each of them and adds
                                                 a menu to pick one (--try for one manifest.xml lacks).
                                                 --web routes.json answers the app's web requests from that
                                                 file (a page never uses the internet). --debug adds
                                                 DevTools to the page, with the app's source and its
                                                 (:test) functions in it; --tests also runs them at once,
                                                 and --debug --no-source leaves both out.
                                                 "devtools" in web.json adds the app's own tabs.
                                                 "companion" adds the app's phone app beside the watch.
                                                 --split puts the app in a file beside the page, so a big
                                                 one opens at once and shows how far it has loaded
                                                 --webmcp offers the page's controls to an AI agent as
                                                 WebMCP tools (on with --debug; --no-webmcp leaves them out)
  mj replay <report.zip> [script]                play a report saved in an mj web page again, to the same
                                                 frame, then run the script's steps there
    --app <dir|prg> [--build]                    give the same inputs to this build, to check a fix
    --at 3s                                      stop there instead of at the end
    --draws                                      list every draw call of the last frame
  mj perf <app.prg|dir> [script]                 run, then print frame-time breakdown
    --budget MS                                  exit 1 if frame p95 is over MS watch ms
  mj prof <app.prg|dir> [script] [--by fn|line|op] [--top N] [--frames N | --measure STEPS] [--json]
                                                 exact bytecode and native watch ms per frame
          [--compare FILE] [--ratchet FILE [--write-ratchet]]
          [--tolerance-pct N] [--tolerance-ms N] [--new-threshold-ms N] [--assume Fn=1ms]
  mj perf-suite <suite.json> [--jobs N] [--only re] [--write] [--json]
                                                 every scenario of a suite in parallel, each checked
                                                 against its own baseline; exit 1 on a regression
  mj lint <app.prg|dir> [--ciq 5.2.0]            static checks for watch-only problems
    --stack-report                             show the deepest resolved stack path per entry
    --perf-baseline FILE                       fail if loop findings grow or cost more
    --write-perf-baseline                      write FILE (default perf-lint.json)
  mj disasm <app.prg|dir> [--fn name]            bytecode with source lines
  mj has <Scope.member> | <Scope> [has] :member | --app <prg|dir> [--device ID] [--ciq X.Y.Z] [--json]
                                                 is it in the SDK, on this watch, and in mj? (--app scans every
                                                 Toybox API a PRG calls). exit 0 yes/partial, 2 unknown,
                                                 3 not on this target, 4 not in mj
  mj diff <app.prg|dir> [script] [--secs 8] [--show] [--garmin-from FILE] [--json]
                                                 compare println output with Garmin's simulator (--garmin-from
                                                 re-checks a saved Garmin output without launching it; --show prints lines)
  mj verify <app.prg|dir> [--secs 30] [--depth N] [--walk 40] [--spec FILE] [--actions "a;b"]
          [--saves a.json,b.json|DIR] [--full-pool]
          [--seed N] [--jobs N] [--state K=V] [--web routes.json] [--out FILE] [--json]
                                                 look for a way to crash the app or break rules in --spec FILE:
                                                 every input order up to a depth, then random walks. Prints the
                                                 shortest script for each finding; exit 1 on a crash or broken invariant.
                                                 --saves starts from saved games (Application.Storage as JSON).
                                                 --full-pool then plays again to each place that makes a
                                                 BufferedBitmap, with no graphics memory left for that one
  mj fuzz [--seed N] [--rounds 5] [--cases 250]  random Monkey C cases, compared with Garmin's simulator
  mj fuzz watch                                  build MJ Probe's fuzz stage (every operator, method and
                                                 format on edge values), calibrated on both simulators
  mj test [dir] [--filter re] [--jobs N] [--device ID,ID|all]
                                                 build with --unit-test and run every (:test) function,
                                                 each in a fresh simulator, in parallel; exit 1 on failure.
                                                 --device all: on every watch in the app's manifest
  mj profile                                     show the device hardware, buttons, cost table and where each number came from
  mj similar <deviceId> [--json]                 nearest installed watches to an uninstalled Garmin device id
  mj device <wait|ls|pull|put|touch|del|logs|crashes|push|installed>  USB/MTP access to the watch (see docs/commands.md)
  mj probe <build|push|read|compare|sim|cards>   measure real per-call costs on the watch (see docs/commands.md)
  mj lab plan|build|push|read [ids] [--crash]    every watch experiment in one batch (probe, RayCrawl,
                                                 MJ Risk with --crash); --device ID for another watch;
                                                 build checks an app without the watch (MJ Speed);
                                                 build|push speed --from PART leaves out earlier parts;
                                                 read --offline reuses the logs already pulled
  mj lab read cadence --from FILE [--write]      fit JPEG and Opus costs from paired frame data
  mj lab read loads --from FILE [--write]        fit the cost of jsonData loads by size

script steps (';' or newline separated):
  wait 2s | press enter|up|down|back|light [ms] | hold up 1s | tap X Y | swipe left
  drag X0 Y0 X1 Y1 [ms] | tilt AX AY AZ | heading RAD | replay file.csv
  frames N | until /regex/ [10s] | shot out.png | perf | log | storage | relaunch [1s] | suspend [5s]
  storage KEY | storage set KEY JSON | storage delete KEY
                                  read or change one Application.Storage value: storage set mode "dark"
  sheet out.png [columns]         every screenshot so far in one picture, named
  overdraw 5s [heat.png]          run that long and report draw calls nobody sees (docs/scripting.md, "Overdraw")
  message app.json | message {"do": "list"}
                                  the companion phone app sends this JSON (needs --phone or --web)
  sleep | wake | burnin 10m       watch-face sleep/wake transitions and Garmin's always-on rule for AMOLED (<10% luminance)
  timer start|pause|resume|stop|lap|reset
                                  drive a data field's activity timer and callbacks
  expect PATH OP V | expect [no] [log|storage|notification|complication|warning] /regex/
                                  stop the run (exit 1) unless it holds: expect view.mScore == 3

the app's other processes (each loads only the code marked for it, in its own memory limit):
  background                      run the background service now: ServiceDelegate.onTemporalEvent
                                  until Background.exit or 30 s. A registered temporal event also
                                  fires by itself as watch time passes, with the app open or closed
  glance [out.png] [1s]           run the glance for that long and save what it drew
  close | open [1s]               leave the app (onHide, onStop) and stay out; launch it again
  notifications                   what the app showed with Notifications, and its wake requests
  notification select LABEL | notification dismiss

debugging steps (paths: app, view, delegate, $ for globals, or a module name,
then .field and [index], e.g. view.mScore, $.gTrace, Util.bump):
  timeline on [mem] | timeline off | timeline dump out.jsonl
                      record callbacks, frames, view changes, logs, crashes
                      (mem: app memory after each callback, slower)
  watch PATH | unwatch PATH       timeline entry each time the value changes
  inspect PATH [depth]            the value, objects one level deep by default
  call PATH [args]                run a method as a callback: call view.reset 3 "a" [1, 2]
  set PATH VALUE                  write a field or element; PATH[*] fills an array: set view.mSeen[*] 1
  until PATH OP V [10s]           run until a value compares true: until view.mMode == 1 60s
  checkpoint NAME [file.json]     save the launch storage and the steps since launch
  restore NAME|file.json          relaunch and replay a checkpoint to the same state
  break FILE:LINE [if PATH OP V]  log-point: stack and locals on the timeline
                                  (break alone lists them), e.g. break View.mc:42 if i > 3
  unbreak FILE:LINE | unbreak all
  until break [10s]               run until the next breakpoint hit

run options:
  --for 3s            run this long after the script: 3s, 500ms, 2m or plain seconds (default 1s with no script)
  --ciq 5.2.0         emulate older watch firmware (API level); missing APIs vanish
  --storage s.json    persist Application.Storage across runs (catches crash-on-relaunch);
                      a script's end doesn't close the app: finish with close to test saving on exit
  --seed s.json       start with this Application.Storage; the file is only read
  --full-pool-at N    graphics memory has no room for the Nth BufferedBitmap the app makes
  --build             compile the app directory first (mj warns when its .prg is older than its sources)
  --glance            run the app's glance instead of the app: the screen is the glance's box
  --background        run the app's background service instead of the app
  --phone             a phone is connected: web requests reach the network (real HTTP)
  --web routes.json   a phone is connected and answers from this file; with --phone too,
                      URLs the file doesn't cover go to the network
  --lte               the watch has its own LTE modem: once the app calls enableConnection,
                      web requests reach the network over it (with --web, the file first)
  --allow-http        let plain http:// through (Garmin's simulator and the phone want https)
  --mic voice.wav     Audio.Capture records this file (any rate, mono or stereo); silence without it
  --activity run.gpx  feed a CSV or GPX run into Activity.Info and a data field's 1 Hz compute()
  --ble strap.json    simulate a BluetoothLowEnergy peripheral (and optional Sensor heartBeatIntervals)
  --wall-clock        hold watch time to the wall clock, for a live server with real delays
  --state 'time=2026-03-29T00:59;location=51.5,-0.12;battery=12'
                      start the watch in this state (repeatable); the state step changes it
                      during a run. Keys: docs/scripting.md "Watch state"
  --peer APP          run another watch beside this one (repeatable), sharing its ANT radio;
                      "2: press enter" sends a step to it, and shot puts the watches side by side
  --no-log-file       time println as a released app does (no LOGS/<APP>.TXT): ~2 ms, not ~6
  --timeline t.jsonl  record the run's timeline (as timeline on) and write it as JSON lines
  --trace t.json      export a Chrome trace: every frame, callback and input, plus calls,
                      draws and screenshots for the slowest 24 frames, and the findings
  --trace-frames N    set how many frames --trace keeps
  --trace-from 3s     ignore frames that started before this watch time
  --assume 'Fn=1ms,Other=0'
                      what-if: each call to Fn (its whole subtree) costs 1 ms of watch time;
                      it still runs. Names as mj prof --by fn prints them. Repeatable
  --json              machine-readable output
  --quiet             no log echo
  --device ID         device profile (default: the app manifest's ${DEFAULT_DEVICE} if listed, else its first watch)
  --boost 'cpu=4,mem=4M,pool=8M'
                      what-if: a faster, bigger watch. cpu divides compute and drawing costs,
                      mem sets app memory, pool the graphics pool, watchdog the bytecodes per
                      callback (default the device's × cpu). Also MJ_BOOST; any command
`;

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

async function buildFlag(dir: string, device: string, flags: Record<string, string | boolean>): Promise<string | undefined> {
  if (!flags.build) return undefined;
  const b = await buildAsync(dir, { device, release: !!flags.release });
  if (b.ok) return b.prg;
  for (const e of b.errors) console.error(`error ${e.file ? `${e.file}:${e.line}: ` : ""}${e.message}`);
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

const BOOLEAN_FLAGS = new Set(["json", "quiet", "audio", "release", "help", "cold", "no-log-file", "phone", "lte", "wall-clock", "allow-http", "offline", "crash", "rebuild", "fresh", "stack-report", "write-perf-baseline", "write-ratchet", "build", "glance", "background", "write", "partial", "new-signer", "try", "show", "garmin-fonts", "debug", "no-source", "split", "tests", "tilt", "webmcp", "no-webmcp", "draws", "full-pool"]);
const VALUE_FLAGS = new Set(["at", "watches", "actions", "activity", "app", "assume", "ble", "boost", "budget", "by", "cases", "ciq", "compare", "controls", "depth", "device", "fatal", "filter", "fn", "for", "fps", "frames", "from", "full-pool-at", "garmin-from", "get", "jobs", "jungle", "layers", "margin", "name", "measure", "mic", "new-threshold-ms", "only", "out", "page", "peer", "perf-baseline", "prg", "ratchet", "rounds", "saves", "secs", "seed", "sheet", "spec", "state", "storage", "timeline", "tolerance-ms", "tolerance-pct", "top", "trace", "trace-frames", "trace-from", "type", "typecheck", "url", "values", "walk", "web"]);

function parseArgs(argv: string[]) {
  const pos: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a.startsWith("--")) {
      const k = a.slice(2);
      if (!BOOLEAN_FLAGS.has(k) && !VALUE_FLAGS.has(k)) {
        const near = [...BOOLEAN_FLAGS, ...VALUE_FLAGS].map((f) => ({ f, d: editDistance(f, k) })).filter((x) => x.d <= 2).sort((x, y) => x.d - y.d)[0]?.f;
        throw new Error(`unknown flag --${k}${near ? ` (did you mean --${near}?)` : ""}; mj help lists them`);
      }
      const next = argv[i + 1];
      if ((k === "assume" || k === "state" || k === "peer") && next !== undefined && !next.startsWith("--")) {
        flags[k] = typeof flags[k] === "string" ? `${flags[k]}${k === "state" ? ";" : ","}${next}` : next;
        i++;
      } else if (next !== undefined && !next.startsWith("--") && !BOOLEAN_FLAGS.has(k)) {
        flags[k] = next;
        i++;
      } else flags[k] = true;
    } else pos.push(a);
  }
  return { pos, flags };
}

function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length]!;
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

function printFindings(f: { frames: number; found: Finding[] } | undefined, scope: string) {
  if (!f) return;
  if (!f.found.length) {
    console.log(`  findings: none over ${f.frames} frames ${scope}`);
    return;
  }
  console.log(`  findings over ${f.frames} frames ${scope}:`);
  for (const x of f.found) {
    const cost = x.msPerFrame !== undefined ? `, ${x.msPerFrame} ms each, ${x.totalMs} ms in all` : "";
    console.log(`    ${x.kind} ${x.count}${cost}${x.where ? `  at ${x.where}` : ""}`);
    console.log(`      ${x.detail}`);
    console.log(`      fix: ${x.fix}`);
  }
}

function printAssumed(assumed: readonly AssumedFn[] | undefined) {
  if (assumed) console.log(`  hypothetical: ${assumedText(assumed)}`);
}

function printTrace(t: TraceFiles) {
  const { split } = t;
  console.log(`trace ${t.path}: ${t.frames} frames timed, the slowest ${t.kept} with call and draw spans, ${t.screenshots} screenshots`);
  printAssumed(t.assumed);
  console.log(`  per frame: work ${split.workMs.toFixed(2)} ms, present ${split.presentMs.toFixed(2)} ms, floor wait ${split.floorWaitMs.toFixed(2)} ms; ${split.workBound} bound by work, ${split.floorBound} by the frame floor`);
  for (const p of t.pngs) console.log(`  frame ${p}`);
}

function printProfileRows({ totals, rows }: { totals: ProfileCost; rows: ProfileRow[] }, top: number, delta = false) {
  const cell = (ms: number) => `${delta && ms > 0 ? "+" : ""}${ms.toFixed(3)}`.padStart(10);
  console.log("     Total  Bytecode    Native  ms/frame");
  for (const { key, totalMs, bytecodeMs, nativeMs } of [...rows.slice(0, top), { key: "All", ...totals }]) {
    console.log(`${cell(totalMs)}${cell(bytecodeMs)}${cell(nativeMs)}  ${key}`);
  }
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

function staleSource(target: string, prgPath: string): string | null {
  const dir = resolve(target);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return null;
  const built = statSync(prgPath).mtimeMs;
  let newest: { path: string; at: number } | null = null;
  const visit = (p: string) => {
    if (!existsSync(p)) return;
    const st = statSync(p);
    if (st.isDirectory()) for (const f of readdirSync(p)) visit(join(p, f));
    else if (st.mtimeMs > built && (!newest || st.mtimeMs > newest.at)) newest = { path: p, at: st.mtimeMs };
  };
  for (const part of ["source", "resources", "manifest.xml", "monkey.jungle"]) visit(join(dir, part));
  return (newest as { path: string } | null)?.path ?? null;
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

function printPerf(p: any, costs: Record<string, Cost> = COSTS) {
  console.log(`\nperf (last ${p.frames} frames, watch time${p.assumed || parseBoost(process.env.MJ_BOOST) ? ", hypothetical" : ""}):`);
  printAssumed(p.assumed);
  console.log(`  timings from ${timingsFrom(p)}`);
  console.log(`  fps ${p.fps}   frame ms p50 ${p.frameMs.p50}  p95 ${p.frameMs.p95}  max ${p.frameMs.max}`);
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
  printFindings(p.findings, "since launch");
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

const APP_COMMANDS = new Set(["verify", "build", "run", "shot", "record", "perf", "prof", "lint", "disasm", "test", "diff", "web"]);
const RUNS_A_PRG = new Set(["verify", "run", "shot", "record", "perf", "prof", "lint", "disasm", "diff", "web"]);

const REPLAY_FLAGS = new Set(["app", "build", "release", "at", "draws", "json", "quiet", "device"]);
const WEB_FLAGS = new Set(["name", "controls", "get", "page", "watches", "web", "debug", "no-source", "split", "tests", "tilt", "webmcp", "no-webmcp", "url", "garmin-fonts", "seed", "mic", "state", "ciq", "device", "boost", "build", "release", "try", "json", "quiet"]);

function existingPrg(target: string): string | undefined {
  try {
    return Session.resolvePrg(target);
  } catch {
    return undefined;
  }
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (rest.includes("--help") || rest.includes("-h")) {
    console.log(HELP);
    return;
  }
  const { pos, flags } = parseArgs(rest);
  let fps: number | undefined;
  if (flags.fps !== undefined) {
    if (cmd !== "record" || !pos[1]?.toLowerCase().endsWith(".mp4")) throw new Error("--fps requires mj record with .mp4 output");
    fps = videoFps(wholeFlag("fps", flags.fps, 1));
  }
  const json = !!flags.json;
  const target = APP_COMMANDS.has(cmd ?? "") ? pos[0] ?? "." : undefined;
  const devices = cmd === "web" && typeof flags.device === "string" ? [...new Set(flags.device.split(",").map((d) => d.trim()).filter(Boolean))] : [];
  const choice = chooseDevice(target, devices[0] ?? (flags.device as string | undefined), {
    jungle: typeof flags.jungle === "string" ? resolve(flags.jungle) : flags.release && target !== undefined ? releaseJungle(target) : undefined,
    prg: target !== undefined && RUNS_A_PRG.has(cmd ?? "") && !flags.build && devices.length < 2 ? existingPrg(target) : undefined,
  });
  const device = choice.device;
  const note = deviceNote(choice);
  if (note && !json && !flags.quiet) console.error(note);
  if (flags.boost !== undefined) process.env.MJ_BOOST = String(flags.boost);
  const boost = parseBoost(process.env.MJ_BOOST);
  if (boost && !json && !flags.quiet) console.error(`hypothetical device: ${boostText(boost)}`);
  const assume = flags.assume === undefined ? undefined : parseAssumptions(String(flags.assume));
  switch (cmd) {
    case undefined:
    case "help":
    case "--help":
    case "-h":
      console.log(HELP);
      return;
    case "version":
    case "--version":
      console.log(versionLine());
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
      if (!pos[0]) throw new Error("usage: mj new <dir> [--name Name] [--type watchapp|watchface|datafield|glance] [--device ID[,ID…]] | mj new <dir> --from DEMO [--name Name]");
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
        tryDevice: !!flags.try,
        typecheck: tc,
        jungle: typeof flags.jungle === "string" ? resolve(flags.jungle) : undefined,
        out: typeof flags.out === "string" ? resolve(flags.out) : undefined,
      });
      const findings = r.ok && flags.release ? lintRelease(loadPrgFor(r.prg, device).prg) : [];
      if (json) console.log(JSON.stringify({ ...r, raw: undefined, findings }, null, 2));
      else {
        for (const e of r.errors) console.log(`error ${e.file ? `${e.file}:${e.line}: ` : ""}${e.message}`);
        for (const w of r.warnings.slice(0, 20)) console.log(`warn  ${w.file}:${w.line}: ${w.message}`);
        for (const f of findings) console.log(`${f.severity.padEnd(5)} ${f.rule} ${f.at}  ${f.message}`);
        console.log(r.ok ? `built ${r.prg} in ${r.ms} ms${r.warm ? " (warm)" : ""}` : `build failed (${r.ms} ms)`);
        if (!r.ok && !r.errors.length) console.log(r.raw);
      }
      process.exit(r.ok ? 0 : 1);
    }
    case "perf-suite": {
      if (!pos[0]) throw new Error("usage: mj perf-suite <suite.json> [--jobs N] [--only re] [--write]");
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
      if (!pos[0]) throw new Error("usage: mj prof <app.prg|dir> [script] [--by fn|line|op] [--frames N]");
      const { captureProfile, readProfile, compareProfiles, checkRatchet, writeRatchet } = await import("./tools/prof.ts");
      const by = PROFILE_GROUPS.find((group) => group === (flags.by ?? "fn"));
      if (!by) throw new Error("--by takes fn, line or op");
      const comparePath = profFileFlag(flags, "compare");
      const ratchetPath = profFileFlag(flags, "ratchet");
      if (flags["write-ratchet"] && !ratchetPath) throw new Error("--write-ratchet requires --ratchet FILE");
      if (assume && ratchetPath) throw new Error("--assume makes a hypothetical run: it can't be checked against a ratchet or written to one (--compare works)");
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
        const repeats = report.repeatedReads();
        const savings = report.possibleSavings();
        if (json) console.log(JSON.stringify({ ...profile, comparison, ratchet, repeatedReads: repeats, possibleSavings: savings }, null, 2));
        else {
          console.log(`${profile.frames} frames over ${profile.watchMs.toFixed(2)} ms watch time (timings from ${timingsFrom(s.sim.profile)})`);
          printFirmwareNotice(s.sim.profile);
          printAssumed(profile.assumed);
          printProfileRows(profile, top);
          printRepeatedReads(repeats);
          printSavings(savings);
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
        if (json) console.log(JSON.stringify({ crash: s.sim.crash }));
        else console.error(formatCrash(s.sim.crash));
        process.exitCode = s.sim.crash.kind === "Not Implemented in mj" ? 4 : 2;
      }
      return;
    }
    case "web": {
      if (!pos[0] || !/\.html?$/i.test(pos[1] ?? "")) throw new Error("usage: mj web <app.prg|dir> <out.html> [script] [--name TITLE] [--controls up=Jump,…] [--get https://…] [--url https://…] [--watches 2] [--web routes.json] [--mic voice.wav] [--tilt] [--split] [--debug [--no-source]] [--tests] [--webmcp|--no-webmcp] [--device ID[,ID…] [--try]]");
      const unsupported = Object.keys(flags).filter((f) => !WEB_FLAGS.has(f));
      if (unsupported.length) throw new Error(`mj web can't put --${unsupported.join(", --")} in a page; it takes ${[...WEB_FLAGS].map((f) => `--${f}`).join(", ")}`);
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
        console.error(`${built ? `on ${id}: ` : ""}${formatCrash(s.sim.crash)}`);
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
    case "replay": {
      const unsupported = Object.keys(flags).filter((f) => !REPLAY_FLAGS.has(f));
      if (!pos[0] || unsupported.length) throw new Error("usage: mj replay <report.zip> [script] [--app dir|prg [--build]] [--at 3s] [--draws] [--json]");
      const { replayReport } = await import("./tools/replay.ts");
      const newer = typeof flags.app === "string" ? flags.app : undefined;
      if (flags.app !== undefined && !newer) throw new Error("--app takes the app's folder or .prg");
      const built = newer && await buildFlag(newer, device, flags), prgPath = newer && (built || Session.resolvePrg(newer));
      const stale = newer && prgPath && !built ? staleSource(newer, prgPath) : null;
      if (stale) console.error(`warning [stale] ${stale} is newer than ${prgPath}: this replays on the old build (mj build ${newer}, or pass --build)`);
      const quiet = json || !!flags.quiet;
      const r = replayReport(pos[0], {
        app: prgPath, atMs: flags.at === undefined ? undefined : parseDuration(String(flags.at)), draws: !!flags.draws,
        ...(!quiet && { onPrint: (watch, ms, text) => console.log(`[${ms.toFixed(1).padStart(8)} ms] ${watch ? `${watch + 1}: ` : ""}${text}`) }),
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
      }
      const steps = results.filter((x) => x.output !== null && x.output !== undefined);
      if (json) console.log(JSON.stringify({ app: r.saved.app, device: r.saved.device, build: r.build, replayed: ended, checks, ...(failed && { error: failed.message }), steps, shots: s.shots, status: s.status(), log: s.sim.log, warnings: s.sim.warnings, ...(r.draws && { draws: r.draws }) }, null, 1));
      else {
        console.log(`replayed ${r.saved.app} on ${newer ? r.build : "the report's own build"}: ${seconds(r.reachedMs)}, frame ${ended.frames}, on ${ended.views.join(" > ") || "no view"}`);
        if (checks?.of) console.log(checks.firstOtherMs === undefined ? `the screen matched the page at all ${checks.of} checks` : `warning: the screen first differs from the page's at ${seconds(checks.firstOtherMs)} (${checks.same} of ${checks.of} checks match), so this may not be the player's frame`);
        if (r.reachedMs < r.stoppedAtMs) console.log(`the app stopped before the recording's end at ${seconds(r.stoppedAtMs)}`);
        for (const { step, output } of steps) if (!step.startsWith("log")) console.log(`> ${step}: ${typeof output === "string" ? output : JSON.stringify(output)}`);
        for (const w of s.sim.warnings) console.log(`warning [${w.kind}] ${w.text}`);
        if (s.sim.crash) console.log("\n" + formatCrash(s.sim.crash));
        if (r.draws) console.log("\n" + r.draws);
      }
      if (failed) console.error(`mj: ${failed.message}`);
      process.exit(failed ? 1 : s.sim.crash ? s.sim.crash.kind === "Not Implemented in mj" ? 4 : 2 : 0);
    }
    case "run":
    case "shot":
    case "record":
    case "perf": {
      if (!pos[0]) throw new Error(`usage: mj ${cmd} <app.prg|dir> ...`);
      const built = await buildFlag(pos[0], device, flags);
      const prgPath = built ?? Session.resolvePrg(pos[0]);
      const stale = flags.build ? null : staleSource(pos[0], prgPath);
      if (stale) console.error(`warning [stale] ${stale} is newer than ${prgPath}: this runs the old build (mj build ${pos[0]}, or pass --build)`);
      const outArg = cmd === "shot" || cmd === "record";
      if (outArg && !pos[1]) throw new Error(`usage: mj ${cmd} <app.prg|dir> <out.png> [script]`);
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
      const s = new Session(prgPath, {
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
      if (!json && !flags.quiet) {
        const ts = (ms: number) => ((s.totalWatchMs() - s.sim.nowMs()) + ms).toFixed(1).padStart(8);
        peers.forEach((p, i) => (p.sim.onPrint = (l) => console.log(`[${l.ms.toFixed(1).padStart(8)} ms] ${i + 2}: ${l.text}`)));
        s.sim.sys.onEvent = (e) => console.log(`[${ts(e.ms)} ms] ${e.text}`);
        s.sim.onPrint = (l) => console.log(`[${ts(l.ms)} ms] ${l.text}`);
        s.sim.onWeb = (r) => console.log(`[${ts(r.ms)} ms] web ${r.op} ${r.url} -> ${r.code}${r.bytes ? ` (${r.bytes} B)` : ""} [${r.from}]`);
        s.sim.onTransmit = (message) => console.log(`[${ts(s.sim.nowMs())} ms] to the phone app: ${message}`);
        s.onEntry = (e) => {
          if (e.kind === "watch") console.log(`[${ts(e.t)} ms] watch ${e.path} = ${e.value}`);
          if (e.kind === "break") console.log(`[${ts(e.t)} ms] break ${e.at} #${e.hit} in ${e.stack[0]?.split(" ")[1] ?? "?"}: ${Object.entries(e.locals).map(([k, v]) => `${k}=${v}`).join(" ")}`);
        };
      }
      const timelinePath = flags.timeline ? resolve(String(flags.timeline)) : undefined;
      if (timelinePath) s.debugger().recording = true;
      const maxFrames = flags.frames ? Number(flags.frames) : 600;
      const recorder = recordPath ? new Recorder(s.sim, maxFrames, dirname(recordPath)).attach() : null;
      const fromUs = recorder && flags.from !== undefined ? parseDuration(String(flags.from)) * 1000 : undefined;
      if (flags.layers === true) throw new Error("--layers takes a folder");
      if (flags.layers !== undefined && !recordPath?.toLowerCase().endsWith(".mp4")) throw new Error("--layers requires mj record with .mp4 output");
      if (flags.layers !== undefined && (peers.length || frameTrace)) throw new Error("--layers can't be combined with --peer or --trace");
      for (const flag of ["by", "margin", "values"]) if (flags[flag] !== undefined && flags.layers === undefined) throw new Error(`--${flag} needs --layers`);
      const layers = recorder && flags.layers !== undefined ? new LayerExport(s.sim, resolve(String(flags.layers)), {
        fps: fps ?? 30, split: parseSplit(flags.by === undefined ? undefined : String(flags.by)), margin: parseMargin(flags.margin === undefined ? undefined : String(flags.margin)), values: String(flags.values ?? "").split(",").filter(Boolean), fromUs, stopped: () => recorder.capped,
      }) : null;
      const t0 = performance.now();
      s.start();
      let results: StepResult[];
      let failed: StepError | null = null;
      try {
        results = s.run(script);
      } catch (e) {
        if (!(e instanceof StepError)) throw e;
        results = e.results;
        failed = e;
      }
      if (failed) {
        if (tracePath) frameTrace?.write(tracePath, s.sim.profile, s.sim.assumptions());
        if (timelinePath) writeTimeline(timelinePath, s.debug!.entries);
        if (json) console.log(JSON.stringify({ error: failed.message, status: s.status(), crash: s.sim.crash, log: s.sim.log, warnings: s.sim.warnings, steps: results.filter((r) => r.output !== null) }, null, 1));
        else for (const r of results) if (r.output !== null && r.output !== undefined && !r.step.startsWith("log")) console.log(`> ${r.step}: ${JSON.stringify(r.output)}`);
        console.error(`mj: ${failed.message}`);
        process.exit(1);
      }
      if (fullPool && !fullPool.refused) throw new Error(`--full-pool-at ${flags["full-pool-at"]}: the app made only ${fullPool.made} BufferedBitmap${fullPool.made === 1 ? "" : "s"}`);
      if (fullPool?.refused && !json) console.log(`graphics memory was full for BufferedBitmap ${fullPool.refused.n}: ${fullPool.refused.at}`);
      const forArg = flags.for === undefined ? undefined : String(flags.for);
      const forMs = forArg === undefined ? (script ? 0 : 1000) : /^[\d.]+$/.test(forArg) ? Number(forArg) * 1000 : parseDuration(forArg);
      if (!Number.isFinite(forMs) || forMs < 0) throw new Error(`bad --for "${forArg}" (use 3s, 500ms, 2m or plain seconds)`);
      if (forMs && !s.sim.crash) s.sim.runFor(forMs);
      if (shotPath) s.shot(shotPath);
      if (recorder && recordPath) {
        recorder.detach();
        const split = layers?.finish(s.sim, recorder.endUs);
        if (fromUs !== undefined) recorder.startAt(fromUs);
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
      if (json) {
        console.log(
          JSON.stringify(
            {
              status: s.status(),
              crash: s.sim.crash,
              log: s.sim.log,
              warnings: s.sim.warnings,
              steps: results.filter((r) => r.output !== null),
              shots: s.shots,
              ...(peers.length ? { peers: peers.map((p, i) => ({ watch: i + 2, status: p.status(), crash: p.sim.crash, log: p.sim.log, warnings: p.sim.warnings, shots: p.shots })) } : {}),
              ...(s.sim.webLog.length ? { web: s.sim.webLog } : {}),
              ...(s.sim.notes.length ? { notes: s.sim.notes } : {}),
              ...(processReport(s.sim) ? { process: processReport(s.sim) } : {}),
              ...(s.sim.sys.runs.length ? { background: readable(s.sim.sys.runs) } : {}),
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
          if (r.step.startsWith("perf")) printPerf(r.output, s.sim.profile.costs);
          else if (!r.step.startsWith("log")) console.log(`> ${r.step}: ${JSON.stringify(r.output)}`);
        }
        const own = processReport(s.sim);
        if (own) console.log(own.process === "glance" ? `glance: ${own.memory}` : `background service: ${own.ended}${own.ranMs === undefined ? "" : ` after ${own.ranMs} ms`}, ${own.memory}`);
        if (s.sim.crash) console.log("\n" + formatCrash(s.sim.crash));
        for (const c of s.sim.sys.crashes) console.log(`\nIn the app's ${c.process} process:\n` + formatCrash(c.crash));
        for (const w of s.sim.warnings) console.log(`warning [${w.kind}] ${w.text}`);
        peers.forEach((p, i) => {
          if (p.sim.crash) console.log(`\nWatch ${i + 2}:\n` + formatCrash(p.sim.crash));
          for (const w of p.sim.warnings) console.log(`warning [${w.kind}] watch ${i + 2}: ${w.text}`);
          for (const shot of p.shots) console.log(`screenshot ${shot}`);
        });
        if (cmd === "perf") {
          printPerf(perf, s.sim.profile.costs);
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
          printTrace(trace);
          printFindings(traceFindings, "in the trace");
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
      const crashes = [s.sim.crash, ...s.sim.sys.crashes.map((c) => c.crash), ...peers.map((p) => p.sim.crash)].filter((c): c is NonNullable<typeof c> => !!c);
      const exitCode = crashes.some((c) => c.kind === "Not Implemented in mj") ? 4 : crashes.length ? 2 : budget && !budget.ok ? 1 : 0;
      process.exit(exitCode);
    }
    case "lint": {
      if (!pos[0]) throw new Error("usage: mj lint <app.prg|dir> [--ciq X.Y.Z]");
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
    case "disasm": {
      if (!pos[0]) throw new Error("usage: mj disasm <app.prg|dir>");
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
      const { printWatches, runOnWatches, runUnitTests, testWatches, WATCHDOG_WARN_OPS, watchdogShare } = await import("./tools/test.ts");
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
          console.log(`${t.status.padEnd(5)} ${t.name.padEnd(w)} ${t.watchMs.toFixed(1).padStart(8)} ms watch${t.ops > WATCHDOG_WARN_OPS ? `  (${watchdogShare(t.ops)})` : ""}`);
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
      const r = await verify({
        prg,
        device,
        sim: { ...appFlags({ ...flags, seed: false }), deviceId: device },
        specFile: specFor(at, flags.spec === undefined ? undefined : String(flags.spec)),
        actions: typeof flags.actions === "string" ? splitSteps(flags.actions) : undefined,
        depth: count("depth", 0),
        walkLength: count("walk", 0),
        secs: count("secs", 1),
        jobs: count("jobs", 1),
        seed: count("seed", 0),
        saves: typeof flags.saves === "string" ? saveFiles(flags.saves) : undefined,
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
      if (!pos[0]) throw new Error("usage: mj similar <deviceId> [--json]");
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
        for (const [k, c] of Object.entries(costs)) {
          const extra = [c.perVertex ? `+${c.perVertex}/vertex` : "", c.perChar ? `+${c.perChar}/char` : "", c.perPixel ? `+${c.perPixel}/px` : "", c.perRow ? `+${c.perRow}/row` : "", c.perByte ? `+${c.perByte}/byte` : "", c.perList ? `${c.perList} a list` : ""].filter(Boolean).join(" ");
          console.log(`  ${k.padEnd(30)} ${String(c.us).padStart(7)} ${extra.padEnd(14)} ${c.source.padEnd(8)} ${c.olderFirmware ? `[firmware ${c.olderFirmware}] ` : ""}${c.note ?? ""}`);
        }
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
      console.log(`unknown command ${cmd}\n`);
      console.log(HELP);
      process.exit(1);
  }
}

main().catch((e) => {
  console.error(`mj: ${e instanceof Error ? e.message : e}`);
  if (process.env.MJ_DEBUG) console.error(e);
  process.exit(1);
});
