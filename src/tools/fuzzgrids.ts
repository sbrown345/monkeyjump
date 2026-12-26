import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../probe/gen.ts";

export interface Grid {
  values: string[];
  calls: string[];
  // These two make value i and call k in one expression, where that takes less of the watch's memory.
  valueNumber?: string;
  callNumber?: string;
}

const quoted = (text: string) => JSON.stringify(text);
const NAN_DOUBLE = "Math.sqrt(fwU(-2.5d))";

const NANS: Grid = {
  values: [NAN_DOUBLE, "Math.pow(fwU(-1.0), fwU(3.14159))", "Math.acos(fwU(2.0d))", "(fwU(1.0e300d) * fwU(1.0e300d) * fwU(0.0d))"],
  calls: ["v", "v.toNumber()", "v.toLong()", "v.toFloat()", 'v.format("%d")', 'v.format("%x")', 'v.format("%u")', 'v.format("%f")', 'v.format("%G")', "v.compareTo(1.0)", "(1.0).compareTo(v)", "fwSorted([1, v, 0])"],
};

const MATHS: Grid = {
  values: ["3", "3l", "0.5", "0.5d", "-0.5", "-2.5d", "2147483647", "5000000000l"].map((x) => `fwU(${x})`),
  calls: ["floor(v)", "ceil(v)", "round(v)", "sqrt(v)", "atan(v)", "ln(v)", "log(v, 2)", "pow(2, v)", "pow(v, 2)", "atan2(v, 2)", "atan2(2, v)", "toRadians(v)", "abs(v)"].map((call) => `Math.${call}`),
};

const LAST_DIGITS: Grid = {
  values: ["5.926316", "-3.990246", "0.432144", "0.831532", "0.87037", "0.574752", "0.129889", "965.921555", "0.09626", "123456.789"].map((x) => `fwU(${x})`),
  calls: ["atan(v)", "atan2(v, -1.0)", "atan2(v, 260.798587)", "atan2(-1.0, v)", "sin(v)", "cos(v)", "tan(v)", "asin(v)", "acos(v)", "ln(v)", "sqrt(v)", "pow(v, 0.7)"].map((call) => `Math.${call}.hashCode()`),
};

const TEXTS: Grid = {
  values: ["0x1.8p3", " +5", "1e400", "1e39", "1e-50", "0x", "0x.8", "0x1F", "-inf", "nan", "+-5", "--5", "5 ", "\t7", ".5", "5.", "1e", "08", "0b11", "1_000", "2147483648", "-2147483649", "9223372036854775808", "z"].map((text) => `fwU(${quoted(text)})`),
  calls: ["v.toNumber()", "v.toLong()", "v.toFloat()", "v.toDouble()", "v.toNumberWithBase(16)", "v.toLongWithBase(0)", "v.toNumberWithBase(8)", "v.toLongWithBase(36)"],
};

const ENCODED: Grid = {
  values: ["-1", "258", "2147483647", "4294967295l", "-4294967297l", "9223372036854775807l", "300.7", "-2.5", "3.0e9", "-3.0e9d", "1.0e20", "true"].map((x) => `fwU(${x})`),
  calls: ["FLOAT", "SINT16", "SINT32", "SINT8", "UINT16", "UINT32", "UINT8"].map((format) => `v encoded as big-endian ${format} at offset 1`),
  callNumber: "[0, 0, 0, 0, 0]b.encodeNumber(v, k as Lang.NumberFormat, {:offset => 1, :endianness => Lang.ENDIAN_BIG})",
};

const encodedWith = (options: string) => `[1, 2, 3]b.encodeNumber(7, Lang.NUMBER_FORMAT_UINT16, ${options})`;
const converted = (text: string, from: string, to: string) => `fwConverted(${text}, StringUtil.REPRESENTATION_${from}, StringUtil.REPRESENTATION_${to})`;
const utc = (seconds: string) => `fwUtc(fwU(${seconds}))`;

