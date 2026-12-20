import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { join } from "node:path";
import { buildAsync } from "../build/build.ts";
import { ROOT } from "../probe/gen.ts";
import { Session } from "../session.ts";
import { DEFAULT_DEVICE, sdkPath } from "../sim/profile.ts";
import { killMonkeydo, restartGarminSim, withGarmin } from "./diff.ts";
import { ensureGarminSim } from "./garmin-sim.ts";

function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    f: next,
    int: (n: number) => Math.floor(next() * n),
    pick: <T,>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)]!,
    chance: (p: number) => next() < p,
  };
}
type Rng = ReturnType<typeof rng>;

// ---------------------------------------------------------------- terms
// A tree, so a failing case can be shrunk to one of its parts.
type T = "N" | "L" | "F" | "D" | "C" | "S" | "B" | "A" | "H" | "Y" | "Z" | "any";
interface Term { t: T; s: string; kids: Term[] }
const term = (t: T, s: string, kids: Term[] = []): Term => ({ t, s, kids });
// u() hides a literal from the compiler's constant folding, so the VM does the work.
const lit = (t: T, s: string) => term(t, `u(${s})`);

const LEAVES: Record<string, string[]> = {
  N: ["0", "1", "-1", "2", "3", "7", "-7", "10", "255", "256", "1000", "65536", "12345", "-100", "2147483647", "(-2147483647 - 1)", "31", "32", "33"],
  L: ["0l", "1l", "-1l", "5l", "-3l", "4294967296l", "9007199254740993l", "9223372036854775807l", "(-9223372036854775807l - 1l)", "1000000000000l", "64l"],
  F: ["0.0", "-0.0", "0.5", "-2.5", "2.5", "1.5", "0.1", "3.14159", "100.0", "1.0e10", "1.0e-7", "123456.789", "16777217.0", "0.3", "2.0", "-1.0"],
  D: ["0.0d", "0.5d", "-2.5d", "0.1d", "1.0e30d", "3.141592653589793d", "1.0e-30d", "2.0d", "123456789.123456789d", "-0.0d"],
  C: ["'a'", "'Z'", "'0'", "' '", "'z'", "'A'", "'9'", "'~'"],
  S: ['""', '"a"', '"abc"', '"Hello World"', '"12"', '"-3.5"', '"0x1F"', '" 7 "', '"1e3"', '"abc123"', '"ABC"', '"a,b,c"', '"007"', '"-0"', '"3.0"', '"12abc"', '"  "', '"true"'],
  B: ["true", "false"],
  Y: [":foo", ":bar", ":a"],
};
const FMT = ['"%d"', '"%5d"', '"%05d"', '"%-5d"', '"%+d"', '"%x"', '"%X"', '"%o"', '"%.2f"', '"%f"', '"%.0f"', '"%e"', '"%.3e"', '"%8.3f"', '"%s"', '"%i"', '"%u"', '"%%"', '"%.10f"', '"%g"', '"x%dy"'];
const SMALL = ["0", "1", "2", "3", "5", "-1", "10"]; // indices, counts, bases
const NONZERO_N = ["1", "-1", "2", "3", "7", "-7", "10", "256", "65536", "-100"];

