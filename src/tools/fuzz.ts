import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { join } from "node:path";
import { buildAsync } from "../build/build.ts";
import { ROOT } from "../probe/gen.ts";
import { Session } from "../session.ts";
import { DEFAULT_DEVICE, sdkPath } from "../sim/profile.ts";
import { differsOnlyInNanSign, killMonkeydo, knownDifferences, restartGarminSim, withGarmin } from "./diff.ts";
import { ensureGarminSim } from "./garmin-sim.ts";

export function rng(seed: number) {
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
export type Rng = ReturnType<typeof rng>;

// ---------------------------------------------------------------- terms
// A tree, so a failing case can be shrunk to one of its parts.
type T = "N" | "L" | "F" | "D" | "C" | "S" | "B" | "A" | "H" | "Y" | "Z" | "bytes" | "any";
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
const EDGES: Record<"N" | "L" | "F" | "D", string[]> = {
  N: ["0", "1", "-1", "9", "-10", "255", "-256", "65535", "2147483647", "(-2147483647 - 1)"],
  L: ["0l", "-1l", "4294967295l", "-4294967296l", "9007199254740993l", "9223372036854775807l", "(-9223372036854775807l - 1l)"],
  F: ["0.0", "-0.0", "0.5", "1.5", "-2.5", "9.995", "0.0001", "0.00001", "999999.5", "123456.789", "16777216.0", "-1.0e10", "3.4e38", "1.0e-38", "1.0e-45", "(1.0e38 * u(100.0))", "(-1.0e38 * u(100.0))", "Math.acos(u(2.0))"],
  D: ["0.0d", "-0.0d", "0.5d", "2.5d", "-1.005d", "0.1d", "0.00001d", "999999.5d", "123456789.987654321d", "1.0e15d", "1.0e17d", "-1.0e22d", "1.0e300d", "1.0e-300d", "(1.0e300d * u(1.0e300d))", "Math.sqrt(u(-2.5d))"],
};
const NUMERIC_TEXTS = [
  "0x1F", "0X1f", "0x", "-0x10", "0x1.8p3", "0x.8", "0x1p-2", " +5", "+ 5", "+-5", "--5", "5-", "1e400", "-1e400", "1e39", "1e-50", "1e", "1e+", ".5", "5.", ".", "-.5e1", "1_000", "1,5", "inf", "-inf", "infinity",
  "nan", "-nan", "NaN", "\\t7", "7\\n", "007", "-010", "0b11", "z", "Zz", "2147483647", "2147483648", "-2147483648", "-2147483649", "4294967295", "ffffffff", "7fffffff", "80000000", "9223372036854775807", "9223372036854775808",
  "-9223372036854775808", "99999999999999999999", "1.5e3", "12abc", "3.99", "-3.99", "0.1f", "1d", "1l", "0x1G", "é5", "5é", "",
];
const BASES = ["0", "1", "2", "3", "7", "8", "10", "11", "16", "35", "36", "37", "-1"];
const FORMATS = ["UINT8", "SINT8", "UINT16", "SINT16", "UINT32", "SINT32", "FLOAT"];
const INSTANTS = ["0", "1", "-1", "59", "86399", "86400", "-86400", "951782400", "951868800", "1000000000", "1709164800", "1735689599", "2147483647", "-2147483647"];
const REPRESENTATIONS = ["BASE64", "STRING_HEX", "STRING_PLAIN_TEXT", "BYTE_ARRAY"];

// Mostly valid, because each case that ends the app costs a rebuild.
function formatSpec(r: Rng): string {
  if (r.chance(0.02)) return r.pick(['"%s"', '"%%"', '"x%dy"', '"%-5d"', '"% d"', '"%#x"', '"%"', '""']);
  const flags = r.pick(["", "", "", "+", "0", "+0", "0+"]), width = r.pick(["", "", "1", "5", "8", "12", "20", "40"]), precision = r.pick(["", "", ".", ".0", ".1", ".2", ".3", ".6", ".9", ".15", ".20"]);
  return `"%${flags}${width}${precision}${r.pick([..."diuxXoeEfgG"])}"`;
}
const SMALL = ["0", "1", "2", "3", "5", "-1", "10"]; // indices, counts, bases
const NONZERO_N = ["1", "-1", "2", "3", "7", "-7", "10", "256", "65536", "-100"];

const spelled = (s: string) => lit("S", `"${s}"`);
const instant = (r: Rng) => lit("N", r.pick(INSTANTS));

function bytes(r: Rng, d: number): Term {
  if (d <= 0) return term("bytes", `u(${r.pick(["[]b", "[1, 2, 3]b", "[0, 127, 128, 255]b", "[65, 66, 67, 65]b", "[0, 0, 192, 127, 0, 0, 0, 0]b", "[255, 255, 255, 255, 255]b", "[195, 169]b"])})`);
  const b = bytes(r, d - 1), n = () => lit("N", r.pick(["0", "1", "2", "65", "127", "128", "255", "-1", "-128", "256"])), at = () => lit("N", r.pick(["0", "1", "2", "3", "-1", "9"]));
  switch (r.int(7)) {
    case 0: { const x = r.chance(0.15) ? gen(r, r.pick(["C", "F", "Z", "S"] as T[]), 0) : n(); return term("bytes", `${b.s}.add(${x.s})`, [b, x]); }
    case 1: { const more = r.chance(0.7) ? bytes(r, 0) : gen(r, "A", 0); return term("bytes", `${b.s}.addAll(${more.s})`, [b, more]); }
    case 2: { const from = at(), to = at(); return term("bytes", `${b.s}.slice(${from.s}, ${to.s})`, [b, from, to]); }
    case 3: return term("bytes", `${b.s}.reverse()`, [b]);
    case 4: { const x = n(); return term("bytes", `${r.pick(["removed", "removedAll"])}(${b.s}, ${x.s})[1]`, [b]); }
    case 5: { const text = gen(r, "S", 0); return term("bytes", `StringUtil.convertEncodedString(${text.s}, {:fromRepresentation => StringUtil.REPRESENTATION_STRING_PLAIN_TEXT, :toRepresentation => StringUtil.REPRESENTATION_BYTE_ARRAY})`, [text]); }
    default: {
      const t = r.pick(["N", "N", "L", "F", "D"] as const), v = lit(t, r.pick(EDGES[t]));
      return term("bytes", `${b.s}.encodeNumber(${v.s}, Lang.NUMBER_FORMAT_${r.pick(FORMATS)}, ${placement(r)})`, [b, v]);
    }
  }
}

function placement(r: Rng): string {
  const offset = r.chance(0.5) ? [`:offset => ${r.pick(["0", "1", "2", "4", "-1"])}`] : [], endian = r.chance(0.5) ? [`:endianness => Lang.ENDIAN_${r.pick(["LITTLE", "BIG"])}`] : [];
  return r.chance(0.1) ? "null" : `{${[...offset, ...endian].join(", ")}}`;
}

function formatted(r: Rng): Term {
  const t = r.pick(["N", "L", "F", "F", "D", "D"] as const), v = lit(t, r.pick(EDGES[t]));
  return term("S", `${v.s}.format(${formatSpec(r)})`, [v]);
}

function parsed(r: Rng): Term {
  const s = spelled(r.chance(0.85) ? r.pick(NUMERIC_TEXTS) : r.pick(["", " ", "-", "+"]) + r.pick(NUMERIC_TEXTS) + r.pick(["", "0", " ", "e2", "x"]));
  const call = r.pick(["toNumber()", "toLong()", "toFloat()", "toDouble()", ...["toNumberWithBase", "toLongWithBase"].flatMap((f) => [`${f}(${r.pick(BASES)})`, `${f}(${r.pick(BASES)})`])]);
  return term("any", `${s.s}.${call}`, [s]);
}

function collected(r: Rng, d: number): Term {
  const key = () => gen(r, r.pick(["N", "S", "C", "Y", "B", "F"] as T[]), 0);
  switch (r.int(11)) {
    case 0: { const b = bytes(r, d); return term("any", `${b.s}.decodeNumber(Lang.NUMBER_FORMAT_${r.pick(FORMATS)}, ${placement(r)})`, [b]); }
    case 1: { const b = bytes(r, d), x = lit("N", r.pick(["0", "1", "65", "255", "-1", "256"])); return term("A", `${r.pick(["removed", "removedAll"])}(${b.s}, ${x.s})`, [b, x]); }
    case 2: { const b = bytes(r, d), x = lit("N", r.pick(["0", "1", "65", "255", "-1", "256"])); return term("any", `${b.s}.${r.pick([`indexOf(${x.s})`, "size()", "hashCode()", "toString()", `equals(${bytes(r, 0).s})`])}`, [b]); }
    case 3: { const h = gen(r, "H", d), k = key(), v = gen(r, r.pick(["N", "S", "Z", "A"] as T[]), 0); return term("H", `with(${h.s}, ${k.s}, ${v.s})`, [h, k, v]); }
    case 4: { const h = gen(r, "H", d), k = key(); return term("H", `without(${h.s}, ${k.s})`, [h, k]); }
    case 5: { const h = gen(r, "H", d), k = key(); return term("any", `${h.s}.${r.pick([`hasKey(${k.s})`, `get(${k.s})`, "size()", "isEmpty()"])}`, [h, k]); }
    case 6: { const a = gen(r, "A", d), x = gen(r, r.pick(["N", "S", "F", "Z", "L", "C"] as T[]), 0); return term("A", `${r.pick(["removed", "removedAll"])}(${a.s}, ${x.s})`, [a, x]); }
    case 7: { const t = r.pick(["N", "F", "S", "C", "L", "D", "B"] as T[]), xs = Array.from({ length: r.int(7) }, () => gen(r, r.chance(0.8) ? t : r.pick(["N", "F", "L", "D"] as T[]), 0)); return term("A", `sorted([${xs.map((x) => x.s).join(", ")}])`, xs); }
    case 8: { const t = r.pick(["S", "S", "N", "F", "C", "L"] as T[]), a = gen(r, t, 1), b = gen(r, r.chance(0.9) ? t : "N", 1); return term("N", `${a.s}.compareTo(${b.s})`, [a, b]); }
    case 9: {
      const from = r.pick(REPRESENTATIONS), to = r.pick(REPRESENTATIONS);
      const input = from === "BYTE_ARRAY" ? bytes(r, 1) : from === "STRING_HEX" ? spelled(r.pick(["", "00", "ff", "48656c6c6f", "C3A9", "abc", "zz", "0x41"])) : from === "BASE64" ? spelled(r.pick(["", "SGVsbG8=", "SGVsbG8", "w6k=", "/+8=", "_-8=", "a", "****"])) : gen(r, "S", 1);
      return term("any", `StringUtil.convertEncodedString(${input.s}, {:fromRepresentation => StringUtil.REPRESENTATION_${from === "BASE64" ? "STRING_BASE64" : from}, :toRepresentation => StringUtil.REPRESENTATION_${to === "BASE64" ? "STRING_BASE64" : to}})`, [input]);
    }
    default: {
      const s = gen(r, "S", 1);
      return r.pick([term("S", `StringUtil.encodeBase64(${s.s})`, [s]), term("S", `StringUtil.utf8ArrayToString(${s.s}.toUtf8Array())`, [s]), term("S", `StringUtil.charArrayToString(${s.s}.toCharArray())`, [s]), term("S", `StringUtil.utf8ArrayToString(u(${r.pick(["[72, 105]", "[195, 169]", "[195]", "[255, 65]", "[]"])}))`)]);
    }
  }
}

function dated(r: Rng): Term {
  const a = instant(r), b = instant(r), format = r.pick(["SHORT", "SHORT", "MEDIUM", "LONG"]);
  const span = lit("N", r.pick(["0", "1", "-1", "2", "7", "-3", "3600"])), scale = lit(r.pick(["N", "F"] as T[]), r.pick(["1", "2", "-3", "0.5", "1.9"]));
  switch (r.int(8)) {
    case 0: case 1: return term("S", `calendar(${a.s}, Time.FORMAT_${format})`, [a]);
    case 2: case 3: {
      const fields = { year: ["1970", "1999", "2000", "2024", "2026", "2037"], month: ["1", "2", "6", "12"], day: ["1", "28", "29", "30", "31"], hour: ["0", "12", "23"], minute: ["0", "59"], second: ["0", "59"] };
      const given = Object.entries(fields).map(([k, xs]) => `:${k} => ${r.pick(xs)}`);
      return term("N", `Gregorian.moment({${given.join(", ")}}).value()`);
    }
    case 4: return term("N", `new Time.Moment(${a.s}).${r.pick(["subtract(new Time.Moment(OTHER)).value()", "compare(new Time.Moment(OTHER))"]).replace("OTHER", b.s)}`, [a, b]);
    case 5: return term("N", `new Time.Moment(${a.s}).${r.pick(["add", "subtract"])}(new Time.Duration(${span.s})).value()`, [a, span]);
    case 6: return term("N", `new Time.Duration(${span.s}).${r.pick(["multiply", "divide"])}(${scale.s}).value()`, [span, scale]);
    default: {
      const parts = ["days", "hours", "minutes", "seconds"].filter(() => r.chance(0.7)).map((k) => `:${k} => ${r.pick(["0", "1", "-1", "25", "61", "1.5"])}`);
      return term("N", `Gregorian.duration({${parts.join(", ")}}).value()`);
    }
  }
}

const ROUNDERS = ["floor", "ceil", "round"];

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
      if (k < 13) { const f = gen(r, "F", d - 1); return r.chance(0.7) ? term("N", `Math.round(${f.s}).toNumber()`, [f]) : term("N", `Math.${r.pick(ROUNDERS)}(${a.s})`, [a]); }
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
      return term("L", r.chance(0.6) ? `${a.s}.abs()` : `Math.${r.pick(ROUNDERS)}(${a.s})`, [a]);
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
      if (r.chance(0.5)) return term("D", `Math.${r.pick(["sqrt", "sin", "cos", "ln", "atan", ...ROUNDERS])}(${a.s})`, [a]);
      const wide = r.chance(0.5) ? a : gen(r, "L", d - 1), other = gen(r, r.pick(["N", "L", "F", "D"] as T[]), d - 1);
      const [x, y] = r.chance(0.5) ? [wide, other] : [other, wide];
      return term("D", `Math.${r.pick(["pow", "atan2"])}(${x.s}, ${y.s})`, [x, y]);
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
      if (k < 6) { const x = gen(r, r.pick(["N", "F", "L", "D"] as T[]), d - 1); return term("S", `${x.s}.format(${formatSpec(r)})`, [x]); }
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
    case "bytes": return bytes(r, d);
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

const FAMILIES: ((r: Rng) => Term)[] = [formatted, parsed, (r) => collected(r, r.int(3)), dated];

function randomCase(r: Rng): Term {
  if (r.chance(0.06)) return risky(r);
  if (r.chance(0.5)) return r.pick(FAMILIES)(r);
  return gen(r, r.pick(CASE_TYPES), 1 + r.int(3));
}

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
import Toybox.Time;
import Toybox.Time.Gregorian;
import Toybox.WatchUi;

class FuzzApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() {
        runCases();
        return [new WatchUi.View()];
    }
}