const ONE_OFFS: Grid = {
  values: ["fwU(1)"],
  calls: [
    "[200, 1]b.hashCode()", "[1, 2, 3, 4]b.slice(fwU(1.5), 3)", "[1, 2, 3, 4].slice(fwU(1.5), 3)", "[1]b.add(fwU(256))", "[1]b.add(fwU(-129))", "[1]b.add(fwU(1.5))", "[1]b.addAll(fwU([300]))", "[1]b.addAll(fwU(5))",
    encodedWith("null"), encodedWith("{:offset => 1.9}"), encodedWith("{:offset => -1}"), encodedWith("{:offset => 2}"), encodedWith("{:offset => null}"), encodedWith("{:offset => -1, :endianness => 9}"),
    "[1, 2]b.decodeNumber(Lang.NUMBER_FORMAT_UINT32, null)", "[1, 2]b.decodeNumber(fwU(99), null)", "[0]b.encodeNumber(fwU('a'), Lang.NUMBER_FORMAT_UINT8, null)", "[0]b.encodeNumber(fwU(null), Lang.NUMBER_FORMAT_UINT8, null)",
    ...["[2, 1]", "[1, 2, 3]", "[4, 3, 2, 1]", "[5, 1, 4, 2, 3]", "[3, 9, 1, 12, 5, 7, 2, 11, 4, 10, 6, 8]"].map((list) => `fwSortTrace(${list})`),
    ...["[2, 1.5, 'a', true, 0l, 0.5d]", "[2.0, Math.acos(fwU(2.0)), 1.0]", '["b", "a", 1]', '[1, "a"]', "[null, 2, 1]"].map((list) => `fwSorted(${list})`),
    "(16777217).compareTo(fwU(16777216.0))", "(16777217).compareTo(fwU(16777216.0d))", "true.compareTo(fwU(false))", "(1).compareTo(fwU(null))", '"a".compareTo(fwU(1))', '"b".compareTo(fwU("abc"))',
    converted('"ab"', "STRING_BASE64", "BYTE_ARRAY"), converted('"SGVsbG8"', "STRING_BASE64", "STRING_PLAIN_TEXT"), converted('"SGVs bG8="', "STRING_BASE64", "STRING_PLAIN_TEXT"), converted('"_-8="', "STRING_BASE64", "STRING_HEX"),
    converted('"abc"', "STRING_HEX", "BYTE_ARRAY"), converted('"ff"', "STRING_HEX", "STRING_PLAIN_TEXT"), converted("[65, 0, 66]b", "BYTE_ARRAY", "STRING_PLAIN_TEXT"), converted('"abc"', "STRING_PLAIN_TEXT", "STRING_PLAIN_TEXT"),
    "StringUtil.utf8ArrayToString([195])", "StringUtil.utf8ArrayToString([65, 0, 66])",
    utc("-1"), utc("5000000000l"), utc("1.5"), "Gregorian.moment({:year => 2038, :month => 1, :day => 20, :hour => 0, :minute => 0, :second => 0}).value()", "Gregorian.moment({}).value() == Time.today().value()",
    ...["{:hours => 1.5}", "{:seconds => 2.5d}", "{:days => 2l}", "{:years => 1}", "{}", "{:minutes => null}", "{:days => 30000}"].map((parts) => `Gregorian.duration(${parts}).value()`),
    "new Time.Moment(1.5).value()", "new Time.Moment(3).subtract(new Time.Moment(5)).value()", "new Time.Moment(3).compare(new Time.Moment(5))", "new Time.Duration(3).subtract(new Time.Duration(5)).value()", "new Time.Duration(-7).multiply(0.5).value()", "new Time.Duration(3600).divide(1.9).value()",
  ],
};

const MORE_SPECS = ["%+08.3e", "%.0e", "%+012.4f", "%.12d", "%+05i", "%08X", "%+08X", "%.0E", "%.2g", "%012g", "%.10G", "%080d", "%.3x", "%05.2f", "%+.0f", "%.20f", "%3.1e", "%+u", "%08.3d", "%.0d", "%.d", "%.e"];