function gen(r: Rng, t: T, d: number): Term {
  const leaf = (k: string) => lit(t, r.pick(LEAVES[k]!));
  const small = () => lit("N", r.pick(SMALL));
  const n = (dd = d - 1) => gen(r, "N", dd);
  const deep = d > 0 && r.chance(0.7);
  switch (t) {
    case "N": {
      if (!deep) return leaf("N");
      const k = r.int(14);
      const a = n();
      if (k < 4) { const op = r.pick(["+", "-", "*", "&", "|", "^"]); const b = n(); return term("N", `(${a.s} ${op} ${b.s})`, [a, b]); }
      if (k < 5) { const op = r.pick(["/", "%"]); const b = lit("N", r.pick(NONZERO_N)); return term("N", `(${a.s} ${op} ${b.s})`, [a, b]); }
      if (k < 6) { const op = r.pick(["<<", ">>"]); const b = lit("N", r.pick(["0", "1", "3", "16", "31", "32", "33", "-1"])); return term("N", `(${a.s} ${op} ${b.s})`, [a, b]); }
      if (k < 7) return term("N", `(${r.pick(["-", "~"])}${a.s})`, [a]);
      if (k < 8) return term("N", `${a.s}.abs()`, [a]);
      if (k < 9) { const f = gen(r, r.pick(["F", "D", "L"] as T[]), d - 1); return term("N", `${f.s}.toNumber()`, [f]); }
      if (k < 10) { const s = gen(r, "S", d - 1); return term("N", `${s.s}.length()`, [s]); }
      if (k < 11) { const a2 = gen(r, "A", d - 1); return term("N", `${a2.s}.size()`, [a2]); }
      if (k < 12) { const c = gen(r, "C", d - 1); return term("N", `${c.s}.toNumber()`, [c]); }
      if (k < 13) { const f = gen(r, "F", d - 1); return term("N", `Math.round(${f.s}).toNumber()`, [f]); }
      { const b = gen(r, "B", d - 1); const x = n(); return term("N", `(${b.s} ? ${a.s} : ${x.s})`, [b, a, x]); }
    }
    case "L": {
      if (!deep) return leaf("L");
      const k = r.int(7);
      const a = gen(r, "L", d - 1);
      if (k < 3) { const op = r.pick(["+", "-", "*", "&", "|", "^"]); const b = r.chance(0.5) ? gen(r, "L", d - 1) : n(); return term("L", `(${a.s} ${op} ${b.s})`, [a, b]); }
      if (k < 4) { const op = r.pick(["/", "%"]); const b = lit("L", r.pick(["3l", "-7l", "1000l", "2l"])); return term("L", `(${a.s} ${op} ${b.s})`, [a, b]); }
      if (k < 5) { const b = lit("N", r.pick(["1", "31", "32", "33", "63", "64"])); const op = r.pick(["<<", ">>"]); return term("L", `(${a.s} ${op} ${b.s})`, [a, b]); }
      if (k < 6) { const x = n(); return term("L", `${x.s}.toLong()`, [x]); }
      return term("L", `${a.s}.abs()`, [a]);
    }
    case "F": {
      if (!deep) return leaf("F");
      const k = r.int(9);
      const a = gen(r, "F", d - 1);
      if (k < 3) { const op = r.pick(["+", "-", "*", "/"]); const b = r.chance(0.6) ? gen(r, "F", d - 1) : n(); return term("F", `(${a.s} ${op} ${b.s})`, [a, b]); }
      if (k < 4) { const x = n(); return term("F", `${x.s}.toFloat()`, [x]); }
      if (k < 5) return term("F", `${a.s}.abs()`, [a]);
      if (k < 6) return term("F", `(-${a.s})`, [a]);
      if (k < 7) { const fn = r.pick(["sqrt", "sin", "cos", "floor", "ceil", "round", "ln", "acos", "atan"]); return term("F", `Math.${fn}(${a.s})`, [a]); }
      if (k < 8) { const b = gen(r, "F", d - 1); return term("F", `Math.pow(${a.s}, ${b.s})`, [a, b]); }
      { const b = gen(r, "F", d - 1); return term("F", `Math.atan2(${a.s}, ${b.s})`, [a, b]); }
    }
    case "D": {
      if (!deep) return leaf("D");
      const k = r.int(5);
      const a = gen(r, "D", d - 1);
      if (k < 2) { const op = r.pick(["+", "-", "*", "/"]); const b = gen(r, r.pick(["D", "F", "N", "L"] as T[]), d - 1); return term("D", `(${a.s} ${op} ${b.s})`, [a, b]); }
      if (k < 3) { const x = gen(r, r.pick(["N", "F", "L"] as T[]), d - 1); return term("D", `${x.s}.toDouble()`, [x]); }
      if (k < 4) return term("D", `${a.s}.abs()`, [a]);
      return term("D", `Math.sqrt(${a.s})`, [a]);
    }
    case "C": {
      if (!deep) return leaf("C");
      const k = r.int(4);
      const c = gen(r, "C", d - 1);
      if (k < 1) return term("C", `${c.s}.toUpper()`, [c]);
      if (k < 2) return term("C", `${c.s}.toLower()`, [c]);
      if (k < 3) { const x = lit("N", r.pick(["1", "2", "-1", "25"])); return term("C", `(${c.s} + ${x.s})`, [c, x]); }
      { const x = lit("N", r.pick(["65", "97", "48", "126", "32", "223", "8364"])); return term("C", `${x.s}.toChar()`, [x]); }
    }
    case "S": {
      if (!deep) return leaf("S");
      const k = r.int(13);
      const s = gen(r, "S", d - 1);
      if (k < 3) { const b = gen(r, r.pick(["S", "N", "F", "C", "L", "D", "B", "A"] as T[]), d - 1); return term("S", `(${s.s} + ${b.s})`, [s, b]); }
      if (k < 4) { const x = gen(r, r.pick(["N", "F", "C", "L", "D", "B", "A", "H", "Y"] as T[]), d - 1); return term("S", `${x.s}.toString()`, [x]); }
      if (k < 6) { const x = gen(r, r.pick(["N", "F", "L", "D"] as T[]), d - 1); const f = r.pick(FMT); return term("S", `${x.s}.format(${f})`, [x]); }
      if (k < 7) { const a = small(), b = small(); return term("S", `${s.s}.substring(${a.s}, ${b.s})`, [s, a, b]); }
      if (k < 8) return term("S", `${s.s}.toUpper()`, [s]);
      if (k < 9) return term("S", `${s.s}.toLower()`, [s]);
      if (k < 10) { const x = gen(r, "N", d - 1); return term("S", `(${x.s} + ${s.s})`, [x, s]); }
      if (k < 11) { const c = gen(r, "C", d - 1); return term("S", `(${c.s} + ${s.s})`, [c, s]); }
      if (k < 12) { const a = gen(r, "A", d - 1); return term("S", `${a.s}.toString()`, [a]); }
      { const f = r.pick(['"$1$"', '"[$1$]"', '"$1$-$1$"', '"a$2$b"', '"$1$"']); const a = gen(r, r.pick(["N", "F", "S", "L"] as T[]), d - 1); return term("S", `Lang.format(${f}, [${a.s}])`, [a]); }
    }
    case "B": {
      if (!deep) return leaf("B");
      const k = r.int(9);
      if (k < 3) {
        const ty = r.pick(["N", "F", "L", "D", "C"] as T[]), ty2 = r.pick([ty, "N", "F"] as T[]);
        const a = gen(r, ty, d - 1), b = gen(r, ty2, d - 1), op = r.pick(["<", ">", "<=", ">=", "==", "!="]);
        return term("B", `(${a.s} ${op} ${b.s})`, [a, b]);
      }
      if (k < 4) { const a = gen(r, r.pick(["S", "A", "H", "Y", "B", "N", "Z"] as T[]), d - 1), b = gen(r, r.pick(["S", "A", "H", "Y", "N", "Z"] as T[]), d - 1); return term("B", `(${a.s} ${r.pick(["==", "!="])} ${b.s})`, [a, b]); }
      if (k < 5) { const a = gen(r, "B", d - 1), b = gen(r, "B", d - 1); return term("B", `(${a.s} ${r.pick(["&&", "||", "&", "|", "^"])} ${b.s})`, [a, b]); }
      if (k < 6) { const a = gen(r, "B", d - 1); return term("B", `(!${a.s})`, [a]); }
      if (k < 7) { const a = gen(r, r.pick(["N", "F", "L", "D", "C", "S", "A", "H", "B", "Z", "Y"] as T[]), d - 1); const cls = r.pick(["Number", "Long", "Float", "Double", "Char", "String", "Array", "Dictionary", "Boolean", "Symbol", "Object"]); return term("B", `(${a.s} instanceof ${cls})`, [a]); }
      if (k < 8) { const a = gen(r, r.pick(["N", "F", "S", "A", "H", "C", "L"] as T[]), d - 1); return term("B", `(${a.s} has :${r.pick(["abs", "size", "toUpper", "length", "format", "keys", "toNumber", "nope"])})`, [a]); }
      { const a = gen(r, r.pick(["S", "N", "F", "A", "C", "L", "D"] as T[]), d - 1), b = gen(r, r.pick(["S", "N", "F", "A", "C", "L", "D"] as T[]), d - 1); return term("B", `${a.s}.equals(${b.s})`, [a, b]); }
    }
    case "A": {
      if (!deep) return term("A", `u(${r.pick(["[1, 2, 3]", "[]", '["a", 1, 2.5]', "[[1], [2, 3]]", "[null, true]", "[3, 1, 2]", "['x', 5l]"])})`);
      const k = r.int(7);
      if (k < 2) { const xs = Array.from({ length: r.int(4) }, () => gen(r, r.pick(["N", "S", "F", "C", "B", "L", "Z", "A"] as T[]), d - 1)); return term("A", `[${xs.map((x) => x.s).join(", ")}]`, xs); }
      const a = gen(r, "A", d - 1);
      if (k < 3) { const x = small(), y = small(); return term("A", `${a.s}.slice(${x.s}, ${y.s})`, [a, x, y]); }
      if (k < 4) return term("A", `${a.s}.reverse()`, [a]);
      if (k < 5) { const s = gen(r, "S", d - 1); return term("A", `${s.s}.${r.pick(["toCharArray", "toUtf8Array"])}()`, [s]); }
      if (k < 6) { const h = gen(r, "H", d - 1); return term("A", `${h.s}.${r.pick(["keys", "values"])}()`, [h]); }
      { const b = gen(r, "A", d - 1); return term("A", `(${a.s}.addAll(${b.s}))`, [a, b]); }
    }
    case "H": {
      if (!deep) return term("H", `u(${r.pick(['{1 => "a", "b" => 2}', "{}", "{:k => 3}", '{"x" => [1], 2.5 => null}', "{1 => 1, 2 => 2, 3 => 3, 4 => 4}", "{0 => 0, 5 => 1, 10 => 2, 6 => 3, 1 => 4, 11 => 5}"])})`);
      // (no Long or Double keys: their order follows heap handles on Garmin)
      const ks = Array.from({ length: 1 + r.int(6) }, () => gen(r, r.pick(["N", "S", "C", "Y", "B"] as T[]), 0));
      const vs = ks.map(() => gen(r, r.pick(["N", "S", "F", "A", "Z"] as T[]), d - 1));
      return term("H", `{${ks.map((k, i) => `${k.s} => ${vs[i]!.s}`).join(", ")}}`, [...ks, ...vs]);
    }
    case "Y": return leaf("Y");
    case "Z": return term("Z", "u(null)");
    default: {
      // values of any type, from calls that may return null or another type
      const k = r.int(8);
      if (k < 1) { const s = gen(r, "S", d - 1); return term("any", `${s.s}.toNumber()`, [s]); }
      if (k < 2) { const s = gen(r, "S", d - 1); return term("any", `${s.s}.toFloat()`, [s]); }
      if (k < 3) { const s = gen(r, "S", d - 1), b = lit("N", r.pick(["2", "8", "10", "16", "36"])); return term("any", `${s.s}.toNumberWithBase(${b.s})`, [s, b]); }
      if (k < 4) { const s = gen(r, "S", d - 1), x = gen(r, "S", d - 1); return term("any", `${s.s}.find(${x.s})`, [s, x]); }
      if (k < 5) { const a = gen(r, "A", d - 1), x = gen(r, r.pick(["N", "S", "F"] as T[]), d - 1); return term("any", `${a.s}.indexOf(${x.s})`, [a, x]); }
      if (k < 6) { const h = gen(r, "H", d - 1), x = gen(r, r.pick(["N", "S", "C", "Y"] as T[]), 0); return term("any", `${h.s}.get(${x.s})`, [h, x]); }
      if (k < 7) { const s = gen(r, "S", d - 1); return term("any", `${s.s}.toLong()`, [s]); }
      // Longs, Doubles, Arrays and Dictionaries hash by heap handle on Garmin
      { const x = gen(r, r.pick(["N", "F", "S", "C", "B", "Y"] as T[]), d - 1); return term("any", `${x.s}.hashCode()`, [x]); }
    }
  }
}

