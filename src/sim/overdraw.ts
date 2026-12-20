import { Canvas } from "../gfx/canvas.ts";

interface Draw { where: string; name: string; pixels: number; us: number; blended: boolean }
interface Line { where: string; draws: number; hidden: number; ms: number; hiddenMs: number; paintedPx: number; shownPx: number }
interface Pass { target: string; passes: number; draws: number; hidden: number; nearlyHidden: number; ms: number; hiddenMs: number; nearlyHiddenMs: number; paintedPx: number; visiblePx: number; lines: Map<string, Line> }

export interface OverdrawReport {
  target: string;
  passes: number;
  drawsPerPass: number;
  hiddenPerPass: number;
  nearlyHiddenPerPass: number;
  drawMsPerPass: number;
  hiddenMsPerPass: number;
  nearlyHiddenMsPerPass: number;
  depth: number;
  lines: { where: string; draws: number; hidden: number; msPerPass: number; hiddenMsPerPass: number; shownPct: number }[];
}

export const NEARLY_HIDDEN_PX = 32;

export class Overdraw {
  private open = new Map<Canvas, Draw[]>();
  private passes = new Map<string, Pass>();
  private heat: Canvas | null = null;
  private heatPx = 0;

  constructor(private screen: Canvas, private round: boolean) {}

  begin(cv: Canvas) {
    this.finish(cv);
    cv.owner = new Uint32Array(cv.w * cv.h);
    cv.paints = new Uint16Array(cv.w * cv.h);
    cv.drawNo = 1;
    cv.blended = false;
    this.open.set(cv, []);
  }

  draw(cv: Canvas, name: string, pixels: number, us: number, where: () => string) {
    const draws = this.open.get(cv);
    if (!draws) return;
    draws.push({ where: where(), name, pixels, us, blended: cv.blended });
    cv.drawNo = draws.length + 1;
    cv.blended = false;
  }

  finish(cv: Canvas) {
    const draws = this.open.get(cv), owner = cv.owner, paints = cv.paints;
    this.open.delete(cv);
    cv.owner = cv.paints = undefined;
    if (!draws?.length || !owner || !paints) return;
    const shown = new Uint32Array(draws.length + 1);
    const masked = this.round && cv.w === this.screen.w && cv.h === this.screen.h;
    const r = cv.w / 2;
    let visiblePx = 0, paintedPx = 0;
    for (let y = 0, i = 0; y < cv.h; y++) for (let x = 0; x < cv.w; x++, i++) {
      if (masked && (x + 0.5 - r) ** 2 + (y + 0.5 - r) ** 2 > r * r) continue;
      visiblePx++;
      paintedPx += paints[i]!;
      const d = owner[i]!;
      if (d < shown.length) shown[d]!++;
    }
    const target = cv === this.screen ? "screen" : `buffer ${cv.w}x${cv.h}`;
    let p = this.passes.get(target);
    if (!p) this.passes.set(target, (p = { target, passes: 0, draws: 0, hidden: 0, nearlyHidden: 0, ms: 0, hiddenMs: 0, nearlyHiddenMs: 0, paintedPx: 0, visiblePx: 0, lines: new Map() }));
    p.passes++;
    p.visiblePx += visiblePx;
    p.paintedPx += paintedPx;
    draws.forEach((d, k) => {
      const px = shown[k + 1]!, ms = d.us / 1000;
      const key = `${d.where} ${d.name}`;
      let l = p.lines.get(key);
      if (!l) p.lines.set(key, (l = { where: key, draws: 0, hidden: 0, ms: 0, hiddenMs: 0, paintedPx: 0, shownPx: 0 }));
      p.draws++; l.draws++;
      p.ms += ms; l.ms += ms;
      l.paintedPx += d.pixels;
      l.shownPx += px;
      if (d.blended) return;
      if (px === 0) { p.hidden++; l.hidden++; p.hiddenMs += ms; l.hiddenMs += ms; }
      else if (px < NEARLY_HIDDEN_PX) { p.nearlyHidden++; p.nearlyHiddenMs += ms; }
    });
    if (paintedPx > this.heatPx) {
      this.heatPx = paintedPx;
      this.heat = heatMap(cv.w, cv.h, paints);
    }
  }

  stop(): { report: OverdrawReport[]; heat: Canvas | null } {
    for (const cv of [...this.open.keys()]) {
      this.open.delete(cv);
      cv.owner = cv.paints = undefined;
    }
    const round = (v: number) => Math.round(v * 100) / 100;
    const report = [...this.passes.values()].sort((a, b) => b.ms - a.ms).map((p) => ({
      target: p.target, passes: p.passes,
      drawsPerPass: round(p.draws / p.passes), hiddenPerPass: round(p.hidden / p.passes), nearlyHiddenPerPass: round(p.nearlyHidden / p.passes),
      drawMsPerPass: round(p.ms / p.passes), hiddenMsPerPass: round(p.hiddenMs / p.passes), nearlyHiddenMsPerPass: round(p.nearlyHiddenMs / p.passes),
      depth: round(p.paintedPx / p.visiblePx),
      lines: [...p.lines.values()].sort((a, b) => b.hiddenMs - a.hiddenMs || b.ms - a.ms).slice(0, 8).map((l) => ({
        where: l.where, draws: l.draws, hidden: l.hidden, msPerPass: round(l.ms / p.passes), hiddenMsPerPass: round(l.hiddenMs / p.passes),
        shownPct: l.paintedPx ? Math.round((l.shownPx / l.paintedPx) * 100) : 0,
      })),
    }));
    return { report, heat: this.heat };
  }
}

const HEAT = [0x000000, 0x14324a, 0x1f6f8b, 0x2a9d6f, 0x8ab83a, 0xe9c46a, 0xf4a261, 0xe76f51, 0xd62828, 0xffffff];
function heatMap(w: number, h: number, paints: Uint16Array): Canvas {
  const out = new Canvas(w, h, false);
  for (let i = 0; i < paints.length; i++) out.px[i] = (0xff000000 | HEAT[Math.min(HEAT.length - 1, paints[i]!)]!) >>> 0;
  return out;
}
