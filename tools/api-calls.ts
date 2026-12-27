// Calls Garmin's API from one app per row of APPS and compares each answer with the one Garmin's simulator gave.
//   bun tools/api-calls.ts [group ...]            mj against the saved answers
//   bun tools/api-calls.ts --garmin group ...     ask Garmin's simulator again and save what it says
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import { Session } from "../src/session.ts";
import { DEFAULT_DEVICE, sdkPath } from "../src/sim/profile.ts";
import { killMonkeydo, printedLines, restartGarminSim, withGarmin } from "../src/tools/diff.ts";
import { ensureGarminSim } from "../src/tools/garmin-sim.ts";

const ROOT = join(import.meta.dir, "..");
const FIXTURE = join(ROOT, "fixtures/api-calls");
const SAVED = join(FIXTURE, "calls.json");

export interface Call {
  call: string;
  garmin: string;
  mj?: string;
  why?: string;
}
type AppName = keyof typeof APPS;
type Saved = Record<AppName, Record<string, Call[]>>;

const ALL_PERMISSIONS = ["Ant", "AudioInput", "AudioOutput", "Background", "BluetoothLowEnergy", "Communications", "ComplicationPublisher", "Fit", "FitContributor", "Notifications", "PersistedContent", "Positioning", "Sensor", "SensorHistory", "SensorLogging", "UserProfile"];
const APPS = {
  app: { type: "watch-app", permissions: ALL_PERMISSIONS, helpers: true },
  noPermissions: { type: "watch-app", permissions: [] as string[], helpers: true },
  watchFace: { type: "watchface", permissions: ["SensorHistory", "UserProfile"], helpers: false },
  publisher: { type: "watch-app", permissions: ["ComplicationPublisher"], helpers: true },
};
const WATCH_FACE_MODULES = ["Activity", "ActivityMonitor", "Application", "Application.Storage", "Graphics", "Lang", "Math", "SensorHistory", "StringUtil", "System", "Time", "UserProfile", "WatchUi", "Weather"];
const APP_MODULES = [...WATCH_FACE_MODULES, "ActivityRecording", "Ant", "Application.Properties", "Attention", "Audio", "Background", "BluetoothLowEnergy", "Communications", "Complications", "Cryptography", "FitContributor", "Notifications", "PersistedContent", "Position", "ScanCode", "Sensor", "SensorLogging", "Test", "Time.Gregorian", "Timer"];
const CALLS_PER_FUNCTION = 40;
const CALLS_PER_TICK = 8;
const LONGEST_RUN_MS = 60_000;

export const load = (): Saved => JSON.parse(readFileSync(SAVED, "utf8"));

function save(all: Saved) {
  const group = ([name, calls]: [string, Call[]]) => `    ${JSON.stringify(name)}: [\n${calls.map((c) => `      ${JSON.stringify(c)}`).join(",\n")}\n    ]`;
  const app = ([name, groups]: [string, Record<string, Call[]>]) => `  ${JSON.stringify(name)}: {\n${Object.entries(groups).map(group).join(",\n")}\n  }`;
  writeFileSync(SAVED, `{\n${Object.entries(all).map(app).join(",\n")}\n}\n`);
}