// Every type a case may produce, weighted toward the ones with most edges.
const CASE_TYPES: T[] = ["N", "N", "L", "F", "F", "D", "C", "S", "S", "S", "B", "B", "A", "H", "any", "any"];

// Some cases mix types on purpose (risky: these are often fatal).
function risky(r: Rng): Term {
  const ts: T[] = ["N", "L", "F", "D", "C", "S", "B", "A", "H", "Y", "Z"];
  const a = gen(r, r.pick(ts), 1), b = gen(r, r.pick(ts), 1);
  const op = r.pick(["+", "-", "*", "/", "%", "&", "<", "==", "<<"]);
  return term("any", `(${a.s} ${op} ${b.s})`, [a, b]);
}

const PRELUDE = `import Toybox.Application;
import Toybox.Lang;
import Toybox.Math;
import Toybox.StringUtil;
import Toybox.System;
import Toybox.WatchUi;

class FuzzApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() {
        runCases();
        return [new WatchUi.View()];
    }
}

function u(x) { return x; }

function ty(x) as String {
    if (x == null) { return "Null"; }
    if (x instanceof Lang.Number) { return "Number"; }
    if (x instanceof Lang.Long) { return "Long"; }
    if (x instanceof Lang.Float) { return "Float"; }
    if (x instanceof Lang.Double) { return "Double"; }
    if (x instanceof Lang.Char) { return "Char"; }
    if (x instanceof Lang.String) { return "String"; }
    if (x instanceof Lang.Boolean) { return "Boolean"; }
    if (x instanceof Lang.Array) { return "Array"; }
    if (x instanceof Lang.Dictionary) { return "Dictionary"; }
    if (x instanceof Lang.Symbol) { return "Symbol"; }
    return "Object";
}

function exName(e) as String {
    if (e instanceof Lang.InvalidValueException) { return "InvalidValueException"; }
    if (e instanceof Lang.UnexpectedTypeException) { return "UnexpectedTypeException"; }
    if (e instanceof Lang.ValueOutOfBoundsException) { return "ValueOutOfBoundsException"; }
    if (e instanceof Lang.InvalidOptionsException) { return "InvalidOptionsException"; }
    return "Exception";
}
`;

