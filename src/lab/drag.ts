import { join } from "node:path";
import { ROOT } from "../probe/gen.ts";
import { Session } from "../session.ts";
import { loadProfile, type Cost } from "../sim/profile.ts";

export const DRAG_DIR = join(ROOT, "lab", "drag");
export const DRAG_LOG = "MJDRAG";

interface Block {
  h: string;
  l: string;
  lp: string;
}

export interface DragRow extends Block {
  t: string;
  ms: number;
  p95: number;
  work: number;
  evps: number;
}

const keyValues = (s: string) => Object.fromEntries([...s.matchAll(/(\w+)=(\S+)/g)].map((m) => [m[1]!, m[2]!]));

export function dragRows(text: string): DragRow[] {
  const rows: DragRow[] = [];
  for (const line of text.split(/\r?\n/)) {
    const i = line.indexOf("#D h=");
    if (i < 0) continue;
    const kv = keyValues(line.slice(i + 3));
    rows.push({ h: kv.h ?? "?", l: kv.l ?? "?", lp: kv.lp ?? "ru", t: kv.t ?? "?", ms: Number(kv.ms), p95: Number(kv.p95), work: Number(kv.work), evps: Number(kv.evps) });
  }
  return rows;
}

const moving = (t: string) => t !== "off" && t !== "still";
const same = (a: Block, b: Block) => a.h === b.h && a.l === b.l && a.lp === b.lp;
const find = (rows: DragRow[], b: Block, t: string) => rows.find((r) => same(r, b) && r.t === t);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const blocks = (rows: DragRow[]) => rows.filter((r, i) => rows.findIndex((o) => same(o, r)) === i).map(({ h, l, lp }) => ({ h, l, lp }));

// Only the handlers that implement onDrag count events; the others ran the
// same phase with the same finger, so they take the most any handler counted.
function rateOf(watch: DragRow[], row: DragRow): number {
  return row.evps > 0 ? row.evps : Math.max(0, ...watch.filter((r) => r.l === row.l && r.lp === row.lp && r.t === row.t).map((r) => r.evps));
}

function msPerEvent(watch: DragRow[], row: DragRow): number {
  const off = find(watch, row, "off"), rate = rateOf(watch, row);
  return off && rate > 0 ? (row.ms - off.ms) / ((rate * row.ms) / 1000) : NaN;
}

const FIT_LOADS = ["heavy", "long"], FIT_LOOP = "ru", CLEAR_OF_FLOOR = 1.05;

// A light frame partly waits for the display, and the watch runs drag events
// in that wait, which mj doesn't model. These requestUpdate rows are CPU work
// back to back, as in a game. A slower display hides the heavy ones in the wait too.
export function fitDrag(watch: DragRow[], frameMinMs: number): Record<string, Cost> | null {
  const load = FIT_LOADS.find((l) => {
    const off = watch.filter((r) => r.l === l && r.lp === FIT_LOOP && r.t === "off");
    return off.length > 0 && off.every((r) => r.ms > frameMinMs * CLEAR_OF_FLOOR);
  });
  const rows = watch.filter((r) => r.l === load && r.lp === FIT_LOOP);
  const counted = (t: string) => rows.filter((r) => r.t === t && r.evps > 0).map((r) => r.evps);
  const touches = [...new Set(rows.map((r) => r.t))].filter(moving).filter((t) => counted(t).length);
  const perEvent = rows.filter((r) => moving(r.t)).map((r) => msPerEvent(watch, r)).filter((v) => !Number.isNaN(v));
  if (!touches.length || !perEvent.length || !counted("still").length) return null;
  const fastest = touches.map((t) => ({ t, rate: mean(counted(t)) })).sort((a, b) => b.rate - a.rate)[0]!;
  const still = mean(counted("still"));
  const from = `${load} frames, requestUpdate loop`;
  const note = `MJ Drag, read ${new Date().toISOString().slice(0, 10)}`;
  return {
    "drag.event": { us: Math.round(mean(perEvent) * 1000), source: "watch", note: `${note}: mean over ${perEvent.length} rows (${from}, ${touches.join(", ")}) of (frame ms dragging - frame ms off) / events in a frame; ${perEvent.map((v) => v.toFixed(2)).join(", ")} ms` },
    "drag.moveInterval": { us: Math.round(1e6 / fastest.rate), source: "watch", note: `${note}: ${fastest.rate.toFixed(1)} events a second dragging ${fastest.t} (${from}); other fingers sent fewer` },
    "drag.stillInterval": { us: Math.round(1e6 / still), source: "watch", note: `${note}: ${still.toFixed(1)} events a second with a finger held still (${from})` },
  };
}

