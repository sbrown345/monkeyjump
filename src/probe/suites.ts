// What the probe measures on the watch. Everything here becomes Monkey C in
// probe/source/Probe.mc (see gen.ts).
//
// Four kinds of test, run in this order:
//   loop   repeat one statement for DUR ms (or an op budget), log #P name n ms
//   once   one function call that logs its own #Q lines (metrics, one-offs)
//   async  start() then poll(dc) each tick until it returns true; logs #A lines
//   card   a visual test card shown for a few seconds (compare with `mj probe cards`)
//
// The two app sessions this comes from (Rift Runner, Sprite Lab) found:
// per-call draw costs, ~80-110 ms accelerometer reads, 20-240 ms sound
// starts, a ~20% slowdown with music playing, 1 s sensor batches, a 50 ms
// fastest timer, and a full-screen tiny-texture fill that hung the watch.

import LANTERN_FILLS from "./lantern-fills.json";
import { frameTest } from "./frames.ts";
import { apiHas, loadApi } from "../api/apimir.ts";
import { DEFAULT_DEVICE, loadProfile } from "../sim/profile.ts";

export interface LoopTest {
  name: string;
  op: string; // one statement, repeated `unroll` times per pass
  unroll?: number;
  setup?: string;
  kind: "bytecode" | "draw" | "sys";
  vertices?: number;
  pixels?: number;
  maxIter?: number; // hard cap on passes (slow or noisy tests)
}

const polyList = (ps: number[][][]) => `[${ps.map((p) => `[${p.map(([x, y]) => `[${x}, ${y}]`).join(", ")}]`).join(",\n        ")}]`;
const signedArea = (p: number[][]) => p.reduce((a, q, i) => { const n = p[(i + 1) % p.length]!; return a + q[0]! * n[1]! - n[0]! * q[1]!; }, 0);
const LANTERN_PICK_REPS = 60;
const LANTERN_PICKS = (() => {
  const ps = LANTERN_FILLS.inside;
  const feat = ps.map((p) => {
    const xs = p.map((q) => q[0]!), ys = p.map((q) => q[1]!);
    return { poly: p, area: Math.abs(signedArea(p)) / 2, w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  });
  const byArea = [...feat].sort((a, b) => a.area - b.area);
  const at = (f: number) => byArea[Math.min(byArea.length - 1, Math.floor(f * byArea.length))]!;
  const most = (key: (f: (typeof feat)[number]) => number) => feat.reduce((a, b) => (key(b) > key(a) ? b : a));
  return [
    { name: "probeQuad", poly: [[2, 2], [12, 3], [13, 12], [3, 13]] },
    { name: "areaMin", poly: at(0).poly },
    { name: "areaQ1", poly: at(0.25).poly },
    { name: "areaMedian", poly: at(0.5).poly },
    { name: "areaQ3", poly: at(0.75).poly },
    { name: "areaMax", poly: at(1).poly },
    { name: "widest", poly: most((f) => f.w).poly },
    { name: "tallest", poly: most((f) => f.h).poly },
    { name: "thinnest", poly: most((f) => (f.w + f.h) / Math.max(1, f.area)).poly },
  ];
})();
const QUAD = (x: number, y: number, w: number, h: number) => `[[${x}, ${y}], [${x + w}, ${y + 4}], [${x + w - 6}, ${y + h}], [${x + 3}, ${y + h - 3}]]`;

const BUF233 = "var bd = Graphics.createBufferedBitmap({ :width => 233, :height => 233 }).get().getDc(); bd.setColor(0xFF8800, Graphics.COLOR_TRANSPARENT);";
const bufOf = (n: number) => `var bd = Graphics.createBufferedBitmap({ :width => ${n}, :height => ${n} }).get().getDc(); bd.setColor(0xFF8800, Graphics.COLOR_TRANSPARENT);`;
const pts = (p: number[][]) => `[${p.map(([x, y]) => `[${x}, ${y}]`).join(", ")}]`;
const rect = (x: number, y: number, w: number, h: number) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const slant = (x: number, y: number, w: number, h: number) => [[x, y], [x + w, y + Math.round(w / 3)], [x + w, y + Math.round(w / 3) + h], [x, y + h]];
const polyTest = (name: string, target: "bd" | "dc", p: number[][], setup = ""): LoopTest =>
  ({ name, setup: `${setup} var pts = ${pts(p)};`, op: `${target}.fillPolygon(pts);`, kind: "draw", vertices: p.length, pixels: Math.abs(signedArea(p)) / 2 });
const SWEEP_UNROLL = 2;
const draw = (name: string, op: string, pixels?: number, setup?: string): LoopTest => ({ name, op, kind: "draw", unroll: SWEEP_UNROLL, ...(pixels !== undefined && { pixels }), ...(setup && { setup }) });
export const NUMBER_FONTS = ["MILD", "MEDIUM", "HOT", "THAI_HOT"];
export const NUMBER_TEXTS = ["1", "12", "1234", "123456"];

const COLOUR_STATES: Record<string, string> = {
  none: "",
  whiteOnBlack: "bd.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);",
  orangeOnBlack: "bd.setColor(0xFF8800, Graphics.COLOR_BLACK);",
  orangeOnClear: "bd.setColor(0xFF8800, Graphics.COLOR_TRANSPARENT);",
  whiteOnClear: "bd.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);",
};
const BUF_OPS: [string, string, number][] = [
  ["rect.w32h32", "bd.fillRectangle(16, 16, 32, 32);", 1024],
  ["rect.w200h200", "bd.fillRectangle(16, 16, 200, 200);", 40000],
  ["poly.quad", "bd.fillPolygon(pts);", 100],
  ["poly.w96h40", "bd.fillPolygon(big);", 3840],
  ["line.d200", "bd.drawLine(2, 2, 142, 142);", 200],
  ["text", 'bd.drawText(2, 2, Graphics.FONT_SMALL, "Score", Graphics.TEXT_JUSTIFY_LEFT);', 0],
];
const gradientBuffer = (w: number, h: number) =>
  `var gb = Graphics.createBufferedBitmap({ :width => ${w}, :height => ${h} }).get(); var gd = gb.getDc(); for (var i = 0; i < ${Math.max(w, h)}; i++) { gd.setColor(((i * 4) << 16) | (255 - i * 4), Graphics.COLOR_BLACK); gd.fillRectangle(${w > 1 ? "i" : "0"}, ${h > 1 ? "i" : "0"}, 1, 1); }`;
export const sparseGrid = (side: number, percent: number) => Array.from({ length: side }, (_, r) => Array.from({ length: side }, (_, c) => (((r * side + c) * 7919) % 100) < percent ? "A" : " ").join(""));
const tileGrid = (glyph: string, cols: number, rows: number) => Array.from({ length: rows }, () => glyph.repeat(cols)).join("\\n");
const tileFont = (id: string) => `var tf = WatchUi.loadResource(Rez.Fonts.${id});`;
const paletteColour = (i: number) => `0x${(((i * 37) & 0xff) * 0x10101).toString(16).padStart(6, "0")}`;
const paletteOf = (n: number) => `[${Array.from({ length: n }, (_, i) => paletteColour(i)).join(", ")}]`;
const bakedBuffer = (side: number, palette?: number) =>
  `var bb = Graphics.createBufferedBitmap({ :width => ${side}, :height => ${side}${palette ? `, :palette => ${paletteOf(palette)}` : ""} }).get(); var bbd = bb.getDc(); bbd.setColor(${palette ? paletteColour(1) : "0x2060A0"}, -1); bbd.fillCircle(${side / 2}, ${side / 2}, ${side / 3});`;
const SURFACE_KINDS: Record<string, string> = {
  full: "",
  partialAlpha: ", :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL",
  ...Object.fromEntries([1, 2, 4, 8, 16, 24, 32].map((d) => [`depth${d}`, `, :colorDepth => ${d}`])),
  ...Object.fromEntries([2, 4, 16, 64, 256].map((n) => [`pal${n}`, `, :palette => ${paletteOf(n)}`])),
  pal16partialAlpha: `, :palette => ${paletteOf(16)}, :alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL`,
};
const SURFACE_KIND_NAMES = Object.keys(SURFACE_KINDS);
const SURFACE_OPS: [string, string, number | undefined][] = [
  ["none", "", undefined],
  ["rect16", "bd.fillRectangle(16, 16, 16, 16);", 256],
  ["rect200", "bd.fillRectangle(16, 16, 200, 200);", 40000],
  ["quad", "bd.fillPolygon(mGridQuad);", 100],
  ["poly100", "bd.fillPolygon(mGridPoly);", 20000],
  ["lineD200", "bd.drawLine(2, 2, 142, 142);", 200],
  ["circle100", "bd.fillCircle(116, 116, 100);", 31416],
  ["text", 'bd.drawText(2, 2, Graphics.FONT_SMALL, "Score", Graphics.TEXT_JUSTIFY_LEFT);', undefined],
  ["clear", "bd.clear();", 233 * 233],
  ["setColor", "bd.setColor(0xFF8800, Graphics.COLOR_BLACK);", undefined],
  ["setFill", "bd.setFill(0xFF8800);", undefined],
  ["rect48", "bd.fillRectangle(8, 8, 48, 48);", 2304],
];
const timedLoop = (code: string) => `var t0 = System.getTimer(); var t1 = t0; var n = 0; var k = 0;
            while (t1 - t0 < DUR && k < maxPasses) { k++; ${code} ${code} n += 2; t1 = System.getTimer(); }
            return [n, t1 - t0];`;
const GRID_OPS = ["none", "rect16", "rect200", "quad", "poly100", "lineD200", "circle100", "text", "clear"];
const SURFACE_BG = { unset: -1, onBlack: 0, onClear: 1, fillOnly: 2 } as const;
type SurfaceExtra = [suffix: string, side: number, bg: number, noBlend: boolean, op: string];
const STRIP_SLOPES = [0, 0.5, 2];
const STRIP_MIPS: [number, number][] = [[64, 128], [32, 64], [16, 32]];
const STRIP_FLAGS = 2 * 2 * 3 * 2;
const numList = (xs: number[]) => `[${xs.join(", ")}]`;
const monkeyNumber = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(6));
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const FOLLOW_KIND = { full: SURFACE_KIND_NAMES.indexOf("full"), depth4: SURFACE_KIND_NAMES.indexOf("depth4") } as const;
const FOLLOW_TYPE = { source: 0, buffer: 1, aaPoly: 2 } as const;
type FollowCase = [type: number, a: number, b: number, c: number, name: string];
const DOOMLIKE_RAMPS = [0x8a5a2e, 0xb08850, 0x9a9a9a, 0x4f7a2a, 0xb02a1a, 0x3050b0, 0xd07a20, 0xd8c040, 0x5a3a20, 0x704a90, 0xc89878, 0x6a6a30, 0x2a8080, 0x40c0d0, 0xb040a0, 0xf0e8d8];
const scaleRgb = (rgb: number, v: number) => (Math.round(((rgb >> 16) & 255) * v) << 16) | (Math.round(((rgb >> 8) & 255) * v) << 8) | Math.round((rgb & 255) * v);
export const DOOMLIKE_PALETTE = DOOMLIKE_RAMPS.flatMap((rgb) => range(16).map((shade) => scaleRgb(rgb, 0.08 + 0.92 * (shade / 15))));
export const WALL_SIZES: [number, number][] = [[64, 64], [64, 32], [32, 32]];
export const wallDrawableId = ([w, h]: [number, number]) => `Wall${w}x${h}`;
export const SPRITE_LOAD_GROUPS = [
  { id: "SlA", n: 8, w: 48, h: 56, alpha: true },
  { id: "SlO", n: 8, w: 48, h: 56, alpha: false },
  { id: "SlS", n: 8, w: 16, h: 16, alpha: true },
  { id: "SlB", n: 4, w: 128, h: 128, alpha: true },
  { id: "SlP", n: 8, w: 48, h: 56, alpha: true },
];
const SPRITE_LOAD_PLAN: [number, string][] = [[0, "A"], [1, "O"], [2, "S"], [3, "B"], [0, "RA"], [4, "P"], [0, "RP"]];
const FORMAT_NAMES = ["full", "depth16", "depth8", "depth4", "pal64", "pal256", "pal16", "resource"];
const FORMAT_RESOURCE = FORMAT_NAMES.indexOf("resource");
const FORMAT_TRANSFORMS = ["none", "scaled", "sheared"];
const FORMAT_DRAW_CASES = WALL_SIZES.length * FORMAT_NAMES.length * 2 * FORMAT_TRANSFORMS.length;
const formatCaseNames = [
  ...WALL_SIZES.flatMap(([w, h]) => FORMAT_NAMES.flatMap((f) => [false, true].flatMap((tint) => FORMAT_TRANSFORMS.map((xf) => `draw.${w}x${h}.${f}.${xf}${tint ? ".tint" : ""}`)))),
  ...WALL_SIZES.flatMap(([w, h]) => FORMAT_NAMES.map((f) => `load.${w}x${h}.${f}`)),
];
const formatOptions = `function formatOptions(f, w, h) {
        if (f == 1) { return { :width => w, :height => h, :colorDepth => 16 }; }
        if (f == 2) { return { :width => w, :height => h, :colorDepth => 8 }; }
        if (f == 3) { return { :width => w, :height => h, :colorDepth => 4 }; }
        if (f == 4) { return { :width => w, :height => h, :palette => mFmtPal.slice(0, 64) }; }
        if (f == 5) { return { :width => w, :height => h, :palette => mFmtPal }; }
        if (f == 6) { return { :width => w, :height => h, :palette => mFmtPal.slice(0, 16) }; }
        return { :width => w, :height => h };
    }`;