function writeApp(dir: string, name: AppName, calls: string[]) {
  const { type, permissions, helpers } = APPS[name];
  const isFace = type === "watchface";
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(join(dir, "source"), { recursive: true });
  cpSync(join(FIXTURE, "resources"), join(dir, "resources"), { recursive: true });
  const ownResources = join(FIXTURE, name);
  if (existsSync(ownResources)) cpSync(ownResources, join(dir, "resources", name), { recursive: true });
  const imports = (isFace ? WATCH_FACE_MODULES : APP_MODULES).map((m) => `import Toybox.${m};\n`).join("");
  for (const file of ["Show.mc", ...(helpers ? ["Helpers.mc"] : [])]) writeFileSync(join(dir, "source", file), (file === "Show.mc" ? "" : imports) + readFileSync(join(FIXTURE, file), "utf8"));
  const background = permissions.includes("Background") ? "(:background) " : "";
  const permissionTags = permissions.map((p) => `<iq:uses-permission id="${p}"/>`).join("");
  writeFileSync(join(dir, "monkey.jungle"), "project.manifest = manifest.xml\nproject.typecheck = 0\nproject.optimization = 0\n");
  writeFileSync(
    join(dir, "manifest.xml"),
    `<?xml version="1.0"?>\n<iq:manifest version="3" xmlns:iq="http://www.garmin.com/xml/connectiq"><iq:application id="a91c000000000000000000000000000${Object.keys(APPS).indexOf(name)}" type="${type}" name="@Strings.AppName" entry="ApiApp" launcherIcon="@Drawables.LauncherIcon" minApiLevel="5.0.0"><iq:products><iq:product id="${DEFAULT_DEVICE}"/></iq:products><iq:permissions>${permissionTags}</iq:permissions><iq:languages><iq:language>eng</iq:language></iq:languages><iq:barrels/></iq:application></iq:manifest>\n`,
  );
  const body = (call: string) => (/\breturn\b/.test(call) ? `${call.replace(/;\s*$/, "")};` : `return d(${call});`);
  const chunks = Array.from({ length: Math.ceil(calls.length / CALLS_PER_FUNCTION) }, (_, c) => calls.slice(c * CALLS_PER_FUNCTION, (c + 1) * CALLS_PER_FUNCTION));
  writeFileSync(
    join(dir, "source", "App.mc"),
    `${imports}
${background}class ApiApp extends Application.AppBase { function initialize() { AppBase.initialize(); } function getInitialView() { return [new ApiView()]; } }
${background}class BgService extends System.ServiceDelegate { function initialize() { ServiceDelegate.initialize(); } }
var gView = null; var gDc = null; var gBuf = null;
class ApiView extends WatchUi.View {
  var mT = null; var mAt = 0; var mEnd = ${calls.length};
  function initialize() { View.initialize(); $.gView = self; }
  function onShow() {
    if (mT != null) { return; }
    var at = Storage.getValue("__at"), end = Storage.getValue("__end");
    if (at != null) { mAt = at; }
    if (end != null) { mEnd = end; }
    ${isFace ? "mT = 1; while (true) { tick(); }" : "mT = new Timer.Timer(); mT.start(method(:tick), 50, true);"}
  }
  function tick() as Void {
    for (var n = 0; n < ${CALLS_PER_TICK}; n++) {
      if (mAt >= mEnd) { Storage.deleteValue("__at"); System.println("#done"); System.exit(); }
      var i = mAt;
      mAt++;
      Storage.setValue("__at", mAt);
      System.println("#" + i);
      var answer;
      try { answer = "= " + call(i); } catch (e) { answer = "! " + $.ex(e) + " " + e.getErrorMessage(); }
      System.println(answer);
    }
  }
  function call(i) { switch (i / ${CALLS_PER_FUNCTION}) { ${chunks.map((_, c) => `case ${c}: return $.calls${c}(i);`).join(" ")} } return null; }
}
${chunks.map((part, c) => `function calls${c}(i) { switch (i) { ${part.map((_, j) => `case ${c * CALLS_PER_FUNCTION + j}: return call${c * CALLS_PER_FUNCTION + j}();`).join(" ")} } return null; }`).join("\n")}
${calls.map((call, i) => `function call${i}() { ${body(call)} }`).join("\n")}
`,
  );
}

export function buildApp(name: AppName, calls: string[], dir = join(ROOT, "out/api-calls", name)): string {
  writeApp(dir, name, calls);
  const prg = join(dir, "bin/Api.prg");
  const built = buildCold(dir, { out: prg });
  if (!built.ok) throw new Error(built.raw);
  return prg;
}

