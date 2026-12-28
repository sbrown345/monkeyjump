import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { loadApi } from "../api/apimir.ts";
import { lastSegment } from "../api/deviceapi.ts";
import { MODULE_PERMISSION } from "../api/lookup.ts";
import { buildAsync, type Diag } from "../build/build.ts";
import { withoutCommentsAndStrings } from "../build/slow.ts";
import { formatCrash, Session } from "../session.ts";
import { render, resolvePath } from "../sim/debug.ts";
import { loadProfile } from "../sim/profile.ts";
import { codeRows } from "../sim/prof.ts";

export interface EvalResult {
  ok: boolean;
  exitCode: 0 | 1 | 2 | 4;
  value?: string;
  watchMs?: number;
  exited?: boolean;
  log: string[];
  warnings: string[];
  errors: Diag[];
  crash?: string;
  screenshot?: string;
}

export interface EvalOptions {
  device: string;
  forMs?: number;
  out?: string;
  typecheck?: number;
}

const ALWAYS_IMPORTED = ["Application", "Graphics", "Lang", "System", "WatchUi"];
const SNIPPET_FILE = "Snippet.mc", VALUE_DEPTH = 3, DEFAULT_RUN_MS = 500;
const DECLARATION = /^\s*(?:(?:\([^)]*\)|public|private|static|hidden)\s*)*(?:function|class|module|enum|const|typedef|import|using)\b/;

const withStringsMasked = (source: string) => {
  const code = withoutCommentsAndStrings(source);
  return source.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, (found, at: number) => (found[0] === "/" ? code.slice(at, at + found.length) : "_".repeat(found.length)));
};

function endOfDeclaration(code: string, from: number): number {
  let depth = 0;
  for (let i = from; i < code.length; i++) {
    const c = code[i]!;
    if (c === "{" || c === "[" || c === "(") depth++;
    else if (c === "}" || c === "]" || c === ")") {
      depth--;
      if (!depth && c === "}" && !/^\s*;/.test(code.slice(i + 1))) return i + 1;
    } else if (c === ";" && !depth) return i + 1;
  }
  return code.length;
}

export function splitSnippet(source: string): { declarations: string; body: string } {
  const code = withoutCommentsAndStrings(source);
  let at = 0;
  while (DECLARATION.test(code.slice(at))) at = endOfDeclaration(code, at);
  return { declarations: source.slice(0, at), body: source.slice(at) };
}

const localTypes = (code: string) => new Set([...code.matchAll(/\b(?:class|module)\s+(\w+)/g)].map((m) => m[1]!));

function importsFor(code: string): string {
  const scopes = loadApi().scopes, modules: string[] = [], own = localTypes(code);
  const addModules = (scope: string) => {
    for (const [name, member] of Object.entries(scopes[scope] ?? {})) {
      if (member.kind !== "module" || own.has(name)) continue;
      const path = `${scope}.${name}`, used = new RegExp(`(?<![\\w.])${name}\\b`).test(code);
      if (used || (scope === "Toybox" && ALWAYS_IMPORTED.includes(name))) modules.push(path);
      addModules(path);
    }
  };
  addModules("Toybox");
  return modules.filter((path) => !new RegExp(`\\b(?:import|using)\\s+${path.replaceAll(".", "\\.")}\\s*;`).test(code)).map((path) => `import ${path}; `).join("");
}

const WATCH_APP_PERMISSION: Record<string, string> = { ...MODULE_PERMISSION, "Toybox.Complications": "ComplicationPublisher" };

function permissionsFor(code: string): string[] {
  const own = localTypes(code);
  const used = Object.entries(WATCH_APP_PERMISSION).filter(([path]) => !own.has(lastSegment(path)) && new RegExp(`\\b${lastSegment(path)}\\b`).test(code)).map(([, id]) => id);
  return [...new Set([...used, ...(/\(\s*[^)]*:background\b[^)]*\)/.test(code) ? ["Background"] : [])])];
}