function program(cases: { id: number; t: Term }[]): string {
  const fns = cases.map((c) => `function c${c.id}() {\n    return ${c.t.s};\n}`).join("\n");
  // Runners of 40 cases each: every try's variables count toward a
  // method's 255 locals.
  const chunks: string[] = [];
  for (let i = 0; i < cases.length; i += 40) {
    const calls = cases
      .slice(i, i + 40)
      .map((c) => `    try { var r = c${c.id}(); System.println("#${c.id} " + ty(r) + " " + r); } catch (e) { System.println("#${c.id} EXC " + exName(e) + " " + e.getErrorMessage()); }`)
      .join("\n");
    chunks.push(`function run${i / 40}() as Void {\n${calls}\n}`);
  }
  return `${PRELUDE}\n${fns}\n\n${chunks.join("\n\n")}\n\nfunction runCases() as Void {\n${chunks.map((_, i) => `    run${i}();`).join("\n")}\n    System.println("#END");\n}\n`;
}

const FUZZ_DIR = join(ROOT, "out", "fuzz");
const PROJ = join(FUZZ_DIR, "proj");

function setupProject(device: string) {
  mkdirSync(join(PROJ, "source"), { recursive: true });
  if (!existsSync(join(PROJ, "resources"))) cpSync(join(ROOT, "fixtures", "semantics", "resources"), join(PROJ, "resources"), { recursive: true });
  writeFileSync(join(PROJ, "monkey.jungle"), "project.manifest = manifest.xml\nproject.typecheck = 0\n");
  writeFileSync(
    join(PROJ, "manifest.xml"),
    `<?xml version="1.0"?>
<iq:manifest version="3" xmlns:iq="http://www.garmin.com/xml/connectiq">
    <iq:application id="f0220a1b2c3d4e5f60718293a4b5c6d7" type="watch-app" name="@Strings.AppName" entry="FuzzApp" launcherIcon="@Drawables.LauncherIcon" minApiLevel="5.0.0">
        <iq:products><iq:product id="${device}"/></iq:products>
        <iq:permissions/>
        <iq:languages><iq:language>eng</iq:language></iq:languages>
        <iq:barrels/>
    </iq:application>
</iq:manifest>
`,
  );
}

