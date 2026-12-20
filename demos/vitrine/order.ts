import { dot, type Patch, type V3 } from "./obj.ts";

export interface CameraRange {
  pitchMin: number;
  pitchMax: number;
  distNear: number;
  distFar: number;
}

export interface Entry {
  patch: number;
  sign: 1 | -1;
  normal: V3;
  d: number;
}

export interface Bins {
  yaw: number;
  pitchSplit: number | null;
}

export interface Occurrence {
  entry: number;
  mask: number;
  guarded: boolean;
}

export interface Order {
  entries: Entry[];
  bins: Bins;
  occurrences: Occurrence[];
  brokenPixels: number;
}

interface View {
  eye: V3;
  r: V3;
  dn: V3;
  w: V3;
  dist: number;
  bin: number;
}

const TAU = Math.PI * 2;

export const binCount = (b: Bins) => b.yaw * (b.pitchSplit === null ? 1 : 2);

function binOf(b: Bins, yaw: number, pitch: number): number {
  const y = Math.min(b.yaw - 1, Math.floor((yaw / TAU) * b.yaw));
  return y + (b.pitchSplit !== null && pitch >= b.pitchSplit ? b.yaw : 0);
}

function makeView(b: Bins, yaw: number, pitch: number, dist: number): View {
  const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
  return {
    eye: [dist * sy * cp, dist * sp, dist * cy * cp],
    r: [cy, 0, -sy],
    dn: [sy * sp, -cp, cy * sp],
    w: [-sy * cp, -sp, -cy * cp],
    dist,
    bin: binOf(b, yaw, pitch),
  };
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gridViews(b: Bins, cam: CameraRange, perBin: number): View[] {
  const views: View[] = [];
  const steps = b.yaw * perBin;
  for (let i = 0; i < steps; i++) {
    const yaw = ((i + 0.5) / steps) * TAU;
    for (let k = 0; k < 7; k++) {
      const pitch = cam.pitchMin + ((cam.pitchMax - cam.pitchMin) * k) / 6;
      for (let m = 0; m < 4; m++) views.push(makeView(b, yaw, pitch, cam.distNear + ((cam.distFar - cam.distNear) * m) / 3));
    }
  }
  return views;
}

function randomViews(b: Bins, cam: CameraRange, n: number, seed: number): View[] {
  const r = rng(seed);
  return Array.from({ length: n }, () =>
    makeView(b, r() * TAU, cam.pitchMin + r() * (cam.pitchMax - cam.pitchMin), cam.distNear + r() * (cam.distFar - cam.distNear)));
}

const facing = (e: Entry, eye: V3) => dot(e.normal, eye) - e.d > 1e-6;

interface Raster {
  res: number;
  pix: Int32Array;
  ent: Int32Array;
  z: Float32Array;
  n: number;
}

function rasterize(entries: Entry[], patches: Patch[], v: View, res: number, only?: (e: number) => boolean): Raster {
  const cx = res / 2, cy = res * 0.52, f = res * 1.1;
  const out: Raster = { res, pix: new Int32Array(1 << 16), ent: new Int32Array(1 << 16), z: new Float32Array(1 << 16), n: 0 };
  const push = (p: number, e: number, z: number) => {
    if (out.n === out.pix.length) {
      const grow = <T extends Int32Array | Float32Array>(a: T, make: (n: number) => T) => { const b = make(a.length * 2); b.set(a); return b; };
      out.pix = grow(out.pix, (n) => new Int32Array(n));
      out.ent = grow(out.ent, (n) => new Int32Array(n));
      out.z = grow(out.z, (n) => new Float32Array(n));
    }
    out.pix[out.n] = p;
    out.ent[out.n] = e;
    out.z[out.n] = z;
    out.n++;
  };
  entries.forEach((e, ei) => {
    if (only && !only(ei)) return;
    if (!facing(e, v.eye)) return;
    for (const t of patches[e.patch]!.tris) {
      const s = t.p.map((q): V3 => {
        const z = dot(v.w, q) + v.dist;
        return [cx + (f * dot(v.r, q)) / z, cy + (f * dot(v.dn, q)) / z, z];
      });
      const [a, b, c] = s as [V3, V3, V3];
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (Math.abs(area) < 1e-9) continue;
      const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(res - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
      const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(res - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const px = x + 0.5, py = y + 0.5;
          const w0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area;
          const w1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area;
          const w2 = 1 - w0 - w1;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          push(y * res + x, ei, 1 / (w0 / a[2] + w1 / b[2] + w2 / c[2]));
        }
      }
    }
  });
  return out;
}

const Z_TIE = 2e-3;

function nearest(r: Raster): Int32Array {
  const id = new Int32Array(r.res * r.res).fill(-1);
  const z = new Float32Array(r.res * r.res).fill(Infinity);
  for (let i = 0; i < r.n; i++) {
    const p = r.pix[i]!;
    if (r.z[i]! < z[p]!) {
      z[p] = r.z[i]!;
      id[p] = r.ent[i]!;
    }
  }
  return id;
}

function addPairs(r: Raster, pairs: Map<number, number>, stride: number) {
  const order = Array.from({ length: r.n }, (_, i) => i).sort((a, b) => r.pix[a]! - r.pix[b]!);
  for (let s = 0; s < order.length;) {
    let e = s + 1;
    while (e < order.length && r.pix[order[e]!] === r.pix[order[s]!]) e++;
    for (let i = s; i < e; i++) {
      for (let j = s; j < e; j++) {
        const A = order[i]!, B = order[j]!;
        if (r.ent[A] === r.ent[B] || r.z[A]! >= r.z[B]! - Z_TIE) continue;
        const k = r.ent[A]! * stride + r.ent[B]!;
        pairs.set(k, (pairs.get(k) ?? 0) + 1);
      }
    }
    s = e;
  }
}

export function entriesOf(patches: Patch[]): Entry[] {
  const out: Entry[] = [];
  patches.forEach((p, i) => {
    out.push({ patch: i, sign: 1, normal: p.normal, d: p.d });
    if (p.twoSided) out.push({ patch: i, sign: -1, normal: [-p.normal[0], -p.normal[1], -p.normal[2]], d: -p.d });
  });
  return out;
}

const SAMPLE_RES = 240;
const VERIFY_RES = 320;

function solve(patches: Patch[], entries: Entry[], cam: CameraRange, bins: Bins, extra: View[]): Order {
  const nb = binCount(bins);
  const stride = entries.length;
  const views = [...gridViews(bins, cam, 12), ...extra];
  const pairs = Array.from({ length: nb }, () => new Map<number, number>());
  const visible = Array.from({ length: nb }, () => new Set<number>());
  const depth = new Float64Array(entries.length), seen = new Float64Array(entries.length);
  const centroid = patches.map((p) => {
    const c: V3 = [0, 0, 0];
    for (const t of p.tris) for (const q of t.p) for (let k = 0; k < 3; k++) c[k] = c[k]! + (q[k]! * t.area) / (3 * p.area);
    return c;
  });
  for (const v of views) {
    entries.forEach((e, i) => {
      if (!facing(e, v.eye)) return;
      visible[v.bin]!.add(i);
      const c = centroid[e.patch]!;
      depth[i] = depth[i]! + Math.hypot(c[0] - v.eye[0], c[1] - v.eye[1], c[2] - v.eye[2]);
      seen[i] = seen[i]! + 1;
    });
    addPairs(rasterize(entries, patches, v, SAMPLE_RES), pairs[v.bin]!, stride);
  }
  for (let b = 0; b < nb; b++) {
    for (const v of gridViews(bins, cam, 48)) if (v.bin === b) entries.forEach((e, i) => { if (facing(e, v.eye)) visible[b]!.add(i); });
  }
  const priority = entries.map((_, i) => (seen[i]! > 0 ? -depth[i]! / seen[i]! : 0));
  const n = entries.length;
  let brokenPixels = 0;
  const after: Set<number>[][] = [];
  const direct: Set<number>[][] = [];
  for (let b = 0; b < nb; b++) {
    const nodes = [...visible[b]!];
    const inW = new Map<number, Map<number, number>>(nodes.map((x) => [x, new Map()]));
    for (const [k, c] of pairs[b]!) {
      const over = Math.floor(k / stride), under = k % stride;
      if (inW.has(over) && inW.has(under)) inW.get(over)!.set(under, c);
    }
    const left = new Set(nodes);
    const rank = new Map<number, number>();
    while (left.size) {
      let pick = -1, pickBlock = Infinity;
      for (const x of left) {
        let block = 0;
        for (const [u, c] of inW.get(x)!) if (left.has(u)) block += c;
        if (block < pickBlock || (block === pickBlock && priority[x]! < priority[pick]!)) {
          pick = x;
          pickBlock = block;
        }
      }
      brokenPixels += pickBlock;
      rank.set(pick, rank.size);
      left.delete(pick);
    }
    const succ: Set<number>[] = Array.from({ length: n }, () => new Set());
    for (const [over, unders] of inW) for (const under of unders.keys()) if (rank.get(under)! < rank.get(over)!) succ[under]!.add(over);
    const byRank = [...rank.keys()].sort((x, y) => rank.get(y)! - rank.get(x)!);
    const reach: Set<number>[] = Array.from({ length: n }, () => new Set());
    for (const x of byRank) for (const y of succ[x]!) { reach[x]!.add(y); for (const z of reach[y]!) reach[x]!.add(z); }
    after.push(reach);
    direct.push(succ);
  }
  const inF = new Array<boolean>(n).fill(false);
  const required = () => {
    const adj: Set<number>[] = Array.from({ length: n }, () => new Set());
    for (const succ of direct) {
      for (let x = 0; x < n; x++) {
        if (inF[x]) continue;
        const stack = [...succ[x]!];
        const seenF = new Set<number>();
        while (stack.length) {
          const y = stack.pop()!;
          if (!inF[y]) { adj[x]!.add(y); continue; }
          if (seenF.has(y)) continue;
          seenF.add(y);
          stack.push(...succ[y]!);
        }
      }
    }
    return adj;
  };
  let adj = required();
  for (;;) {
    const comps = sccs(adj).filter((c) => c.length > 1);
    if (comps.length === 0) break;
    let pick = -1, pickScore = -1;
    for (const c of comps) {
      const inC = new Set(c);
      for (const x of c) {
        let mutual = 0, deg = 0;
        for (const y of adj[x]!) if (inC.has(y)) { deg++; if (adj[y]!.has(x)) mutual++; }
        for (const y of c) if (adj[y]!.has(x)) deg++;
        const score = mutual * 1000 + deg;
        if (score > pickScore) { pick = x; pickScore = score; }
      }
    }
    inF[pick] = true;
    adj = required();
  }
  const indeg = new Array<number>(n).fill(0);
  for (let x = 0; x < n; x++) for (const y of adj[x]!) indeg[y]!++;
  const base: number[] = [];
  const ready = new Set<number>();
  for (let x = 0; x < n; x++) if (!inF[x] && indeg[x] === 0) ready.add(x);
  while (ready.size) {
    let pick = -1;
    for (const x of ready) if (pick < 0 || priority[x]! < priority[pick]!) pick = x;
    ready.delete(pick);
    base.push(pick);
    for (const y of adj[pick]!) if (--indeg[y]! === 0) ready.add(y);
  }
  const baseIx = new Map(base.map((x, i) => [x, i]));
  const fs = entries.map((_, i) => i).filter((i) => inF[i]);
  const range = (b: number, f: number): [number, number] => {
    let lo = 0, hi = base.length;
    for (const y of after[b]![f]!) if (baseIx.has(y)) hi = Math.min(hi, baseIx.get(y)!);
    for (const x of base) if (after[b]![x]!.has(f)) lo = Math.max(lo, baseIx.get(x)! + 1);
    return [lo, hi];
  };
  const preferred = new Map<number, number[]>();
  for (const f of fs) {
    const spans = [...Array(nb).keys()].filter((b) => visible[b]!.has(f)).map((b) => range(b, f)).sort((x, y) => x[1] - y[1]);
    const points: number[] = [];
    for (const [lo, hi] of spans) if (!points.some((p) => p >= lo && p <= hi)) points.push(hi);
    preferred.set(f, points);
  }
  const slotSeqs = new Map<number, number[][]>();
  for (let b = 0; b < nb; b++) {
    const mine = fs.filter((f) => visible[b]!.has(f));
    const topo = [...mine].sort((x, y) => (after[b]![x]!.has(y) ? -1 : after[b]![y]!.has(x) ? 1 : 0));
    for (let i = 0; i < topo.length; i++) for (let j = i + 1; j < topo.length; j++) if (after[b]![topo[j]!]!.has(topo[i]!)) { const t = topo[i]!; topo[i] = topo[j]!; topo[j] = t; i = -1; break; }
    const slot = new Map<number, number>();
    for (const f of topo) {
      let [lo, hi] = range(b, f);
      for (const g of topo) if (slot.has(g) && after[b]![g]!.has(f)) lo = Math.max(lo, slot.get(g)!);
      const p = preferred.get(f)!.find((q) => q >= lo && q <= hi) ?? hi;
      slot.set(f, p);
    }
    for (const f of topo) {
      const p = slot.get(f)!;
      const per = slotSeqs.get(p) ?? slotSeqs.set(p, Array.from({ length: nb }, () => [])).get(p)!;
      per[b]!.push(f);
    }
  }
  const occurrences: Occurrence[] = [];
  const emitSlot = (p: number) => {
    const seqs = slotSeqs.get(p);
    if (!seqs) return;
    const at = seqs.map(() => 0);
    for (;;) {
      const heads = new Map<number, number>();
      seqs.forEach((sq, b) => { if (at[b]! < sq.length) heads.set(sq[at[b]!]!, (heads.get(sq[at[b]!]!) ?? 0) | (1 << b)); });
      if (heads.size === 0) break;
      let pick = -1, pickBins = -1;
      for (const [e, mask] of heads) if (popcount(mask) > pickBins) { pick = e; pickBins = popcount(mask); }
      const mask = heads.get(pick)!;
      occurrences.push({ entry: pick, mask, guarded: true });
      seqs.forEach((_, b) => { if (mask & (1 << b)) at[b]!++; });
    }
  };
  base.forEach((x, i) => {
    emitSlot(i);
    occurrences.push({ entry: x, mask: -1, guarded: false });
  });
  emitSlot(base.length);
  const count = new Map<number, number>();
  for (const o of occurrences) count.set(o.entry, (count.get(o.entry) ?? 0) + 1);
  for (const o of occurrences) if (count.get(o.entry) === 1) o.guarded = false;
  return { entries, bins, occurrences, brokenPixels };
}

function sccs(adj: Set<number>[]): number[][] {
  const n = adj.length;
  let idx = 0;
  const ix = new Array<number>(n).fill(-1), low = new Array<number>(n).fill(0), on = new Array<boolean>(n).fill(false);
  const st: number[] = [], out: number[][] = [];
  const visit = (v: number) => {
    ix[v] = low[v] = idx++;
    st.push(v);
    on[v] = true;
    for (const w of adj[v]!) {
      if (ix[w]! < 0) { visit(w); low[v] = Math.min(low[v]!, low[w]!); }
      else if (on[w]) low[v] = Math.min(low[v]!, ix[w]!);
    }
    if (low[v] === ix[v]) {
      const c: number[] = [];
      let w: number;
      do { w = st.pop()!; on[w] = false; c.push(w); } while (w !== v);
      out.push(c);
    }
  };
  for (let v = 0; v < n; v++) if (ix[v]! < 0) visit(v);
  return out;
}

function popcount(x: number): number {
  let n = 0;
  for (let v = x >>> 0; v; v &= v - 1) n++;
  return n;
}

export interface Verdict {
  views: number;
  wrongPixels: number;
  worstView: number;
  coveredPixels: number;
}

export function verify(patches: Patch[], order: Order, cam: CameraRange, n: number, seed: number): Verdict & { bad: View[] } {
  const verdict = { views: n, wrongPixels: 0, worstView: 0, coveredPixels: 0, bad: [] as View[] };
  for (const v of randomViews(order.bins, cam, n, seed)) {
    const r = rasterize(order.entries, patches, v, VERIFY_RES);
    const ref = nearest(r);
    const paint = new Int32Array(ref.length).fill(-1);
    const byEntry = new Map<number, number[]>();
    for (let i = 0; i < r.n; i++) {
      const list = byEntry.get(r.ent[i]!);
      if (list) list.push(r.pix[i]!);
      else byEntry.set(r.ent[i]!, [r.pix[i]!]);
    }
    for (const o of order.occurrences) {
      if (o.guarded && !(o.mask & (1 << v.bin))) continue;
      for (const p of byEntry.get(o.entry) ?? []) paint[p] = o.entry;
    }
    let wrong = 0;
    for (let p = 0; p < ref.length; p++) {
      if (ref[p]! < 0) continue;
      verdict.coveredPixels++;
      if (paint[p] !== ref[p]) wrong++;
    }
    verdict.wrongPixels += wrong;
    verdict.worstView = Math.max(verdict.worstView, wrong);
    if (wrong > 0) verdict.bad.push(v);
  }
  return verdict;
}

export function drawOrder(patches: Patch[], cam: CameraRange): { order: Order; verdict: Verdict } {
  const entries = entriesOf(patches);
  const tries: Bins[] = [{ yaw: 8, pitchSplit: null }, { yaw: 16, pitchSplit: null }, { yaw: 8, pitchSplit: (cam.pitchMin + cam.pitchMax) / 2 }, { yaw: 16, pitchSplit: (cam.pitchMin + cam.pitchMax) / 2 }];
  let best: { order: Order; verdict: Verdict } | null = null;
  for (const bins of tries) {
    let extra: View[] = [];
    let result: { order: Order; verdict: Verdict & { bad: View[] } } | null = null;
    for (let round = 0; round < 3; round++) {
      const order = solve(patches, entries, cam, bins, extra);
      const verdict = verify(patches, order, cam, 300, 1234 + round);
      result = { order, verdict };
      if (verdict.wrongPixels === 0) break;
      extra = [...extra, ...verdict.bad];
    }
    const { order, verdict } = result!;
    const score = (r: { order: Order; verdict: Verdict }) => r.verdict.wrongPixels * 1000 + r.order.occurrences.length;
    if (!best || score({ order, verdict }) < score(best)) best = { order, verdict };
    if (verdict.wrongPixels === 0 && order.brokenPixels === 0) break;
  }
  return best!;
}
