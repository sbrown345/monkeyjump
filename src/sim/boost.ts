import type { Cost, Profile } from "./profile.ts";

export interface Boost {
  cpu: number;
  memBytes?: number;
  poolBytes?: number;
  watchdog?: number;
}

// The panel push (framePresent, frameMin) is the display's, not the CPU's.
const COMPUTE_COSTS = /^(op\.|bytecode$|nativeCall$|Dc\.|Gpu\.|Graphics\.|AffineTransform\.|BufferedBitmap\.|Array\.|ByteArray\.|Dictionary\.|String\.|StringUtil\.|Lang\.|Object\.|Symbol\.|WeakReference\.|Number\.|Long\.|Float\.|Double\.|Char\.|Method\.|Math\.|Moment\.|Duration\.|Gregorian\.|Location\.|BoundingBox\.|Text\.|TextArea\.|Bitmap\.|Menu2\.|MenuItem\.|IirFilter\.|FirFilter\.|Time\.today$|WatchUi\.getCurrentView$|WeakReference\.|Hash\.|System\.getTimer$|Time\.now$|WatchUi\.loadResource$|WatchUi\.requestUpdate$|Resource\.|Cryptography\.|ScanCode\.|drag\.event$)/;

function bytes(v: string, name: string): number {
  const m = /^(\d+(?:\.\d+)?)\s*([kKmM]?)[bB]?$/.exec(v.trim());
  if (!m) throw new Error(`boost ${name} takes a size such as 4M, 2048K or 4194304 (got "${v}")`);
  const n = Number(m[1]) * (m[2] === "" ? 1 : /k/i.test(m[2]!) ? 1024 : 1024 * 1024);
  return Math.round(n);
}

export function parseBoost(spec: string | undefined): Boost | null {
  if (!spec || !spec.trim()) return null;
  const b: Boost = { cpu: 1 };
  for (const part of spec.split(",")) {
    const [k, v] = part.split("=").map((s) => s.trim());
    if (!k || v === undefined) throw new Error(`--boost takes key=value pairs: cpu=4,mem=4M,pool=8M,watchdog=960000 (got "${part}")`);
    if (k === "cpu") {
      const n = Number(v);
      if (!(n > 0) || !Number.isFinite(n)) throw new Error(`boost cpu takes a speed factor above 0 (got "${v}")`);
      b.cpu = n;
    } else if (k === "mem") b.memBytes = bytes(v, k);
    else if (k === "pool") b.poolBytes = bytes(v, k);
    else if (k === "watchdog") {
      const n = Number(v);
      if (!Number.isSafeInteger(n) || n < 1) throw new Error(`boost watchdog takes bytecodes per callback (got "${v}")`);
      b.watchdog = n;
    } else throw new Error(`--boost knows cpu, mem, pool and watchdog (got "${k}")`);
  }
  return b;
}

export function boostText(b: Boost): string {
  const kb = (n: number) => (n >= 1 << 20 ? `${+(n / (1 << 20)).toFixed(2)} MB` : `${Math.round(n / 1024)} KB`);
  return [`CPU ×${b.cpu}`, b.memBytes ? `app memory ${kb(b.memBytes)}` : "", b.poolBytes ? `graphics pool ${kb(b.poolBytes)}` : "", b.watchdog ? `watchdog ${b.watchdog}` : ""].filter(Boolean).join(", ");
}

function scaleCost(c: Cost, f: number): Cost {
  const out: Cost = { ...c, us: c.us / f };
  if (c.perVertex !== undefined) out.perVertex = c.perVertex / f;
  if (c.perPixel !== undefined) out.perPixel = c.perPixel / f;
  if (c.perRow !== undefined) out.perRow = c.perRow / f;
  if (c.perChar !== undefined) out.perChar = c.perChar / f;
  if (c.perSpace !== undefined) out.perSpace = c.perSpace / f;
  if (c.perMissingChar !== undefined) out.perMissingChar = c.perMissingChar / f;
  if (c.perGlyphPixel !== undefined) out.perGlyphPixel = c.perGlyphPixel / f;
  if (c.perTextureCopy !== undefined) out.perTextureCopy = c.perTextureCopy / f;
  if (c.perByte !== undefined) out.perByte = c.perByte / f;
  if (c.perItem !== undefined) out.perItem = c.perItem / f;
  if (c.perItemSquared !== undefined) out.perItemSquared = c.perItemSquared / f;
  if (c.curve) out.curve = c.curve.map(([x, y]) => [x, y / f]);
  return out;
}

export function applyBoost(p: Profile, b: Boost): Profile {
  const costs: Record<string, Cost> = {};
  for (const [k, c] of Object.entries(p.costs)) costs[k] = COMPUTE_COSTS.test(k) ? scaleCost(c, b.cpu) : c;
  const memory = { ...p.memory };
  if (b.memBytes) memory.watchApp = b.memBytes;
  return {
    ...p,
    name: `${p.name} (boosted: ${boostText(b)})`,
    costs,
    memory,
    memoryTotal: b.memBytes ?? p.memoryTotal,
    graphicsPool: b.poolBytes ?? p.graphicsPool,
    watchdogCount: b.watchdog ?? Math.round(p.watchdogCount * b.cpu),
    gaps: [...p.gaps, `hypothetical device (--boost / MJ_BOOST): ${boostText(b)}. No real watch is this fast or this big: treat every time and memory figure as a what-if`],
    boost: b,
  };
}