// Build; drop cases the compiler rejects (by the error's line) and retry.
async function buildCases(cases: { id: number; t: Term }[], device: string): Promise<{ prg: string; cases: { id: number; t: Term }[]; rejected: { id: number; t: Term; why: string }[] }> {
  setupProject(device);
  const rejected: { id: number; t: Term; why: string }[] = [];
  let cs = cases;
  for (let attempt = 0; attempt < 8; attempt++) {
    const src = program(cs);
    writeFileSync(join(PROJ, "source", "Fuzz.mc"), src);
    const prg = join(PROJ, "bin", "Fuzz.prg");
    dbg(`build ${cs.length} cases`);
    const b = await withDeadline(buildAsync(PROJ, { device, out: prg }), 60_000, async () => {
      dbg("warm build stuck: restarting it cold");
      spawnSync("pkill", ["-f", "MonkeycDaemon"]);
      return buildAsync(PROJ, { device, out: prg, cold: true });
    });
    dbg(`built: ${b.ok ? "ok" : b.errors.length + " errors"}`);
    if (b.ok) return { prg, cases: cs, rejected };
    const lines = src.split("\n");
    const bad = new Set<number>();
    for (const e of b.errors) {
      if (!e.line) continue;
      for (let i = e.line - 1; i >= 0; i--) {
        const m = /^function c(\d+)\(\)/.exec(lines[i]!) ?? /^\s+try \{ var r = c(\d+)\(\);/.exec(lines[i]!);
        if (m) { bad.add(Number(m[1])); break; }
        if (/^function /.test(lines[i]!)) break;
      }
    }
    if (!bad.size) throw new Error(`fuzz program did not build: ${b.errors[0]?.message ?? b.raw.slice(-400)}`);
    for (const c of cs) if (bad.has(c.id)) rejected.push({ ...c, why: b.errors.find((e) => e.line)?.message ?? "" });
    cs = cs.filter((c) => !bad.has(c.id));
  }
  throw new Error("fuzz program kept failing to build");
}

interface Run { lines: Map<number, string>; crash: string | null; ended: boolean; known?: Map<number, string[]> }

// p, or after ms the fallback's result: nothing in a fuzz run may wait forever.
async function withDeadline<V>(p: Promise<V>, ms: number, fallback: () => Promise<V>): Promise<V> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<"late">((r) => (timer = setTimeout(() => r("late"), ms)));
  const v = await Promise.race([p, late]);
  clearTimeout(timer);
  return v === "late" ? fallback() : (v as V);
}

