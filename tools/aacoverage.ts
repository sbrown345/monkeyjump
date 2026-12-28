import { AA_COVERAGE_PAGE, AA_COVERAGE_TRIS, LOOK_PAGES } from "../src/probe/suites.ts";
import { Session } from "../src/session.ts";
import { readBmp } from "../src/gfx/bmp.ts";

type Pt = [number, number];
type Constraint = { x: number; y: number; a: Pt; b: Pt; insideLeft: boolean; k: number };

const SAMPLES = 8, LATTICE = 64;
const WATCH_WHITE_GREEN6 = [0, 7, 15, 23, 31, 39, 47, 54, 62];

export function whiteCount(green6: number): number | undefined {
  const k = WATCH_WHITE_GREEN6.indexOf(green6);
  return k < 0 ? undefined : k;
}

const cross = (a: Pt, b: Pt, x: number, y: number) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);

function segmentTouchesPixel(a: Pt, b: Pt, x: number, y: number) {
  const s = [cross(a, b, x, y), cross(a, b, x + 1, y), cross(a, b, x, y + 1), cross(a, b, x + 1, y + 1)];
  if (Math.min(...s) > 0 || Math.max(...s) < 0) return false;
  return Math.max(a[0], b[0]) >= x && Math.min(a[0], b[0]) <= x + 1 && Math.max(a[1], b[1]) >= y && Math.min(a[1], b[1]) <= y + 1;
}

export function constraints(green6At: (x: number, y: number) => number) {
  const out: Constraint[] = [], undecoded: Pt[] = [];
  const edges = AA_COVERAGE_TRIS.flatMap((t) => t.map((p, i): [Pt, Pt] => [p, t[(i + 1) % t.length]!]));
  for (const tri of AA_COVERAGE_TRIS) {
    const [a, b, c] = tri as [Pt, Pt, Pt];
    const insideLeft = cross(a, b, c[0], c[1]) > 0;
    for (let y = Math.min(a[1], b[1]); y < Math.max(a[1], b[1]); y++) {
      for (let x = Math.min(a[0], b[0]); x < Math.max(a[0], b[0]); x++) {
        if (!segmentTouchesPixel(a, b, x, y)) continue;
        if (edges.some(([p, q]) => !(p === a && q === b) && segmentTouchesPixel(p, q, x, y))) continue;
        const k = whiteCount(green6At(x, y));
        if (k === undefined) undecoded.push([x, y]);
        else out.push({ x, y, a, b, insideLeft, k });
      }
    }
  }
  return { constraints: out, undecoded };
}

export function solve(cs: Constraint[]) {
  const cells = new Map<string, { pts: Pt[]; col: Uint8Array }>();
  for (let j = 0; j < LATTICE; j++) {
    for (let i = 0; i < LATTICE; i++) {
      const sx = i / LATTICE, sy = j / LATTICE;
      const col = new Uint8Array(cs.length);
      cs.forEach((c, n) => { col[n] = (cross(c.a, c.b, c.x + sx, c.y + sy) > 0) === c.insideLeft ? 1 : 0; });
      const key = col.join("");
      const cell = cells.get(key) ?? { pts: [], col };
      cell.pts.push([sx, sy]);
      cells.set(key, cell);
    }
  }
  const list = [...cells.values()];
  const resid = Int32Array.from(cs, (c) => c.k);
  const chosen: number[] = [];
  const cost = (r: Int32Array) => r.reduce((s, v) => s + Math.abs(v), 0);
  const gain = (add: number, remove = -1) => {
    let d = 0;
    const ca = list[add]!.col, cr = remove >= 0 ? list[remove]!.col : undefined;
    for (let n = 0; n < resid.length; n++) {
      const r = resid[n]!, nr = r - ca[n]! + (cr ? cr[n]! : 0);
      d += Math.abs(r) - Math.abs(nr);
    }
    return d;
  };
  const apply = (add: number, remove = -1) => {
    for (let n = 0; n < resid.length; n++) resid[n] = resid[n]! - list[add]!.col[n]! + (remove >= 0 ? list[remove]!.col[n]! : 0);
  };
  for (let s = 0; s < SAMPLES; s++) {
    let best = 0;
    for (let q = 1; q < list.length; q++) if (gain(q) > gain(best)) best = q;
    chosen.push(best);
    apply(best);
  }
  for (let improved = true; improved; ) {
    improved = false;
    for (let s = 0; s < SAMPLES && !improved; s++) {
      for (let q = 0; q < list.length; q++) {
        if (gain(q, chosen[s]!) > 0) { apply(q, chosen[s]!); chosen[s] = q; improved = true; break; }
      }
    }
  }
  const samples = chosen.map((i) => {
    const pts = list[i]!.pts, xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return { x: [Math.min(...xs), Math.max(...xs)] as Pt, y: [Math.min(...ys), Math.max(...ys)] as Pt };
  });
  return { samples, misses: resid.filter((r) => r !== 0).length, residual: cost(resid) };
}

if (import.meta.main) {
  const [src = ""] = process.argv.slice(2);
  if (!src) {
    console.error("usage: bun tools/aacoverage.ts <screenshot.bmp | MJProbe.prg>");
    process.exit(2);
  }
  let green6At: (x: number, y: number) => number, w: number, h: number;
  if (src.toLowerCase().endsWith(".bmp")) {
    const img = readBmp(new Uint8Array(await Bun.file(src).arrayBuffer()));
    ({ w, h } = img);
    green6At = (x, y) => ((img.px[y * img.w + x]! >>> 8) & 255) >> 2;
  } else {
    const s = new Session(src).start();
    s.run("wait 1s; press up; wait 1s" + "; press up; wait 300ms".repeat(LOOK_PAGES + 2 - AA_COVERAGE_PAGE) + "; wait 500ms");
    const img = s.sim.screenshot();
    ({ w, h } = img);
    green6At = (x, y) => ((img.px[y * img.w + x]! >>> 8) & 255) >> 2;
  }
  if (w !== 466 || h !== 466) {
    console.error(`${src} is ${w}x${h}; MJ Probe's coverage page is laid out for 466x466`);
    process.exit(1);
  }
  const { constraints: cs, undecoded } = constraints(green6At);
  console.log(`${cs.length} edge pixels read, ${undecoded.length} not a white coverage level${undecoded.length ? ` (first ${undecoded.slice(0, 5).map(([x, y]) => `${x},${y}`).join(" ")})` : ""}`);
  const { samples, misses, residual } = solve(cs);
  console.log(`${SAMPLES} samples; ${misses} of ${cs.length} pixels miss their count (total off by ${residual})`);
  const f = (r: Pt) => (r[0] === r[1] ? `${r[0] * LATTICE}` : `${r[0] * LATTICE}-${r[1] * LATTICE}`);
  for (const s of samples.sort((p, q) => p.y[0] - q.y[0] || p.x[0] - q.x[0])) console.log(`  x ${f(s.x)}/${LATTICE}  y ${f(s.y)}/${LATTICE}`);
}