// mj sends drag.moveInterval whenever the point moves. To replay a phase
// whose finger sent fewer events a second, each second of the path moves for
// the share that gives the watch's rate and rests for the rest. A phase the
// watch log lacks replays at mj's own rate. Each drag ends just before its
// phase does, since `until` only sees prompts printed after it starts.
const LEG_MS = 50, LEGS_A_SECOND = 20, END_EARLY_MS = 100;
const SWING_PX: Record<string, number> = { wiggle: 50, steer: 110 };

export function simDragRows(prg: string, device: string, watch: DragRow[]): DragRow[] {
  const p = loadProfile(device);
  const cx = Math.round(p.width / 2), cy = Math.round(p.height / 2);
  const rMove = 1e6 / p.costs["drag.moveInterval"]!.us, rStill = 1e6 / p.costs["drag.stillInterval"]!.us;
  const path = (t: string, rate: number, ms: number) => {
    const share = Math.min(1, Math.max(0, (rate - rStill) / (rMove - rStill)));
    const movingLegs = Math.round(share * LEGS_A_SECOND);
    const swing = SWING_PX[t];
    const at = (a: number) => (swing ? [cx + swing * Math.sin(a), cy + 60] : [cx + 80 * Math.sin(a), cy + 60 * Math.cos(a)]).map(Math.round);
    const pts = [...at(0)];
    let a = 0;
    for (let i = 0; i < Math.round(ms / LEG_MS); i++) {
      if (i % LEGS_A_SECOND < movingLegs) a += 0.3;
      pts.push(...at(a));
    }
    return `drag ${pts.join(" ")} ${ms}`;
  };
  const s = new Session(prg, { deviceId: device });
  s.start();
  for (;;) {
    s.run("until /#D (go|done)/ 30s");
    const go = s.sim.log.findLast((l) => /^#D (go |done)/.test(l.text));
    if (!go) throw new Error("MJ Drag in mj: no prompt within 30 s");
    if (go.text === "#D done") break;
    const kv = keyValues(go.text);
    const t = /^#D go (\w+)/.exec(go.text)![1]!;
    const phaseMs = Number(kv.ms);
    if (t === "off") continue;
    if (!phaseMs || !kv.h || !kv.l || !kv.lp) throw new Error(`MJ Drag in mj: can't read the prompt "${go.text}"`);
    const phaseAtUs = s.sim.frames.findLast((f) => f.startUs <= go.ms * 1000)?.startUs ?? go.ms * 1000;
    const ms = Math.floor((phaseAtUs - s.sim.clock) / 1000 + phaseMs - END_EARLY_MS);
    if (ms <= 0) continue;
    const row = find(watch, { h: kv.h, l: kv.l, lp: kv.lp }, t);
    const rate = row ? rateOf(watch, row) : rMove;
    s.run(moving(t) ? path(t, rate, ms) : `drag ${cx} ${cy} ${cx} ${cy} ${ms}`);
  }
  return dragRows(s.sim.log.map((l) => l.text).join("\n"));
}

const fmt = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : "-");

function effect(watch: DragRow[], b: Block, t: string) {
  const row = find(watch, b, t), off = find(watch, b, "off");
  if (!row || !off) return null;
  return { off: off.ms, ms: row.ms, x: row.ms / off.ms, rate: rateOf(watch, row), perEvent: msPerEvent(watch, row) };
}

const effectText = (e: ReturnType<typeof effect>) => (e ? `x${fmt(e.x, 2)} ${fmt(e.rate, 0)}/s ${fmt(e.perEvent, 2)} ms` : "-");

const RUN2_REPEAT_SPREAD = 1.2;

function compare(a: number, b: number, more: string, less: string, sameText: string): string {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return "not measured";
  const r = a / b;
  return r > RUN2_REPEAT_SPREAD ? more : r < 1 / RUN2_REPEAT_SPREAD ? less : sameText;
}