function parseRun(lines: string[], crash: string | null): Run {
  const out = new Map<number, string>();
  let ended = false;
  for (const l of lines) {
    if (l === "#END") ended = true;
    const m = /^#(\d+) (.*)$/.exec(l);
    if (m) out.set(Number(m[1]), m[2]!);
  }
  return { lines: out, crash, ended };
}

const verbose = !!process.env.MJ_FUZZ_DEBUG;
const t00 = Date.now();
const dbg = (m: string) => { if (verbose) console.error(`[${((Date.now() - t00) / 1000).toFixed(1)}s] ${m}`); };

function runOurs(prg: string, device: string): Run {
  dbg("ours start");
  const s = new Session(prg, { deviceId: device });
  // Known watch-vs-Garmin differences hit while a case ran, by case id.
  const known = new Map<number, string[]>();
  let pending: string[] = [];
  s.sim.onDiffers = (k) => pending.push(k);
  s.sim.onPrint = (l) => {
    const m = /^#(\d+) /.exec(l.text);
    if (m && pending.length) known.set(Number(m[1]), pending);
    pending = [];
  };
  s.start();
  s.sim.runFor(3000);
  dbg(`ours done (${s.sim.log.length} lines, crash ${s.sim.crash?.kind ?? "none"})`);
  return { ...parseRun(s.sim.log.map((l) => l.text), s.sim.crash ? s.sim.crash.kind : null), known };
}

async function runGarmin(prg: string, device: string, secs: number): Promise<Run> {
  return withGarmin(() => runGarminLocked(prg, device, secs));
}

async function runGarminLocked(prg: string, device: string, secs: number): Promise<Run> {
  return withDeadline(runGarminOnce(prg, device, secs), (secs + 30) * 1000, async () => {
    dbg("garmin run stuck: restarting the simulator");
    killMonkeydo();
    await restartGarminSim();
    return runGarminOnce(prg, device, secs);
  });
}

