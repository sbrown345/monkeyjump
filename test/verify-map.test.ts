import { beforeAll, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sharedPrg } from "./fixtures.ts";

const ROOT = join(import.meta.dir, "..");
const CLI = join(ROOT, "src", "cli.ts");
const tmp = mkdtempSync(join(tmpdir(), "mj-verify-map-"));
const out = (name: string) => join(tmp, name);

function mj(...args: string[]) {
  const r = Bun.spawnSync(["bun", CLI, ...args], { cwd: ROOT });
  return { code: r.exitCode, text: r.stdout.toString() + r.stderr.toString() };
}

beforeAll(() => {
  writeFileSync(out("unmarked.json"), JSON.stringify({ mode: "unmarked" }));
  for (const app of ["fixtures/basic", "fixtures/findings", "fixtures/hazards", "fixtures/unittests", "fixtures/processes", "fixtures/verify", "fixtures/fullpool", "demos/raycrawl"] as const) sharedPrg(app);
  const r = mj("build", "fixtures/perflint", "--release");
  if (r.code !== 0) throw new Error(r.text);
}, 300_000);

interface Recipe {
  file: string;
  name: string;
  args: () => string[];
  exit: number;
  shows: (string | RegExp)[];
}

const RECIPES: Recipe[] = [
  { file: "SKILL.md", name: "doctor run", args: () => ["run", "fixtures/basic", "wait 1s"], exit: 0, shows: ["DONE"] },
  { file: "run-and-capture.md", name: "log and input", args: () => ["run", "fixtures/basic", "wait 1s; press enter; wait 500ms"], exit: 0,
    shows: [/\[\s+133\d\.\d ms\] KEY 4/, "1889 ms watch time, 17 frames"] },
  { file: "run-and-capture.md", name: "recording", args: () => ["record", "demos/raycrawl", out("walk.png"), "wait 1s; press enter; wait 1s; press down; wait 1s"], exit: 0,
    shows: ["recorded 40 frames (3.5 s watch time)"] },
  { file: "run-and-capture.md", name: "record cap counts every frame", args: () => ["record", "demos/raycrawl", out("cap.png"), "wait 1s; press enter; wait 1s; press down; wait 1s", "--frames", "20"], exit: 0,
    shows: ["recorded 20 frames", "stopped at --frames 20"] },
  { file: "run-and-capture.md", name: "web page", args: () => ["web", "demos/raycrawl", out("raycrawl.html"), "wait 1s", "--url", "https://example.com/raycrawl.html"], exit: 0,
    shows: [/wrote .*raycrawl\.html/, /wrote .*raycrawl\.png, the link preview/, "the page draws it with Roboto-Medium.ttf"] },
  { file: "run-and-capture.md", name: "state after input", args: () => ["run", "demos/raycrawl", "wait 1s; press enter; wait 1s; press down; wait 1s; inspect view"], exit: 0,
    shows: ["mDemo=false", "mBenchDone=true"] },
  { file: "run-and-capture.md", name: "failed step exits 1", args: () => ["run", "fixtures/basic", "wait 1s; select foo", "--quiet"], exit: 1,
    shows: ["select: no menu is open"] },
  { file: "run-and-capture.md", name: "perf", args: () => ["run", "fixtures/basic", "wait 1s; perf"], exit: 0, shows: ["frame ms p50 21.7 ", /measured|estimate/] },
  { file: "debugging.md", name: "watch, set, until, call", args: () => ["run", "fixtures/basic", "watch view.keys; wait 500ms; press enter; wait 300ms; press up; wait 300ms; inspect view; set view.keys 9; until view.keys == 9 1s; call Util.bump 2; inspect Util.counter"], exit: 0,
    shows: ["watch view.keys = 0", /\[\s+84\d\.\d ms\] watch view.keys = 1/, /\[\s+129\d\.\d ms\] watch view.keys = 2/, "keys=2}", '"matched":true', '"result":"21"', '> inspect Util.counter: "7"'] },
  { file: "debugging.md", name: "checkpoint and restore", args: () => ["run", "fixtures/basic", `wait 500ms; press enter; wait 300ms; checkpoint a ${out("a.json")}; press up; wait 300ms; inspect view; restore ${out("a.json")}; inspect view`], exit: 0,
    shows: ['lastKey=\\"key13\\", timer=Timer{…}, keys=2', 'lastKey=\\"key4\\", timer=Timer{…}, keys=1', /"checkpoint":"a","steps":3,"watchMs":(\d+\.?\d*)[\s\S]*"restored":[^\n]*"watchMs":\1/] },
  { file: "debugging.md", name: "break", args: () => ["run", "fixtures/basic", "break BasicApp.mc:144; relaunch 100ms; break"], exit: 0,
    shows: ['[{"at":"source/BasicApp.mc:144","hits":2}]', "#1 in BasicApp.selfTest", "#2 in BasicApp.selfTest"] },
  { file: "debugging.md", name: "timeline dump", args: () => ["run", "fixtures/basic", `timeline on; wait 1s; timeline dump ${out("t.jsonl")}`], exit: 0, shows: [/"entries":\d+/] },
  { file: "unit-tests.md", name: "known verdicts", args: () => ["test", "fixtures/unittests"], exit: 1,
    shows: ["FAILED (passed=2, failed=1, errors=4): 7 tests", "assert: ASSERTION FAILED: 1 != 1.000000 at globals.testTypesDiffer (source/UtApp.mc:54)"] },
  { file: "verify.md", name: "planted bugs", args: () => ["verify", "fixtures/verify", "--spec", "fixtures/verify/invariants.ts", "--secs", "20", "--out", out("vault.json")], exit: 1,
    shows: [/^crash {2}Null Reference Error/m, /^invariant {2}the dial shows 0 to 3/m, /^frozen {2}no button or tap/m] },
  { file: "verify.md", name: "full pool", args: () => ["verify", "fixtures/fullpool", "--full-pool", "--secs", "5"], exit: 1, shows: ["FullInput.onKey", /--full-pool-at \d+/] },
  { file: "verify.md", name: "replay", args: () => ["run", "fixtures/verify", "wait 500ms; press up; press up; press down"], exit: 2, shows: ["cannot read :length of null"] },
  { file: "unit-tests.md", name: "filter", args: () => ["test", "fixtures/unittests", "--filter", "testPass"], exit: 0, shows: ["PASSED (passed=1, failed=0, errors=0): 1 tests"] },
  { file: "unit-tests.md", name: "filter that matches nothing", args: () => ["test", "fixtures/unittests", "--filter", "nomatch"], exit: 0, shows: ["0 tests"] },
  { file: "lint.md", name: "hazards", args: () => ["lint", "fixtures/hazards"], exit: 0,
    shows: [/warn\s+timer-period\s+source\/HazardApp.mc:26/, /warn\s+slow-sensor-read\s+source\/HazardApp.mc:36/, /info\s+timer\s+source\/HazardApp.mc:25/, /info\s+texture-fill\s+source\/HazardApp.mc:31/, /info\s+persisted-state/] },
  { file: "lint.md", name: "stack report", args: () => ["lint", "fixtures/perflint", "--stack-report"], exit: 0,
    shows: [/error stack-depth/, /warn\s+stack-recursion/, /warn\s+stack-depth/] },
  { file: "lint.md", name: "stack overflow at run time", args: () => ["run", "fixtures/perflint", "wait 1s", "--quiet"], exit: 2, shows: ["call depth 9, ~252 stack slots of 246"] },
  { file: "processes.md", name: "temporal event, app open and closed", args: () => ["run", "fixtures/processes", "wait 2s; notification select later; close; wait 10m; open; expect /^data \\{runs=>2\\}/"], exit: 0,
    shows: ["[background] service run 1", "storage changed, runs 1", 'notification "Proc": run 1 [Open | Later]', 'wake request "open me"', "message 2 later 1", /\[\s*6000\d\d\.\d ms\] \[background\] service run 2/, '"ok":true,"line":"data {runs=>2}"'] },
  { file: "processes.md", name: "glance", args: () => ["run", "fixtures/processes", `wait 1s; glance ${out("glance.png")}`], exit: 0,
    shows: ['"size":"359x130"', "[glance] glance 359x130"] },
  { file: "processes.md", name: "unmarked code", args: () => ["run", "fixtures/processes", "wait 1s", "--seed", out("unmarked.json")], exit: 2,
    shows: ["In the app's background process:", "Unmarked isn't loaded in the background process (mark it (:background))"] },
  { file: "processes.md", name: "a check that fails", args: () => ["run", "fixtures/processes", "wait 1s; expect app.missing == 1", "--quiet"], exit: 1,
    shows: ["app.missing == 1 is false"] },
  { file: "processes.md", name: "contact sheet", args: () => ["run", "fixtures/processes", `wait 1s; shot ${out("a.png")}; glance ${out("b.png")}; sheet ${out("sheet.png")}`], exit: 0,
    shows: ['"shots":2'] },
  { file: "profiling.md", name: "no findings", args: () => ["run", "fixtures/basic", "wait 1s; perf"], exit: 0, shows: ["findings: none over 10 frames since launch"] },
  { file: "profiling.md", name: "unchanged frames", args: () => ["run", "fixtures/findings", "wait 1s; perf"], exit: 0,
    shows: ["unchangedFrames 19, 21.7 ms each", "requestUpdate at source/Findings.mc:30"] },
  { file: "profiling.md", name: "redrawn buffers", args: () => ["run", "fixtures/findings", "set view.animate true; set view.buffer 1; wait 1s; perf"], exit: 0,
    shows: [/redrawnBuffers 19,.*source\/Findings.mc:59/] },
  { file: "profiling.md", name: "long frames", args: () => ["run", "fixtures/findings", "set view.spin 10000; wait 500ms; press enter; wait 500ms; perf"], exit: 0,
    shows: ["unchangedFrames 14", "droppedTicks 8", "inputLatency 1"] },
  { file: "profiling.md", name: "raycrawl trace", args: () => ["run", "demos/raycrawl", "wait 1s; press enter; wait 1s; press down; wait 1s", "--trace", out("ray.trace.json")], exit: 0,
    shows: ["40 frames timed, the slowest 24 with call and draw spans", "40 bound by work", /unchangedFrames 24,.*RayCrawl.mc:344/, "inputLatency 2", '"4 px columns timing"'] },
  { file: "profiling.md", name: "what-if", args: () => ["perf", "demos/raycrawl", "wait 3s", "--assume", "RayView.onUpdate=0"], exit: 0,
    shows: ["frame ms p50 21.7 ", /assumed RayView.onUpdate\s+0\s+assumed/] },
  { file: "profiling.md", name: "assumed run refuses a ratchet", args: () => ["prof", "fixtures/basic", "--frames", "1", "--assume", "BasicView.onUpdate=0", "--ratchet", out("r.json")], exit: 1,
    shows: ["--assume makes a hypothetical run"] },
  { file: "profiling.md", name: "unknown function", args: () => ["perf", "demos/raycrawl", "wait 1s", "--assume", "RayView.nope=0"], exit: 1,
    shows: ["no function RayView.nope", "RayView.move"] },
];