function lastStatementAt(code: string): number {
  let depth = 0, start = 0;
  for (let i = 0; i < code.length; i++) {
    const c = code[i]!, rest = code.slice(i + 1);
    if ("{[(".includes(c)) depth++;
    else if ("}])".includes(c)) depth--;
    const endsBlock = c === "}" && STARTS_BLOCK.test(code.slice(start)) && !/^\s*(?:(?:else|catch|finally|while)\b|;)/.test(rest);
    if (!depth && rest.trim() && (c === ";" || endsBlock)) start = i + 1;
  }
  return start;
}

const GIVES_NOTHING = /^Object of type 'Void' does not match return type/;
const UNREACHABLE = "Statement is not reachable.";
const STARTS_BLOCK = /^\s*(?:if|for|while|do|switch|try)\b/;
const STARTS_STATEMENT = /^\s*(?:var|if|for|while|do|switch|try|throw|return|break|continue)\b/;
const ASSIGNS = /<<=|>>=|(?<![=!<>])=(?![=>])|\+\+|--/;

export function snippetSource(source: string, wantsValue: boolean): string {
  const { declarations, body } = splitSnippet(source), bare = withStringsMasked(body);
  const from = lastStatementAt(bare), at = from + bare.slice(from).search(/\S|$/), last = bare.slice(at).trimEnd().replace(/;$/, "");
  const answers = wantsValue && last.trim() !== "" && !STARTS_STATEMENT.test(last) && !ASSIGNS.test(last) && !last.includes(";");
  const run = answers ? `${body.slice(0, at)}return (${body.slice(at, at + last.length)}\n);` : `${body}\n${last.trim() && !bare.trimEnd().endsWith(";") && !(STARTS_BLOCK.test(last) && last.endsWith("}")) ? "; " : ""}${/^\s*(?:return|throw)\b/.test(last) ? "" : "return null; "}`;
  return `${importsFor(withoutCommentsAndStrings(source))}\n${declarations}function mjSnippet(dc as Graphics.Dc) as Lang.Object or Null { ${run} }\n`;
}

const APP = `import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;
var mjValue as Object or Null;
var mjFinished as Boolean = false;
class MjEvalApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() as [WatchUi.Views] or [WatchUi.Views, WatchUi.InputDelegates] { return [new MjEvalView()]; }
}
class MjEvalView extends WatchUi.View {
    var mStarted as Boolean = false;
    function initialize() { View.initialize(); }
    function onUpdate(dc as Graphics.Dc) as Void {
        if (mStarted) { return; }
        mStarted = true;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        $.mjValue = $.mjSnippet(dc);
        $.mjFinished = true;
    }
}
`;

function writeApp(dir: string, source: string, device: string, wantsValue: boolean) {
  for (const folder of ["source", "resources"]) mkdirSync(join(dir, folder), { recursive: true });
  const permissions = permissionsFor(withoutCommentsAndStrings(source)).map((id) => `<iq:uses-permission id="${id}"/>`).join("");
  const files = {
    "monkey.jungle": "project.manifest = manifest.xml\n",
    "manifest.xml": `<?xml version="1.0"?>\n<iq:manifest version="3" xmlns:iq="http://www.garmin.com/xml/connectiq"><iq:application id="a91c00000000000000000000000000e7" type="watch-app" name="@Strings.AppName" entry="MjEvalApp" launcherIcon="@Drawables.LauncherIcon" minApiLevel="1.0.0"><iq:products><iq:product id="${device}"/></iq:products><iq:permissions>${permissions}</iq:permissions><iq:languages/><iq:barrels/></iq:application></iq:manifest>\n`,
    "resources/resources.xml": `<resources><strings><string id="AppName">mj eval</string></strings><drawables><bitmap id="LauncherIcon" filename="icon.svg"/></drawables></resources>\n`,
    "resources/icon.svg": `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#fff"/></svg>\n`,
    "source/App.mc": APP,
    [`source/${SNIPPET_FILE}`]: snippetSource(source, wantsValue),
  };
  for (const [file, text] of Object.entries(files)) writeFileSync(join(dir, file), text);
}