function u(x) { return x; }
function with(h, k, v) { h.put(k, v); return h; }
function without(h, k) { h.remove(k); return h; }
function removed(a, x) { return [a.remove(x), a]; }
function removedAll(a, x) { return [a.removeAll(x), a]; }
function sorted(a) { a.sort(null); return a; }
function calendar(at, format) {
    var i = Gregorian.utcInfo(new Time.Moment(at), format);
    return i.year + "/" + i.month + "/" + i.day + " " + i.day_of_week + " " + i.hour + ":" + i.min + ":" + i.sec;
}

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

interface Run { lines: Map<number, string>; crash: string | null; ended: boolean; known?: Set<number> }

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
  const byLine = knownDifferences(s.sim);
  s.start();
  s.sim.runFor(3000);
  dbg(`ours done (${s.sim.log.length} lines, crash ${s.sim.crash?.kind ?? "none"})`);
  const known = new Set<number>();
  for (const at of byLine.keys()) {
    const m = /^#(\d+) /.exec(s.sim.log[at]!.text);
    if (m) known.add(Number(m[1]));
  }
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

type Verdict = "same" | "known" | "differs";
function compare(garmin: string | undefined, ours: Run, id: number): Verdict {
  const mj = ours.lines.get(id);
  if (garmin === mj) return "same";
  if (ours.known?.has(id) || (garmin !== undefined && mj !== undefined && differsOnlyInNanSign(garmin, mj))) return "known";
  return "differs";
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
    const all = Array.from({ length: perRound }, () => ({ id: id++, t: randomCase(r) }));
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
        if (gl === undefined) {
          if (g.crash) {
            report({ kind: "fatal-on-garmin-only", source: c.t.s, garmin: `Error: ${g.crash}`, mj: ml ?? "(no output)" });
            next = b.cases.slice(i + 1);
          }
          break;
        }
        garmin.lines.set(c.id, gl);
        compared++;
        const verdict = compare(gl, o, c.id);
        if (verdict === "known") knownN++;
        if (verdict === "differs") mismatched.push(c);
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
        .filter((x) => x.parent === c.id && shrinkG?.lines.has(x.id) && shrinkM?.lines.has(x.id) && compare(shrinkG!.lines.get(x.id), shrinkM!, x.id) === "differs")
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
      const verdict = m.lines.has(c.id) && g.lines.has(c.id) ? compare(gs, m, c.id) : gs === ms ? "same" : "differs";
      if (verdict === "known") knownN++;
      if (verdict === "differs") report({ kind: "fatal", source: c.t.s, garmin: gs, mj: ms });
    }
    console.log(`round ${round + 1}/${rounds}: ${b.cases.length} cases, ${mismatched.length} differ, ${fatal.length} fatal here (${Math.min(fatal.length, fatalPerRound)} checked)`);
    save();
  }
  save();
  console.log(`\n${compared} cases and ${fatalCompared} fatal cases compared; ${findings.length} distinct differences -> ${join(outDir, "findings.json")}${knownN ? ` (${knownN} more where Garmin's simulator differs from the watch, as known)` : ""}`);
}