const vectorFont = (size: number) => `var vf = Graphics.getVectorFont({ :face => ["RobotoCondensedBold", "RobotoRegular", "Roboto", "NotoSans"], :size => ${size} });`;
type Point = [number, number];
function clipToScreen(poly: Point[], side: number): Point[] {
  let out = poly;
  const edges: [(p: Point) => boolean, (a: Point, b: Point) => Point][] = [
    [(p) => p[0] >= 0, (a, b) => [0, a[1] + ((b[1] - a[1]) * (0 - a[0])) / (b[0] - a[0])]],
    [(p) => p[0] <= side - 1, (a, b) => [side - 1, a[1] + ((b[1] - a[1]) * (side - 1 - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= 0, (a, b) => [a[0] + ((b[0] - a[0]) * (0 - a[1])) / (b[1] - a[1]), 0]],
    [(p) => p[1] <= side - 1, (a, b) => [a[0] + ((b[0] - a[0]) * (side - 1 - a[1])) / (b[1] - a[1]), side - 1]],
  ];
  for (const [inside, cross] of edges) {
    const next: Point[] = [];
    out.forEach((cur, i) => {
      const prev = out[(i + out.length - 1) % out.length]!;
      if (inside(cur)) { if (!inside(prev)) next.push(cross(prev, cur)); next.push(cur); }
      else if (inside(prev)) next.push(cross(prev, cur));
    });
    out = next;
  }
  return out.map(([x, y]) => [Math.round(x), Math.round(y)]);
}
const clampToScreen = (poly: Point[], side: number): Point[] => poly.map(([x, y]) => [Math.min(side - 1, Math.max(0, x)), Math.min(side - 1, Math.max(0, y))]);
const ARG_NAMES = Array.from({ length: 18 }, (_, i) => `a${i}`);
const argbBuffer = (side: number, alpha: number) =>
  `var ab = Graphics.createBufferedBitmap({ :width => ${side}, :height => ${side} }).get(); var abd = ab.getDc(); abd.setBlendMode(Graphics.BLEND_MODE_SOURCE); abd.setFill(Graphics.createColor(${alpha}, 255, 0, 0)); abd.fillRectangle(0, 0, ${side}, ${side});`;
export const WRISTDOOM_HELPERS = `function busyMs(ms) {
        var end = System.getTimer() + ms;
        while (System.getTimer() < end) { System.getClockTime(); }
    }
    function workMs(ms) {
        var end = System.getTimer() + ms;
        var u = 0;
        while (System.getTimer() < end) { var a = 0; for (var i = 0; i < 20; i++) { a += i; } u++; }
        return u;
    }
    function spread(xs) {
        if (xs.size() == 0) { return "-"; }
        var lo = xs[0], hi = xs[0], sum = 0;
        for (var i = 0; i < xs.size(); i++) { sum += xs[i]; if (xs[i] < lo) { lo = xs[i]; } if (xs[i] > hi) { hi = xs[i]; } }
        return (sum / xs.size()) + "/" + lo + "/" + hi;
    }
    function frameStats(starts, ends) {
        var every = [], after = [];
        for (var i = 1; i < starts.size(); i++) { every.add(starts[i] - starts[i - 1]); after.add(starts[i] - ends[i - 1]); }
        return "every=" + spread(every) + " after=" + spread(after);
    }
    function pauseTick() { if (mTick != null) { mTick.stop(); mTick = null; } }
    function resumeTick() { if (mTick == null) { mTick = new Timer.Timer(); mTick.start(method(:tick), 250, true); } }
    function args4(a0, a1, a2, a3) {}
    function args8(a0, a1, a2, a3, a4, a5, a6, a7) {}
    function args18(${ARG_NAMES.join(", ")}) {}
    function sum18(${ARG_NAMES.join(", ")}) { return ${ARG_NAMES.join(" + ")}; }
    ${ARG_NAMES.map((_, i) => `var mP${i} = 0;`).join(" ")}
    function sumFields18() { return ${ARG_NAMES.map((_, i) => `mP${i}`).join(" + ")}; }
    function sumArray18(p) { return ${ARG_NAMES.map((_, i) => `p[${i}]`).join(" + ")}; }`;
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
export const AA_COVERAGE_PAGE = 20, DITHER_PAGE = 22, LOOK_PAGES = DITHER_PAGE;
export const AA_COVERAGE_GRID = 6;

// WristDoom's table and loop questions: one packed read against two, a
// ByteArray against an Array, an if-chain against a switch. Each indexes with
// a loop counter, as a renderer does, not a constant.
const TABLE_SIZE = 64;
const tableOf = (f: (i: number) => number, suffix = "") => `[${Array.from({ length: TABLE_SIZE }, (_, i) => f(i)).join(", ")}]${suffix}`;
const TABLE_SETUP = `var a = 0; var b = 0; var i = 0; var w = ${tableOf((i) => ((i * 7) << 16) | (i * 13))}; var xs = ${tableOf((i) => i * 7)}; var ys = ${tableOf((i) => i * 13)}; var ba = ${tableOf((i) => i * 3, "b")};`;
const BRANCHES = 8;
const TABLE_TESTS: LoopTest[] = [
  { name: "bc.table.indexOnly", op: `a = i & ${TABLE_SIZE - 1}; i++;`, setup: TABLE_SETUP, kind: "bytecode" },
  { name: "bc.table.array", op: `a = xs[i & ${TABLE_SIZE - 1}]; i++;`, setup: TABLE_SETUP, kind: "bytecode" },
  { name: "bc.table.byteArray", op: `a = ba[i & ${TABLE_SIZE - 1}]; i++;`, setup: TABLE_SETUP, kind: "bytecode" },
  { name: "bc.table.packedHigh", op: `a = (w[i & ${TABLE_SIZE - 1}] >> 16) & 0xFFFF; i++;`, setup: TABLE_SETUP, kind: "bytecode" },
  { name: "bc.table.packedBoth", op: `b = w[i & ${TABLE_SIZE - 1}]; a = (b >> 16) & 0xFFFF; b = b & 0xFFFF; i++;`, setup: TABLE_SETUP, kind: "bytecode" },
  { name: "bc.table.twoArrays", op: `a = xs[i & ${TABLE_SIZE - 1}]; b = ys[i & ${TABLE_SIZE - 1}]; i++;`, setup: TABLE_SETUP, kind: "bytecode" },
  {
    name: "bc.branch.ifChain8",
    op: `b = i & ${BRANCHES - 1}; ${Array.from({ length: BRANCHES - 1 }, (_, k) => `if (b == ${k}) { a = ${k + 1}; } else `).join("")}{ a = ${BRANCHES}; } i++;`,
    setup: TABLE_SETUP,
    kind: "bytecode",
    unroll: 4,
  },
  {
    name: "bc.branch.switch8",
    op: `switch (i & ${BRANCHES - 1}) { ${Array.from({ length: BRANCHES - 1 }, (_, k) => `case ${k}: a = ${k + 1}; break;`).join(" ")} default: a = ${BRANCHES}; } i++;`,
    setup: TABLE_SETUP,
    kind: "bytecode",
    unroll: 4,
  },
];

// ---------------------------------------------------------------- once
// Each body runs inside `function qN(dc)`; it prints #Q lines itself.
export interface OnceTest {
  name: string;
  body: string;
}

// ---------------------------------------------------------------- async
// start() runs once; poll(dc) runs on every tick (about 4 a second, or
// faster when the test asks for frames) and returns true when done.
export interface AsyncTest {
  name: string;
  timeoutMs: number;
  fields?: string; // extra member variables
  start: string;
  poll: string; // body of poll(dc), must `return true` when done
  methods?: string; // extra methods (callbacks)
}

// ---------------------------------------------------------------- cards
// Visual test cards, each shown for CARD_MS. `mj probe cards` renders the
// same cards here (out/cards/*.png) to compare with a photo of the watch.
export interface Card {
  name: string;
  body: string; // draws on dc
}

export interface ProbeSuite {
  width: number;
  height: number;
  hasAudio: boolean;
  hasScanCode: boolean;
  loops: LoopTest[];
  once: OnceTest[];
  async: AsyncTest[];
  cards: Card[];
  loopHelpers: string;
  wristdoomHelpers: string;
  gridCaseNames: Record<string, string[]>;
  aaCoverageCell: number;
  aaCoverageOrigin: number;
  aaCoverageDirs: Point[];
  aaCoverageTris: Point[][];
  wristdoomSeamPolys: Point[][];
}

const suiteCache = new Map<string, ProbeSuite>();

const LIST_256 = "var p = []; for (var i = 0; i < 256; i++) { p.add(i * 0x010101); }";

export function probeSuite(deviceId: string = DEFAULT_DEVICE): ProbeSuite {
  const cached = suiteCache.get(deviceId);
  if (cached) return cached;
  const prof = loadProfile(deviceId);
  const api = loadApi();
  const W = prof.width, H = prof.height, S = Math.min(W, H), CX = Math.floor(W / 2), CY = Math.floor(H / 2);
  const hasAudio = apiHas(api, "Toybox", "Audio", prof.ciqVersion);
  const hasScanCode = apiHas(api, "Toybox", "ScanCode", prof.ciqVersion);
  const sc = (n: number) => Math.round((n * S) / 466);
  const POLY = (n: number, r: number, cx = CX, cy = CY) =>
    "[" + Array.from({ length: n }, (_, i) => `[${Math.round(cx + r * Math.cos((i / n) * 2 * Math.PI))}, ${Math.round(cy + r * Math.sin((i / n) * 2 * Math.PI))}]`).join(", ") + "]";
  const POLY_REV = (n: number, r: number, cx = CX, cy = CY) =>
    "[" + Array.from({ length: n }, (_, i) => `[${Math.round(cx + r * Math.cos((-i / n) * 2 * Math.PI))}, ${Math.round(cy + r * Math.sin((-i / n) * 2 * Math.PI))}]`).join(", ") + "]";
  const SIDES = [1, 8, 32, 128, W];
  const LINE_LENGTHS = [8, 64, Math.min(200, W - 26), W - 26];
  const COLOUR_SWEEPS: LoopTest[] = [
    ...Object.entries(COLOUR_STATES).flatMap(([state, set]) => BUF_OPS.map(([op, code, pixels]) => draw(`Buf.colour.${state}.${op}`, code, pixels || undefined,
      `var bd = Graphics.createBufferedBitmap({ :width => 233, :height => 233 }).get().getDc(); ${set} var pts = [[2, 2], [12, 3], [13, 12], [3, 13]]; var big = ${pts(rect(16, 16, 96, 40))};`))),
    ...[32, 64, 96, 233].flatMap((n) => (["none", "orangeOnClear"] as const).map((state) => draw(`Buf.colour.${state}.dst${n}.rect16`, "bd.fillRectangle(2, 2, 16, 16);", 256,
      `var bd = Graphics.createBufferedBitmap({ :width => ${n}, :height => ${n} }).get().getDc(); ${COLOUR_STATES[state]}`))),
    ...(["orangeOnBlack", "orangeOnClear"] as const).flatMap((state) => [
      draw(`Dc.colour.${state}.rect.w128h128`, `dc.fillRectangle(${sc(100)}, ${sc(100)}, 128, 128);`, 16384, COLOUR_STATES[state]!.replace("bd.", "dc.")),
      draw(`Dc.colour.${state}.poly.w96h40`, "dc.fillPolygon(big);", 3840, `${COLOUR_STATES[state]!.replace("bd.", "dc.")} var big = ${pts(rect(sc(133), sc(133), 96, 40))};`),
      draw(`Dc.colour.${state}.line.d200`, "dc.drawLine(10, 10, 150, 150);", 200, COLOUR_STATES[state]!.replace("bd.", "dc.")),
    ]),
  ];
  const bh16 = Math.ceil(H / 16), bw16 = Math.ceil(W / 16), bh64 = Math.ceil(H / 64);
  const PATTERN_AND_GRADIENT_SWEEPS: LoopTest[] = [
    draw("Dc.gradient.bands16h", `for (var i = 0; i < 16; i++) { dc.setColor(i * 0x0F0F0F, -1); dc.fillRectangle(0, i * ${bh16}, ${W}, ${bh16}); }`, W * H),
    draw("Dc.gradient.bands16v", `for (var i = 0; i < 16; i++) { dc.setColor(i * 0x0F0F0F, -1); dc.fillRectangle(i * ${bw16}, 0, ${bw16}, ${H}); }`, W * H),
    draw("Dc.gradient.bands64h", `for (var i = 0; i < 64; i++) { dc.setColor(i * 0x040404, -1); dc.fillRectangle(0, i * ${bh64}, ${W}, ${bh64}); }`, W * H),
    draw(`Dc.gradient.lines${H}h`, `for (var i = 0; i < ${H}; i++) { dc.setColor(i * 0x000102, -1); dc.drawLine(0, i, ${W}, i); }`, W * H),
    draw("Dc.gradient.texture1x64", `dc.fillRectangle(0, 0, ${W}, ${H});`, W * H, `${gradientBuffer(1, 64)} dc.setFill(new Graphics.BitmapTexture({ :bitmap => gb }));`),
    draw("Dc.gradient.texture64x1", `dc.fillRectangle(0, 0, ${W}, ${H});`, W * H, `${gradientBuffer(64, 1)} dc.setFill(new Graphics.BitmapTexture({ :bitmap => gb }));`),
    draw("Dc.gradient.texture1x64.circle", `dc.fillCircle(${CX}, ${CY}, ${CX});`, Math.round(Math.PI * CX * CX), `${gradientBuffer(1, 64)} dc.setFill(new Graphics.BitmapTexture({ :bitmap => gb }));`),
    draw("Dc.gradient.scaled1x64", `dc.drawScaledBitmap(0, 0, ${W}, ${H}, gb);`, W * H, gradientBuffer(1, 64)),
    draw("Dc.gradient.scaled64x1", `dc.drawScaledBitmap(0, 0, ${W}, ${H}, gb);`, W * H, gradientBuffer(64, 1)),
    ...[8, 32, 128].flatMap((tile) => [64, W].map((side) => draw(`Dc.pattern.tile${tile}.rect${side}`, `dc.fillRectangle(0, 0, ${side}, ${side});`, side * side,
      `var tb = Graphics.createBufferedBitmap({ :width => ${tile}, :height => ${tile} }).get(); var td = tb.getDc(); td.setColor(0x2060A0, 0x000000); td.clear(); td.fillRectangle(0, 0, ${tile / 2}, ${tile / 2}); dc.setFill(new Graphics.BitmapTexture({ :bitmap => tb }));`))),
    ...[32, sc(100), CX - 3].map((r) => draw(`Dc.pattern.circle.r${r}`, `dc.fillCircle(${CX}, ${CY}, ${r});`, Math.round(Math.PI * r * r), "dc.setFill(mTex);")),
    draw("Buf.pattern.rect200", "bd.fillRectangle(16, 16, 200, 200);", 40000, `${BUF233} bd.setFill(mTex);`),
  ];
  const full16 = Math.floor(W / 16), full8 = Math.floor(W / 8);
  const CUSTOM_FONT_SWEEPS: LoopTest[] = [
    ...([["Tiles16", 16, full16], ["Tiles8", 8, full8]] as const).flatMap(([id, px, full]) => [
      ...[1, 8, full].map((n) => draw(`Dc.font.${id}.row${n}`, `dc.drawText(1, ${CY - 8}, tf, "${"A".repeat(n)}", Graphics.TEXT_JUSTIFY_LEFT);`, n * px * px, tileFont(id))),
      draw(`Dc.font.${id}.row${full}.checker`, `dc.drawText(1, ${CY - 8}, tf, "${"B".repeat(full)}", Graphics.TEXT_JUSTIFY_LEFT);`, full * px * px, tileFont(id)),
      draw(`Dc.font.${id}.col${full}`, `dc.drawText(${CX - 8}, 1, tf, "${tileGrid("A", 1, full)}", Graphics.TEXT_JUSTIFY_LEFT);`, full * px * px, tileFont(id)),
      draw(`Dc.font.${id}.grid${full}`, `dc.drawText(1, 1, tf, "${tileGrid("A", full, full)}", Graphics.TEXT_JUSTIFY_LEFT);`, full * full * px * px, tileFont(id)),
      draw(`Dc.font.${id}.grid${full}.mixed`, `dc.drawText(1, 1, tf, "${Array.from({ length: full }, (_, r) => Array.from({ length: full }, (_, c) => "ABCD"[(r + c) % 4]).join("")).join("\\n")}", Graphics.TEXT_JUSTIFY_LEFT);`, full * full * px * px, tileFont(id)),
    ]),
    draw("Buf.font.Tiles16.grid14", `bd.drawText(1, 1, tf, "${tileGrid("A", 14, 14)}", Graphics.TEXT_JUSTIFY_LEFT);`, 14 * 14 * 256, `${BUF233} ${tileFont("Tiles16")}`),
    draw("Dc.text.small.lines8", `dc.drawText(10, 20, Graphics.FONT_SMALL, "${tileGrid("W", 12, 8)}", Graphics.TEXT_JUSTIFY_LEFT);`),
  ];
  const polyPoints = (n: number, r: number) => Array.from({ length: n }, (_, i) => [Math.round(CX + r * Math.cos((i / n) * 2 * Math.PI)), Math.round(CY + r * Math.sin((i / n) * 2 * Math.PI))]);
  const q1 = sc(60), q1e = sc(140), q2 = sc(300), q2e = sc(380), qSz = sc(80);
  const batchStep = sc(50), batchSz = sc(40);
  const RESEARCH_SWEEPS: LoopTest[] = [
    ...[156, 233, 311].flatMap((side) => [
      draw(`Dc.baked.full${side}.blit`, "dc.drawBitmap(0, 0, bb);", side * side, bakedBuffer(side)),
      draw(`Dc.baked.full${side}.scaled${W}`, `dc.drawScaledBitmap(0, 0, ${W}, ${H}, bb);`, W * H, bakedBuffer(side)),
    ]),
    ...[CX, W].flatMap((side) => [
      draw(`Dc.baked.pal16x${side}.blit`, "dc.drawBitmap(0, 0, bb);", side * side, bakedBuffer(side, 16)),
      draw(`Dc.baked.pal16x${side}.scaled${W}`, `dc.drawScaledBitmap(0, 0, ${W}, ${H}, bb);`, W * H, bakedBuffer(side, 16)),
    ]),
    ...[2, 4, 16, 64].map((n) => draw(`Dc.palette.cycle${n}.233`, "bb.setPalette(pal); dc.drawBitmap(0, 0, bb);", 233 * 233, `${bakedBuffer(233, n)} var pal = ${paletteOf(n)};`)),
    ...[2, 4, 8, 16].flatMap((w) => [sc(60), CY, H].map((h) => draw(`Dc.walls.slice${w}.h${h}`, `for (var i = 0; i < ${Math.floor(W / w)}; i++) { dc.fillRectangle(i * ${w}, ${CY - h / 2}, ${w}, ${h}); }`, W * h))),
    ...[4, 16, 64].flatMap((n) => [20, CX - 3].flatMap((r) => [
      draw(`Dc.polyPts.v${n}.r${r}.literal`, `dc.fillPolygon(${pts(polyPoints(n, r))});`, undefined),
      draw(`Dc.polyPts.v${n}.r${r}.prebuilt`, "dc.fillPolygon(pp);", undefined, `var pp = ${pts(polyPoints(n, r))};`),
    ])),
    draw("Dc.polyPts.twoQuads.separate", "dc.fillPolygon(qa); dc.fillPolygon(qb);", undefined, `var qa = ${pts(rect(q1, q1, qSz, qSz))}; var qb = ${pts(rect(q2, q2, qSz, qSz))};`),
    draw("Dc.polyPts.twoQuads.merged", "dc.fillPolygon(qm);", undefined, `var qm = ${pts([[q1, q1], [q1e, q1], [q1e, q1e], [q2, q2], [q2e, q2], [q2e, q2e], [q2, q2e], [q2, q2], [q1e, q1e], [q1, q1e]])};`),
    ...[20, sc(80), CX - 3].flatMap((r) => [false, true].map((aa) => draw(`Dc.aa.poly4.r${r}.${aa ? "on" : "off"}`, "dc.fillPolygon(pp);", 2 * r * r, `dc.setAntiAlias(${aa}); var pp = ${pts(polyPoints(4, r))};`))),
    ...[20, sc(80), CX - 3].flatMap((r) => [false, true].map((aa) => draw(`Dc.aa.circle.r${r}.${aa ? "on" : "off"}`, `dc.fillCircle(${CX}, ${CY}, ${r});`, Math.round(Math.PI * r * r), `dc.setAntiAlias(${aa});`))),
    ...[1, 4, 40].flatMap((colours) => [
      draw(`Dc.batch.rects40.colours${colours}`, `for (var i = 0; i < 40; i++) { if (i % ${40 / colours} == 0) { dc.setColor(0x102030 * (i + 1), -1); } dc.fillRectangle((i % 8) * ${batchStep}, (i / 8) * ${batchStep}, ${batchSz}, ${batchSz}); }`),
      draw(`Buf.batch.rects40.colours${colours}`, `for (var i = 0; i < 40; i++) { if (i % ${40 / colours} == 0) { bd.setColor(0x102030 * (i + 1), -1); } bd.fillRectangle((i % 8) * 28, (i / 8) * 28, 24, 24); }`, undefined, BUF233),
    ]),
    ...[10, 50].flatMap((percent) => (["clear", "opaque"] as const).map((bg) => draw(`Dc.font.Tiles16.grid${full16}.fill${percent}.${bg}`,
      `dc.drawText(1, 1, tf, "${sparseGrid(full16, percent).join("\\n")}", Graphics.TEXT_JUSTIFY_LEFT);`,
      undefined, `${tileFont("Tiles16")} dc.setColor(0xFF8800, ${bg === "clear" ? "Graphics.COLOR_TRANSPARENT" : "0x000040"});`))),
    draw("Dc.text.small.spaces30", `dc.drawText(10, ${CY}, Graphics.FONT_SMALL, "W${" ".repeat(28)}W", Graphics.TEXT_JUSTIFY_LEFT);`),
  ];
  const FROM_SURFACE_OPS: [string, string, number][] = [
    ["blit", "dc.drawBitmap(0, 0, sb);", 233 * 233],
    [`scaled${W}`, `dc.drawScaledBitmap(0, 0, ${W}, ${H}, sb);`, W * H],
    ["slice32", `dc.drawBitmap2(${sc(100)}, ${sc(100)}, sb, { :bitmapX => 0, :bitmapY => 0, :bitmapWidth => 32, :bitmapHeight => 32 });`, 1024],
  ];
  const LOOP_HELPERS = `function logMemory(label) {
        var st = System.getSystemStats();
        System.println("#Q memory " + label + " used=" + st.usedMemory + " free=" + st.freeMemory);
    }
    var mGridQuad = [[2, 2], [12, 3], [13, 12], [3, 13]];
    var mGridPoly = [[116, 16], [216, 116], [116, 216], [16, 116]];
    function mkSurface(kind, side) {
        try {
            var r = null;
            ${SURFACE_KIND_NAMES.map((k, i) => `if (kind == ${i}) { r = Graphics.createBufferedBitmap({ :width => side, :height => side${SURFACE_KINDS[k]} }); }`).join("\n            ")}
            return r == null ? null : r.get();
        } catch (ex) {
            return null;
        }
    }
    function surfaceLoop(dc, kind, side, bg, noBlend, op, maxPasses) {
        var sb = mkSurface(kind, side);
        if (sb == null) { return [0, 0]; }
        var bd = sb.getDc();
        if (bg == 0 || bg == 1) { bd.setColor(0xFF8800, bg == 0 ? Graphics.COLOR_BLACK : Graphics.COLOR_TRANSPARENT); }
        if (bg == 2) { bd.setFill(0xFF8800); }
        if (noBlend) { bd.setBlendMode(Graphics.BLEND_MODE_SOURCE); }
        try {
        ${SURFACE_OPS.map(([, code], i) => `if (op == ${i}) {\n            ${timedLoop(code)}\n        }`).join("\n        ")}
        bd.fillCircle(116, 116, 80);
        ${FROM_SURFACE_OPS.map(([, code], i) => `if (op == ${SURFACE_OPS.length + i}) {\n            ${timedLoop(code)}\n        }`).join("\n        ")}
        } catch (ex) {
            return [-1, ex.getErrorMessage()];
        }
        return [0, 0];
    }`;
  const SURFACE_ALL_OPS = [...SURFACE_OPS.map(([o]) => o), ...FROM_SURFACE_OPS.map(([o]) => o)];
  const SURFACE_EXTRAS: SurfaceExtra[] = [
    ["setColor", 233, SURFACE_BG.unset, false, "setColor"],
    ["unset.rect200", 233, SURFACE_BG.unset, false, "rect200"],
    ["setFill", 233, SURFACE_BG.unset, false, "setFill"],
    ["fillOnly.rect200", 233, SURFACE_BG.fillOnly, false, "rect200"],
    ["fillOnly.circle100", 233, SURFACE_BG.fillOnly, false, "circle100"],
    ["side64.rect48", 64, SURFACE_BG.onBlack, false, "rect48"],
    ["side64.clear", 64, SURFACE_BG.onBlack, false, "clear"],
    ...FROM_SURFACE_OPS.map(([op]): SurfaceExtra => [`from.${op}`, 233, SURFACE_BG.onBlack, false, op]),
  ];
  const crossPerKind = 2 * 2 * GRID_OPS.length;
  const surfaceGridSteps = SURFACE_KIND_NAMES.length * (crossPerKind + SURFACE_EXTRAS.length);
  const STRIP_TALL: [number, number][] = [[4, H], [16, sc(300)], [32, sc(200)], [60, 60]];
  const STRIP_WIDE: [number, number][] = [[W, 4], [sc(300), 16], [sc(200), 32]];
  const STRIP_TALL_CASES = STRIP_TALL.length * STRIP_SLOPES.length * 2 * STRIP_FLAGS;
  const STRIP_WIDE_CASES = STRIP_WIDE.length * 2 * STRIP_FLAGS;
  function surfaceGridName(step: number): string {
    const perKind = crossPerKind + SURFACE_EXTRAS.length;
    const kind = SURFACE_KIND_NAMES[Math.floor(step / perKind)];
    const j = step % perKind;
    if (j >= crossPerKind) return `${kind}.${SURFACE_EXTRAS[j - crossPerKind]![0]}`;
    const noBlend = j >= 2 * GRID_OPS.length;
    const onBlack = Math.floor(j / GRID_OPS.length) % 2 === 0;
    return `${kind}${noBlend ? ".noBlend" : ".blend"}${onBlack ? ".onBlack." : ".onClear."}${GRID_OPS[j % GRID_OPS.length]}`;
  }
  function stripGridName(step: number): string {
    const tall = step < STRIP_TALL_CASES;
    let i = tall ? step : step - STRIP_TALL_CASES;
    const take = (k: number) => { const v = i % k; i = Math.floor(i / k); return v; };
    const aa = take(2) === 1, mip = take(STRIP_MIPS.length), clip = take(2) === 1, tint = take(2) === 1;
    let shape: string;
    if (tall) {
      const whole = take(2) === 1;
      const slope = STRIP_SLOPES[take(STRIP_SLOPES.length)]!;
      const [w, h] = STRIP_TALL[i]!;
      shape = `tall.w${w}h${h}.slope${monkeyNumber(slope)}${whole ? ".whole" : ".slice"}`;
    } else {
      const rotated = take(2) === 1;
      const [w, h] = STRIP_WIDE[i]!;
      shape = `wide.w${w}h${h}${rotated ? ".rotated" : ".scaled"}`;
    }
    return `${shape}.mip${STRIP_MIPS[mip]![0]}${tint ? ".tint" : ""}${clip ? ".clip" : ""}${aa ? ".aa" : ""}`;
  }
  const FOLLOW_SOURCE_OPS = [`strip4x${H}`, "blit"];
  const FOLLOW_BUF_OPS = ["clear", "rect16", "poly100", "blit", `scaled${W}`];
  const FOLLOW_CASES: FollowCase[] = [
    ...(["full", "depth4"] as const).flatMap((fmt) => [8, 16, 32, 64, 128].flatMap((w) => FOLLOW_SOURCE_OPS.map((op, o): FollowCase =>
      [FOLLOW_TYPE.source, fmt === "full" ? 0 : 1, w, o, `source.${fmt}.${w}x${2 * w}.${op}`]))),
    ...(["full", "depth4"] as const).flatMap((kind) => [32, 64, 128, 233, W].flatMap((side) => FOLLOW_BUF_OPS.map((op): FollowCase =>
      [FOLLOW_TYPE.buffer, FOLLOW_KIND[kind], side, SURFACE_ALL_OPS.indexOf(op), `buffer.${kind}.side${side}.${op}`]))),
    ...[[sc(40), 4], [sc(160), 4], [sc(100), 3], [sc(100), 8], [sc(100), 16], [sc(100), 32]].flatMap(([r, v]) => [0, 1].map((aa): FollowCase =>
      [FOLLOW_TYPE.aaPoly, r!, v!, aa, `aaPoly.r${r}.v${v}.${aa ? "on" : "off"}`])),
  ];
  const XFORM_NS = [16, 64, 256];
  const xformCaseNames = XFORM_NS.flatMap((n) => ["filter", "loop"].map((k) => `xform2d.n${n}.${k}`));
  // A random insertion sort of 128 runs about 170k bytecodes in one callback,
  // over WATCHDOG_SHARE, so that one case sorts 64.
  const SORT_NS = [8, 32, 128];
  const SORT_KINDS = ["copy", "insert", "keys", "packed"] as const;
  const SORT_ORDERS = ["random", "near"] as const;
  const sortCases: { name: string; n: number; order: number; kind: number }[] = [
    ...SORT_NS.flatMap((n) => SORT_ORDERS.flatMap((o, oi) => SORT_KINDS.map((k, ki) => {
      const m = k === "insert" && o === "random" && n === 128 ? 64 : n;
      return { name: `${k}.n${m}.${o}`, n: m, order: oi, kind: ki };
    }))),
    ...SORT_ORDERS.map((o, oi) => ({ name: `comparator.n32.${o}`, n: 32, order: oi, kind: SORT_KINDS.length })),
  ];
  const sortBytecodes = (c: (typeof sortCases)[number]) =>
    c.n * 40 + (c.kind === 1 ? (c.order === 0 ? (c.n * c.n * 40) / 4 : c.n * 50) : 0) + (c.kind === SORT_KINDS.length ? c.n * Math.log2(c.n) * 12 : 0);
  const GRID_CASE_NAMES: Record<string, string[]> = {
    xformGrid: xformCaseNames,
    sortGrid: sortCases.map((c) => c.name),
    formatGrid: formatCaseNames,
    surfaceGrid: range(surfaceGridSteps).map(surfaceGridName),
    stripGrid: range(STRIP_TALL_CASES + STRIP_WIDE_CASES).map(stripGridName),
    followGrid: FOLLOW_CASES.map(([, , , , name]) => name),
  };
  const SDK_SWEEPS: LoopTest[] = [
    ...([[`rect${W}`, `dc.fillRectangle(0, 0, ${W}, ${H});`], [`poly${CX - 3}`, `dc.fillPolygon(${POLY(4, CX - 3)});`], [`circle${CX - 3}`, `dc.fillCircle(${CX}, ${CY}, ${CX - 3});`]] as const).flatMap(([op, code]) =>
      (["blend", "noBlend"] as const).map((mode) => draw(`Dc.blendMode.${mode}.${op}`, code, undefined, mode === "noBlend" ? "dc.setBlendMode(Graphics.BLEND_MODE_SOURCE);" : ""))),
    draw("Dc.drawOffsetBitmap.atlas16", `dc.drawOffsetBitmap(${sc(100)}, ${sc(100)}, 16, 0, 16, 16, mAtlas);`, 256),
    draw("Dc.drawOffsetBitmap.buf16", `dc.drawOffsetBitmap(${sc(100)}, ${sc(100)}, 16, 0, 16, 16, mBuf);`, 256),
    draw("Dc.stroke.texture.lineD200pen8", "dc.drawLine(10, 10, 150, 150);", 1600, "dc.setStroke(mTex); dc.setPenWidth(8);"),
    draw(`Dc.stroke.texture.circleR${sc(100)}pen8`, `dc.drawCircle(${CX}, ${CY}, ${sc(100)});`, Math.round(50 * sc(100)), "dc.setStroke(mTex); dc.setPenWidth(8);"),
    draw(`Dc.stroke.colour.circleR${sc(100)}pen8`, `dc.drawCircle(${CX}, ${CY}, ${sc(100)});`, Math.round(50 * sc(100)), "dc.setPenWidth(8);"),
    ...[2, 6].flatMap((scale) => (["POINT", "BILINEAR"] as const).map((filter) => draw(`Dc.drawBitmap2.scale${scale}.${filter.toLowerCase()}`,
      `dc.drawBitmap2(0, 0, mBuf, { :transform => xf, :filterMode => Graphics.FILTER_MODE_${filter} });`, 4096 * scale * scale, `var xf = new Graphics.AffineTransform(); xf.scale(${scale}, ${scale});`))),
    draw("Dc.drawBitmap2.rotPoint", `dc.drawBitmap2(${sc(200)}, ${sc(200)}, mBuf, { :transform => mRot, :filterMode => Graphics.FILTER_MODE_POINT });`, 4096),
    draw("Dc.drawBitmap2.tintScaled6", "dc.drawBitmap2(0, 0, mBuf, { :transform => xf, :tintColor => 0xFF8080 });", 4096 * 36, "var xf = new Graphics.AffineTransform(); xf.scale(6, 6);"),
    ...[24, 48].flatMap((size) => [
      draw(`Dc.vector.radial.s${size}`, `if (vf != null) { dc.drawRadialText(${CX}, ${CY}, vf, "Score 99", Graphics.TEXT_JUSTIFY_CENTER, 90, ${sc(200)}, Graphics.RADIAL_TEXT_DIRECTION_CLOCKWISE); }`, undefined, vectorFont(size)),
      draw(`Dc.vector.angled.s${size}`, `if (vf != null) { dc.drawAngledText(${CX}, ${CY}, vf, "Score 99", Graphics.TEXT_JUSTIFY_CENTER, 30); }`, undefined, vectorFont(size)),
      draw(`Dc.vector.straight.s${size}`, `if (vf != null) { dc.drawText(${CX}, ${CY}, vf, "Score 99", Graphics.TEXT_JUSTIFY_CENTER); }`, undefined, vectorFont(size)),
    ]),
    draw("Graphics.getVectorFont", 'vf = Graphics.getVectorFont({ :face => ["RobotoCondensedBold", "RobotoRegular", "Roboto", "NotoSans"], :size => 32 });', undefined, "var vf = null;"),
    draw("Dc.getTextDimensions", 'td = dc.getTextDimensions("Score 99", Graphics.FONT_SMALL);', undefined, "var td = null;"),
    draw("Graphics.fitTextToArea", 'ft = Graphics.fitTextToArea("The quick brown fox jumps over the lazy dog", Graphics.FONT_SMALL, 200, 100, true);', undefined, "var ft = null;"),
    ...([[32, 8], [W, H]] as const).flatMap(([w, h]) => [
      draw(`Dc.roundRect.draw.w${w}h${h}`, `dc.drawRoundedRectangle(0, 0, ${w}, ${h}, 4);`, 2 * (w + h)),
      draw(`Dc.ellipse.draw.a${w / 2}b${h / 2}`, `dc.drawEllipse(${CX}, ${CY}, ${w / 2}, ${h / 2});`),
    ]),
  ];
  const WALL_POLYS: Record<string, Record<string, Point[]>> = {
    floor: {
      inside: [[sc(120), sc(300)], [sc(346), sc(300)], [sc(446), sc(440)], [sc(20), sc(440)]],
      justOff: [[sc(120), sc(300)], [sc(346), sc(300)], [sc(516), sc(480)], [sc(-50), sc(480)]],
      farOffX: [[sc(120), sc(300)], [sc(346), sc(300)], [2000 + W, sc(440)], [-2000, sc(440)]],
      farOffXY: [[sc(120), sc(300)], [sc(346), sc(300)], [2000 + W, 2000 + H], [-2000, 2000 + H]],
    },
    wall: {
      inside: [[sc(180), sc(100)], [sc(286), sc(130)], [sc(286), sc(330)], [sc(180), sc(360)]],
      justOff: [[sc(-50), sc(60)], [sc(286), sc(130)], [sc(286), sc(330)], [sc(-50), sc(400)]],
      farOffX: [[-2000, -1500], [sc(286), sc(130)], [sc(286), sc(330)], [-2000, 2000]],
      farOffXY: [[-2000, -2000], [sc(286), sc(130)], [sc(286), sc(330)], [-2000, 2000 + H]],
    },
  };
  const barH = sc(80), barY = H - barH;
  const stripH = sc(200), stripX = sc(200), stripY = sc(100), clipCutY = sc(180), clipCutH = sc(40);
  const STRIP_OPTS = `var xf = new Graphics.AffineTransform(); xf.setMatrix([1.0, 0.0, 0.0, 0.0, ${stripH}.0 / 64, 0.0]); var opts = { :bitmapX => 8, :bitmapY => 0, :bitmapWidth => 8, :bitmapHeight => 64, :transform => xf };`;
  const statusBar = (depth?: number) => `var sb = Graphics.createBufferedBitmap({ :width => ${W}, :height => ${barH}${depth ? `, :colorDepth => ${depth}` : ""} }).get(); var sbd = sb.getDc(); sbd.setColor(0x404040, 0x202020); sbd.clear(); sbd.setColor(0xC0A060, -1); sbd.fillRectangle(${sc(20)}, ${sc(10)}, ${sc(120)}, ${sc(60)}); sbd.drawText(${CX}, ${sc(20)}, Graphics.FONT_SMALL, "100%", Graphics.TEXT_JUSTIFY_CENTER);`;
  const FULL = W * H;
  const ALPHA_SWEEPS: LoopTest[] = [
    draw(`Dc.argb.setColor.rect${W}`, `dc.fillRectangle(0, 0, ${W}, ${H});`, FULL, "dc.setColor(Graphics.createColor(128, 255, 0, 0), -1);"),
    draw(`Dc.argb.setFill.rect${W}`, `dc.fillRectangle(0, 0, ${W}, ${H});`, FULL, "dc.setFill(Graphics.createColor(128, 255, 0, 0));"),
    draw(`Dc.argb.opaque.rect${W}`, `dc.fillRectangle(0, 0, ${W}, ${H});`, FULL, "dc.setFill(Graphics.createColor(255, 255, 0, 0));"),
    ...[128, 255].flatMap((alpha) => [
      draw(`Dc.argb.a${alpha}.scaled4to${W}`, `dc.drawScaledBitmap(0, 0, ${W}, ${H}, ab);`, FULL, argbBuffer(4, alpha)),
      draw(`Dc.argb.a${alpha}.bitmap2.4to${W}`, "dc.drawBitmap2(0, 0, ab, { :transform => xf });", FULL, `${argbBuffer(4, alpha)} var xf = new Graphics.AffineTransform(); xf.scale(${W / 4}, ${H / 4});`),
      draw(`Dc.argb.a${alpha}.texture${W}`, `dc.fillRectangle(0, 0, ${W}, ${H});`, FULL, `${argbBuffer(8, alpha)} dc.setFill(new Graphics.BitmapTexture({ :bitmap => ab }));`),
    ]),
  ];
  const WRISTDOOM_SWEEPS: LoopTest[] = [
    ...Object.entries(WALL_POLYS).flatMap(([shape, placements]) => {
      const far = placements.farOffXY!;
      const all: Record<string, Point[]> = { ...placements, clipped: clipToScreen(far, W), clamped: clampToScreen(far, W) };
      return Object.entries(all).flatMap(([where, poly]) => [false, true].map((aa) =>
        draw(`Dc.offPoly.${shape}.${where}.${aa ? "aa" : "plain"}`, "dc.fillPolygon(pp);", undefined, `dc.setAntiAlias(${aa}); var pp = ${pts(poly)};`)));
    }),
    draw("Dc.clearClip", "dc.clearClip();"),
    draw(`Dc.strip8x${stripH}.noClip`, `dc.drawBitmap2(${stripX}, ${stripY}, mBuf, opts);`, 8 * stripH, STRIP_OPTS),
    draw(`Dc.strip8x${stripH}.setClipWhole`, `dc.setClip(${stripX}, ${stripY}, 8, ${stripH}); dc.drawBitmap2(${stripX}, ${stripY}, mBuf, opts);`, 8 * stripH, STRIP_OPTS),
    draw(`Dc.strip8x${stripH}.setClipCut${clipCutH}`, `dc.setClip(${stripX}, ${clipCutY}, 8, ${clipCutH}); dc.drawBitmap2(${stripX}, ${stripY}, mBuf, opts);`, 8 * clipCutH, STRIP_OPTS),
    draw(`Dc.strip8x${stripH}.setClipCut${clipCutH}.clearClip`, `dc.setClip(${stripX}, ${clipCutY}, 8, ${clipCutH}); dc.drawBitmap2(${stripX}, ${stripY}, mBuf, opts); dc.clearClip();`, 8 * clipCutH, STRIP_OPTS),
    draw("Dc.clear.clip16", "dc.clear();", 256, `dc.setClip(${sc(200)}, ${sc(200)}, 16, 16);`),
    draw(`Dc.statusBar${W}x${barH}.full`, `dc.drawBitmap(0, ${barY}, sb);`, W * barH, statusBar()),
    draw(`Dc.statusBar${W}x${barH}.depth4`, `dc.drawBitmap(0, ${barY}, sb);`, W * barH, statusBar(4)),
    { name: "bc.callArgs4", op: "args4(1, 2, 3, 4);", kind: "bytecode" },
    { name: "bc.callArgs8", op: "args8(1, 2, 3, 4, 5, 6, 7, 8);", kind: "bytecode" },
    { name: "bc.callArgs18", op: `args18(${ARG_NAMES.map((_, i) => i).join(", ")});`, kind: "bytecode" },
    { name: "bc.pass18.args", op: `a = sum18(${ARG_NAMES.map((_, i) => i).join(", ")});`, setup: "var a = 0;", kind: "bytecode", unroll: 2 },
    { name: "bc.pass18.fields", op: `${ARG_NAMES.map((n, i) => `mP${i} = ${i};`).join(" ")} a = sumFields18();`, setup: "var a = 0;", kind: "bytecode", unroll: 2 },
    { name: "bc.pass18.array", op: `${ARG_NAMES.map((n, i) => `pk[${i}] = ${i};`).join(" ")} a = sumArray18(pk);`, setup: "var a = 0; var pk = new [18];", kind: "bytecode", unroll: 2 },
    { name: "bc.readLocal", op: "a = b;", setup: "var a = 0; var b = 5;", kind: "bytecode" },
    { name: "bc.readField", op: "a = mX;", setup: "var a = 0;", kind: "bytecode" },
    { name: "bc.toNumber.number", op: "a = whole.toNumber();", setup: "var a = 0; var whole = 7;", kind: "bytecode" },
  ];
  const aaCoverageCell = sc(52);
  const aaCoverageOrigin = CX - Math.floor((aaCoverageCell * AA_COVERAGE_GRID) / 2);
  const aaReach = Math.max(12, aaCoverageCell - 8);
  const aaCoverageDirs: Point[] = Array.from({ length: 16 }, (_, k): Point => {
    const t = (k * Math.PI) / 16, cos = Math.cos(t), sin = Math.sin(t);
    let dx: number, dy: number;
    if (Math.abs(cos) >= Math.abs(sin)) { dx = Math.sign(cos) * aaReach; dy = Math.round(dx * Math.tan(t)) || 1; while (gcd(dx, dy) !== 1) dy++; }
    else { dy = aaReach; dx = Math.round(aaReach / Math.tan(t)) || 1; while (gcd(dx, dy) !== 1) dx++; }
    return [dx, dy];
  });
  const aaCoverageTris: Point[][] = (() => {
    const last = AA_COVERAGE_GRID - 1, out: Point[][] = [];
    for (let cell = 0; cell < AA_COVERAGE_GRID * AA_COVERAGE_GRID; cell++) {
      const r = Math.floor(cell / AA_COVERAGE_GRID), c = cell % AA_COVERAGE_GRID;
      if ((r === 0 || r === last) && (c === 0 || c === last)) continue;
      const [dx, dy] = aaCoverageDirs[Math.floor(out.length / 2)]!;
      const x0 = aaCoverageOrigin + c * aaCoverageCell + 4, y0 = aaCoverageOrigin + r * aaCoverageCell + 4;
      const a: Point = [x0 + Math.max(0, -dx), y0 + Math.max(0, -dy)], b: Point = [a[0] + dx, a[1] + dy];
      out.push([a, b, out.length % 2 ? [b[0], a[1]] : [a[0], b[1]]]);
    }
    return out;
  })();
  const wristdoomSeamPolys: Point[][] = Array.from({ length: 6 }, (_, row) => {
    const y0 = sc(250 + row * row * 6), y1 = sc(250 + (row + 1) * (row + 1) * 6);
    const half0 = 40 + row * row * 9, half1 = 40 + (row + 1) * (row + 1) * 9;
    return Array.from({ length: 4 }, (_, col): Point[] => {
      const x = (half: number, c: number) => sc(Math.round(233 + (c - 2) * (half / 2)));
      return [[x(half0, col), y0], [x(half0, col + 1), y0], [x(half1, col + 1), y1], [x(half1, col), y1]];
    });
  }).flat();
  const OPEN_GAP_SWEEPS: LoopTest[] = [
    ...[2, 8, 32, 96, 200].flatMap((w) => [1, 3, 10, 40, 120].map((h) => polyTest(`Buf.poly.w${w}h${h}`, "bd", rect(16, 16, w, h), BUF233))),
    ...[32, 200].flatMap((w) => [1, 3, 10, 40].map((h) => polyTest(`Buf.poly.slant.w${w}h${h}`, "bd", slant(16, 16, w, h), BUF233))),
    ...[8, 96, 200].flatMap((w) => [3, 10, 120].map((h) => polyTest(`Dc.poly.w${w}h${h}`, "dc", rect(sc(133), sc(133), w, h)))),
    ...[3, 5, 8, 12].map((n) => polyTest(`Buf.poly.v${n}`, "bd", Array.from({ length: n }, (_, i) => [Math.round(116 + 30 * Math.cos((i / n) * 2 * Math.PI)), Math.round(116 + 30 * Math.sin((i / n) * 2 * Math.PI))]), BUF233)),
    polyTest("Buf.poly.out.left", "bd", rect(-48, 100, 96, 10), BUF233),
    polyTest("Buf.poly.out.right", "bd", rect(185, 100, 96, 10), BUF233),
    polyTest("Buf.poly.out.top", "bd", rect(60, -5, 96, 10), BUF233),
    polyTest("Buf.poly.out.beyond", "bd", rect(300, 100, 96, 10), BUF233),
    ...[440, 700, 1000, 1400, 3000].map((x) => polyTest(`Dc.poly.farX${x}`, "dc", [[sc(200), sc(200)], [x, sc(240)], [x + 40, sc(400)], [sc(220), sc(420)]])),
    ...NUMBER_FONTS.flatMap((f) => NUMBER_TEXTS.map((t): LoopTest => ({ name: `Dc.drawText.num.${f}.${t.length}`, op: `dc.drawText(${CX}, ${sc(100)}, Graphics.FONT_NUMBER_${f}, "${t}", Graphics.TEXT_JUSTIFY_CENTER);`, kind: "draw" }))),
    ...[32, 96, 233].map((n): LoopTest => ({ name: `Buf.drawText.dst${n}`, setup: bufOf(n), op: 'bd.drawText(2, 2, Graphics.FONT_SMALL, "Score", Graphics.TEXT_JUSTIFY_LEFT);', kind: "draw" })),
    ...[32, 96, 233].map((n): LoopTest => ({ name: `Buf.clear.dst${n}`, setup: bufOf(n), op: "bd.clear();", kind: "draw", unroll: 2, pixels: n * n })),
    ...[8, 16, 32, 64, 128, 256].map((w): LoopTest => ({ name: `Dc.drawBitmap2.atlasW${w}`, op: `dc.drawBitmap2(${Math.max(0, Math.min(100, W - w))}, ${sc(100)}, mAtlas, { :bitmapX => 0, :bitmapY => 0, :bitmapWidth => ${w}, :bitmapHeight => 16 });`, kind: "draw", pixels: w * 16 })),
    ...[4, 16, 64, 104].map((h): LoopTest => ({ name: `Dc.drawBitmap2.atlasH${h}`, op: `dc.drawBitmap2(${sc(100)}, ${sc(100)}, mAtlas, { :bitmapX => 0, :bitmapY => 0, :bitmapWidth => 32, :bitmapHeight => ${h} });`, kind: "draw", pixels: 32 * h })),
    ...[sc(300), sc(420), sc(460)].map((x): LoopTest => ({ name: `Dc.drawBitmap.wideX${x}`, op: `dc.drawBitmap(${x}, ${sc(100)}, mWide);`, kind: "draw", pixels: Math.max(0, Math.min(156, W - x)) * 48 })),
    ...SIDES.flatMap((w) => SIDES.map((h) => draw(`Dc.rect.w${w}h${h}`, `dc.fillRectangle(0, 0, ${w}, ${h});`, w * h))),
    ...[2, 32, 200].flatMap((w) => [1, 32, 200].map((h) => draw(`Buf.rect.w${w}h${h}`, `bd.fillRectangle(16, 16, ${w}, ${h});`, w * h, BUF233))),
    ...LINE_LENGTHS.flatMap((n) => [
      draw(`Dc.line.h${n}`, `dc.drawLine(10, ${CY}, ${10 + n}, ${CY});`, n),
      draw(`Dc.line.v${n}`, `dc.drawLine(${CX}, 10, ${CX}, ${10 + n});`, n),
      draw(`Dc.line.d${n}`, `dc.drawLine(10, 10, ${10 + Math.round(n * 0.7)}, ${10 + Math.round(n * 0.7)});`, n),
    ]),
    ...[3, 8].map((pen) => draw(`Dc.line.d200pen${pen}`, "dc.drawLine(10, 10, 150, 150);", 200 * pen, `dc.setPenWidth(${pen});`)),
    ...[64, W - 26].map((n) => draw(`Dc.line.d${n}aa`, `dc.drawLine(10, 10, ${10 + Math.round(n * 0.7)}, ${10 + Math.round(n * 0.7)});`, n, "dc.setAntiAlias(true);")),
    ...[8, 200].flatMap((n) => [
      draw(`Buf.line.h${n}`, `bd.drawLine(2, 20, ${2 + n}, 20);`, n, BUF233),
      draw(`Buf.line.v${n}`, `bd.drawLine(20, 2, 20, ${2 + n});`, n, BUF233),
      draw(`Buf.line.d${n}`, `bd.drawLine(2, 2, ${2 + Math.round(n * 0.7)}, ${2 + Math.round(n * 0.7)});`, n, BUF233),
    ]),
    ...[2, 8, 32, sc(100), CX - 3].map((r) => draw(`Dc.circle.fill.r${r}`, `dc.fillCircle(${CX}, ${CY}, ${r});`, Math.round(Math.PI * r * r))),
    ...[8, 32, 100].map((r) => draw(`Buf.circle.fill.r${r}`, `bd.fillCircle(116, 116, ${r});`, Math.round(Math.PI * r * r), BUF233)),
    ...[8, 32, sc(100), CX - 3].map((r) => draw(`Dc.circle.draw.r${r}`, `dc.drawCircle(${CX}, ${CY}, ${r});`, Math.round(2 * Math.PI * r))),
    ...[8, sc(200)].flatMap((a) => [8, sc(200)].map((b) => draw(`Dc.ellipse.fill.a${a}b${b}`, `dc.fillEllipse(${CX}, ${CY}, ${a}, ${b});`, Math.round(Math.PI * a * b)))),
    ...[32, sc(200), W].flatMap((w) => [8, sc(120)].map((h) => draw(`Dc.roundRect.fill.w${w}h${h}`, `dc.fillRoundedRectangle(0, ${sc(100)}, ${w}, ${h}, ${Math.min(8, h / 2)});`, w * h))),
    ...[32, W].flatMap((w) => [8, H].map((h) => draw(`Dc.rect.draw.w${w}h${h}`, `dc.drawRectangle(0, 0, ${w}, ${h});`, 2 * (w + h)))),
    ...[32, sc(150), CX - 3].flatMap((r) => [45, 180, 359].map((span) => draw(`Dc.arc.r${r}span${span}`, `dc.drawArc(${CX}, ${CY}, ${r}, Graphics.ARC_COUNTER_CLOCKWISE, 0, ${span});`, Math.round((4 * Math.PI * r * span) / 360), "dc.setPenWidth(4);"))),
    ...["W", "Wxyz", "Score 12345!", "The quick brown fox jumps over"].map((t) => draw(`Dc.text.small.len${t.length}`, `dc.drawText(10, ${CY}, Graphics.FONT_SMALL, "${t}", Graphics.TEXT_JUSTIFY_LEFT);`)),
    ...["XTINY", "TINY", "SMALL", "MEDIUM", "LARGE"].map((f) => draw(`Dc.text.${f}`, `dc.drawText(${CX}, ${sc(200)}, Graphics.FONT_${f}, "Score 99", Graphics.TEXT_JUSTIFY_CENTER);`)),
    ...[10, CY, sc(420)].map((y) => draw(`Dc.text.y${y}`, `dc.drawText(${CX}, ${y}, Graphics.FONT_MEDIUM, "Score 99", Graphics.TEXT_JUSTIFY_CENTER);`)),
    ...([[16, 16], [64, 64], [sc(200), sc(200)], [W, H], [sc(400), 16], [16, sc(400)]] as const).map(([w, h]) => draw(`Dc.drawScaledBitmap.w${w}h${h}`, `dc.drawScaledBitmap(0, 0, ${w}, ${h}, mOpaque);`, w * h)),
    ...[16, 128, W].flatMap((w) => [16, 128, H].map((h) => draw(`Dc.texture.w${w}h${h}`, `dc.fillRectangle(0, 0, ${w}, ${h});`, w * h, "dc.setFill(mTex);"))),
    ...([[16, 16], [128, 128], [W, H], [W, 16], [16, H]] as const).map(([w, h]) => draw(`Dc.blendAdditive.w${w}h${h}`, `dc.fillRectangle(0, 0, ${w}, ${h});`, w * h, "dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE); dc.setFill(Graphics.createColor(255, 40, 40, 40));")),
  ];
  const atlasX = Math.max(0, Math.min(100, Math.floor((W - 256) / 2)));
  const sqPos = (side: number) => Math.max(0, Math.min(150, Math.floor((W - side) / 2)));
  const r40 = sc(40), r60 = sc(60), r80 = sc(80), r100 = sc(100), r120 = sc(120), r160 = sc(160), r230 = CX - 3;
  const LOOPS: LoopTest[] = [
  { name: "bc.loop", op: "", unroll: 8, kind: "bytecode" },
  { name: "bc.localAdd", op: "a = a + 1;", setup: "var a = 0;", kind: "bytecode" },
  { name: "bc.localMulF", op: "f = f * 1.0001;", setup: "var f = 1.0;", kind: "bytecode" },
  { name: "bc.localAddF", op: "f = f + 0.5;", setup: "var f = 1.0;", kind: "bytecode" },
  { name: "bc.localAddL", op: "l = l + 1l;", setup: "var l = 1l;", kind: "bytecode" },
  { name: "bc.localAddD", op: "d = d + 0.5d;", setup: "var d = 1.0d;", kind: "bytecode" },
  { name: "bc.intDiv", op: "a = b / 7;", setup: "var a = 0; var b = 1000;", kind: "bytecode" },
  { name: "bc.compare", op: "c = a < b;", setup: "var a = 1; var b = 2; var c = false;", kind: "bytecode" },
  { name: "bc.ifElse", op: "if (a > 3) { a = 0; } else { a = a + 1; }", setup: "var a = 0;", kind: "bytecode" },
  { name: "bc.field", op: "mX = mX + 1;", kind: "bytecode" },
  { name: "bc.objField", op: "a = o.a;", setup: "var a = 0; var o = new ProbeThing();", kind: "bytecode" },
  { name: "bc.objField2", op: "a = o.a; a = o.a;", setup: "var a = 0; var o = new ProbeThing();", kind: "bytecode" },
  { name: "bc.objFieldPut", op: "o.a = a;", setup: "var a = 3; var o = new ProbeThing();", kind: "bytecode" },
  { name: "bc.moduleVar", op: "a = PM.v;", setup: "var a = 0;", kind: "bytecode" },
  { name: "bc.arrayGet", op: "a = arr[3];", setup: "var a = 0; var arr = [1, 2, 3, 4, 5, 6, 7, 8];", kind: "bytecode" },
  { name: "bc.arrayPut", op: "arr[3] = a;", setup: "var a = 5; var arr = [1, 2, 3, 4, 5, 6, 7, 8];", kind: "bytecode" },
  { name: "bc.byteArrayGet", op: "a = ba[3];", setup: "var a = 0; var ba = [1, 2, 3, 4, 5, 6, 7, 8]b;", kind: "bytecode" },
  ...TABLE_TESTS,
  { name: "bc.dictGet", op: "a = d[:k];", setup: "var a = 0; var d = { :k => 1, :j => 2 };", kind: "bytecode" },
  { name: "bc.dictPut", op: "d[:k] = a;", setup: "var a = 4; var d = { :k => 1, :j => 2 };", kind: "bytecode" },
  { name: "bc.callBc", op: "nop();", kind: "bytecode" },
  { name: "bc.callArgs", op: "add3(1, 2, 3);", kind: "bytecode" },
  { name: "bc.callModule", op: "PM.f();", kind: "bytecode" },
  { name: "bc.instanceOf", op: "c = o instanceof ProbeThing;", setup: "var c = false; var o = new ProbeThing();", kind: "bytecode" },
  { name: "bc.has", op: "c = self has :nop;", setup: "var c = false;", kind: "bytecode" },
  { name: "bc.arraySize", op: "a = arr.size();", setup: "var a = 0; var arr = [1, 2, 3];", kind: "bytecode" },
  { name: "bc.callNative", op: "a = b.abs();", setup: "var a = 0; var b = -5;", kind: "bytecode" },
  { name: "bc.toNumber", op: "a = f.toNumber();", setup: "var a = 0; var f = 2.5;", kind: "bytecode" },
  { name: "bc.mathSin", op: "f = Math.sin(f);", setup: "var f = 0.5;", kind: "bytecode" },
  { name: "bc.mathSqrt", op: "f = Math.sqrt(9.0);", setup: "var f = 0.5;", kind: "bytecode" },
  { name: "bc.newArray", op: "o = new [4];", setup: "var o = null;", kind: "bytecode" },
  { name: "bc.newArrayLit", op: "o = [a, a, a];", setup: "var o = null; var a = 1;", kind: "bytecode" },
  // Dispatch to the last of 20 cases: if/else chain, switch, a dictionary
  // of methods (Number and Symbol keys), an array of methods; and the
  // chain's first case.
  // Reading one value from each scope: is global fastest? A bare name is
  // looked up self -> class -> module -> globals; $.x goes to globals
  // directly.
  { name: "scope.local", op: "a = b;", setup: "var a = 0; var b = 1;", kind: "bytecode" },
  { name: "scope.selfField", op: "a = mX;", setup: "var a = 0;", kind: "bytecode" },
  { name: "scope.globalBare", op: "a = gProbe;", setup: "var a = 0;", kind: "bytecode" },
  { name: "scope.globalBling", op: "a = $.gProbe;", setup: "var a = 0;", kind: "bytecode" },
  { name: "scope.moduleVar", op: "a = PM.v;", setup: "var a = 0;", kind: "bytecode" },
  { name: "scope.classStatic", op: "a = ProbeThing.sCount;", setup: "var a = 0;", kind: "bytecode" },
  { name: "dispatch.switchFirst", op: "a = switchChain(0);", setup: "var a = 0;", kind: "sys" },
  { name: "bc.numberEquals", op: "c = a.equals(5);", setup: "var c = false; var a = 5;", kind: "sys" },
  // RayCrawl's column: a 1-px slice of a BufferedBitmap scaled 4 x 6 by a
  // reused transform, straight to the screen, with setToScale each time.
  { name: "Dc.drawBitmap2.rayColumn", op: `mRayXf.setToScale(4.0, 6.0); dc.drawBitmap2(${sc(200)} - 4 * 10, ${sc(100)}, mBuf, mRayOpt);`, kind: "draw", pixels: 1536 },
  { name: "dispatch.ifFirst", op: "a = ifChain(0);", setup: "var a = 0;", kind: "bytecode" },
  { name: "dispatch.ifLast", op: "a = ifChain(19);", setup: "var a = 0;", kind: "bytecode" },
  { name: "dispatch.switchLast", op: "a = switchChain(19);", setup: "var a = 0;", kind: "sys" },
  { name: "dispatch.dictNum", op: "a = mDispatch[19].invoke();", setup: "var a = 0;", kind: "sys" },
  { name: "dispatch.dictSym", op: "a = mDispatchSym[:k19].invoke();", setup: "var a = 0;", kind: "sys" },
  { name: "dispatch.array", op: "a = mDispatchArr[19].invoke();", setup: "var a = 0;", kind: "sys" },
  { name: "bc.constArray", op: "o = [100, 300];", setup: "var o = null;", kind: "bytecode" },
  { name: "bc.newObject", op: "o = new ProbeThing();", setup: "var o = null;", kind: "bytecode" },
  { name: "bc.newDict", op: "o = {};", setup: "var o = null;", kind: "bytecode" },
  { name: "bc.strConcat", op: 's = "x" + a;', setup: "var s = null; var a = 7;", kind: "bytecode" },
  { name: "bc.strFormat", op: 's = a.format("%d");', setup: "var s = null; var a = 7;", kind: "bytecode" },
  { name: "bc.arrayAdd", op: "arr.add(1); if (arr.size() >= 8) { arr = []; }", setup: "var arr = [];", kind: "bytecode" },
  // Float maths the way 3D code writes it (Lantern's clipping runs ~1.5x
  // slower on the watch than predicted).
  { name: "bc.floatDiv", op: "f = 137.0 / g;", setup: "var f = 0.0; var g = 7.3;", kind: "bytecode" },
  { name: "bc.mixedMulAdd", op: "f = 116 + g * h;", setup: "var f = 0.0; var g = 7.3; var h = 1.5;", kind: "bytecode" },
  { name: "bc.floatArrayRead", op: "f = arr[1] * arr[2];", setup: "var f = 0.0; var arr = [0x123456, -3.95, 3.7, 2.25];", kind: "bytecode" },
  { name: "bc.newArray3f", op: "p = [a * b - c * d, 1.58 - a, a * d + c * b];", setup: "var p = null; var a = 1.5; var b = 0.8; var c = 0.6; var d = 2.5;", kind: "bytecode" },
  { name: "bc.floatCompare", op: "v = f >= .55;", setup: "var v = false; var f = 1.25;", kind: "bytecode" },
  { name: "bc.getTimer", op: "a = System.getTimer();", setup: "var a = 0;", kind: "bytecode" },
  { name: "bc.methodInvoke", op: "m.invoke();", setup: "var m = method(:nop);", kind: "bytecode" },

  { name: "Dc.setColor", op: "dc.setColor(0xFF0000, -1);", kind: "draw" },
  { name: "Dc.setFill", op: "dc.setFill(ca);", setup: "var ca = Graphics.createColor(128, 255, 0, 0);", kind: "draw" },
  { name: "Dc.setPenWidth", op: "dc.setPenWidth(3);", kind: "draw" },
  { name: "Dc.setClip", op: "dc.setClip(10, 10, 200, 200);", kind: "draw" },
  { name: "Dc.fillRectangle.small", op: `dc.fillRectangle(${sc(100)}, ${sc(100)}, 10, 10);`, kind: "draw", pixels: 100 },
  { name: "Dc.fillRectangle.half", op: `dc.fillRectangle(0, 0, ${W}, ${CY});`, kind: "draw", unroll: 2, pixels: W * CY },
  { name: "Dc.fillRectangle.alphaHalf", op: `dc.fillRectangle(0, 0, ${W}, ${CY});`, setup: "dc.setFill(Graphics.createColor(128, 255, 0, 0));", kind: "draw", unroll: 2, pixels: W * CY },
  { name: "Dc.fillRectangle.clipped", op: `dc.fillRectangle(0, 0, ${W}, ${H});`, setup: `dc.setClip(${sc(200)}, ${sc(200)}, 20, 20);`, kind: "draw", unroll: 2, pixels: 400 },
  { name: "Dc.clear", op: "dc.clear();", kind: "draw", unroll: 2, pixels: W * H },
  { name: "Dc.drawRectangle", op: `dc.drawRectangle(${sc(50)}, ${sc(50)}, ${sc(300)}, ${sc(200)});`, kind: "draw", pixels: 2 * (sc(300) + sc(200)) },
  { name: "Dc.fillRoundedRectangle", op: `dc.fillRoundedRectangle(${sc(50)}, ${sc(50)}, ${sc(200)}, ${sc(100)}, ${sc(20)});`, kind: "draw", pixels: sc(200) * sc(100) },
  { name: "Dc.fillPolygon.v3small", op: `dc.fillPolygon(${POLY(3, 10)});`, kind: "draw", vertices: 3, pixels: 130 },
  { name: "Dc.fillPolygon.v4terrain", op: `dc.fillPolygon(${QUAD(sc(120), sc(260), sc(60), sc(30))});`, kind: "draw", vertices: 4, pixels: 1600 },
  { name: "Dc.fillPolygon.v8small", op: `dc.fillPolygon(${POLY(8, 10)});`, kind: "draw", vertices: 8, pixels: 280 },
  { name: "Dc.fillPolygon.v16small", op: `dc.fillPolygon(${POLY(16, 10)});`, kind: "draw", vertices: 16, pixels: 300 },
  { name: "Dc.fillPolygon.v4r40", op: `dc.fillPolygon(${POLY(4, r40)});`, kind: "draw", vertices: 4, pixels: 2 * r40 * r40 },
  { name: "Dc.fillPolygon.v4r120", op: `dc.fillPolygon(${POLY(4, r120)});`, kind: "draw", vertices: 4, pixels: 2 * r120 * r120 },
  { name: "Dc.fillPolygon.v4r160", op: `dc.fillPolygon(${POLY(4, r160)});`, kind: "draw", vertices: 4, unroll: 4, pixels: 2 * r160 * r160 },
  { name: "Dc.fillPolygon.v4mid", op: `dc.fillPolygon(${POLY(4, r80)});`, kind: "draw", vertices: 4, pixels: 2 * r80 * r80 },
  { name: "Dc.fillPolygon.v4big", op: `dc.fillPolygon(${POLY(4, r230)});`, kind: "draw", vertices: 4, unroll: 2, pixels: 2 * r230 * r230 },
  { name: "Dc.fillPolygon.v4bigAA", op: `dc.fillPolygon(${POLY(4, r230)});`, setup: "dc.setAntiAlias(true);", kind: "draw", vertices: 4, unroll: 2, pixels: 2 * r230 * r230 },
  { name: "Dc.fillPolygon.v4smallAA", op: `dc.fillPolygon(${POLY(4, 10)});`, setup: "dc.setAntiAlias(true);", kind: "draw", vertices: 4, pixels: 200 },
  { name: "Dc.fillPolygon.alphaBig", op: `dc.fillPolygon(${POLY(4, r160)});`, setup: "dc.setFill(Graphics.createColor(128, 0, 255, 0));", kind: "draw", vertices: 4, unroll: 4, pixels: 2 * r160 * r160 },
  { name: "Dc.fillPolygon.alpha", op: `dc.fillPolygon(${POLY(4, r80)});`, setup: "dc.setFill(Graphics.createColor(128, 0, 255, 0));", kind: "draw", vertices: 4, pixels: 2 * r80 * r80 },
  { name: "Dc.fillPolygon.prebuilt", op: "dc.fillPolygon(pts);", setup: `var pts = ${QUAD(sc(120), sc(260), sc(60), sc(30))};`, kind: "draw", vertices: 4, pixels: 1600 },
  { name: "Dc.fillCircle.small", op: `dc.fillCircle(${CX}, ${CY}, 10);`, kind: "draw", pixels: 314 },
  { name: "Dc.fillCircle.big", op: `dc.fillCircle(${CX}, ${CY}, ${sc(200)});`, kind: "draw", unroll: 2, pixels: Math.round(Math.PI * sc(200) * sc(200)) },
  { name: "Dc.fillCircle.smallAA", op: `dc.fillCircle(${CX}, ${CY}, 10);`, setup: "dc.setAntiAlias(true);", kind: "draw", pixels: 314 },
  { name: "Dc.fillEllipse", op: `dc.fillEllipse(${CX}, ${CY}, ${sc(80)}, ${sc(40)});`, kind: "draw", pixels: 10000 },
  { name: "Dc.drawCircle", op: `dc.drawCircle(${CX}, ${CY}, ${sc(100)});`, kind: "draw", pixels: 630 },
  { name: "Dc.drawArc", op: `dc.drawArc(${CX}, ${CY}, ${sc(200)}, Graphics.ARC_CLOCKWISE, 90, 0);`, setup: "dc.setPenWidth(8);", kind: "draw", pixels: 2500 },
  { name: "Dc.drawArc.aa", op: `dc.drawArc(${CX}, ${CY}, ${sc(220)}, Graphics.ARC_CLOCKWISE, 200, 160);`, setup: "dc.setPenWidth(10); dc.setAntiAlias(true);", kind: "draw", pixels: 5000 },
  { name: "Dc.drawArc.pen1", op: `dc.drawArc(${CX}, ${CY}, ${sc(200)}, Graphics.ARC_CLOCKWISE, 90, 0);`, kind: "draw", pixels: 314 },
  { name: "Dc.drawLine", op: `dc.drawLine(10, 10, ${sc(450)}, ${sc(300)});`, kind: "draw", pixels: sc(440) },
  { name: "Dc.drawLine.pen4", op: `dc.drawLine(10, 10, ${sc(450)}, ${sc(300)});`, setup: "dc.setPenWidth(4);", kind: "draw", pixels: sc(440) * 4 },
  { name: "Dc.drawLine.aa", op: `dc.drawLine(10, 10, ${sc(450)}, ${sc(300)});`, setup: "dc.setPenWidth(3); dc.setAntiAlias(true);", kind: "draw", pixels: sc(440) * 3 },
  { name: "Dc.drawPoint", op: `dc.drawPoint(${sc(100)}, ${sc(100)});`, kind: "draw", pixels: 1 },
  { name: "Dc.drawText.xtiny", op: `dc.drawText(${CX}, ${sc(100)}, Graphics.FONT_XTINY, "SCORE 1234", Graphics.TEXT_JUSTIFY_CENTER);`, kind: "draw" },
  { name: "Dc.drawText.small", op: `dc.drawText(${CX}, ${sc(100)}, Graphics.FONT_SMALL, "SCORE 1234", Graphics.TEXT_JUSTIFY_CENTER);`, kind: "draw" },
  { name: "Dc.drawText.large", op: `dc.drawText(${CX}, ${sc(100)}, Graphics.FONT_LARGE, "SCORE 1234", Graphics.TEXT_JUSTIFY_CENTER);`, kind: "draw" },
  { name: "Dc.drawText.numberHot", op: `dc.drawText(${CX}, ${sc(100)}, Graphics.FONT_NUMBER_HOT, "1234", Graphics.TEXT_JUSTIFY_CENTER);`, kind: "draw" },
  { name: "Dc.drawText.numberHot2", op: `dc.drawText(${CX}, ${sc(100)}, Graphics.FONT_NUMBER_HOT, "12", Graphics.TEXT_JUSTIFY_CENTER);`, kind: "draw" },
  { name: "Dc.drawText.numberHot3", op: `dc.drawText(${CX}, ${sc(100)}, Graphics.FONT_NUMBER_HOT, "123", Graphics.TEXT_JUSTIFY_CENTER);`, kind: "draw" },
  { name: "Dc.drawText.numberHot1111", op: `dc.drawText(${CX}, ${sc(100)}, Graphics.FONT_NUMBER_HOT, "1111", Graphics.TEXT_JUSTIFY_CENTER);`, kind: "draw" },
  { name: "Dc.drawText.numberMild", op: `dc.drawText(${CX}, ${sc(100)}, Graphics.FONT_NUMBER_MILD, "1234", Graphics.TEXT_JUSTIFY_CENTER);`, kind: "draw" },
  { name: "Dc.drawText.long", op: `dc.drawText(${CX}, ${sc(100)}, Graphics.FONT_SMALL, "THE QUICK BROWN FOX JUMPS", Graphics.TEXT_JUSTIFY_CENTER);`, kind: "draw" },
  { name: "Dc.drawText.twoChars", op: `dc.drawText(${CX}, ${sc(100)}, Graphics.FONT_SMALL, "88", Graphics.TEXT_JUSTIFY_CENTER);`, kind: "draw" },
  { name: "Dc.drawText.fiveChars", op: `dc.drawText(${CX}, ${sc(100)}, Graphics.FONT_SMALL, "88888", Graphics.TEXT_JUSTIFY_CENTER);`, kind: "draw" },
  { name: "Dc.drawText.oneChar", op: `dc.drawText(${CX}, ${sc(100)}, Graphics.FONT_SMALL, "8", Graphics.TEXT_JUSTIFY_CENTER);`, kind: "draw" },
  { name: "Dc.drawText.bg", op: `dc.drawText(${CX}, ${sc(100)}, Graphics.FONT_SMALL, "SCORE 1234", Graphics.TEXT_JUSTIFY_CENTER);`, setup: "dc.setColor(0xFFFFFF, 0x0000AA);", kind: "draw" },
  { name: "Dc.drawText.vcenter", op: `dc.drawText(${CX}, ${CY}, Graphics.FONT_SMALL, "SCORE 1234", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);`, kind: "draw" },
  { name: "Dc.drawText.textCache", op: `dc.drawBitmap(${sc(33)}, ${sc(100)}, mText);`, kind: "draw", pixels: 9200 },
  { name: "Dc.getTextWidthInPixels", op: 'a = dc.getTextWidthInPixels("SCORE 1234", Graphics.FONT_SMALL);', setup: "var a = 0;", kind: "draw" },
  { name: "Dc.getFontHeight", op: "a = dc.getFontHeight(Graphics.FONT_SMALL);", setup: "var a = 0;", kind: "draw" },
  { name: "Dc.drawBitmap.res32", op: `dc.drawBitmap(${sc(100)}, ${sc(100)}, mRes);`, kind: "draw", pixels: 1024 },
  { name: "Dc.drawBitmap.resAlpha", op: `dc.drawBitmap(${sc(100)}, ${sc(100)}, mResA);`, kind: "draw", pixels: 1024 },
  { name: "Dc.drawBitmap.buf64", op: `dc.drawBitmap(${sc(100)}, ${sc(100)}, mBuf);`, kind: "draw", pixels: 4096 },
  { name: "Dc.drawBitmap.buf156", op: `dc.drawBitmap(${sc(100)}, ${sc(100)}, mBig);`, kind: "draw", unroll: 4, pixels: 24336 },
  // Resource bitmaps of a second size (per-pixel cost), half clipped, and
  // drawn into a BufferedBitmap (Sprite Lab draws every layer into a buffer).
  // Resource formats at 32x32: res32 (cut-out alpha), resAlpha (PNG-packed,
  // soft alpha), a paletted 4-colour disc, an opaque square.
  { name: "Dc.drawBitmap.pal32", op: `dc.drawBitmap(${sc(100)}, ${sc(100)}, mPal);`, kind: "draw", pixels: 709 },
  { name: "Dc.drawBitmap.opaque32", op: `dc.drawBitmap(${sc(100)}, ${sc(100)}, mOpaque);`, kind: "draw", pixels: 1024 },
  { name: "Buf.drawBitmap.pal32", op: "mBigDc.drawBitmap(40, 40, mPal);", kind: "draw", pixels: 709 },
  { name: "Dc.drawBitmap.resWide", op: `dc.drawBitmap(${sc(100)}, ${sc(100)}, mWide);`, kind: "draw", pixels: 7488 },
  { name: "Dc.drawBitmap.resWideHalf", op: `dc.drawBitmap(${W - 78}, ${sc(100)}, mWide);`, kind: "draw", pixels: 3744 },
  { name: "Buf.drawBitmap.resWide", op: "mBigDc.drawBitmap(0, 40, mWide);", kind: "draw", pixels: 7488 },
  { name: "Buf.drawBitmap.res32", op: "mBigDc.drawBitmap(40, 40, mRes);", kind: "draw", pixels: 1024 },
  { name: "Buf.drawBitmap.buf64", op: "mBigDc.drawBitmap(40, 40, mBuf);", kind: "draw", pixels: 4096 },
  // Slices of a large atlas, raw and PNG-packed: does the source's size or
  // packing cost on every draw? (cell 1 of row 0: 14x14 = 196 opaque px)
  { name: "Dc.drawBitmap2.atlasSlice", op: `dc.drawBitmap2(${sc(100)}, ${sc(100)}, mAtlas, { :bitmapX => 16, :bitmapY => 0, :bitmapWidth => 16, :bitmapHeight => 16 });`, kind: "draw", pixels: 196 },
  { name: "Dc.drawBitmap2.atlasPngSlice", op: `dc.drawBitmap2(${sc(100)}, ${sc(100)}, mAtlasPng, { :bitmapX => 16, :bitmapY => 0, :bitmapWidth => 16, :bitmapHeight => 16 });`, kind: "draw", pixels: 196 },
  { name: "Buf.drawBitmap2.atlasPngSlice", op: "mBigDc.drawBitmap2(40, 40, mAtlasPng, { :bitmapX => 16, :bitmapY => 0, :bitmapWidth => 16, :bitmapHeight => 16 });", kind: "draw", pixels: 196 },
  { name: "Dc.drawBitmap.atlasPng", op: `dc.drawBitmap(${atlasX}, ${sc(100)}, mAtlasPng);`, kind: "draw", pixels: 18928 },
  { name: "Dc.drawBitmap2.opaque32", op: `dc.drawBitmap2(${sc(100)}, ${sc(100)}, mOpaque, null);`, kind: "draw", pixels: 1024 },
  { name: "Dc.drawBitmap2.atlasWhole", op: `dc.drawBitmap2(${atlasX}, ${sc(100)}, mAtlas, null);`, kind: "draw", pixels: 26624 },
  { name: "Dc.drawBitmap2.resWide", op: `dc.drawBitmap2(${sc(100)}, ${sc(100)}, mWide, null);`, kind: "draw", pixels: 7488 },
  { name: "Dc.drawBitmap.offscreen", op: "dc.drawBitmap(-200, -200, mBuf);", kind: "draw", pixels: 0 },
  { name: "Dc.drawBitmap2.plain", op: `dc.drawBitmap2(${sc(100)}, ${sc(100)}, mBuf, null);`, kind: "draw", pixels: 4096 },
  { name: "Dc.drawBitmap2.rot", op: `dc.drawBitmap2(${sc(200)}, ${sc(200)}, mBuf, { :transform => mRot });`, kind: "draw", pixels: 4096 },
  { name: "Dc.drawBitmap2.rotBilinear", op: `dc.drawBitmap2(${sc(200)}, ${sc(200)}, mBuf, { :transform => mRot, :filterMode => Graphics.FILTER_MODE_BILINEAR });`, kind: "draw", pixels: 4096 },
  { name: "Dc.drawBitmap2.tint", op: `dc.drawBitmap2(${sc(100)}, ${sc(100)}, mBuf, { :tintColor => 0xFF8080 });`, kind: "draw", pixels: 4096 },
  { name: "Dc.drawBitmap2.slice", op: `dc.drawBitmap2(${sc(100)}, ${sc(100)}, mBig, { :bitmapX => 0, :bitmapY => 0, :bitmapWidth => 16, :bitmapHeight => 16, :transform => mRot });`, kind: "draw", pixels: 256 },
  { name: "Dc.drawBitmap2.sliceNoXform", op: `dc.drawBitmap2(${sc(100)}, ${sc(100)}, mBig, { :bitmapX => 0, :bitmapY => 0, :bitmapWidth => 16, :bitmapHeight => 16 });`, kind: "draw", pixels: 256 },
  { name: "Dc.drawBitmap2.sliceOpts", op: `dc.drawBitmap2(${sc(100)}, ${sc(100)}, mBig, opts);`, setup: "var opts = { :bitmapX => 0, :bitmapY => 0, :bitmapWidth => 16, :bitmapHeight => 16, :transform => mRot };", kind: "draw", pixels: 256 },
  { name: "Dc.drawBitmap2.additive", op: `dc.drawBitmap2(${sc(100)}, ${sc(100)}, mBuf, { :blendMode => Graphics.BLEND_MODE_ADDITIVE });`, kind: "draw", pixels: 4096 },
  // Resource-bitmap sources (loadResource), the way most apps draw sprites:
  // drawBitmap from a resource costs ~10x a BufferedBitmap.
  { name: "Dc.drawBitmap2.res", op: `dc.drawBitmap2(${sc(100)}, ${sc(100)}, mSheet, null);`, kind: "draw", pixels: 2304 },
  { name: "Dc.drawBitmap2.resRot", op: `dc.drawBitmap2(${sc(200)}, ${sc(200)}, mSheet, { :transform => mRot });`, kind: "draw", pixels: 2304 },
  { name: "Dc.drawBitmap2.resSlice", op: `dc.drawBitmap2(${sc(100)}, ${sc(100)}, mSheet, { :bitmapX => 32, :bitmapY => 0, :bitmapWidth => 16, :bitmapHeight => 16 });`, kind: "draw", pixels: 256 },
  { name: "Buf.drawBitmap2.resSliceRot", op: "mBigDc.drawBitmap2(40, 40, mSheet, { :bitmapX => 32, :bitmapY => 0, :bitmapWidth => 16, :bitmapHeight => 16, :transform => mRot });", kind: "draw", pixels: 256 },
  { name: "Buf.drawBitmap2.bufSliceRot", op: "mBigDc.drawBitmap2(40, 40, mBuf, { :bitmapX => 0, :bitmapY => 0, :bitmapWidth => 16, :bitmapHeight => 16, :transform => mRot });", kind: "draw", pixels: 256 },
  { name: "Dc.drawBitmap2.multiply", op: `dc.drawBitmap2(${sc(100)}, ${sc(100)}, mBuf, { :blendMode => Graphics.BLEND_MODE_MULTIPLY });`, kind: "draw", pixels: 4096 },
  // Bitmap shootout. drawBitmap vs drawBitmap2 on a big plain blit (the fit
  // predicts drawBitmap2 is ~6x cheaper per pixel); a 16x16 sprite from a
  // 256x256 sheet as a slice, a pre-cut bitmap, and a texture fill; a
  // paletted buffer; drawing from the BufferedBitmapReference.
  { name: "Dc.drawBitmap.half233", op: "dc.drawBitmap(0, 0, mHalf);", kind: "draw", pixels: 54289 },
  { name: "Dc.drawBitmap2.half233", op: "dc.drawBitmap2(0, 0, mHalf, null);", kind: "draw", pixels: 54289 },
  { name: "Dc.drawBitmap2.sheet256Slice", op: `dc.drawBitmap2(${sc(84)}, ${sc(100)}, mSheet256, mSheetOpt);`, kind: "draw", pixels: 256 },
  { name: "Dc.drawBitmap.cut16", op: `dc.drawBitmap(${sc(100)}, ${sc(100)}, mCut16);`, kind: "draw", pixels: 256 },
  { name: "Dc.texture.sheetSprite", op: `dc.setFill(mSheetTex); dc.fillRectangle(${sc(100)}, ${sc(100)}, 16, 16);`, kind: "draw", pixels: 256 },
  { name: "Dc.drawBitmap.pal64", op: `dc.drawBitmap(${sc(100)}, ${sc(100)}, mPal64);`, kind: "draw", pixels: 4096 },
  // Palettes: drawing a paletted buffer vs a full-colour one (half233), the
  // palette size, and setPalette (colour cycling) at two sizes, alone and
  // followed by a draw.
  { name: "Dc.drawBitmap.pal233", op: "dc.drawBitmap(0, 0, mPal233);", kind: "draw", pixels: 54289 },
  { name: "Dc.drawBitmap.pal64c16", op: `dc.drawBitmap(${sc(100)}, ${sc(100)}, mPal64c16);`, kind: "draw", pixels: 4096 },
  { name: "BufferedBitmap.setPalette64", op: "mPal64.setPalette((u & 1) == 0 ? mPalA : mPalB); u++;", setup: "var u = 0;", kind: "sys" },
  { name: "BufferedBitmap.setPalette233", op: "mPal233.setPalette((u & 1) == 0 ? mPalA : mPalB); u++;", setup: "var u = 0;", kind: "sys" },
  { name: "BufferedBitmap.setPalette256", op: "b.setPalette((u & 1) == 0 ? p : q); u++;", setup: `${LIST_256} var q = p.reverse(); var b = Graphics.createBufferedBitmap({ :width => 64, :height => 64, :palette => p }).get(); var u = 0;`, kind: "sys" },
  ...[16, 256].flatMap((n) => [
    { name: `Array.slice${n}`, op: `o = p.slice(0, ${n});`, setup: `${LIST_256} var o = null;`, kind: "sys" as const },
    { name: `Array.reverse${n}`, op: "o = p.reverse();", setup: `${LIST_256} p = p.slice(0, ${n}); var o = null;`, kind: "sys" as const },
    { name: `Array.addAll${n}`, op: "o = []; o.addAll(p);", setup: `${LIST_256} p = p.slice(0, ${n}); var o = null;`, kind: "sys" as const },
  ]),
  { name: "Array.addAll8x32", op: "o = []; for (var i = 0; i < 32; i++) { o.addAll(p); }", setup: `${LIST_256} p = p.slice(0, 8); var o = null;`, kind: "sys", maxIter: 200 },
  { name: "crypto.sha256_1k", op: "h.update(b);", setup: "var h = new Cryptography.Hash({ :algorithm => Cryptography.HASH_SHA256 }); var b = new [1024]b;", kind: "sys" },
  { name: "crypto.sha256_8k", op: "h.update(b);", setup: "var h = new Cryptography.Hash({ :algorithm => Cryptography.HASH_SHA256 }); var b = new [8192]b;", kind: "sys", maxIter: 200 },
  { name: "crypto.hmac_1k", op: "h.update(b);", setup: "var h = new Cryptography.HashBasedMessageAuthenticationCode({ :algorithm => Cryptography.HASH_SHA256, :key => new [32]b }); var b = new [1024]b;", kind: "sys" },
  { name: "crypto.hmac_8k", op: "h.update(b);", setup: "var h = new Cryptography.HashBasedMessageAuthenticationCode({ :algorithm => Cryptography.HASH_SHA256, :key => new [32]b }); var b = new [8192]b;", kind: "sys", maxIter: 200 },
  { name: "crypto.aes_1k", op: "o = c.encrypt(b);", setup: "var c = new Cryptography.Cipher({ :algorithm => Cryptography.CIPHER_AES256, :mode => Cryptography.MODE_CBC, :key => new [32]b, :iv => new [16]b }); var b = new [1024]b; var o = b;", kind: "sys" },
  { name: "crypto.aes_8k", op: "o = c.encrypt(b);", setup: "var c = new Cryptography.Cipher({ :algorithm => Cryptography.CIPHER_AES256, :mode => Cryptography.MODE_CBC, :key => new [32]b, :iv => new [16]b }); var b = new [8192]b; var o = b;", kind: "sys", maxIter: 200 },
  { name: "math.fir8_64", op: "o = f.apply(d);", setup: "var f = new Math.FirFilter({ :coefficients => [0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.3], :gain => 1.0 }); var d = new [64]; for (var i = 0; i < 64; i++) { d[i] = i % 7; } var o = null;", kind: "sys", maxIter: 200 },
  { name: "math.fir8_256", op: "o = f.apply(d);", setup: "var f = new Math.FirFilter({ :coefficients => [0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.3], :gain => 1.0 }); var d = new [256]; for (var i = 0; i < 256; i++) { d[i] = i % 7; } var o = null;", kind: "sys", maxIter: 100 },
  { name: "math.fir8.byHandSample", op: "acc = 0.0; for (m = 0; m < 8; m++) { acc += c[m] * d[j + 7 - m]; } o[j] = acc; j = (j + 1) % 64;", setup: "var c = [0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.3]; var d = new [71]; for (var i = 0; i < 71; i++) { d[i] = i % 7; } var o = new [64]; var j = 0; var m = 0; var acc = 0.0;", kind: "sys", maxIter: 100 },
  { name: "math.firNew3", op: "f = new Math.FirFilter({ :coefficients => c, :gain => 1.0 });", setup: "var c = [0.5, -0.25, 0.75]; var f = null;", kind: "sys", maxIter: 200 },
  { name: "math.iir3_64", op: "o = f.apply(d);", setup: "var f = new Math.IirFilter({ :coefficients_a => [1.0, -0.5, 0.1], :coefficients_b => [0.2, 0.3, 0.1], :gain => 1.0 }); var d = new [64]; for (var i = 0; i < 64; i++) { d[i] = i % 7; } var o = null;", kind: "sys", maxIter: 200 },
  { name: "crypto.random32", op: "o = Cryptography.randomBytes(32);", setup: "var o = null;", kind: "sys" },
  { name: "crypto.keypair256", op: "o = new Cryptography.KeyPair({ :algorithm => Cryptography.KEY_PAIR_ELLIPTIC_CURVE_SECP256R1 });", setup: "var o = null;", kind: "sys", maxIter: 10 },
  { name: "crypto.ecdh256", op: "g = new Cryptography.KeyAgreement({ :protocol => Cryptography.KEY_AGREEMENT_ECDH, :privateKey => k1.getPrivateKey() }); g.addKey(k2.getPublicKey()); o = g.generateSecret();", setup: "var k1 = new Cryptography.KeyPair({ :algorithm => Cryptography.KEY_PAIR_ELLIPTIC_CURVE_SECP256R1 }); var k2 = new Cryptography.KeyPair({ :algorithm => Cryptography.KEY_PAIR_ELLIPTIC_CURVE_SECP256R1 }); var g = null; var o = null;", kind: "sys", maxIter: 10 },
  ...(hasScanCode ? [
    { name: "scancode.qr150", op: "q = ScanCode.createQrCodeImage(t, ScanCode.QR_CODE_ECC_LOW, 150, null);", setup: 'var q = null; var t = "https://example-server.test/pair#k=0123456789abcdef&s=0123456789abcdef0123456789abcdef0123456789a";', kind: "sys" as const, maxIter: 20 },
    { name: "scancode.qr300", op: "q = ScanCode.createQrCodeImage(t, ScanCode.QR_CODE_ECC_LOW, 300, null);", setup: 'var q = null; var t = "https://example-server.test/pair#k=0123456789abcdef&s=0123456789abcdef0123456789abcdef0123456789a";', kind: "sys" as const, maxIter: 20 },
  ] : []),
  { name: "Dc.drawBitmap.pal233cycle", op: "mPal233.setPalette((u & 1) == 0 ? mPalA : mPalB); u++; dc.drawBitmap(0, 0, mPal233);", setup: "var u = 0;", kind: "draw", pixels: 54289 },
  // Scaling a paletted image: drawScaledBitmap (drawBitmap2 refuses options
  // on a paletted source), vs drawBitmap2's 2x upscale of a full-colour one.
  { name: "Dc.drawScaledBitmap.pal233x2", op: `dc.drawScaledBitmap(0, 0, ${W}, ${H}, mPal233);`, kind: "draw", unroll: 1, pixels: W * H },
  { name: "Dc.drawBitmap.bufRef", op: `dc.drawBitmap(${sc(100)}, ${sc(100)}, mBufRef);`, kind: "draw", pixels: 4096 },
  // A 233x233 resource scaled 2x to the full screen (Lantern's baked view).
  { name: "Dc.drawBitmap2.sceneUp2", op: "dc.drawBitmap2(0, 0, bm, { :transform => mScale2 });", setup: "var bm = WatchUi.loadResource(Rez.Drawables.Scene2);", kind: "draw", unroll: 1, pixels: W * H },
  { name: "Dc.drawBitmap2.upscale2", op: "dc.drawBitmap2(0, 0, mHalf, { :transform => mScale2 });", kind: "draw", unroll: 1, pixels: W * H },
  { name: "Dc.drawBitmap2.upscale3", op: "dc.drawBitmap2(0, 0, mBig, { :transform => mScale3 });", kind: "draw", unroll: 1, pixels: W * H },
  { name: "Dc.drawBitmap2.upscale3bilinear", op: "dc.drawBitmap2(0, 0, mBig, { :transform => mScale3, :filterMode => Graphics.FILTER_MODE_BILINEAR });", kind: "draw", unroll: 1, pixels: W * H },
  { name: "Dc.drawScaledBitmap.3x", op: `dc.drawScaledBitmap(0, 0, ${W}, ${H}, mBig);`, kind: "draw", unroll: 1, pixels: W * H },
  { name: "Dc.texture.small", op: `dc.fillRectangle(${sc(100)}, ${sc(100)}, 64, 64);`, setup: "dc.setFill(mTex);", kind: "draw", pixels: 4096 },
  { name: "Dc.texture.quarter", op: `dc.fillRectangle(0, 0, ${CX}, ${CY});`, setup: "dc.setFill(mTex);", kind: "draw", unroll: 1, pixels: CX * CY },
  { name: "Dc.texture.polygonSmall", op: `dc.fillPolygon(${POLY(4, r40)});`, setup: "dc.setFill(mTex);", kind: "draw", vertices: 4, pixels: 2 * r40 * r40 },
  { name: "Dc.texture.polygon", op: `dc.fillPolygon(${POLY(4, r80)});`, setup: "dc.setFill(mTex);", kind: "draw", vertices: 4, pixels: 2 * r80 * r80 },
  { name: "Dc.texture.offset", op: `dc.fillRectangle(${sc(100)}, ${sc(100)}, 64, 64);`, setup: "dc.setFill(mTexOff);", kind: "draw", pixels: 4096 },
  { name: "Dc.texture.tiny8", op: `dc.fillRectangle(${sc(100)}, ${sc(100)}, 64, 64);`, setup: "dc.setFill(mTex8);", kind: "draw", pixels: 4096 },
  { name: "Dc.blendAdditive.rect", op: `dc.fillRectangle(${sc(100)}, ${sc(100)}, 64, 64);`, setup: "dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE); dc.setFill(Graphics.createColor(255, 40, 40, 40));", kind: "draw", pixels: 4096 },
  // Source-size ladder (probe d5e58e5f60 found draws cost per pixel of the
  // whole source up to ~26k px): plain squares from 32 to 180, a wide and a
  // tall strip of the same area, busy vs plain content, a slice and a
  // texture from a 128x128, and a big buffer drawn fully off screen.
  { name: "Dc.drawBitmap.sq32", op: `dc.drawBitmap(${sqPos(32)}, ${sqPos(32)}, bm);`, setup: "var bm = Graphics.createBufferedBitmap({ :width => 32, :height => 32 }).get(); var bd = bm.getDc(); bd.setColor(0x204060, 0x204060); bd.clear();", kind: "draw", pixels: 1024 },
  { name: "Dc.drawBitmap.sq96", op: `dc.drawBitmap(${sqPos(96)}, ${sqPos(96)}, bm);`, setup: "var bm = Graphics.createBufferedBitmap({ :width => 96, :height => 96 }).get(); var bd = bm.getDc(); bd.setColor(0x204060, 0x204060); bd.clear();", kind: "draw", pixels: 9216 },
  { name: "Dc.drawBitmap.sq128", op: `dc.drawBitmap(${sqPos(128)}, ${sqPos(128)}, bm);`, setup: "var bm = Graphics.createBufferedBitmap({ :width => 128, :height => 128 }).get(); var bd = bm.getDc(); bd.setColor(0x204060, 0x204060); bd.clear();", kind: "draw", pixels: 16384 },
  { name: "Dc.drawBitmap.sq128busy", op: `dc.drawBitmap(${sqPos(128)}, ${sqPos(128)}, bm);`, setup: "var bm = Graphics.createBufferedBitmap({ :width => 128, :height => 128 }).get(); var bd = bm.getDc(); bd.setColor(0x204060, 0x204060); bd.clear(); for (var i = 0; i < 16; i++) { for (var j = 0; j < 16; j++) { bd.setColor((i * 16 + j) * 0x010307, -1); bd.fillRectangle(i * 8, j * 8, 8, 8); } }", kind: "draw", pixels: 16384 },
  { name: "Dc.drawBitmap.sq180", op: `dc.drawBitmap(${Math.max(0, Math.floor((W - 180) / 2))}, ${Math.max(0, Math.floor((H - 180) / 2))}, bm);`, setup: "var bm = Graphics.createBufferedBitmap({ :width => 180, :height => 180 }).get(); var bd = bm.getDc(); bd.setColor(0x204060, 0x204060); bd.clear();", kind: "draw", pixels: 32400 },
  { name: "Dc.drawBitmap.wide256x16", op: `dc.drawBitmap(${Math.max(0, Math.floor((W - 256) / 2))}, ${sc(200)}, bm);`, setup: "var bm = Graphics.createBufferedBitmap({ :width => 256, :height => 16 }).get(); var bd = bm.getDc(); bd.setColor(0x204060, 0x204060); bd.clear();", kind: "draw", pixels: 4096 },
  { name: "Dc.drawBitmap.tall16x256", op: `dc.drawBitmap(${sc(200)}, ${Math.max(0, Math.floor((H - 256) / 2))}, bm);`, setup: "var bm = Graphics.createBufferedBitmap({ :width => 16, :height => 256 }).get(); var bd = bm.getDc(); bd.setColor(0x204060, 0x204060); bd.clear();", kind: "draw", pixels: 4096 },
  { name: "Dc.drawBitmap.half233off", op: "dc.drawBitmap(-300, -300, mHalf);", kind: "draw", pixels: 0 },
  { name: "Dc.drawBitmap2.sq128", op: `dc.drawBitmap2(${sqPos(128)}, ${sqPos(128)}, bm, null);`, setup: "var bm = Graphics.createBufferedBitmap({ :width => 128, :height => 128 }).get(); var bd = bm.getDc(); bd.setColor(0x204060, 0x204060); bd.clear();", kind: "draw", pixels: 16384 },
  { name: "Dc.drawBitmap2.sq128slice", op: `dc.drawBitmap2(${sqPos(128)}, ${sqPos(128)}, bm, o);`, setup: "var bm = Graphics.createBufferedBitmap({ :width => 128, :height => 128 }).get(); var bd = bm.getDc(); bd.setColor(0x204060, 0x204060); bd.clear(); var o = { :bitmapX => 16, :bitmapY => 0, :bitmapWidth => 16, :bitmapHeight => 16 };", kind: "draw", pixels: 256 },
  { name: "Dc.texture.sq128", op: `dc.fillRectangle(${sc(100)}, ${sc(100)}, 64, 64);`, setup: "var bm = Graphics.createBufferedBitmap({ :width => 128, :height => 128 }).get(); var bd = bm.getDc(); bd.setColor(0x204060, 0x204060); bd.clear(); dc.setFill(new Graphics.BitmapTexture({ :bitmap => bm }));", kind: "draw", pixels: 4096 },
  { name: "Dc.drawScaledBitmap.pal64x2", op: `dc.drawScaledBitmap(${sc(100)}, ${sc(100)}, 128, 128, mPal64);`, kind: "draw", pixels: 16384 },
  { name: "Dc.drawScaledBitmap.buf64x2", op: `dc.drawScaledBitmap(${sc(100)}, ${sc(100)}, 128, 128, mBuf);`, kind: "draw", pixels: 16384 },
  // Polygon sizes between the measured ones, alpha at two more sizes, a
  // bigger polygon into a buffer and a bigger textured one.
  { name: "Dc.fillPolygon.v4r60", op: `dc.fillPolygon(${POLY(4, r60)});`, kind: "draw", vertices: 4, pixels: 2 * r60 * r60 },
  { name: "Dc.fillPolygon.v4r100", op: `dc.fillPolygon(${POLY(4, r100)});`, kind: "draw", vertices: 4, pixels: 2 * r100 * r100 },
  { name: "Dc.fillPolygon.alphaR40", op: `dc.fillPolygon(${POLY(4, r40)});`, setup: "dc.setFill(Graphics.createColor(128, 0, 255, 0));", kind: "draw", vertices: 4, pixels: 2 * r40 * r40 },
  { name: "Dc.fillPolygon.alphaR120", op: `dc.fillPolygon(${POLY(4, r120)});`, setup: "dc.setFill(Graphics.createColor(128, 0, 255, 0));", kind: "draw", vertices: 4, pixels: 2 * r120 * r120 },
  { name: "Dc.fillPolygon.tri3mesh", op: `dc.fillPolygon([[${sc(200)}, ${sc(200)}], [${sc(260)}, ${sc(210)}], [${sc(230)}, ${sc(270)}]]);`, kind: "draw", vertices: 3, pixels: 1650 },
  { name: "Buf.fillPolygon.r60", op: `mBigDc.fillPolygon(${POLY(4, 60, 78, 78)});`, kind: "draw", vertices: 4, pixels: 7200 },
  { name: "Buf.fillPolygon.edgeHalf", op: `mBigDc.fillPolygon(${POLY(4, 60, 156, 78)});`, kind: "draw", vertices: 4 },
  { name: "Buf.fillPolygon.farOut", op: "mBigDc.fillPolygon([[20, 20], [620, 40], [640, 120], [30, 130]]);", kind: "draw", vertices: 4 },
  { name: "Buf.fillPolygon.allOut", op: "mBigDc.fillPolygon([[300, 20], [500, 30], [520, 120], [310, 130]]);", kind: "draw", vertices: 4 },
  { name: "Buf.fillPolygon.negOut", op: "mBigDc.fillPolygon([[-500, -400], [120, -30], [140, 80], [-400, 120]]);", kind: "draw", vertices: 4 },
  { name: "Dc.fillPolygon.farOut", op: `dc.fillPolygon([[${sc(200)}, ${sc(200)}], [1400, ${sc(240)}], [1440, ${sc(400)}], [${sc(220)}, ${sc(420)}]]);`, kind: "draw", vertices: 4 },
  { name: "Buf.fillPolygon.dst32", setup: "var bd = Graphics.createBufferedBitmap({ :width => 32, :height => 32 }).get().getDc();", op: "bd.fillPolygon([[2, 2], [12, 3], [13, 12], [3, 13]]);", kind: "draw", vertices: 4 },
  { name: "Buf.fillPolygon.dst64", setup: "var bd = Graphics.createBufferedBitmap({ :width => 64, :height => 64 }).get().getDc();", op: "bd.fillPolygon([[2, 2], [12, 3], [13, 12], [3, 13]]);", kind: "draw", vertices: 4 },
  { name: "Buf.fillPolygon.dst96", setup: "var bd = Graphics.createBufferedBitmap({ :width => 96, :height => 96 }).get().getDc();", op: "bd.fillPolygon([[2, 2], [12, 3], [13, 12], [3, 13]]);", kind: "draw", vertices: 4 },
  { name: "Buf.fillPolygon.dst128", setup: "var bd = Graphics.createBufferedBitmap({ :width => 128, :height => 128 }).get().getDc();", op: "bd.fillPolygon([[2, 2], [12, 3], [13, 12], [3, 13]]);", kind: "draw", vertices: 4 },
  { name: "Buf.fillPolygon.dst180", setup: "var bd = Graphics.createBufferedBitmap({ :width => 180, :height => 180 }).get().getDc();", op: "bd.fillPolygon([[2, 2], [12, 3], [13, 12], [3, 13]]);", kind: "draw", vertices: 4 },
  { name: "Buf.fillPolygon.dst233", setup: "var bd = Graphics.createBufferedBitmap({ :width => 233, :height => 233 }).get().getDc();", op: "bd.fillPolygon([[2, 2], [12, 3], [13, 12], [3, 13]]);", kind: "draw", vertices: 4 },
  { name: "Buf.fillPolygon.dst280", setup: "var bd = Graphics.createBufferedBitmap({ :width => 280, :height => 280 }).get().getDc();", op: "bd.fillPolygon([[2, 2], [12, 3], [13, 12], [3, 13]]);", kind: "draw", vertices: 4 },
  { name: "Buf.setColor.dst233", setup: "var bd = Graphics.createBufferedBitmap({ :width => 233, :height => 233 }).get().getDc();", op: "bd.setColor(0xFF8800, Graphics.COLOR_TRANSPARENT);", kind: "draw" },
  { name: "Buf.fillPolygon.dst233r16", setup: "var bd = Graphics.createBufferedBitmap({ :width => 233, :height => 233 }).get().getDc();", op: `bd.fillPolygon(${POLY(4, 16, 116, 116)});`, kind: "draw", vertices: 4 },
  { name: "Buf.fillPolygon.dst233r32", setup: "var bd = Graphics.createBufferedBitmap({ :width => 233, :height => 233 }).get().getDc();", op: `bd.fillPolygon(${POLY(4, 32, 116, 116)});`, kind: "draw", vertices: 4 },
  { name: "Buf.fillPolygon.dst233r64", setup: "var bd = Graphics.createBufferedBitmap({ :width => 233, :height => 233 }).get().getDc();", op: `bd.fillPolygon(${POLY(4, 64, 116, 116)});`, kind: "draw", vertices: 4 },
  { name: "Buf.fillPolygon.dst233r100", setup: "var bd = Graphics.createBufferedBitmap({ :width => 233, :height => 233 }).get().getDc();", op: `bd.fillPolygon(${POLY(4, 100, 116, 116)});`, kind: "draw", vertices: 4 },
  { name: "Buf.fillPolygon.dst233v6", setup: "var bd = Graphics.createBufferedBitmap({ :width => 233, :height => 233 }).get().getDc();", op: `bd.fillPolygon(${POLY(6, 30, 116, 116)});`, kind: "draw", vertices: 6 },
  { name: "Buf.fillPolygon.dst233prebuilt", setup: `var bd = Graphics.createBufferedBitmap({ :width => 233, :height => 233 }).get().getDc(); var pts = ${POLY(4, 32, 116, 116)};`, op: "bd.fillPolygon(pts);", kind: "draw", vertices: 4 },
  { name: "Buf.fillPolygon.dst233prebuiltRev", setup: `var bd = Graphics.createBufferedBitmap({ :width => 233, :height => 233 }).get().getDc(); var pts = ${POLY_REV(4, 32, 116, 116)};`, op: "bd.fillPolygon(pts);", kind: "draw", vertices: 4 },
  { name: "Buf.setColor.dst32", setup: "var bd = Graphics.createBufferedBitmap({ :width => 32, :height => 32 }).get().getDc();", op: "bd.setColor(0xFF8800, Graphics.COLOR_TRANSPARENT);", kind: "draw" },
  { name: "Buf.setColor.dst96", setup: "var bd = Graphics.createBufferedBitmap({ :width => 96, :height => 96 }).get().getDc();", op: "bd.setColor(0xFF8800, Graphics.COLOR_TRANSPARENT);", kind: "draw" },
  { name: "Buf.setColor.same233", setup: "var bd = Graphics.createBufferedBitmap({ :width => 233, :height => 233 }).get().getDc(); bd.setColor(0xFF8800, Graphics.COLOR_TRANSPARENT);", op: "bd.setColor(0xFF8800, Graphics.COLOR_TRANSPARENT);", kind: "draw" },
  { name: "Dc.fillPolygon.cornerOut", op: `dc.fillPolygon([[${W - 46}, ${H - 46}], [${W}, ${H - 46}], [${W}, ${H}], [${W - 46}, ${H}]]);`, kind: "draw", vertices: 4 },
  { name: "Dc.fillPolygon.cornerIn", op: `dc.fillPolygon([[${CX - 23}, ${CY - 23}], [${CX + 23}, ${CY - 23}], [${CX + 23}, ${CY + 23}], [${CX - 23}, ${CY + 23}]]);`, kind: "draw", vertices: 4 },
  { name: "Buf.fillRectangle.dst32", setup: "var bd = Graphics.createBufferedBitmap({ :width => 32, :height => 32 }).get().getDc();", op: "bd.fillRectangle(2, 2, 10, 10);", kind: "draw" },
  { name: "Buf.fillCircle.dst32", setup: "var bd = Graphics.createBufferedBitmap({ :width => 32, :height => 32 }).get().getDc();", op: "bd.fillCircle(8, 8, 5);", kind: "draw" },
  { name: "Buf.drawLine.dst32", setup: "var bd = Graphics.createBufferedBitmap({ :width => 32, :height => 32 }).get().getDc();", op: "bd.drawLine(2, 2, 12, 9);", kind: "draw" },
  { name: "Buf.fillRectangle.dst233", setup: "var bd = Graphics.createBufferedBitmap({ :width => 233, :height => 233 }).get().getDc();", op: "bd.fillRectangle(2, 2, 10, 10);", kind: "draw" },
  { name: "Buf.fillCircle.dst233", setup: "var bd = Graphics.createBufferedBitmap({ :width => 233, :height => 233 }).get().getDc();", op: "bd.fillCircle(8, 8, 5);", kind: "draw" },
  { name: "Buf.drawLine.dst233", setup: "var bd = Graphics.createBufferedBitmap({ :width => 233, :height => 233 }).get().getDc();", op: "bd.drawLine(2, 2, 12, 9);", kind: "draw" },
  { name: "Dc.texture.polygonR120", op: `dc.fillPolygon(${POLY(4, r120)});`, setup: "dc.setFill(mTex);", kind: "draw", vertices: 4, pixels: 2 * r120 * r120 },
  { name: "Buf.getDc", op: "o = mBuf.getDc();", setup: "var o = null;", kind: "draw" },
  { name: "Buf.fillPolygon", op: `mBufDc.fillPolygon(${POLY(4, 30, 32, 32)});`, kind: "draw", vertices: 4, pixels: 1800 },
  { name: "Buf.clear156", op: "mBigDc.clear();", kind: "draw", unroll: 2, pixels: 24336 },
  { name: "Buf.drawText", op: 'mBigDc.drawText(78, 40, Graphics.FONT_SMALL, "SCORE 12", Graphics.TEXT_JUSTIFY_CENTER);', kind: "draw" },
  { name: "Buf.drawBitmap2.slice", op: "mBigDc.drawBitmap2(40, 40, mBuf, { :bitmapX => 0, :bitmapY => 0, :bitmapWidth => 16, :bitmapHeight => 16, :transform => mRot });", kind: "draw", pixels: 256 },
  { name: "Buf.fillRectangle.full156", op: "mBigDc.fillRectangle(0, 0, 156, 156);", kind: "draw", unroll: 2, pixels: 24336 },
  { name: "Buf.texture.full156", op: "mBigDc.fillRectangle(0, 0, 156, 156);", setup: "mBigDc.setFill(mTex);", kind: "draw", unroll: 1, pixels: 24336 },
  { name: "Graphics.createBufferedBitmap", op: "o = Graphics.createBufferedBitmap({ :width => 32, :height => 32 });", setup: "var o = null;", kind: "draw", unroll: 1, maxIter: 30 },
  { name: "Graphics.createColor", op: "a = Graphics.createColor(128, 1, 2, 3);", setup: "var a = 0;", kind: "draw" },
  { name: "AffineTransform.rotate", op: "mRot2.rotate(0.01);", kind: "draw" },
  { name: "AffineTransform.new", op: "o = new Graphics.AffineTransform();", setup: "var o = null;", kind: "draw" },
  { name: "Sensor.getInfo", op: "info = Sensor.getInfo();", setup: "var info = null;", kind: "sys", unroll: 1, maxIter: 4 },
  { name: "Activity.getActivityInfo", op: "info = Activity.getActivityInfo();", setup: "var info = null;", kind: "sys", unroll: 1, maxIter: 60 },
  { name: "System.getClockTime", op: "info = System.getClockTime();", setup: "var info = null;", kind: "sys", unroll: 2, maxIter: 100 },
  { name: "System.getSystemStats", op: "info = System.getSystemStats();", setup: "var info = null;", kind: "sys", unroll: 2, maxIter: 100 },
  { name: "System.getDeviceSettings", op: "info = System.getDeviceSettings();", setup: "var info = null;", kind: "sys", unroll: 1, maxIter: 50 },
  { name: "Time.now", op: "info = Time.now();", setup: "var info = null;", kind: "sys", unroll: 2, maxIter: 100 },
  { name: "Storage.getValue", op: 'info = Application.Storage.getValue("mjp_x");', setup: "var info = null;", kind: "sys", unroll: 2, maxIter: 30 },
  { name: "Storage.setValue", op: 'Application.Storage.setValue("mjp_x", 5);', kind: "sys", unroll: 1, maxIter: 10 },
  { name: "Storage.setValue.array", op: 'Application.Storage.setValue("mjp_y", arr);', setup: "var arr = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];", kind: "sys", unroll: 1, maxIter: 10 },
  { name: "WatchUi.loadResource", op: "info = WatchUi.loadResource(Rez.Drawables.Sprite);", setup: "var info = null;", kind: "sys", unroll: 1, maxIter: 20 },
  { name: "WatchUi.requestUpdate", op: "WatchUi.requestUpdate();", kind: "sys" },
  { name: "System.println", op: 'System.println("#.");', kind: "sys", unroll: 1, maxIter: 15 },
  ...OPEN_GAP_SWEEPS,
  ...COLOUR_SWEEPS,
  ...PATTERN_AND_GRADIENT_SWEEPS,
  ...CUSTOM_FONT_SWEEPS,
  ...RESEARCH_SWEEPS,
  ...SDK_SWEEPS,
  ...WRISTDOOM_SWEEPS,
  ...ALPHA_SWEEPS,
];

  const ONCE: OnceTest[] = [
  {
    name: "surfaceKinds",
    body: `
        var r = "";
        ${Object.entries(SURFACE_KINDS).map(([kind, opts]) => `try { var b = Graphics.createBufferedBitmap({ :width => 64, :height => 64${opts} }).get(); r += " ${kind}=" + (b == null ? "null" : "ok"); } catch (ex) { r += " ${kind}=" + ex.getErrorMessage(); }`).join("\n        ")}
        System.println("#Q surfaceKinds" + r);`,
  },
  {
    // drawBitmap2 with a 4-bit paletted resource threw an unhandled
    // exception on the fenix 9 Pro (probe build 941d1193e6). Which sources
    // does it refuse, and with what?
    name: "bitmapFormats",
    body: `
        var srcs = [mPal, mRes, mResA, mSheet, mOpaque, mBuf];
        var names = ["pal4", "pal8", "pngAlpha", "argb16", "opaque16", "buffered"];
        var out = "";
        for (var i = 0; i < srcs.size(); i++) {
            var r = "ok";
            try {
                dc.drawBitmap2(100, 100, srcs[i], null);
            } catch (e instanceof Graphics.InvalidPaletteException) {
                r = "InvalidPalette";
            } catch (e instanceof Graphics.InvalidBitmapResourceException) {
                r = "InvalidBitmapResource";
            } catch (e instanceof Lang.InvalidValueException) {
                r = "InvalidValue";
            } catch (e instanceof Lang.UnexpectedTypeException) {
                r = "UnexpectedType";
            } catch (e instanceof Lang.InvalidOptionsException) {
                r = "InvalidOptions";
            } catch (e) {
                r = "other:" + e.getErrorMessage();
            }
            out += " " + names[i] + "=" + r;
        }
        var rb = "ok";
        try { mBigDc.drawBitmap2(40, 40, mPal, null); } catch (e) { rb = "threw:" + e.getErrorMessage(); }
        var rx = "ok";
        try { var tx = new Graphics.BitmapTexture({ :bitmap => mRes }); dc.setFill(tx); dc.fillRectangle(100, 100, 32, 32); } catch (e) { rx = "threw:" + e.getErrorMessage(); }
        var rt = "ok";
        try { dc.drawBitmap2(100, 100, mPal, { :transform => mRot }); } catch (e) { rt = "threw:" + e.getErrorMessage(); }
        System.println("#Q bitmapFormats" + out + " pal4ToBuffer=" + rb + " pal4Rotated=" + rt + " pal8Texture=" + rx);`,
  },
  {
    // What a paletted BufferedBitmap accepts on the watch (each in try/catch:
    // Garmin's simulator throws a catchable InvalidValueException).
    name: "paletteOps",
    body: `
        var r = "";
        var names = ["null", "transform", "tint", "slice"];
        for (var i = 0; i < 4; i++) {
            var o = null;
            if (i == 1) { o = { :transform => mScale2 }; }
            if (i == 2) { o = { :tintColor => 0xFF0000 }; }
            if (i == 3) { o = { :bitmapX => 0, :bitmapY => 0, :bitmapWidth => 16, :bitmapHeight => 16 }; }
            var res = "ok";
            try { dc.drawBitmap2(10, 10, mPal64, o); } catch (e instanceof Lang.InvalidValueException) { res = "InvalidValue"; } catch (e) { res = "other:" + e.getErrorMessage(); }
            r += " " + names[i] + "=" + res;
        }
        var rs = "ok";
        try { dc.drawScaledBitmap(10, 10, 128, 128, mPal64); } catch (e) { rs = "threw:" + e.getErrorMessage(); }
        var rt = "ok";
        try { var tx = new Graphics.BitmapTexture({ :bitmap => mPal64 }); dc.setFill(tx); dc.fillRectangle(10, 10, 32, 32); } catch (e) { rt = "threw:" + e.getErrorMessage(); }
        System.println("#Q paletteOps" + r + " scaled=" + rs + " texture=" + rt);`,
  },
  {
    // loadResource of a 233x233 bitmap: the first load, a second load of the
    // same one, another one's first load, a reload after releasing it, and a
    // small sprite (Lantern's baked views: 54 ms the first time, 25 after).
    name: "loadBig",
    body: `
        var t0 = System.getTimer();
        var a = WatchUi.loadResource(Rez.Drawables.Scene);
        var t1 = System.getTimer();
        var b = WatchUi.loadResource(Rez.Drawables.Scene);
        var t2 = System.getTimer();
        var c = WatchUi.loadResource(Rez.Drawables.Scene3);
        var t3 = System.getTimer();
        a = null; b = null; c = null;
        var d = WatchUi.loadResource(Rez.Drawables.Scene);
        var t4 = System.getTimer();
        var e = WatchUi.loadResource(Rez.Drawables.Sprite);
        var t5 = System.getTimer();
        dc.drawBitmap(0, 0, d);
        var t6 = System.getTimer();
        System.println("#Q loadBig first=" + (t1 - t0) + " again=" + (t2 - t1) + " otherFirst=" + (t3 - t2) + " afterFree=" + (t4 - t3) + " small=" + (t5 - t4) + " draw=" + (t6 - t5) + (e == null ? "" : ""));`,
  },
  {
    // Reloading a big resource: while the first copy is alive, right after
    // freeing it, after loading another, and the draw after a reload
    // (loadBig: a reload after freeing took 20 ms against 8 the first time;
    // Lantern's baked views cost ~10 ms more on the watch than predicted).
    name: "reload",
    body: `
        var t0 = System.getTimer();
        var a = WatchUi.loadResource(Rez.Drawables.Scene3);
        var t1 = System.getTimer();
        var b = WatchUi.loadResource(Rez.Drawables.Scene3);
        var t2 = System.getTimer();
        a = null; b = null;
        var c = WatchUi.loadResource(Rez.Drawables.Scene3);
        var t3 = System.getTimer();
        dc.drawBitmap(0, 0, c);
        var t4 = System.getTimer();
        c = null;
        var d = WatchUi.loadResource(Rez.Drawables.Scene2);
        var t5 = System.getTimer();
        d = null;
        var e = WatchUi.loadResource(Rez.Drawables.Scene3);
        var t6 = System.getTimer();
        dc.drawBitmap(0, 0, e);
        var t7 = System.getTimer();
        dc.drawBitmap(0, 0, e);
        var t8 = System.getTimer();
        System.println("#Q reload first=" + (t1 - t0) + " alive=" + (t2 - t1) + " afterFree=" + (t3 - t2) + " drawAfterFree=" + (t4 - t3) + " other=" + (t5 - t4) + " afterOther=" + (t6 - t5) + " drawAfterOther=" + (t7 - t6) + " drawAgain=" + (t8 - t7) + (e == null ? "" : ""));`,
  },
  {
    // Garbage-collection pauses: 20 batches of 100 small array allocations
    // (64 kept alive in a ring), then 20 big arrays. Each number is one
    // batch's ms; a pause shows as an outlier.
    name: "gcPauses",
    body: `
        var ring = new [64];
        var ts = [];
        for (var b = 0; b < 20; b++) {
            var t0 = System.getTimer();
            for (var i = 0; i < 100; i++) { ring[(b * 100 + i) % 64] = [i, i, i, i, i, i, i, i]; }
            ts.add(System.getTimer() - t0);
        }
        var tb = [];
        for (var b = 0; b < 20; b++) {
            var t0 = System.getTimer();
            ring[b % 2] = new [2000];
            tb.add(System.getTimer() - t0);
        }
        System.println("#Q gcPauses small8=" + join(ts) + " big2000=" + join(tb));`,
  },
  {
    // The same with objects: 20 batches of 60 new ProbeThings.
    name: "gcObjects",
    body: `
        var ring = new [64];
        var to = [];
        for (var b = 0; b < 20; b++) {
            var t0 = System.getTimer();
            for (var i = 0; i < 60; i++) { ring[(b * 60 + i) % 64] = new ProbeThing(); }
            to.add(System.getTimer() - t0);
        }
        System.println("#Q gcObjects objects=" + join(to));`,
  },
  {
    // Heap bytes for more kinds of value (usedMemory deltas, 100 of each
    // unless noted), to calibrate the simulator's memory model.
    name: "memSizes",
    body: `
        var keep = new [8];
        var m = System.getSystemStats().usedMemory;
        var r = "";
        var x = new [100];
        for (var i = 0; i < 100; i++) { x[i] = new [1]; }
        var m1 = System.getSystemStats().usedMemory; r += " arr1=" + (m1 - m); m = m1; keep[0] = x;
        x = new [100];
        for (var i = 0; i < 100; i++) { x[i] = new [10]; }
        m1 = System.getSystemStats().usedMemory; r += " arr10=" + (m1 - m); m = m1; keep[1] = x;
        x = new [100];
        for (var i = 0; i < 100; i++) { x[i] = "a" + i; }
        m1 = System.getSystemStats().usedMemory; r += " strShort=" + (m1 - m); m = m1; keep[2] = x;
        x = new [100];
        for (var i = 0; i < 100; i++) { x[i] = "abcdefghijklmnopqrstuvwxyz0123456789ABCD" + i; }
        m1 = System.getSystemStats().usedMemory; r += " strLong=" + (m1 - m); m = m1; keep[3] = x;
        x = new [100];
        for (var i = 0; i < 100; i++) { x[i] = i.toLong() << 40; }
        m1 = System.getSystemStats().usedMemory; r += " long=" + (m1 - m); m = m1; keep[4] = x;
        x = new [100];
        for (var i = 0; i < 100; i++) { x[i] = i.toDouble() * 1.5d; }
        m1 = System.getSystemStats().usedMemory; r += " double=" + (m1 - m); m = m1; keep[5] = x;
        x = new [20];
        for (var i = 0; i < 20; i++) { x[i] = { :a => i, :b => 2, :c => 3, :d => 4, :e => 5, :f => 6, :g => 7, :h => i }; }
        m1 = System.getSystemStats().usedMemory; r += " dict8x20=" + (m1 - m); m = m1; keep[6] = x;
        x = new [50];
        for (var i = 0; i < 50; i++) { x[i] = method(:nop); }
        m1 = System.getSystemStats().usedMemory; r += " method50=" + (m1 - m); m = m1; keep[7] = x;
        var ba = new [20];
        for (var i = 0; i < 20; i++) { ba[i] = new [100]b; }
        m1 = System.getSystemStats().usedMemory; r += " bytes100x20=" + (m1 - m);
        System.println("#Q memSizes" + r + (keep == null || ba == null ? "" : ""));`,
  },
  {
    // Heap bytes per array by length (new [1] took 32 bytes and new [10]
    // 101 on the watch, new [200] 1024): 50 of each length.
    name: "memArrays",
    body: `
        var lens = [0, 2, 4, 6, 8, 12, 16, 24, 32, 64];
        var r = "";
        for (var j = 0; j < lens.size(); j++) {
            var x = new [50];
            var m = System.getSystemStats().usedMemory;
            for (var i = 0; i < 50; i++) { x[i] = new [lens[j]]; }
            r += " a" + lens[j] + "=" + (System.getSystemStats().usedMemory - m);
            x = null;
        }
        System.println("#Q memArrays" + r);`,
  },
  {
    name: "memory",
    body: `
        var s = System.getSystemStats();
        System.println("#Q memory start total=" + s.totalMemory + " used=" + s.usedMemory + " free=" + s.freeMemory);
        var m0 = System.getSystemStats().usedMemory;
        var arr = new [200];
        var m1 = System.getSystemStats().usedMemory;
        for (var i = 0; i < 200; i++) { arr[i] = new ProbeThing(); }
        var m2 = System.getSystemStats().usedMemory;
        var strs = new [200];
        for (var i = 0; i < 200; i++) { strs[i] = "s" + (i * 1000); }
        var m3 = System.getSystemStats().usedMemory;
        var d = {};
        for (var i = 0; i < 100; i++) { d[i] = i; }
        var m4 = System.getSystemStats().usedMemory;
        var fl = new [200];
        var m5 = System.getSystemStats().usedMemory;
        for (var i = 0; i < 200; i++) { fl[i] = i * 1.5; }
        var m6 = System.getSystemStats().usedMemory;
        var lg = new [200];
        var m7 = System.getSystemStats().usedMemory;
        for (var i = 0; i < 200; i++) { lg[i] = i.toLong(); }
        var m8 = System.getSystemStats().usedMemory;
        var ba = new [1000]b;
        var m9 = System.getSystemStats().usedMemory;
        var bb = Graphics.createBufferedBitmap({ :width => 64, :height => 64 });
        var b0 = bb.get();
        var m10 = System.getSystemStats().usedMemory;
        var nested = [[1, 2], [3, 4], [5, 6], [7, 8], [9, 10]];
        var m11 = System.getSystemStats().usedMemory;
        System.println("#Q memory array200=" + (m1 - m0) + " obj200=" + (m2 - m1) + " str200=" + (m3 - m2) + " dict100=" + (m4 - m3)
            + " floatSlots200=" + (m6 - m5) + " longSlots200=" + (m8 - m7) + " bytes1000=" + (m9 - m8) + " bufbmp64=" + (m10 - m9)
            + " nested5x2=" + (m11 - m10));
        arr = null; strs = null; d = null; fl = null; lg = null; ba = null; bb = null; b0 = null; nested = null;
        var m12 = System.getSystemStats().usedMemory;
        System.println("#Q memory afterFree used=" + m12 + " delta=" + (m12 - m0));`,
  },
  {
    name: "fonts",
    body: `
        var txt = "SCORE 1234";
        for (var f = 0; f <= 8; f++) {
            var dims = dc.getTextDimensions(txt, f);
            System.println("#Q font " + f + " h=" + dc.getFontHeight(f) + " w=" + dc.getTextWidthInPixels(txt, f)
                + " dim=" + dims[0] + "x" + dims[1] + " w8=" + dc.getTextWidthInPixels("8", f) + " wM=" + dc.getTextWidthInPixels("M", f));
        }`,
  },
  {
    name: "timerResolution",
    body: `
        var t = System.getTimer();
        var deltas = "";
        var got = 0;
        var c = 0;
        while (got < 10 && c < 4000) {
            var u = System.getTimer();
            if (u != t) { deltas += (u - t) + ","; t = u; got++; }
            c++;
        }
        System.println("#Q timerResolution deltas=" + deltas + " spins=" + c);`,
  },
  {
    name: "device",
    body: `
        var s = System.getDeviceSettings();
        System.println("#Q device w=" + s.screenWidth + " h=" + s.screenHeight + " shape=" + s.screenShape + " touch=" + s.isTouchScreen
            + " tones=" + s.tonesOn + " vibe=" + s.vibrateOn + " fontScale=" + (s has :fontScale ? s.fontScale : "-")
            + " burnIn=" + (s has :requiresBurnInProtection ? s.requiresBurnInProtection : "-"));
        System.println("#Q has audio=" + (Toybox has :Audio) + " sensorListener=" + (Sensor has :registerSensorDataListener)
            + " bufferedBitmap=" + (Graphics has :createBufferedBitmap) + " texture=" + (Graphics has :BitmapTexture)
            + " affine=" + (Graphics has :AffineTransform) + " vectorFont=" + (Graphics has :getVectorFont)
            + " complications=" + (Toybox has :Complications) + " storage=" + (Application has :Storage));`,
  },
  {
    name: "sensors",
    body: `
        var t0 = System.getTimer();
        var a = Sensor.getInfo();
        var t1 = System.getTimer();
        var b = Sensor.getInfo();
        var t2 = System.getTimer();
        System.println("#Q sensors getInfo1=" + (t1 - t0) + " getInfo2=" + (t2 - t1) + " accel=" + a.accel + " mag=" + a.mag
            + " heading=" + a.heading + " hr=" + a.heartRate + " alt=" + a.altitude + " pressure=" + a.pressure + " temp=" + a.temperature);
        Sensor.setEnabledSensors([]);
        var t3 = System.getTimer();
        var c = Sensor.getInfo();
        var t4 = System.getTimer();
        System.println("#Q sensors noneEnabled getInfo=" + (t4 - t3) + " accel=" + c.accel);
        var t5 = System.getTimer();
        var ai = Activity.getActivityInfo();
        var t6 = System.getTimer();
        System.println("#Q sensors activityInfo=" + (t6 - t5) + " heading=" + ai.currentHeading + " hr=" + ai.currentHeartRate);`,
  },
  {
    name: "tones",
    body: `
        if (!(Attention has :playTone)) { System.println("#Q tones none"); return; }
        var ids = [Attention.TONE_KEY, Attention.TONE_START, Attention.TONE_LOUD_BEEP, Attention.TONE_SUCCESS];
        var r = "";
        for (var i = 0; i < ids.size(); i++) {
            var t0 = System.getTimer();
            Attention.playTone(ids[i]);
            r += (System.getTimer() - t0) + ",";
        }
        System.println("#Q tones each=" + r);
        var b = "";
        for (var i = 0; i < 4; i++) {
            var t0 = System.getTimer();
            Attention.playTone(Attention.TONE_KEY);
            b += (System.getTimer() - t0) + ",";
        }
        System.println("#Q tones backToBack=" + b);
        if (Attention has :ToneProfile) {
            var prof = [new Attention.ToneProfile(880, 80), new Attention.ToneProfile(660, 80), new Attention.ToneProfile(990, 120)];
            var t0 = System.getTimer();
            Attention.playTone({ :toneProfile => prof });
            var t1 = System.getTimer();
            Attention.playTone({ :toneProfile => prof });
            System.println("#Q tones profile3=" + (t1 - t0) + " again=" + (System.getTimer() - t1));
        }`,
  },
  {
    name: "vibrate",
    body: `
        if (!(Attention has :vibrate)) { System.println("#Q vibrate none"); return; }
        var t0 = System.getTimer();
        Attention.vibrate([new Attention.VibeProfile(40, 60)]);
        var t1 = System.getTimer();
        Attention.vibrate([new Attention.VibeProfile(40, 60), new Attention.VibeProfile(0, 60), new Attention.VibeProfile(40, 60)]);
        System.println("#Q vibrate one=" + (t1 - t0) + " three=" + (System.getTimer() - t1));`,
  },
  {
    name: "backlight",
    body: `
        var t0 = System.getTimer();
        try { Attention.backlight(true); } catch (e) { System.println("#Q backlight error " + e.getErrorMessage()); }
        System.println("#Q backlight on=" + (System.getTimer() - t0));`,
  },
  {
    name: "storageBig",
    body: `
        var big = new [200];
        for (var i = 0; i < 200; i++) { big[i] = i; }
        var t0 = System.getTimer();
        Application.Storage.setValue("mjp_big", big);
        var t1 = System.getTimer();
        var back = Application.Storage.getValue("mjp_big");
        var t2 = System.getTimer();
        Application.Storage.deleteValue("mjp_big");
        System.println("#Q storage set200=" + (t1 - t0) + " get200=" + (t2 - t1) + " ok=" + (back != null && back.size() == 200));
        try {
            Application.Storage.setValue("mjp_bad", new ProbeThing());
            System.println("#Q storage objectAccepted");
        } catch (e) {
            System.println("#Q storage objectRejected " + e.getErrorMessage());
        }`,
  },
  {
    name: "langEdges",
    body: `
        System.println("#Q lang float=" + (1.0 / 3) + " double=" + (1.0d / 3) + " intOverflow=" + (2147483647 + 1)
            + " neg=" + (-7 / 2) + " mod=" + (-7 % 3) + " shr=" + (-16 >> 2) + " fmt=" + (3.14159).format("%.2f")
            + " char=" + 'A' + " sym=" + :foo + " arr=" + [1, 2] + " dict=" + {1 => 2} + " nan=" + Math.sqrt(-1));`,
  },
];

  const ASYNC: AsyncTest[] = [
  {
    name: "timer50",
    timeoutMs: 4000,
    fields: "var mTs50 = [];\n    var mTm50 = null;",
    start: "mTs50 = []; mTm50 = new Timer.Timer(); mTm50.start(method(:tick50), 50, true);",
    poll: `if (mTs50.size() < 21) { return false; }
        mTm50.stop();
        System.println("#A timer50 " + intervals(mTs50));
        return true;`,
    methods: "function tick50() as Void { mTs50.add(System.getTimer()); }",
  },
  {
    name: "timer10",
    timeoutMs: 4000,
    fields: "var mTs10 = [];\n    var mTm10 = null;",
    start: "mTs10 = []; mTm10 = new Timer.Timer(); mTm10.start(method(:tick10), 10, true);",
    poll: `if (mTs10.size() < 21) { return false; }
        mTm10.stop();
        System.println("#A timer10 " + intervals(mTs10));
        return true;`,
    methods: "function tick10() as Void { mTs10.add(System.getTimer()); }",
  },
  {
    name: "timerOneShot",
    timeoutMs: 3000,
    fields: "var mOs = [];\n    var mOsT0 = 0;\n    var mTmOs = null;",
    start: "mOs = []; mOsT0 = System.getTimer(); mTmOs = new Timer.Timer(); mTmOs.start(method(:tickOs), 500, false);",
    poll: `if (mOs.size() < 1) { return false; }
        System.println("#A timerOneShot asked=500 got=" + (mOs[0] - mOsT0));
        return true;`,
    methods: "function tickOs() as Void { mOs.add(System.getTimer()); }",
  },
  {
    name: "timerUnderLoad",
    timeoutMs: 5000,
    fields: "var mTsL = [];\n    var mTmL = null;",
    start: "mTsL = []; mTmL = new Timer.Timer(); mTmL.start(method(:tickL), 50, true);",
    poll: `burn(80);
        if (mTsL.size() < 11) { return false; }
        mTmL.stop();
        System.println("#A timerUnderLoad burn80 " + intervals(mTsL) + " d=" + deltas(mTsL));
        return true;`,
    methods: "function tickL() as Void { mTsL.add(System.getTimer()); }",
  },
  // A repeating 50 ms timer whose callback itself works for 30 or 70 ms
  // (Lantern renders a sixth of its scene per tick this way): when does the
  // next callback start?
  {
    name: "timerWork30",
    timeoutMs: 5000,
    fields: "var mTsW3 = [];\n    var mTmW3 = null;",
    start: "mTsW3 = []; mTmW3 = new Timer.Timer(); mTmW3.start(method(:tickW3), 50, true);",
    poll: `if (mTsW3.size() < 13) { return false; }
        System.println("#A timerWork30 " + intervals(mTsW3) + " d=" + deltas(mTsW3));
        return true;`,
    methods: "function tickW3() as Void { mTsW3.add(System.getTimer()); if (mTsW3.size() >= 13) { mTmW3.stop(); return; } burn(30); }",
  },
  {
    name: "timerWork70",
    timeoutMs: 6000,
    fields: "var mTsW7 = [];\n    var mTmW7 = null;",
    start: "mTsW7 = []; mTmW7 = new Timer.Timer(); mTmW7.start(method(:tickW7), 50, true);",
    poll: `if (mTsW7.size() < 13) { return false; }
        System.println("#A timerWork70 " + intervals(mTsW7) + " d=" + deltas(mTsW7));
        return true;`,
    methods: "function tickW7() as Void { mTsW7.add(System.getTimer()); if (mTsW7.size() >= 13) { mTmW7.stop(); return; } burn(70); }",
  },
  // Lantern's clipping (a pinned copy of its clippedFace, Nov 2026) over
  // all LANTERN_FACES, in three parts: only transforming the vertices, the
  // whole clip, and the clip plus fillPolygon into a 233x233 buffer, as one
  // live render does (~600 ms on the watch, ~400 in the simulator).
  {
    name: "lanternClip",
    timeoutMs: 20000,
    fields: "var mLcStep = 0;\n    var mLcMs = 0;\n    var mLcN = 0;\n    var mLcCam = [-0.75, 0.0, 0.22, 0.975];\n    var mLcBuf = null;",
    start: "mLcStep = 0;",
    poll: `// two polls per part (half the faces each) to stay under the watchdog
        var n = LANTERN_FACES.size();
        var part = mLcStep / 2;
        var lo = (mLcStep % 2) * (n / 2);
        var hi = (mLcStep % 2) == 0 ? n / 2 : n;
        if (part > 2) { mLcBuf = null; return true; }
        if (part == 2 && mLcBuf == null) { mLcBuf = Graphics.createBufferedBitmap({ :width => 233, :height => 233 }).get(); }
        var bd = part == 2 ? mLcBuf.getDc() : null;
        var t0 = System.getTimer();
        for (var f = lo; f < hi; f++) {
            var face = LANTERN_FACES[f];
            if (part == 0) {
                for (var i = 1; i < face.size(); i += 3) { lcSpace(face[i], face[i + 1], face[i + 2], mLcCam); }
            } else {
                var p = lcClip(face);
                mLcN += p.size();
                if (part == 2 && p.size() >= 3) { bd.setColor(face[0], Graphics.COLOR_TRANSPARENT); bd.fillPolygon(p); }
            }
        }
        mLcMs += System.getTimer() - t0;
        if ((mLcStep % 2) == 1) {
            System.println("#A lanternClip " + ["space", "clip", "fill"][part] + " faces=" + n + " points=" + mLcN + " ms=" + mLcMs);
            mLcMs = 0;
            mLcN = 0;
        }
        mLcStep++;
        return false;`,
    methods: `function lcSpace(x, y, z, camera) {
        var dx = x - camera[0];
        var dz = z - camera[1];
        return [dx * camera[3] - dz * camera[2], 1.58 - y, dx * camera[2] + dz * camera[3]];
    }
    function lcAdd(points, point) {
        var factor = 137.0 / point[2];
        var pixel = [116 + factor * point[0], 91 + factor * point[1], factor];
        points.add([pixel[0].toNumber(), pixel[1].toNumber()]);
    }
    function lcClip(face) {
        var points = [];
        var last = face.size() - 3;
        var previous = lcSpace(face[last], face[last + 1], face[last + 2], mLcCam);
        for (var i = 1; i < face.size(); i += 3) {
            var current = lcSpace(face[i], face[i + 1], face[i + 2], mLcCam);
            var visible = current[2] >= .55;
            if (visible != (previous[2] >= .55)) {
                var f = (.55 - previous[2]) / (current[2] - previous[2]);
                lcAdd(points, [previous[0] + f * (current[0] - previous[0]), previous[1] + f * (current[1] - previous[1]), .55]);
            }
            if (visible) { lcAdd(points, current); }
            previous = current;
        }
        return points;
    }`,
  },
  {
    name: "lanternFills",
    timeoutMs: 20000,
    fields: "var mLfStep = 0;\n    var mLfBuf = null;",
    start: "mLfStep = 0;",
    poll: `if (mLfStep >= 12) { mLfBuf = null; return true; }
        if (mLfBuf == null) { mLfBuf = Graphics.createBufferedBitmap({ :width => 233, :height => 233 }).get(); }
        var bd = mLfBuf.getDc();
        var ps = (mLfStep % 4) == 1 ? lfIn() : (mLfStep % 4) == 3 ? lfFlip() : lfRaw();
        var recolour = (mLfStep % 4) < 2;
        bd.setColor(0xFF8800, Graphics.COLOR_TRANSPARENT);
        var t0 = System.getTimer();
        for (var i = 0; i < ps.size(); i++) {
            if (recolour) { bd.setColor((i % 2) == 0 ? 0xFF8800 : 0x0088FF, Graphics.COLOR_TRANSPARENT); }
            bd.fillPolygon(ps[i]);
        }
        System.println("#A lanternFills " + ["raw", "inside", "oneColour", "flipped"][mLfStep % 4] + " n=" + ps.size() + " ms=" + (System.getTimer() - t0));
        mLfStep++;
        return false;`,
    methods: `function lfRaw() { return ${polyList(LANTERN_FILLS.raw)}; }
    function lfIn() { return ${polyList(LANTERN_FILLS.inside)}; }
    function lfFlip() { return ${polyList(LANTERN_FILLS.raw.map((p) => (signedArea(p) < 0 ? [...p].reverse() : p)))}; }`,
  },
  {
    name: "lanternOne",
    timeoutMs: 20000,
    fields: "var mLoStep = 0;\n    var mLoBuf = null;\n    var mLoPolys = null;",
    start: "mLoStep = 0;\n        mLoPolys = loPolys();",
    poll: `if (mLoStep >= ${LANTERN_PICKS.length}) { mLoBuf = null; mLoPolys = null; return true; }
        if (mLoBuf == null) { mLoBuf = Graphics.createBufferedBitmap({ :width => 233, :height => 233 }).get(); }
        var bd = mLoBuf.getDc();
        bd.setColor(0xFF8800, Graphics.COLOR_TRANSPARENT);
        var p = mLoPolys[mLoStep];
        var t0 = System.getTimer();
        for (var r = 0; r < ${LANTERN_PICK_REPS}; r++) { bd.fillPolygon(p); }
        System.println("#A lanternOne " + ${JSON.stringify(LANTERN_PICKS.map((k) => k.name))}[mLoStep] + " n=${LANTERN_PICK_REPS} ms=" + (System.getTimer() - t0));
        mLoStep++;
        return false;`,
    methods: `function loPolys() { return ${polyList(LANTERN_PICKS.map((k) => k.poly))}; }`,
  },
  {
    name: "updateLatency",
    timeoutMs: 4000,
    fields: "var mLatMark = 0;\n    var mLat = [];\n    var mTmLat = null;",
    start: "mLat = []; mLatMark = 0; mTmLat = new Timer.Timer(); mTmLat.start(method(:tickLat), 200, true);",
    poll: `if (mLatMark > 0) { mLat.add(System.getTimer() - mLatMark); mLatMark = 0; }
        if (mLat.size() < 10) { return false; }
        mTmLat.stop();
        System.println("#A updateLatency ms=" + join(mLat));
        return true;`,
    methods: "function tickLat() as Void { mLatMark = System.getTimer(); WatchUi.requestUpdate(); }",
  },
  {
    name: "chainedFrames",
    timeoutMs: 4000,
    fields: "var mCh = [];",
    start: "mCh = []; mWantFrames = true;",
    poll: `mCh.add(System.getTimer());
        if (mCh.size() < 31) { return false; }
        mWantFrames = false;
        System.println("#A chainedFrames " + intervals(mCh));
        return true;`,
  },
  {
    name: "cadence",
    timeoutMs: 120000,
    fields: "var mCdI = 0;\n    var mCdS = [];\n    var mCdE = [];",
    start: "mCdI = 0; mCdS = []; mCdE = []; mBare = true; pauseTick(); WatchUi.requestUpdate();",
    poll: `var xs = [0, 2, 5, 10, 15, 20, 25, 30, 40, 60, 100, 250];
        var mode = mCdI / xs.size();
        var x = xs[mCdI % xs.size()];
        var t = System.getTimer();
        if (mode >= 1) { WatchUi.requestUpdate(); }
        mCdS.add(t);
        busyMs(x);
        if (mode != 1) { WatchUi.requestUpdate(); }
        mCdE.add(System.getTimer());
        if (mCdS.size() < 12) { return false; }
        System.println("#A cadence " + ["requestAtEnd", "requestAtStart", "requestTwice"][mode] + ".busy" + x + " " + frameStats(mCdS, mCdE));
        mCdS = []; mCdE = [];
        mCdI++;
        if (mCdI < 3 * xs.size()) { return false; }
        mBare = false; resumeTick();
        return true;`,
  },
  {
    name: "bareFrames",
    timeoutMs: 30000,
    fields: "var mBfI = 0;\n    var mBfS = [];\n    var mBfE = [];\n    var mBfSb = null;\n    var mBfSb4 = null;\n    var mBfXf = null;",
    start: `mBfI = 0; mBfS = []; mBfE = []; mBare = true; mWantFrames = true;
        mBfSb = Graphics.createBufferedBitmap({ :width => ${W}, :height => ${barH} }).get();
        mBfSb4 = Graphics.createBufferedBitmap({ :width => ${W}, :height => ${barH}, :colorDepth => 4 }).get();
        mBfXf = new Graphics.AffineTransform(); mBfXf.setMatrix([1.0, 0.0, 0.0, 0.0, ${stripH}.0 / 64, 0.0]);`,
    poll: `mBfS.add(System.getTimer());
        if (mBfI == 1) { dc.setClip(${sc(200)}, ${sc(200)}, 16, 16); dc.clear(); dc.clearClip(); }
        if (mBfI == 2) { dc.clear(); }
        if (mBfI == 3) { dc.setClip(${stripX}, ${stripY}, 8, ${stripH}); dc.drawBitmap2(${stripX}, ${stripY}, mBuf, { :bitmapX => 8, :bitmapY => 0, :bitmapWidth => 8, :bitmapHeight => 64, :transform => mBfXf }); dc.clearClip(); }
        if (mBfI == 4) { dc.drawBitmap(0, ${barY}, mBfSb); }
        if (mBfI == 5) { dc.drawBitmap(0, ${barY}, mBfSb4); }
        mBfE.add(System.getTimer());
        if (mBfS.size() < 21) { return false; }
        System.println("#A bareFrames " + ["nothing", "clear16", "clearFull", "stripClipped", "statusBar", "statusBar4"][mBfI] + " " + frameStats(mBfS, mBfE));
        mBfS = []; mBfE = [];
        mBfI++;
        if (mBfI < 6) { return false; }
        mBare = false; mWantFrames = false; mBfSb = null; mBfSb4 = null;
        return true;`,
  },
  {
    name: "harvest",
    timeoutMs: 40000,
    fields: "var mHvI = -1;\n    var mHvT0 = 0;\n    var mHvFrames = 0;\n    var mHvFrameUnits = 0;\n    var mHvTicks = 0;\n    var mHvTickUnits = 0;\n    var mHvTm = null;\n    var mHvChain = false;",
    start: "mHvI = -1; mBare = true; pauseTick(); WatchUi.requestUpdate();",
    methods: `function hvTick() as Void {
        mHvTicks++;
        mHvTickUnits += workMs(10);
        if (System.getTimer() - mHvT0 >= 3000) { WatchUi.requestUpdate(); }
    }`,
    poll: `var cfg = [[5, false], [40, false], [0, true], [5, true], [40, true]];
        var now = System.getTimer();
        if (mHvI >= 0 && now - mHvT0 >= 3000) {
            if (mHvTm != null) { mHvTm.stop(); mHvTm = null; }
            var secs = (now - mHvT0) / 1000.0;
            var c = cfg[mHvI];
            System.println("#A harvest frames" + (mHvChain ? "Busy" + c[0] : "None") + (c[1] ? ".timer50work10" : "") + " fps=" + (mHvFrames / secs).format("%.1f") + " ticksPerS=" + (mHvTicks / secs).format("%.1f") + " frameUnitsPerS=" + (mHvFrameUnits / secs).toNumber() + " tickUnitsPerS=" + (mHvTickUnits / secs).toNumber() + " totalPerS=" + ((mHvFrameUnits + mHvTickUnits) / secs).toNumber());
            if (mHvI + 1 >= cfg.size()) { mBare = false; resumeTick(); return true; }
        }
        if (mHvI < 0 || now - mHvT0 >= 3000) {
            mHvI++;
            mHvT0 = System.getTimer(); mHvFrames = 0; mHvFrameUnits = 0; mHvTicks = 0; mHvTickUnits = 0;
            mHvChain = cfg[mHvI][0] > 0;
            if (cfg[mHvI][1]) { mHvTm = new Timer.Timer(); mHvTm.start(method(:hvTick), 50, true); }
        }
        if (mHvChain) {
            mHvFrames++;
            mHvFrameUnits += workMs(cfg[mHvI][0]);
            WatchUi.requestUpdate();
        }
        return false;`,
  },
  {
    name: "timersUnderLoad",
    timeoutMs: 20000,
    fields: "var mTuI = 0;\n    var mTuT0 = 0;\n    var mTuTicks = [];\n    var mTuS = [];\n    var mTuE = [];\n    var mTuTm = null;",
    start: "mTuI = 0; mTuT0 = 0; mBare = true; pauseTick(); WatchUi.requestUpdate();",
    methods: "function tuTick() as Void { mTuTicks.add(System.getTimer()); }",
    poll: `var loads = [100, 250];
        if (mTuT0 == 0) { mTuT0 = System.getTimer(); mTuTicks = []; mTuS = []; mTuE = []; mTuTm = new Timer.Timer(); mTuTm.start(method(:tuTick), 50, true); }
        mTuS.add(System.getTimer());
        busyMs(loads[mTuI]);
        mTuE.add(System.getTimer());
        if (System.getTimer() - mTuT0 < 2500) { WatchUi.requestUpdate(); return false; }
        mTuTm.stop(); mTuTm = null;
        var d = "";
        for (var i = 0; i < mTuTicks.size(); i++) { d += (i > 0 ? "," : "") + (mTuTicks[i] - mTuT0); }
        var f = "";
        for (var i = 0; i < mTuS.size(); i++) { f += (i > 0 ? "," : "") + (mTuS[i] - mTuT0) + "-" + (mTuE[i] - mTuT0); }
        System.println("#A timersUnderLoad frame" + loads[mTuI] + " ticks=" + mTuTicks.size() + " at=" + d + " frames=" + f);
        mTuI++; mTuT0 = 0;
        if (mTuI < loads.size()) { WatchUi.requestUpdate(); return false; }
        mBare = false; resumeTick();
        return true;`,
  },
  {
    name: "timersMany",
    timeoutMs: 15000,
    fields: "var mTmN = 1;\n    var mTmT0 = 0;\n    var mTmLog = \"\";\n    var mTmTs = [null, null, null];\n    var mTmErr = \"\";",
    start: "mTmN = 1; mTmT0 = 0; mBare = true; pauseTick(); WatchUi.requestUpdate();",
    methods: `function tmHit(id) { mTmLog += id + "@" + (System.getTimer() - mTmT0) + " "; if (System.getTimer() - mTmT0 > 1000) { WatchUi.requestUpdate(); } }
    function tmA() as Void { tmHit("a"); }
    function tmB() as Void { tmHit("b"); }
    function tmC() as Void { tmHit("c"); }`,
    poll: `if (mTmT0 == 0) {
            mTmLog = ""; mTmErr = "";
            mTmT0 = System.getTimer();
            var ms = [method(:tmA), method(:tmB), method(:tmC)];
            for (var i = 0; i < mTmN; i++) {
                try { mTmTs[i] = new Timer.Timer(); mTmTs[i].start(ms[i], 50, true); } catch (ex) { mTmErr += " timer" + (i + 1) + "=" + ex.getErrorMessage(); }
            }
            return false;
        }
        if (System.getTimer() - mTmT0 < 1000) { return false; }
        for (var i = 0; i < 3; i++) { if (mTmTs[i] != null) { mTmTs[i].stop(); mTmTs[i] = null; } }
        System.println("#A timersMany n" + mTmN + mTmErr + " hits=" + mTmLog);
        mTmN++; mTmT0 = 0;
        if (mTmN <= 3) { WatchUi.requestUpdate(); return false; }
        mBare = false; resumeTick();
        return true;`,
  },
  {
    name: "oneShotAfterFrame",
    timeoutMs: 10000,
    fields: "var mOaS = [];\n    var mOaE = [];\n    var mOaCb = [];\n    var mOaTm = null;",
    start: "mOaS = []; mOaE = []; mOaCb = []; mBare = true; mWantFrames = true; mOaTm = new Timer.Timer();",
    methods: "function oaTick() as Void { mOaCb.add(System.getTimer()); }",
    poll: `mOaS.add(System.getTimer());
        busyMs(5);
        if (mOaS.size() < 21) {
            mOaE.add(System.getTimer());
            if (mOaS.size() % 4 == 1) { mOaTm.stop(); mOaTm.start(method(:oaTick), 50, false); }
            return false;
        }
        mOaTm.stop();
        var d = "";
        for (var i = 0; i < mOaCb.size(); i++) { d += (i > 0 ? "," : "") + (mOaCb[i] - mOaS[0]); }
        var e = "";
        for (var i = 0; i < mOaE.size(); i++) { e += (i > 0 ? "," : "") + (mOaS[i] - mOaS[0]) + "-" + (mOaE[i] - mOaS[0]); }
        System.println("#A oneShotAfterFrame callbacks=" + d + " frames=" + e);
        mBare = false; mWantFrames = false;
        return true;`,
  },
  {
    name: "chainedFramesBusy10",
    timeoutMs: 6000,
    fields: "var mChB = [];",
    start: "mChB = []; mWantFrames = true;",
    poll: `mChB.add(System.getTimer());
        burnOps(1500);
        if (mChB.size() < 21) { return false; }
        mWantFrames = false;
        System.println("#A chainedFramesBusy10 " + intervals(mChB));
        return true;`,
  },
  {
    name: "chainedFramesBusy30",
    timeoutMs: 8000,
    fields: "var mChB3 = [];",
    start: "mChB3 = []; mWantFrames = true;",
    poll: `mChB3.add(System.getTimer());
        burnOps(4500);
        if (mChB3.size() < 21) { return false; }
        mWantFrames = false;
        System.println("#A chainedFramesBusy30 " + intervals(mChB3));
        return true;`,
  },
  {
    name: "chainedFramesDrawing80",
    timeoutMs: 10000,
    fields: "var mChD8 = [];",
    start: "mChD8 = []; mWantFrames = true;",
    poll: `mChD8.add(System.getTimer());
        for (var i = 0; i < 80; i++) { dc.fillPolygon([[${sc(100)} + (i % 20) * ${sc(10)}, ${sc(260)} + (i / 20) * ${sc(30)}], [${sc(140)} + (i % 20) * ${sc(10)}, ${sc(270)} + (i / 20) * ${sc(30)}], [${sc(130)} + (i % 20) * ${sc(10)}, ${sc(290)} + (i / 20) * ${sc(30)}], [${sc(102)} + (i % 20) * ${sc(10)}, ${sc(285)} + (i / 20) * ${sc(30)}]]); }
        if (mChD8.size() < 16) { return false; }
        mWantFrames = false;
        System.println("#A chainedFramesDrawing80 poly80 " + intervals(mChD8));
        return true;`,
  },
  {
    // Does the screen push overlap bitmap drawing? 20 drawBitmap2 per frame.
    name: "chainedFramesBitmaps20",
    timeoutMs: 6000,
    fields: "var mChBm = [];",
    start: "mChBm = []; mWantFrames = true;",
    poll: `mChBm.add(System.getTimer());
        for (var i = 0; i < 20; i++) { dc.drawBitmap2(${sc(40)} + (i % 10) * ${sc(36)}, ${sc(120)} + (i / 10) * ${sc(140)}, mBuf, null); }
        if (mChBm.size() < 21) { return false; }
        mWantFrames = false;
        System.println("#A chainedFramesBitmaps20 " + intervals(mChBm));
        return true;`,
  },
  {
    name: "chainedFramesDrawing",
    timeoutMs: 6000,
    fields: "var mChD = [];",
    start: "mChD = []; mWantFrames = true;",
    poll: `mChD.add(System.getTimer());
        for (var i = 0; i < 20; i++) { dc.fillPolygon([[${sc(100)} + i * ${sc(10)}, ${sc(300)}], [${sc(140)} + i * ${sc(10)}, ${sc(310)}], [${sc(130)} + i * ${sc(10)}, ${sc(340)}], [${sc(102)} + i * ${sc(10)}, ${sc(335)}]]); }
        if (mChD.size() < 21) { return false; }
        mWantFrames = false;
        System.println("#A chainedFramesDrawing poly20 " + intervals(mChD));
        return true;`,
  },
  {
    name: "sensorListener",
    timeoutMs: 6000,
    fields: "var mSb = [];\n    var mSn = [];\n    var mSt0 = 0;",
    start: `mSb = []; mSn = []; mSt0 = System.getTimer();
        Sensor.registerSensorDataListener(method(:onSens), { :period => 1, :accelerometer => { :enabled => true, :sampleRate => 25 } });`,
    poll: `if (System.getTimer() - mSt0 < 4300) { return false; }
        Sensor.unregisterSensorDataListener();
        System.println("#A sensorListener period=1 rate=25 batches=" + mSb.size() + " at=" + join(mSb) + " samples=" + join(mSn));
        return true;`,
    methods: `function onSens(data) as Void {
        mSb.add(System.getTimer() - mSt0);
        var acc = data.accelerometerData;
        mSn.add(acc != null && acc.x != null ? acc.x.size() : -1);
    }`,
  },
  {
    name: "sensorListenerFast",
    timeoutMs: 4000,
    fields: "var mSf = 0;\n    var mSft0 = 0;\n    var mSfErr = \"\";",
    start: `mSf = 0; mSft0 = System.getTimer(); mSfErr = "accepted";
        try {
            Sensor.registerSensorDataListener(method(:onSensFast), { :period => 0, :accelerometer => { :enabled => true, :sampleRate => 25 } });
        } catch (e) { mSfErr = "refused " + e.getErrorMessage(); }`,
    poll: `if (System.getTimer() - mSft0 < 2500) { return false; }
        try { Sensor.unregisterSensorDataListener(); } catch (e) {}
        System.println("#A sensorListenerFast period=0 " + mSfErr + " callbacks=" + mSf);
        return true;`,
    methods: "function onSensFast(data) as Void { mSf++; }",
  },
  {
    name: "sensorListenerTwice",
    timeoutMs: 2000,
    fields: "var mS2 = \"\";",
    start: `mS2 = "";
        try {
            Sensor.registerSensorDataListener(method(:onSensFast), { :period => 1, :accelerometer => { :enabled => true, :sampleRate => 25 } });
            mS2 += "first ok; ";
            Sensor.registerSensorDataListener(method(:onSensFast), { :period => 1, :accelerometer => { :enabled => true, :sampleRate => 25 } });
            mS2 += "second ok";
        } catch (e) { mS2 += "second refused " + e.getErrorMessage(); }
        try { Sensor.unregisterSensorDataListener(); } catch (e) {}`,
    poll: `System.println("#A sensorListenerTwice " + mS2);
        return true;`,
  },
  ...(hasAudio ? [
  {
    name: "audioEffect",
    timeoutMs: 5000,
    fields: "var mAud = [];\n    var mAuT0 = 0;\n    var mSfx = null;",
    start: `mAud = [];
        if (!(Toybox has :Audio) || !(Audio has :Output)) { System.println("#A audioEffect noAudio"); mAuT0 = -1; return; }
        var t0 = System.getTimer();
        mSfx = Application.loadResource(Rez.Audios.Sfx);
        var t1 = System.getTimer();
        Audio.Output.registerStateChangeHandler(method(:onAud));
        mAuT0 = System.getTimer();
        Audio.Output.play(mSfx, 0);
        var t2 = System.getTimer();
        System.println("#A audioEffect load=" + (t1 - t0) + " play=" + (t2 - mAuT0) + " state=" + Audio.Output.getState());`,
    poll: `if (mAuT0 < 0) { return true; }
        if (System.getTimer() - mAuT0 < 2000) { return false; }
        System.println("#A audioEffect states=" + join(mAud) + " pos=" + Audio.Output.getPosition());
        return true;`,
    methods: "function onAud(state) as Void { mAud.add((System.getTimer() - mAuT0) + \":\" + state); }",
  },
  {
    name: "audioMusic",
    timeoutMs: 12000,
    fields: "var mMus = null;\n    var mMuT0 = 0;\n    var mMuStep = 0;\n    var mMuRes = \"\";",
    start: `mMuStep = 0; mMuRes = "";
        if (!(Toybox has :Audio) || !(Audio has :Output)) { mMuT0 = -1; return; }
        mMus = Application.loadResource(Rez.Audios.Music);
        var silent = benchLoop();
        mMuRes += "silent=" + silent;
        mMuT0 = System.getTimer();
        Audio.Output.play(mMus, 0);
        mMuRes += " play=" + (System.getTimer() - mMuT0);`,
    poll: `if (mMuT0 < 0) { System.println("#A audioMusic noAudio"); return true; }
        var t = System.getTimer() - mMuT0;
        if (mMuStep == 0 && t > 1000) { mMuRes += " playing=" + benchLoop(); mMuStep = 1; }
        if (mMuStep == 1 && t > 2000) { var a = System.getTimer(); Audio.Output.play(mMus, 3000); mMuRes += " resume3000=" + (System.getTimer() - a); mMuStep = 2; }
        if (mMuStep == 2 && t > 3500) { mMuRes += " playing2=" + benchLoop(); mMuStep = 3; }
        if (mMuStep == 3 && t > 4000) { var a = System.getTimer(); Audio.Output.play(mSfx != null ? mSfx : mMus, 0); mMuRes += " cutIn=" + (System.getTimer() - a); mMuStep = 4; }
        if (mMuStep == 4 && t > 4800) { var a = System.getTimer(); Audio.Output.stop(); mMuRes += " stop=" + (System.getTimer() - a); mMuStep = 5; }
        if (mMuStep == 5 && t > 5500) {
            mMuRes += " after=" + benchLoop();
            Audio.Output.stop();
            Audio.Output.play(mMus, 3000);
            mMuT0 = System.getTimer();
            mMuStep = 6;
            return false;
        }
        if (mMuStep == 6 && t > 1000) {
            mMuRes += " pos3000=" + Audio.Output.getPosition() + " posElapsed=" + t + " posState=" + Audio.Output.getState();
            Audio.Output.stop();
            System.println("#A audioMusic " + mMuRes);
            return true;
        }
        return false;`,
  },
  {
    // Does any playing clip slow the app, draws as well as bytecode?
    // audioMusic's benchLoop reads whole µs per op, too coarse for the factor.
    // Each phase sums three runs of a bytecode loop and of an anti-aliased
    // quad: silent, under a silent WAV (Hush, a keep-awake clip), silent
    // again, and under Music.
    name: "playSlowdown",
    timeoutMs: 20000,
    fields: "var mPsStep = 0;\n    var mPsT0 = 0;\n    var mPsHush = null;\n    var mPsMus = null;\n    var mPsOps = new [8];\n    var mPsMs = new [8];\n    var mPsPts = [[200, 200], [240, 205], [236, 240], [204, 236]];",
    start: `mPsStep = 0;
        for (var i = 0; i < 8; i++) { mPsOps[i] = 0; mPsMs[i] = 0; }
        if (!(Toybox has :Audio) || !(Audio has :Output)) { mPsStep = -1; return; }
        mPsHush = Application.loadResource(Rez.Audios.Hush);
        mPsMus = Application.loadResource(Rez.Audios.Music);`,
    poll: `if (mPsStep < 0) { System.println("#A playSlowdown noAudio"); return true; }
        var st = mPsStep;
        var since = System.getTimer() - mPsT0;
        if (st == 6 || st == 21) { Audio.Output.play(st == 6 ? mPsHush : mPsMus, 0); mPsT0 = System.getTimer(); mPsStep++; return false; }
        if ((st == 7 || st == 22) && since < 300) { return false; }
        if (st == 7 || st == 22) { mPsStep++; return false; }
        if (st == 14) { if (since > 3400) { mPsStep++; } return false; }
        if (st == 29) {
            Audio.Output.stop();
            var bc = "", dr = "";
            for (var k = 0; k < 4; k++) {
                bc += (k > 0 ? "," : "") + (mPsMs[k] * 1000.0 / mPsOps[k]).format("%.3f");
                dr += (k > 0 ? "," : "") + (mPsMs[4 + k] * 1000.0 / mPsOps[4 + k]).format("%.3f");
            }
            System.println("#A playSlowdown phases=silent,hush,after,music bcUsPerAdd=" + bc + " aaQuadUs=" + dr);
            return true;
        }
        // steps 0-5 silent, 8-13 hush, 15-20 after, 23-28 music: three bytecode runs, then three quad runs
        var phase = st < 6 ? 0 : st < 14 ? 1 : st < 21 ? 2 : 3;
        var j = st - [0, 8, 15, 23][phase];
        var slot = (j < 3 ? 0 : 4) + phase;
        var t0 = System.getTimer();
        var t1 = t0;
        var n = 0;
        if (j < 3) {
            var a = 0;
            while (t1 - t0 < 60) { a = a + 1; a = a + 1; a = a + 1; a = a + 1; a = a + 1; a = a + 1; a = a + 1; a = a + 1; n += 8; t1 = System.getTimer(); }
        } else {
            dc.setAntiAlias(true);
            dc.setColor(0x4080c0, -1);
            while (t1 - t0 < 60 && n < 600) { dc.fillPolygon(mPsPts); dc.fillPolygon(mPsPts); n += 2; t1 = System.getTimer(); }
            dc.setAntiAlias(false);
        }
        mPsOps[slot] += n;
        mPsMs[slot] += t1 - t0;
        mPsStep++;
        return false;`,
  },
  ] : []),
  {
    // WristQuake's watch log has each sprite it loads and first draws cost
    // more than mj's loadResource plus Resource.decode, which this probe's
    // first draws of small resources don't show. One
    // sprite per tick, timing the load, the first drawBitmap2 (scaled and
    // tinted, as WristQuake draws) and the next 11: WristQuake-sized 48x56
    // 16-bit sprites with alpha and opaque, 16x16 and 128x128 ones; the alpha
    // ones again after dropping them (reload); then fresh and reloaded ones
    // with 16 233x233 buffers held (a busy graphics pool).
    name: "spriteLoad",
    timeoutMs: 30000,
    fields: `var mSlStep = 0;\n    var mSlKeep = [];\n    var mSlPool = [];\n    var mSlXf = null;\n    var mSlLoad = [];\n    var mSlFirst = [];\n    var mSlNext = [];\n    var mSlIds = [${SPRITE_LOAD_GROUPS.map((g) => `[${range(g.n).map((i) => `Rez.Drawables.${g.id}${i}`).join(", ")}]`).join(", ")}];`,
    start: `mSlStep = 0; mSlKeep = []; mSlPool = [];
        mSlXf = new Graphics.AffineTransform();
        mSlXf.scale(1.5, 1.5);`,
    poll: `// groups: ${SPRITE_LOAD_GROUPS.map((g) => g.id).join(" ")}, then RA (SlA again), then the pool, P (SlP) and RP (SlA again)
        var plan = [${SPRITE_LOAD_PLAN.map(([g]) => g).join(", ")}];
        var names = [${SPRITE_LOAD_PLAN.map(([, name]) => `"${name}"`).join(", ")}];
        var at = mSlStep;
        var gi = 0;
        while (gi < plan.size() && at >= mSlIds[plan[gi]].size()) { at -= mSlIds[plan[gi]].size(); gi++; }
        if (gi >= plan.size()) { mSlKeep = []; mSlPool = []; return true; }
        if (at == 0 && names[gi].equals("RA")) { mSlKeep = []; }
        if (at == 0 && names[gi].equals("P")) {
            mSlKeep = [];
            try { for (var b = 0; b < 16; b++) { var bb = Graphics.createBufferedBitmap({ :width => 233, :height => 233 }).get(); bb.getDc().clear(); mSlPool.add(bb); } } catch (e) {}
        }
        if (at == 0 && names[gi].equals("RP")) { mSlKeep = []; }
        var t0 = System.getTimer();
        var r = WatchUi.loadResource(mSlIds[plan[gi]][at]);
        var t1 = System.getTimer();
        var o = { :transform => mSlXf, :tintColor => 0xc0c0c0 };
        dc.drawBitmap2(${sc(100)} + at * ${sc(30)}, ${sc(150)}, r, o);
        var t2 = System.getTimer();
        for (var k = 0; k < 11; k++) { dc.drawBitmap2(${sc(100)} + at * ${sc(30)}, ${sc(250)}, r, o); }
        var t3 = System.getTimer();
        mSlKeep.add(r);
        mSlLoad.add(t1 - t0); mSlFirst.add(t2 - t1); mSlNext.add(t3 - t2);
        mSlStep++;
        if (at == mSlIds[plan[gi]].size() - 1) {
            System.println("#A spriteLoad g=" + names[gi] + " pool=" + mSlPool.size() + " load=" + join(mSlLoad) + " first=" + join(mSlFirst) + " next11=" + join(mSlNext));
            mSlLoad = []; mSlFirst = []; mSlNext = [];
        }
        return false;`,
  },
  frameTest(W, H, hasAudio),
  {
    name: "surfaceGrid",
    timeoutMs: surfaceGridSteps * 1000 + 300000,
    fields: "var mSgStep = 0;",
    start: 'mSgStep = gridStart("surfaceGrid");',
    poll: `if (mSgStep >= ${surfaceGridSteps}) { gridFlush(); logMemory("afterSurfaceGrid"); return true; }
        var perKind = ${crossPerKind + SURFACE_EXTRAS.length};
        var kind = mSgStep / perKind;
        var j = mSgStep % perKind;
        var r = null;
        if (gridSkipped("surfaceGrid", mSgStep)) {
            gridPut("surfaceGrid", mSgStep, "X");
            mSgStep++;
            return false;
        }
        gridGuard("surfaceGrid", mSgStep);
        if (j < ${crossPerKind}) {
            var noBlend = j >= ${2 * GRID_OPS.length};
            var bg = (j / ${GRID_OPS.length}) % 2;
            var opIndex = ${`[${GRID_OPS.map((o) => SURFACE_ALL_OPS.indexOf(o)).join(", ")}]`}[j % ${GRID_OPS.length}];
            r = surfaceLoop(dc, kind, 233, bg, noBlend, opIndex, 1200);
        } else {
            var e = j - ${crossPerKind};
            r = surfaceLoop(dc, kind, ${`[${SURFACE_EXTRAS.map(([, side]) => side).join(", ")}]`}[e], ${`[${SURFACE_EXTRAS.map(([, , bg]) => bg).join(", ")}]`}[e], false, ${`[${SURFACE_EXTRAS.map(([, , , , op]) => SURFACE_ALL_OPS.indexOf(op)).join(", ")}]`}[e], 1200);
        }
        gridUnguard();
        gridResult("surfaceGrid", mSgStep, r);
        mSgStep++;
        return false;`,
  },
  {
    name: "stripGrid",
    timeoutMs: (STRIP_TALL_CASES + STRIP_WIDE_CASES) * 1000 + 300000,
    fields: "var mSgStripStep = 0;\n    var mStripTex = null;\n    var mStripXf = null;",
    start: `mSgStripStep = gridStart("stripGrid");
        mStripXf = new Graphics.AffineTransform();
        mStripTex = [];
        var mips = ${`[${STRIP_MIPS.map(([w, h]) => `[${w}, ${h}]`).join(", ")}]`};
        for (var m = 0; m < mips.size(); m++) {
            var b = Graphics.createBufferedBitmap({ :width => mips[m][0], :height => mips[m][1] }).get();
            var bdc = b.getDc();
            bdc.setColor(0x604020, 0x604020);
            bdc.clear();
            for (var r = 0; r < mips[m][1]; r += 8) { bdc.setColor(0x806040 + r * 0x010101, -1); bdc.fillRectangle(0, r, mips[m][0], 4); }
            mStripTex.add(b);
        }`,
    poll: `if (mSgStripStep >= ${STRIP_TALL_CASES + STRIP_WIDE_CASES}) { gridFlush(); mStripTex = null; mStripXf = null; logMemory("afterStripGrid"); return true; }
        var i = mSgStripStep < ${STRIP_TALL_CASES} ? mSgStripStep : mSgStripStep - ${STRIP_TALL_CASES};
        var aa = i % 2 == 1; i /= 2;
        var mip = i % 3; i /= 3;
        var clip = i % 2 == 1; i /= 2;
        var tint = i % 2 == 1; i /= 2;
        var tex = mStripTex[mip];
        var mw = tex.getWidth(), mh = tex.getHeight();
        var x = 0, y = 0, w = 0, h = 0;
        var opts = null;
        if (mSgStripStep < ${STRIP_TALL_CASES}) {
            var whole = i % 2 == 1; i /= 2;
            var slope = ${numList(STRIP_SLOPES)}[i % ${STRIP_SLOPES.length}]; i /= ${STRIP_SLOPES.length};
            w = ${numList(STRIP_TALL.map(([a]) => a))}[i]; h = ${numList(STRIP_TALL.map(([, b]) => b))}[i];
            var sw = whole ? mw : mw / 8;
            var a = w.toFloat() / sw;
            mStripXf.setMatrix([a, 0.0, 0.0, slope * a, h.toFloat() / mh, 0.0]);
            opts = { :bitmapX => whole ? 0 : sw, :bitmapY => 0, :bitmapWidth => sw, :bitmapHeight => mh, :transform => mStripXf };
            x = ${sc(200)}; y = slope > 0 ? 0 : (${H} - h) / 2;
        } else {
            var rotated = i % 2 == 1; i /= 2;
            w = ${numList(STRIP_WIDE.map(([a]) => a))}[i]; h = ${numList(STRIP_WIDE.map(([, b]) => b))}[i];
            if (rotated) {
                var sw2 = mw / 8;
                mStripXf.setMatrix([0.0, w.toFloat() / mh, 0.0, -h.toFloat() / sw2, 0.0, h.toFloat()]);
                opts = { :bitmapX => sw2, :bitmapY => 0, :bitmapWidth => sw2, :bitmapHeight => mh, :transform => mStripXf };
            } else {
                var rows = mh / 16;
                mStripXf.setMatrix([w.toFloat() / mw, 0.0, 0.0, 0.0, h.toFloat() / rows, 0.0]);
                opts = { :bitmapX => 0, :bitmapY => rows, :bitmapWidth => mw, :bitmapHeight => rows, :transform => mStripXf };
            }
            x = (${W} - w) / 2; y = ${sc(200)};
        }
        if (tint) { opts[:tintColor] = 0x808080; }
        if (gridSkipped("stripGrid", mSgStripStep)) {
            gridPut("stripGrid", mSgStripStep, "X");
            mSgStripStep++;
            return false;
        }
        gridGuard("stripGrid", mSgStripStep);
        if (clip) { dc.setClip(x, y, w, h); }
        dc.setAntiAlias(aa);
        var r = [0, 0];
        try {
            var t0 = System.getTimer(); var t1 = t0; var n = 0; var k = 0;
            while (t1 - t0 < DUR && k < 1200) { k++; dc.drawBitmap2(x, y, tex, opts); dc.drawBitmap2(x, y, tex, opts); n += 2; t1 = System.getTimer(); }
            r = [n, t1 - t0];
        } catch (ex) {
            r = [-1, ex.getErrorMessage()];
        }
        gridUnguard();
        dc.clearClip();
        dc.setAntiAlias(false);
        gridResult("stripGrid", mSgStripStep, r);
        mSgStripStep++;
        return false;`,
  },
  {
    name: "followGrid",
    timeoutMs: FOLLOW_CASES.length * 1000 + 300000,
    fields: "var mFgStep = 0;\n    var mFgXf = null;",
    start: 'mFgStep = gridStart("followGrid"); mFgXf = new Graphics.AffineTransform();',
    poll: `if (mFgStep >= ${FOLLOW_CASES.length}) { gridFlush(); mFgXf = null; logMemory("afterFollowGrid"); return true; }
        var c = ${numList(FOLLOW_CASES.flatMap(([t, a, b, c]) => [t, a, b, c]))};
        var t = c[mFgStep * 4], a = c[mFgStep * 4 + 1], b = c[mFgStep * 4 + 2], o = c[mFgStep * 4 + 3];
        c = null;
        if (gridSkipped("followGrid", mFgStep)) {
            gridPut("followGrid", mFgStep, "X");
            mFgStep++;
            return false;
        }
        gridGuard("followGrid", mFgStep);
        var r = [0, 0];
        if (t == ${FOLLOW_TYPE.buffer}) {
            r = surfaceLoop(dc, a, b, 0, false, o, 1200);
        } else {
            try {
                var sb = null, pp = null;
                if (t == ${FOLLOW_TYPE.source}) {
                    sb = (a == 0 ? Graphics.createBufferedBitmap({ :width => b, :height => 2 * b }) : Graphics.createBufferedBitmap({ :width => b, :height => 2 * b, :colorDepth => 4 })).get();
                    var bd = sb.getDc();
                    for (var y = 0; y < 2 * b; y += 4) { bd.setColor(y % 8 == 0 ? 0xFF8800 : 0x0055AA, -1); bd.fillRectangle(0, y, b, 2); }
                    mFgXf.setMatrix([4.0 / b, 0.0, 0.0, 0.0, ${H}.0 / (2 * b), 0.0]);
                } else {
                    pp = [];
                    for (var i = 0; i < b; i++) { var ang = 2 * Math.PI * i / b; pp.add([${CX} + (a * Math.cos(ang)).toNumber(), ${CY} + (a * Math.sin(ang)).toNumber()]); }
                    dc.setAntiAlias(o == 1);
                }
                var opts = { :transform => mFgXf };
                var t0 = System.getTimer(); var t1 = t0; var n = 0; var k = 0;
                while (t1 - t0 < DUR && k < 1200) {
                    k++;
                    if (t == ${FOLLOW_TYPE.aaPoly}) { dc.fillPolygon(pp); dc.fillPolygon(pp); }
                    else if (o == 0) { dc.drawBitmap2(${sc(200)}, 0, sb, opts); dc.drawBitmap2(${sc(200)}, 0, sb, opts); }
                    else { dc.drawBitmap(${sc(100)}, ${sc(100)}, sb); dc.drawBitmap(${sc(100)}, ${sc(100)}, sb); }
                    n += 2; t1 = System.getTimer();
                }
                r = [n, t1 - t0];
            } catch (ex) {
                r = [-1, ex.getErrorMessage()];
            }
            dc.setAntiAlias(false);
        }
        gridUnguard();
        gridResult("followGrid", mFgStep, r);
        mFgStep++;
        return false;`,
  },
  {
    name: "formatGrid",
    timeoutMs: formatCaseNames.length * 1000 + 300000,
    fields: `var mFmStep = 0;
    var mFmXf = null;
    var mFmRes = null;
    var mFmSrc = null;
    var mFmSrcKey = -1;
    var mFmtPal = ${numList(DOOMLIKE_PALETTE)};
    ${formatOptions}`,
    start: `mFmStep = gridStart("formatGrid");
        mFmXf = new Graphics.AffineTransform();
        mFmRes = [${WALL_SIZES.map((s) => `WatchUi.loadResource(Rez.Drawables.${wallDrawableId(s)})`).join(", ")}];`,
    poll: `if (mFmStep >= ${formatCaseNames.length}) {
            gridFlush();
            var mem = "";
            for (var f = 0; f < ${FORMAT_RESOURCE}; f++) {
                var keep = [];
                var u0 = System.getSystemStats().usedMemory;
                try { for (var i = 0; i < 8; i++) { var b = Graphics.createBufferedBitmap(formatOptions(f, 64, 64)).get(); b.getDc().drawBitmap(0, 0, mFmRes[0]); keep.add(b); } } catch (ex) {}
                mem += " " + ${JSON.stringify(FORMAT_NAMES)}[f] + "=" + keep.size() + "x" + (System.getSystemStats().usedMemory - u0);
                keep = null;
            }
            System.println("#Q formatMemory64x64 heapBytesFor8" + mem);
            mFmXf = null; mFmRes = null; mFmSrc = null; mFmSrcKey = -1;
            logMemory("afterFormatGrid");
            return true;
        }
        if (gridSkipped("formatGrid", mFmStep)) {
            gridPut("formatGrid", mFmStep, "X");
            mFmStep++;
            return false;
        }
        gridGuard("formatGrid", mFmStep);
        var r = [0, 0];
        try {
            if (mFmStep < ${FORMAT_DRAW_CASES}) {
                var i = mFmStep;
                var xf = i % 3; i /= 3;
                var tint = i % 2 == 1; i /= 2;
                var f = i % ${FORMAT_NAMES.length}; i /= ${FORMAT_NAMES.length};
                var sz = ${`[${WALL_SIZES.map(([w, h]) => `[${w}, ${h}]`).join(", ")}]`}[i];
                var w = sz[0], h = sz[1];
                if (mFmSrcKey != i * 8 + f) {
                    mFmSrc = null;
                    mFmSrcKey = i * 8 + f;
                    if (f == ${FORMAT_RESOURCE}) { mFmSrc = mFmRes[i]; }
                    else { mFmSrc = Graphics.createBufferedBitmap(formatOptions(f, w, h)).get(); mFmSrc.getDc().drawBitmap(0, 0, mFmRes[i]); }
                }
                var opts = { :bitmapX => 8, :bitmapY => 0, :bitmapWidth => 8, :bitmapHeight => h };
                if (xf > 0) { mFmXf.setMatrix([1.0, 0.0, 0.0, xf == 2 ? 0.5 : 0.0, ${stripH}.0 / h, 0.0]); opts[:transform] = mFmXf; }
                if (tint) { opts[:tintColor] = 0x808080; }
                var src = mFmSrc;
                var t0 = System.getTimer(); var t1 = t0; var n = 0; var k = 0;
                while (t1 - t0 < DUR && k < 1200) { k++; dc.drawBitmap2(${stripX}, ${stripY}, src, opts); dc.drawBitmap2(${stripX}, ${stripY}, src, opts); n += 2; t1 = System.getTimer(); }
                r = [n, t1 - t0];
            } else {
                var li = mFmStep - ${FORMAT_DRAW_CASES};
                var lf = li % ${FORMAT_NAMES.length}; li /= ${FORMAT_NAMES.length};
                var lsz = ${`[${WALL_SIZES.map(([w, h]) => `[${w}, ${h}]`).join(", ")}]`}[li];
                var res = mFmRes[li];
                var ids = [${WALL_SIZES.map((s) => `Rez.Drawables.${wallDrawableId(s)}`).join(", ")}];
                var l0 = System.getTimer(); var l1 = l0; var ln = 0;
                while (l1 - l0 < DUR && ln < 40) {
                    if (lf == ${FORMAT_RESOURCE}) { var lr = WatchUi.loadResource(ids[li]); lr = null; }
                    else { var lb = Graphics.createBufferedBitmap(formatOptions(lf, lsz[0], lsz[1])).get(); lb.getDc().drawBitmap(0, 0, res); lb = null; }
                    ln++; l1 = System.getTimer();
                }
                r = [ln, l1 - l0];
            }
        } catch (ex) {
            r = [-1, ex.getErrorMessage()];${prof.bpp < 16 ? " mFmSrcKey = -1;" : ""}
        }
        gridUnguard();
        gridResult("formatGrid", mFmStep, r);
        mFmStep++;
        return false;`,
  },
  {
    name: "xformGrid",
    timeoutMs: xformCaseNames.length * 1000 + 60000,
    fields: `var mXfStep = 0;
    var mXfIn = null;
    var mXfOx = null;
    var mXfOz = null;
    var mXfCos = [1.0, 0.92388, 0.70711, 0.38268, 0.0, -0.38268, -0.70711, -0.92388];
    var mXfSin = [0.0, 0.38268, 0.70711, 0.92388, 1.0, 0.92388, 0.70711, 0.38268];`,
    start: `mXfStep = gridStart("xformGrid");
        mXfIn = [];
        var ns = ${numList(XFORM_NS)};
        for (var j = 0; j < ns.size(); j++) {
            var d = new [2 + 3 * ns[j]];
            d[0] = 0.0; d[1] = 0.0;
            for (var i = 0; i < ns[j]; i++) { d[2 + 3 * i] = ((i * 37) % 200 - 100).toFloat(); d[3 + 3 * i] = ((i * 53) % 300 + 20).toFloat(); d[4 + 3 * i] = 1.0; }
            mXfIn.add(d);
        }
        mXfOx = new [${Math.max(...XFORM_NS)}];
        mXfOz = new [${Math.max(...XFORM_NS)}];`,
    poll: `if (mXfStep >= ${xformCaseNames.length}) { gridFlush(); return true; }
        if (gridSkipped("xformGrid", mXfStep)) { gridPut("xformGrid", mXfStep, "X"); mXfStep++; return false; }
        gridGuard("xformGrid", mXfStep);
        var r = null;
        try { r = xformLoop(mXfStep / 2, mXfStep % 2 == 0); } catch (ex) { r = [-1, ex.getErrorMessage()]; }
        gridUnguard();
        gridResult("xformGrid", mXfStep, r);
        mXfStep++;
        return false;`,
    methods: `function xformLoop(ni, useFilter) {
        var n = ${numList(XFORM_NS)}[ni];
        var d = mXfIn[ni]; var ox = mXfOx; var oz = mXfOz;
        var cap = 1024 / n;
        var t0 = System.getTimer(); var t1 = t0; var k = 0;
        while (t1 - t0 < DUR && k < cap) {
            var c = mXfCos[k % 8]; var s = mXfSin[k % 8]; var tx = 3.5 + k; var tz = -2.0 + k;
            if (useFilter) {
                var a = new Math.FirFilter({ :coefficients => [tx, -s, c], :gain => 1.0 }).apply(d);
                var b = new Math.FirFilter({ :coefficients => [tz, c, s], :gain => 1.0 }).apply(d);
                for (var i = 0; i < n; i++) { ox[i] = a[3 * i + 4]; oz[i] = b[3 * i + 4]; }
            } else {
                for (var i = 0; i < n; i++) { var x = d[3 * i + 2]; var y = d[3 * i + 3]; ox[i] = c * x - s * y + tx; oz[i] = s * x + c * y + tz; }
            }
            k++; t1 = System.getTimer();
        }
        return [k * n, t1 - t0];
    }`,
  },
  {
    name: "sortGrid",
    timeoutMs: sortCases.length * 1000 + 60000,
    fields: `var mSoStep = 0;
    var mSoZ = null;
    var mSoE = null;
    var mSoM = null;
    var mSoWz = null;
    var mSoWe = null;
    var mSoWm = null;
    var mSoKeys = null;
    var mSoCmp = null;`,
    start: `mSoStep = gridStart("sortGrid");
        mSoCmp = new ProbeKeyOrder();
        mSoZ = []; mSoE = []; mSoM = [];
        var ns = ${numList([...new Set(sortCases.map((c) => c.n))])};
        for (var j = 0; j < ns.size(); j++) {
            var n = ns[j];
            for (var o = 0; o < 2; o++) {
                var z = new [n]; var e = new [n]; var m = new [n];
                var seed = 12345 + n;
                for (var i = 0; i < n; i++) {
                    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
                    z[i] = o == 0 ? 4.0 + (seed % 8460) / 10.0 : 850.0 - i * (840.0 / n);
                    e[i] = i; m[i] = -i;
                }
                if (o == 1) { for (var i = 0; i + 1 < n; i += 8) { var t = z[i]; z[i] = z[i + 1]; z[i + 1] = t; } }
                mSoZ.add(z); mSoE.add(e); mSoM.add(m);
            }
        }
        var big = ${Math.max(...sortCases.map((c) => c.n))};
        mSoWz = new [big]; mSoWe = new [big]; mSoWm = new [big];`,
    poll: `if (mSoStep >= ${sortCases.length}) { gridFlush(); return true; }
        if (gridSkipped("sortGrid", mSoStep)) { gridPut("sortGrid", mSoStep, "X"); mSoStep++; return false; }
        gridGuard("sortGrid", mSoStep);
        var r = null;
        try { r = sortLoop(${numList(sortCases.map((c) => c.n))}[mSoStep], ${numList(sortCases.map((c) => c.order))}[mSoStep], ${numList(sortCases.map((c) => c.kind))}[mSoStep], ${numList(sortCases.map((c) => Math.max(1, Math.floor(60000 / sortBytecodes(c)))))}[mSoStep]); } catch (ex) { r = [-1, ex.getErrorMessage()]; }
        gridUnguard();
        gridResult("sortGrid", mSoStep, r);
        mSoStep++;
        return false;`,
    methods: `function sortLoop(n, order, kind, cap) {
        var src = ${numList([...new Set(sortCases.map((c) => c.n))])}.indexOf(n) * 2 + order;
        var sz = mSoZ[src]; var se = mSoE[src]; var sm = mSoM[src];
        var wz = mSoWz; var we = mSoWe; var wm = mSoWm;
        var keys = new [n];
        var acc = 0;
        var t0 = System.getTimer(); var t1 = t0; var k = 0;
        while (t1 - t0 < DUR && k < cap) {
            if (kind < 2) {
                for (var i = 0; i < n; i++) { wz[i] = sz[i]; we[i] = se[i]; wm[i] = sm[i]; }
                if (kind == 1) {
                    for (var i = 1; i < n; i++) {
                        var tz = wz[i]; var te = we[i]; var tm = wm[i];
                        var j = i - 1;
                        while (j >= 0 && wz[j] < tz) { wz[j + 1] = wz[j]; we[j + 1] = we[j]; wm[j + 1] = wm[j]; j--; }
                        wz[j + 1] = tz; we[j + 1] = te; wm[j + 1] = tm;
                    }
                }
                for (var i = 0; i < n; i++) { acc += we[i]; }
            } else {
                for (var i = 0; i < n; i++) { keys[i] = ((900.0 - sz[i]) * 16).toNumber() << 10 | i; }
                if (kind == 3) { keys.sort(null); } else if (kind == 4) { keys.sort(mSoCmp); }
                for (var i = 0; i < n; i++) { acc += se[keys[i] & 1023]; }
            }
            k++; t1 = System.getTimer();
        }
        return [k * n, t1 - t0];
    }`,
  },
];

  const CARDS: Card[] = [
    {
      name: "aa-vs-plain",
      body: `
        dc.setColor(0xFFFFFF, -1);
        dc.setAntiAlias(false);
        dc.fillPolygon([[${sc(60)}, ${sc(120)}], [${sc(220)}, ${sc(150)}], [${sc(120)}, ${sc(330)}]]);
        dc.setPenWidth(5);
        dc.drawArc(${sc(150)}, ${CY}, ${sc(90)}, Graphics.ARC_CLOCKWISE, 160, 20);
        dc.setAntiAlias(true);
        dc.fillPolygon([[${sc(250)}, ${sc(120)}], [${sc(410)}, ${sc(150)}], [${sc(310)}, ${sc(330)}]]);
        dc.drawArc(${sc(330)}, ${CY}, ${sc(90)}, Graphics.ARC_CLOCKWISE, 160, 20);
        dc.setAntiAlias(false);`,
    },
    {
      name: "alpha",
      body: `
        for (var i = 0; i < 8; i++) { dc.setColor([0xFF0000, 0x00FF00, 0x0000FF, 0xFFFF00, 0xFF00FF, 0x00FFFF, 0xFFFFFF, 0x808080][i], -1); dc.fillRectangle(${sc(40)} + i * ${sc(48)}, ${sc(90)}, ${sc(48)}, ${sc(290)}); }
        dc.setFill(Graphics.createColor(128, 0, 0, 0)); dc.fillRectangle(${sc(40)}, ${sc(120)}, ${sc(386)}, ${sc(60)});
        dc.setFill(Graphics.createColor(64, 255, 255, 255)); dc.fillRectangle(${sc(40)}, ${sc(200)}, ${sc(386)}, ${sc(60)});
        dc.setFill(Graphics.createColor(192, 255, 0, 0)); dc.fillCircle(${CX}, ${sc(320)}, ${sc(50)});`,
    },
    {
      name: "texture-anchor",
      body: `
        dc.setFill(mTex);
        dc.fillRectangle(${sc(40)}, ${sc(120)}, ${sc(128)}, ${sc(128)});
        dc.fillRectangle(${sc(190)}, ${sc(140)}, ${sc(128)}, ${sc(128)});
        dc.fillPolygon([[${sc(340)}, ${sc(120)}], [${sc(430)}, ${sc(180)}], [${sc(360)}, ${sc(300)}]]);
        dc.setFill(mTexOff);
        dc.fillRectangle(${sc(100)}, ${sc(290)}, ${sc(128)}, ${sc(100)});`,
    },
    {
      name: "bitmap2",
      body: `
        dc.drawBitmap2(${sc(60)}, ${sc(120)}, mBuf, null);
        dc.drawBitmap2(${sc(180)}, ${sc(150)}, mBuf, { :transform => mRot });
        dc.drawBitmap2(${sc(290)}, ${sc(120)}, mBuf, { :tintColor => 0x80FF80 });
        dc.drawBitmap2(${sc(60)}, ${sc(260)}, mBig, { :bitmapX => 40, :bitmapY => 40, :bitmapWidth => 60, :bitmapHeight => 60 });
        dc.drawBitmap2(${sc(250)}, ${sc(260)}, mBuf, { :transform => mScale2, :filterMode => Graphics.FILTER_MODE_BILINEAR });
        dc.drawBitmap(${sc(160)}, ${sc(330)}, mResA);`,
    },
    {
      name: "blend",
      body: `
        dc.setColor(0x4060A0, -1); dc.fillRectangle(${sc(40)}, ${sc(120)}, ${sc(386)}, ${sc(230)});
        dc.drawBitmap2(${sc(60)}, ${sc(150)}, mBuf, { :blendMode => Graphics.BLEND_MODE_ADDITIVE });
        dc.drawBitmap2(${sc(200)}, ${sc(150)}, mBuf, { :blendMode => Graphics.BLEND_MODE_MULTIPLY });
        dc.drawBitmap2(${sc(330)}, ${sc(150)}, mBuf, { :blendMode => Graphics.BLEND_MODE_NO_BLEND });
        dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE);
        dc.setFill(Graphics.createColor(255, 120, 0, 0)); dc.fillCircle(${CX}, ${sc(300)}, ${sc(50)});
        dc.setBlendMode(Graphics.BLEND_MODE_DEFAULT);`,
    },
    {
      name: "fonts",
      body: `
        var y = ${sc(70)};
        for (var f = 0; f <= 4; f++) {
            dc.setColor(0x404040, -1); dc.fillRectangle(${sc(80)}, y, dc.getTextWidthInPixels("Mgy 123", f), dc.getFontHeight(f));
            dc.setColor(0xFFFFFF, -1); dc.drawText(${sc(80)}, y, f, "Mgy 123", Graphics.TEXT_JUSTIFY_LEFT);
            y += dc.getFontHeight(f) + 4;
        }
        dc.setColor(0xFFCC00, -1); dc.drawText(${CX}, ${sc(400)}, Graphics.FONT_NUMBER_MILD, "4:56", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);`,
    },
    {
      name: "shapes",
      body: `
        dc.setColor(0xFFFFFF, -1);
        dc.setPenWidth(1); dc.drawRectangle(${sc(60)}, ${sc(100)}, ${sc(120)}, ${sc(80)}); dc.drawCircle(${sc(300)}, ${sc(140)}, ${sc(40)});
        dc.setPenWidth(6); dc.drawRoundedRectangle(${sc(60)}, ${sc(200)}, ${sc(120)}, ${sc(80)}, ${sc(16)}); dc.drawEllipse(${sc(300)}, ${sc(240)}, ${sc(60)}, ${sc(30)});
        dc.setColor(0x33AAFF, -1); dc.fillRoundedRectangle(${sc(60)}, ${sc(300)}, ${sc(120)}, ${sc(60)}, ${sc(20)}); dc.fillEllipse(${sc(300)}, ${sc(330)}, ${sc(60)}, ${sc(30)});
        dc.setColor(0xFFFFFF, -1); dc.setPenWidth(1);
        for (var i = 0; i < 10; i++) { dc.drawPoint(${sc(200)} + i * 3, ${sc(400)}); dc.drawLine(${sc(200)}, ${sc(410)} + i * 2, ${sc(260)} + i * 5, ${sc(410)} + i * 2); }`,
    },
    {
      name: "clip-and-justify",
      body: `
        dc.setColor(0xFFFFFF, -1);
        dc.setClip(${sc(100)}, ${sc(120)}, ${sc(266)}, ${sc(100)});
        dc.fillCircle(${CX}, ${sc(170)}, ${sc(90)});
        dc.clearClip();
        dc.setColor(0xFF4040, 0x202020);
        dc.drawText(${CX}, ${sc(250)}, Graphics.FONT_SMALL, "RIGHT|", Graphics.TEXT_JUSTIFY_RIGHT);
        dc.drawText(${CX}, ${sc(290)}, Graphics.FONT_SMALL, "|LEFT", Graphics.TEXT_JUSTIFY_LEFT);
        dc.drawText(${CX}, ${sc(340)}, Graphics.FONT_SMALL, "CENTRE", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        dc.setColor(0x00FF00, -1); dc.drawLine(${CX}, ${sc(240)}, ${CX}, ${sc(380)}); dc.drawLine(${sc(150)}, ${sc(340)}, ${sc(316)}, ${sc(340)});`,
    },
  ];
  const suite: ProbeSuite = {
    width: W,
    height: H,
    hasAudio,
    hasScanCode,
    loops: LOOPS,
    once: ONCE,
    async: ASYNC,
    cards: CARDS,
    loopHelpers: LOOP_HELPERS,
    wristdoomHelpers: WRISTDOOM_HELPERS,
    gridCaseNames: GRID_CASE_NAMES,
    aaCoverageCell,
    aaCoverageOrigin,
    aaCoverageDirs,
    aaCoverageTris,
    wristdoomSeamPolys,
  };
  suiteCache.set(deviceId, suite);
  return suite;
}

const DEFAULT_SUITE = probeSuite(DEFAULT_DEVICE);
export const LOOPS = DEFAULT_SUITE.loops;
export const ONCE = DEFAULT_SUITE.once;
export const ASYNC = DEFAULT_SUITE.async;
export const CARDS = DEFAULT_SUITE.cards;
export const LOOP_HELPERS = DEFAULT_SUITE.loopHelpers;
export const GRID_CASE_NAMES = DEFAULT_SUITE.gridCaseNames;
export const AA_COVERAGE_CELL = DEFAULT_SUITE.aaCoverageCell;
export const AA_COVERAGE_ORIGIN = DEFAULT_SUITE.aaCoverageOrigin;
export const AA_COVERAGE_DIRS = DEFAULT_SUITE.aaCoverageDirs;
export const AA_COVERAGE_TRIS = DEFAULT_SUITE.aaCoverageTris;
export const WRISTDOOM_SEAM_POLYS = DEFAULT_SUITE.wristdoomSeamPolys;