function placedIn(source: string): (d: Diag) => Diag {
  const lines = source.trimEnd().split("\n").length;
  return ({ col, ...d }) => (d.file && basename(d.file) === SNIPPET_FILE ? { ...d, file: "snippet", line: Math.min(d.line! - 1, lines) } : { ...d, col });
}
const snippetLines = (text: string) => text.split("\n").filter((line) => !/^\s+- MjEval/.test(line)).join("\n").replace(/(?:[\w./-]*\/)?Snippet\.mc:(\d+)/g, (_, line: string) => `snippet:${Number(line) - 1}`).replaceAll("globals.mjSnippet", "snippet").replaceAll("mjSnippet", "snippet");

export async function evaluate(source: string, o: EvalOptions): Promise<EvalResult> {
  const dir = mkdtempSync(join(tmpdir(), "mj-eval-"));
  try {
    const build = (wantsValue: boolean) => {
      writeApp(dir, source, o.device, wantsValue);
      return buildAsync(dir, { device: o.device, out: join(dir, "bin", "Eval.prg"), typecheck: o.typecheck });
    };
    let built = await build(true);
    if (!built.ok && built.errors.some((e) => GIVES_NOTHING.test(e.message))) built = await build(false);
    if (!built.ok) return { ok: false, exitCode: 1, log: [], warnings: [], errors: built.errors.length ? built.errors.map(placedIn(source)) : [{ message: built.raw }] };
    const session = new Session(built.prg, { deviceId: o.device, logFile: false, profileCode: true }).start();
    if (!session.sim.crash) session.sim.runFor(o.forMs ?? DEFAULT_RUN_MS);
    return report(session, built.warnings.filter((w) => w.message !== UNREACHABLE).map(placedIn(source)), o);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function report(session: Session, buildWarnings: Diag[], o: EvalOptions): EvalResult {
  const { sim } = session, finished = resolvePath(sim, "$.mjFinished") === true;
  const profile = sim.vm.codeProfile;
  const rows = profile ? codeRows(sim.prg, profile, "line", 1000).filter((row) => row.key.includes(`/${SNIPPET_FILE}:`)) : [];
  const crash = sim.crash ? snippetLines(formatCrash(sim.crash)) : finished || sim.exited ? undefined : "the snippet hasn't finished: raise --for";
  return {
    ok: !crash,
    exitCode: !crash ? 0 : sim.crash?.kind === "Not Implemented in mj" ? 4 : 2,
    value: finished ? render(sim.vm, resolvePath(sim, "$.mjValue"), VALUE_DEPTH) : undefined,
    watchMs: rows.length ? rows.reduce((sum, row) => sum + row.totalMs, 0) : undefined,
    exited: sim.exited && !crash ? true : undefined,
    log: sim.log.slice(0, sim.log.length - (sim.crash ? sim.crash.stack.length + 1 : 0)).map((l) => l.text),
    warnings: [...buildWarnings.filter((w) => w.file === "snippet").map((w) => `line ${w.line}: ${w.message}`), ...sim.warnings.map((w) => snippetLines(`[${w.kind}] ${w.text}`))],
    errors: [],
    crash,
    screenshot: o.out && !sim.crash ? (session.shot(o.out), o.out) : undefined,
  };
}

export function formatEval(r: EvalResult, device: string): string {
  const out = [...r.log];
  if (r.value !== undefined) out.push(`= ${r.value}`);
  for (const w of r.warnings) out.push(`warning ${w}`);
  if (r.crash) out.push(r.crash);
  if (r.exited) out.push("the snippet closed the app");
  if (!r.errors.length) out.push(r.watchMs === undefined ? "mj can't tell how long the snippet took" : `${r.watchMs.toFixed(2)} ms on the ${loadProfile(device).name}`);
  if (r.screenshot) out.push(`screenshot ${r.screenshot}`);
  return out.join("\n");
}