const CRASH_NOISE = /^(#from|Stack:|\s*- |Encountered|Time:|Part-|Firmware|Language|ConnectIQ|Filename|Appname|Store-Id|\s+at |Details:|Error: Unhandled Exception)/;

function readAnswersUntilDone(lines: string[], into: Map<number, string>): boolean {
  let at = -1;
  const answer: string[] = [];
  const finish = () => {
    if (at >= 0) into.set(at, answer.join("|") || "no answer");
    answer.length = 0;
  };
  for (const line of lines) {
    if (line === "#done") {
      finish();
      return true;
    }
    const start = /^#(\d+)$/.exec(line);
    if (start) {
      finish();
      at = Number(start[1]);
    } else if (!CRASH_NOISE.test(line)) answer.push(line);
  }
  finish();
  return false;
}

export function answersInMj(prg: string, from: number, end: number): string[] {
  const answers = new Map<number, string>();
  for (let at = from; at < end; ) {
    const { sim } = new Session(prg, { storage: { __at: at, __end: end } }).start();
    sim.runFor(LONGEST_RUN_MS);
    const { crash } = sim;
    const printed = sim.log.map((l) => l.text).filter((l) => !crash || !l.startsWith(`${crash.kind}: `));
    if (crash) printed.push(`Error: ${crash.kind}`);
    if (readAnswersUntilDone(printed, answers)) break;
    at = Math.max(at, ...answers.keys()) + 1;
  }
  return Array.from({ length: end - from }, (_, i) => answers.get(from + i) ?? "no answer");
}

const QUIET_BEFORE_FIRST_LINE_MS = 25_000;
const QUIET_AFTER_A_LINE_MS = 8_000;

async function launchInGarmin(prg: string): Promise<string[]> {
  const run = spawn(`${sdkPath()}/bin/monkeydo`, [prg, DEFAULT_DEVICE]);
  let out = "", changedAt = Date.now();
  const add = (chunk: Buffer) => {
    out += chunk;
    changedAt = Date.now();
  };
  run.stdout.on("data", add);
  run.stderr.on("data", add);
  while (!/#done|Error:[^\n]*\n[^]*(Stack:|Encountered)/.test(out) && Date.now() - changedAt < (out ? QUIET_AFTER_A_LINE_MS : QUIET_BEFORE_FIRST_LINE_MS)) await Bun.sleep(50);
  await Bun.sleep(400);
  run.kill();
  killMonkeydo();
  await Bun.sleep(300);
  return printedLines(out).filter((l) => l.trim() !== "");
}

const EMPTY_LAUNCHES_BEFORE_GIVING_UP = 5;

const answersInGarmin = (prg: string, count: number) =>
  withGarmin(async () => {
    await ensureGarminSim();
    const answers = new Map<number, string>();
    for (let empty = 0; empty < EMPTY_LAUNCHES_BEFORE_GIVING_UP; ) {
      const lines = await launchInGarmin(prg);
      if (lines.length) {
        empty = 0;
        if (readAnswersUntilDone(lines, answers)) return Array.from({ length: count }, (_, i) => answers.get(i) ?? "no answer");
      } else {
        empty++;
        await restartGarminSim();
      }
    }
    throw new Error(`Garmin's simulator printed nothing in ${EMPTY_LAUNCHES_BEFORE_GIVING_UP} launches in a row; it had answered ${answers.size} of ${count} calls`);
  });

export interface Difference { app: string; group: string; at: number; call: string; expected: string; got: string }

export function compareApp(name: AppName, groups: Record<string, Call[]>, prg: string): Difference[] {
  let from = 0;
  return Object.entries(groups).flatMap(([group, calls]) => {
    const answers = answersInMj(prg, from, (from += calls.length));
    return calls.flatMap(({ call, garmin, mj }, at) => (answers[at] === (mj ?? garmin) ? [] : [{ app: name, group, at, call, expected: mj ?? garmin, got: answers[at]! }]));
  });
}

export const appNames = Object.keys(APPS) as AppName[];

if (import.meta.main) {
  const args = process.argv.slice(2), wanted = args.filter((a) => !a.startsWith("--"));
  const all = load();
  if (!existsSync(SAVED)) throw new Error(`no ${SAVED}`);
  for (const name of appNames) {
    const groups = Object.fromEntries(Object.entries(all[name]).filter(([g]) => !wanted.length || wanted.includes(g)));
    if (!Object.keys(groups).length) continue;
    if (args.includes("--garmin")) {
      if (!wanted.length) throw new Error("name the groups to ask Garmin's simulator again");
      for (const [group, calls] of Object.entries(groups)) {
        const answers = await answersInGarmin(buildApp(name, calls.map((c) => c.call), join(ROOT, "out/api-calls", group)), calls.length);
        calls.forEach((c, i) => (c.garmin = answers[i]!));
      }
      save(all);
    }
    const calls = Object.values(groups).flat();
    const differences = compareApp(name, groups, buildApp(name, calls.map((c) => c.call)));
    for (const { group, at, call, expected, got } of differences) console.log(`${group} ${at}  ${call}\n   expected ${expected}\n   mj       ${got}`);
    console.log(`${name}: ${calls.length - differences.length} of ${calls.length} as expected, ${calls.filter((c) => c.mj !== undefined).length} of them known differences from Garmin's simulator`);
  }
}