for (const r of RECIPES) {
  test(`${r.file}: ${r.name}`, () => {
    const { code, text } = mj(...r.args());
    for (const s of r.shows) {
      if (typeof s === "string") expect(text).toContain(s);
      else expect(text).toMatch(s);
    }
    expect(code).toBe(r.exit);
  }, 60_000);
}

test("profiling.md: the raycrawl trace parses and has every event kind", () => {
  mj("run", "demos/raycrawl", "wait 1s; press enter; wait 1s; press down; wait 1s", "--trace", out("ray2.trace.json"));
  const phases = new Set((JSON.parse(readFileSync(out("ray2.trace.json"), "utf8")) as { traceEvents: { ph: string }[] }).traceEvents.map((e) => e.ph));
  for (const ph of ["X", "s", "t", "f", "i", "O"]) expect(phases).toContain(ph);
}, 60_000);

test("profiling.md: the suite passes against itself and fails on a new finding", () => {
  const file = out("suite.json");
  const write = (animated: string) => writeFileSync(file, JSON.stringify({
    prg: join(ROOT, "fixtures/findings/bin/Findings.prg"), baselines: "perf",
    scenarios: [{ name: "animated", script: animated }, { name: "idle", script: "wait 1s" }],
  }));
  write("set view.animate true; wait 1s");
  expect(mj("perf-suite", file, "--write").code).toBe(0);
  const again = mj("perf-suite", file);
  expect(again.text).toContain("all scenarios within their baselines");
  expect(again.code).toBe(0);
  write("wait 1s");
  const grown = mj("perf-suite", file);
  expect(grown.text).toContain("unchangedFrames  19 findings (was 0, limit 0)");
  expect(grown.code).toBe(1);
}, 120_000);