const FORMATTED: Grid = {
  values: ["0", "-7", "2147483647", "5000000000l", "-1l", "1234.5", "-0.0", "2.5", "99999.95", "1.0e-5", "123456.789d", "1.0e22d"].map((x) => `fwU(${x})`).concat(NAN_DOUBLE, "(fwU(1.0e38) * fwU(100.0))"),
  calls: MORE_SPECS.map((spec) => `v.format(${quoted(spec)})`),
  callNumber: "v.format(FW_MORE_SPECS[k])",
};

const START_UP_LINES = 37;
const START_UP: Grid = { values: Array.from({ length: START_UP_LINES }, (_, i) => String(i)), valueNumber: "i", calls: ["fwStartUp(v)"] };

// The last grids are the likeliest to stop the app on a watch, which would lose the cases after them.
export const GRIDS: Grid[] = [NANS, MATHS, LAST_DIGITS, TEXTS, ENCODED, ONE_OFFS, FORMATTED, START_UP];

// The initorder fixture's own steps, renamed so MJ Probe can hold them. What they would print goes into a list, without the headings.
export function startUpSource(): string {
  const text = readFileSync(join(ROOT, "fixtures", "initorder", "source", "InitApp.mc"), "utf8");
  const steps = /function onStart\(state\) \{\n([\s\S]*?)\n {8}\}\n/.exec(text)![1]!.replace(/step\("[^"]*"\);\s*/g, "");
  const declared = text.slice(text.indexOf("module Log {"), text.indexOf("module Outer {")).split(/\n(?=\w)/);
  const nameOf = (declaration: string) => /^(?:var|const|module|class|function) (\w+)/.exec(declaration)?.[1];
  const needed = new Set<string>();
  const need = (code: string) => {
    for (const d of declared) {
      const name = nameOf(d);
      if (!name || needed.has(name) || !new RegExp(`\\b${name}\\b`).test(code)) continue;
      needed.add(name);
      need(d);
    }
  };
  need(steps);
  const rename = (code: string) => [...needed].reduce((s, name) => s.replace(new RegExp(`(?<![.:\\w]|[;{ ] ?(?:module|function) )${name}\\b`, "g"), `FwInit${name}`), code);
  const renamed = (code: string) => code.replace(/"[^"]*"|[^"]+/g, (part) => (part.startsWith('"') ? part : rename(part)));
  return `${renamed(declared.filter((d) => needed.has(nameOf(d) ?? "")).join("\n"))
    .replace('System.println("  init " + name);', 'fwStartUpLines.add("init " + name);')
    .replace("System.println(text);", 'fwStartUpLines.add("" + text);')}
var fwStartUpLines = [];
var fwStartedUp = false;
function fwStartUpSteps() as Void {
${renamed(steps)}
}
function fwStartUp(i) {
    if (!fwStartedUp) { fwStartedUp = true; fwStartUpSteps(); }
    return i < fwStartUpLines.size() ? fwStartUpLines[i] : "<none>";
}
`;
}

export const GRID_HELPERS = `
const FW_MORE_SPECS = [${MORE_SPECS.map(quoted).join(", ")}];
function fwConverted(text, from, to) { return StringUtil.convertEncodedString(text, {:fromRepresentation => from, :toRepresentation => to}); }
class FwCompares {
    var pairs as String = "";
    function initialize() {}
    function compare(a, b) { pairs += "(" + a + "," + b + ")"; return a - b; }
}
function fwSortTrace(list) { var c = new FwCompares(); list.sort(c); return list + " " + c.pairs; }
function fwSorted(list) { list.sort(null); return list; }
function fwUtc(seconds) {
    var i = Gregorian.utcInfo(new Time.Moment(seconds), Time.FORMAT_SHORT);
    return i.year + "/" + i.month + "/" + i.day + " " + i.hour + ":" + i.min + ":" + i.sec;
}
`;