function verdict(watch: DragRow[]): string[] {
  const drags = [...new Set(watch.map((r) => r.t))].filter(moving);
  const counter = watch.findLast((r) => r.evps > 0)?.h ?? "none";
  const at = (l: string, lp: string, h = counter) => ({ h, l, lp });
  const line = (label: string, b: Block) => {
    const off = find(watch, b, "off");
    return off ? `    ${label.padEnd(16)} off ${fmt(off.ms).padStart(5)} ms   ${drags.map((t) => `${t} ${effectText(effect(watch, b, t))}`).join("   ")}` : null;
  };
  const mainDrag = drags.includes("wiggle") ? "wiggle" : drags.at(-1) ?? "fast";
  const eff = (l: string, lp: string) => effect(watch, at(l, lp), mainDrag);
  const out = [`  Verdict (frame ms dragging / off, events a second, the ms each event adds to the frame; judged on ${mainDrag}, delegate ${counter})`];

  out.push("  Frame length, requestUpdate loop:", ...["clear", "heavy", "long"].map((l) => line(l, at(l, "ru"))).filter((x) => x !== null));
  const [heavy, long] = [eff("heavy", "ru"), eff("long", "ru")];
  if (heavy && long) {
    out.push(`    -> events a second: ${compare(long.rate, heavy.rate, "more", "fewer: a long frame drops or merges events", "the same")} at 90 ms as at 40 ms (${fmt(long.rate, 0)} against ${fmt(heavy.rate, 0)}/s);` +
      ` ms each event adds: ${compare(long.perEvent, heavy.perEvent, "more", "less", "the same")} (${fmt(long.perEvent, 2)} against ${fmt(heavy.perEvent, 2)}); slowdown x${fmt(long.x, 2)} against x${fmt(heavy.x, 2)}`);
  }

  out.push("  Draw kind at the same frame length, requestUpdate loop:", ...["heavy", "native", "long", "longNative"].map((l) => line(l, at(l, "ru"))).filter((x) => x !== null));
  for (const [code, draw] of [["heavy", "native"], ["long", "longNative"]] as const) {
    const [c, d] = [eff(code, "ru"), eff(draw, "ru")];
    if (c && d) out.push(`    -> ${draw} against ${code}: ms each event adds ${compare(d.perEvent, c.perEvent, "more", "less: drag events overlap native drawing", "the same")} (${fmt(d.perEvent, 2)} against ${fmt(c.perEvent, 2)})`);
  }

  out.push("  Loop style:");
  for (const l of ["clear", "heavy", "native", "long"]) {
    for (const lp of ["ru", "t50", "t100"]) {
      const s = line(`${l} ${lp}`, at(l, lp));
      if (s) out.push(s);
    }
    const ru = eff(l, "ru");
    const timers = ["t50", "t100"].map((lp) => ({ lp, e: eff(l, lp) })).filter((x) => x.e);
    for (const { lp, e } of timers) {
      if (ru && e) out.push(`    -> ${l} ${lp} against ru: slowdown x${fmt(e.x, 2)} against x${fmt(ru.x, 2)}, ms each event adds ${compare(e.perEvent, ru.perEvent, "more", "less: a Timer loop's idle time absorbs events", "the same")} (${fmt(e.perEvent, 2)} against ${fmt(ru.perEvent, 2)})`);
    }
  }

  out.push(`  Drag style, mean over the rows of delegate ${counter}:`);
  for (const t of drags) {
    const es = blocks(watch).filter((b) => b.h === counter).map((b) => effect(watch, b, t)).filter((e) => e !== null);
    if (es.length) out.push(`    ${t.padEnd(7)} ${fmt(mean(es.map((e) => e.rate)), 0)}/s, ${fmt(mean(es.map((e) => e.perEvent).filter(Number.isFinite)), 2)} ms each event adds, slowdown x${fmt(mean(es.map((e) => e.x)), 2)} over ${es.length} rows`);
  }

  const handlers = [...new Set(watch.map((r) => r.h))];
  out.push("  Delegate, heavy frames, requestUpdate loop:", ...handlers.map((h) => line(h, at("heavy", "ru", h))).filter((x) => x !== null));
  return out;
}

export function dragReport(watch: DragRow[], sim: DragRow[]): string {
  const touches = [...new Set(watch.map((r) => r.t))];
  const drags = touches.filter(moving);
  const out = [
    `MJ Drag: frame ms, watch / mj (${touches.join(", ")}); for each moving finger: events a second, the ms each event adds on the watch, p95`,
    `  ${"delegate".padEnd(9)} ${"load".padEnd(10)} ${"loop".padEnd(4)}  ${touches.map((t) => t.padEnd(11)).join(" ")}`,
  ];
  for (const b of blocks(watch)) {
    const cells = touches.map((t) => `${fmt(find(watch, b, t)?.ms ?? NaN)}/${fmt(find(sim, b, t)?.ms ?? NaN)}`.padEnd(11));
    const perDrag = drags.map((t) => {
      const drag = find(watch, b, t);
      return drag ? `${t} ${fmt(rateOf(watch, drag), 0)}/s ${fmt(msPerEvent(watch, drag), 2)} ms p95 ${drag.p95}` : `${t} -`;
    });
    out.push(`  ${b.h.padEnd(9)} ${b.l.padEnd(10)} ${b.lp.padEnd(4)}  ${cells.join(" ")}  ${perDrag.join("  ")}`);
  }
  return [...out, ...verdict(watch)].join("\n");
}