async function runGarminOnce(prg: string, device: string, secs: number): Promise<Run> {
  for (let attempt = 0; attempt < 2; attempt++) {
    dbg("garmin: ensure sim");
    await ensureGarminSim();
    dbg("garmin: monkeydo");
    const p = spawn(join(sdkPath(), "bin", "monkeydo"), [prg, device], { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    const t0 = Date.now();
    while (Date.now() - t0 < secs * 1000 && p.exitCode === null) {
      if (/^#END\r?$/m.test(out) || /Encountered an app crash/.test(out)) break;
      await Bun.sleep(100);
    }
    // a crash prints its "Error:" line before the banner; give it a moment
    if (/Encountered an app crash/.test(out)) await Bun.sleep(300);
    p.kill();
    killMonkeydo();
    dbg(`garmin: ${out.length} bytes after ${Date.now() - t0} ms`);
    const lines = out.split("\n").map((l) => l.replace(/\r$/, ""));
    const err = lines.find((l) => l.startsWith("Error: "));
    const run = parseRun(lines, err ? err.slice(7).trim() : null);
    if (run.lines.size || run.crash || run.ended) return run;
    await restartGarminSim();
  }
  throw new Error("Garmin's simulator printed nothing, even after a restart");
}

function same(g: string, m: string | undefined): boolean {
  return g === m;
}

// ---------------------------------------------------------------- shrinking
// Smaller terms of the same case: each child, and each child of a child.
function smaller(t: Term): Term[] {
  const out: Term[] = [];
  for (const k of t.kids) { out.push(k); for (const g of k.kids) out.push(g); }
  return out.filter((x) => x.s.length < t.s.length);
}

interface Finding { kind: string; source: string; garmin: string; mj: string; shrunk?: { source: string; garmin: string; mj: string } }

export async function fuzzCli(flags: Record<string, string | boolean>) {
  const seed0 = Number(flags.seed ?? Date.now() % 100000);
  const rounds = Number(flags.rounds ?? 5);
  const perRound = Number(flags.cases ?? 250);
  const fatalPerRound = Number(flags.fatal ?? 1);
  const secs = Number(flags.secs ?? 20);
  const device = (flags.device as string) ?? DEFAULT_DEVICE;
  const outDir = join(FUZZ_DIR, String(seed0));
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const findings: Finding[] = [];
  const seen = new Set<string>();
  let compared = 0, fatalCompared = 0, rejectedN = 0, knownN = 0;
  const save = () => writeFileSync(join(outDir, "findings.json"), JSON.stringify({ seed: seed0, compared, fatalCompared, rejected: rejectedN, findings }, null, 2));
  const report = (f: Finding) => {
    // one finding per distinct (kind, garmin, mj) shape
    const key = `${f.kind}|${f.garmin.replace(/\d+/g, "#")}|${f.mj.replace(/\d+/g, "#")}`;
    if (seen.has(key)) return;
    seen.add(key);
    findings.push(f);
    console.log(`  DIFF ${f.kind}: ${f.source}\n    garmin: ${f.garmin}\n    mj:     ${f.mj}`);
  };

  for (let round = 0; round < rounds; round++) {
    const r = rng(seed0 * 1000 + round);
    let id = 0;
    const all = Array.from({ length: perRound }, () => ({ id: id++, t: r.chance(0.06) ? risky(r) : gen(r, r.pick(CASE_TYPES), 1 + r.int(3)) }));
    // 1. our simulator first: cases that end the app here go to the fatal queue
    let batch = all;
    const fatal: { id: number; t: Term }[] = [];
    for (let pass = 0; pass < 30; pass++) {
      const b = await buildCases(batch, device);
      rejectedN += b.rejected.length;
      batch = b.cases;
      const ours = runOurs(b.prg, device);
      if (ours.ended && !ours.crash) break;
      const done = new Set(ours.lines.keys());
      const culprit = batch.find((c) => !done.has(c.id));
      if (!culprit) break;
      fatal.push(culprit);
      batch = batch.filter((c) => c !== culprit);
    }
    // 2. the batch on both sides
    // When Garmin dies on a case this simulator survives, that case is a
    // finding; rerun the cases after it.
    const garmin: Run = { lines: new Map(), crash: null, ended: false };
    const ours: Run = { lines: new Map(), crash: null, ended: false };
    const mismatched: { id: number; t: Term }[] = [];
    let todo = batch, ran = 0;
    for (let pass = 0; pass < 20 && todo.length; pass++) {
      const b = await buildCases(todo, device);
      rejectedN += b.rejected.length;
      ran += pass === 0 ? b.cases.length : 0;
      const [o, g] = [runOurs(b.prg, device), await runGarmin(b.prg, device, secs)];
      let next: typeof todo = [];
      for (let i = 0; i < b.cases.length; i++) {
        const c = b.cases[i]!;
        const gl = g.lines.get(c.id), ml = o.lines.get(c.id);
        if (ml !== undefined) ours.lines.set(c.id, ml);
        const k = o.known?.get(c.id);
        if (k) (ours.known ??= new Map()).set(c.id, k);
        if (gl === undefined) {
          if (g.crash) {
            report({ kind: "fatal-on-garmin-only", source: c.t.s, garmin: `Error: ${g.crash}`, mj: ml ?? "(no output)" });
            next = b.cases.slice(i + 1);
          }
          break;
        }
        garmin.lines.set(c.id, gl);
        compared++;
        if (same(gl, ml)) continue;
        // where this simulator follows the watch, Garmin's simulator differs on purpose
        if (o.known?.has(c.id)) { knownN++; continue; }
        mismatched.push(c);
      }
      todo = next;
    }
    const b = { cases: batch.slice(0, ran) };
    // 3. shrink each mismatch: build all smaller candidates in one program
    const cands: { id: number; t: Term; parent: number }[] = [];
    let cid = 100000;
    for (const c of mismatched) for (const s of smaller(c.t)) cands.push({ id: cid++, t: s, parent: c.id });
    let shrinkG: Run | null = null, shrinkM: Run | null = null;
    if (cands.length) {
      try {
        const sb = await buildCases(cands, device);
        shrinkM = runOurs(sb.prg, device);
        shrinkG = await runGarmin(sb.prg, device, secs);
      } catch {}
    }
    for (const c of mismatched) {
      const g = garmin.lines.get(c.id), m = ours.lines.get(c.id);
      if (g === undefined) continue;
      // the smallest candidate that still differs (and printed on both sides)
      const small = cands
        .filter((x) => x.parent === c.id && shrinkG?.lines.has(x.id) && shrinkM?.lines.has(x.id) && !same(shrinkG!.lines.get(x.id)!, shrinkM!.lines.get(x.id)))
        .sort((a, b2) => a.t.s.length - b2.t.s.length)[0];
      report({ kind: "value", source: c.t.s, garmin: g, mj: m ?? "(no output)", shrunk: small ? { source: small.t.s, garmin: shrinkG!.lines.get(small.id)!, mj: shrinkM!.lines.get(small.id)! } : undefined });
    }
    // 4. a few fatal cases, one per program: both must crash the same way
    for (const c of fatal.slice(0, fatalPerRound)) {
      const fb = await buildCases([c], device);
      if (!fb.cases.length) continue;
      const [m, g] = [runOurs(fb.prg, device), await runGarmin(fb.prg, device, secs)];
      fatalCompared++;
      const gs = g.lines.get(c.id) ?? (g.crash ? `Error: ${g.crash}` : "(no output)");
      const ms = m.lines.get(c.id) ?? (m.crash ? `Error: ${m.crash}` : "(no output)");
      if (gs !== ms) report({ kind: "fatal", source: c.t.s, garmin: gs, mj: ms });
    }
    console.log(`round ${round + 1}/${rounds}: ${b.cases.length} cases, ${mismatched.length} differ, ${fatal.length} fatal here (${Math.min(fatal.length, fatalPerRound)} checked)`);
    save();
  }
  save();
  console.log(`\n${compared} cases and ${fatalCompared} fatal cases compared; ${findings.length} distinct differences -> ${join(outDir, "findings.json")}${knownN ? ` (${knownN} more where Garmin's simulator differs from the watch, as known)` : ""}`);
}
