import { Canvas, roundSpans } from "../gfx/canvas.ts";
import type { Font } from "../gfx/font.ts";
import { Raster } from "../gfx/raster.ts";

const STILL_US = 1_000_000;
const LEAST_CUT = 0.02, LEFT_OFF_ON_PURPOSE = 0.98;
const SOLID_ALPHA = 128, MARGIN_PX = 8, MOST_TEXTS_KEPT = 500;

interface CutText { text: string; where: string; share: number; sinceUs: number; frame: number }

const ink = new Map<string, Int16Array>();

function inkOf(font: Font, name: string, text: string): Int16Array {
  const key = `${name} ${text}`;
  let points = ink.get(key);
  if (!points) {
    const cv = new Canvas(Math.ceil(font.width(text)) + 2 * MARGIN_PX, font.height + 2 * MARGIN_PX, true), found: number[] = [];
    font.draw(new Raster(cv), MARGIN_PX, MARGIN_PX, text, 0xffffffff);
    cv.px.forEach((p, i) => { if (p >>> 24 > SOLID_ALPHA) found.push((i % cv.w) - MARGIN_PX, Math.floor(i / cv.w) - MARGIN_PX); });
    if (ink.size >= MOST_TEXTS_KEPT) ink.clear();
    ink.set(key, (points = Int16Array.from(found)));
  }
  return points;
}

/** Finds text that stays in one place, partly off the visible screen. Text that scrolls past the edge moves, so it is left out. */
export class CutTexts {
  private onScreen = new Map<string, CutText>();
  private told = new Set<string>();
  private frame = 0;

  drawn(screen: Canvas, round: boolean, font: Font, fontName: string, text: string, x: number, y: number, nowUs: number, where: string) {
    if (this.told.has(where) || !text.trim()) return;
    const { w, h } = screen, spans = round && w === h ? roundSpans(w, h) : null;
    const seen = (px: number, py: number) => py >= 0 && py < h && px >= (spans ? spans[py * 2]! : 0) && px < (spans ? spans[py * 2 + 1]! : w);
    const right = Math.ceil(x + font.width(text)), bottom = y + font.height;
    if (seen(x, y) && seen(right, y) && seen(x, bottom) && seen(right, bottom)) return;
    const points = inkOf(font, fontName, text);
    let off = 0;
    for (let i = 0; i < points.length; i += 2) if (!seen(points[i]! + x, points[i + 1]! + y)) off++;
    const share = off / (points.length / 2);
    if (!(share >= LEAST_CUT && share <= LEFT_OFF_ON_PURPOSE)) return;
    const key = `${where} ${x},${y}`, was = this.onScreen.get(key);
    this.onScreen.set(key, { text, where, share, sinceUs: was?.sinceUs ?? nowUs, frame: this.frame });
  }

  frameStarts() {
    this.frame++;
  }

  frameEnds() {
    for (const [key, t] of this.onScreen) if (t.frame !== this.frame) this.onScreen.delete(key);
  }

  hidden() {
    this.onScreen.clear();
  }

  stuck(nowUs: number): string[] {
    const out: string[] = [];
    for (const [key, t] of this.onScreen) {
      if (nowUs - t.sinceUs < STILL_US) continue;
      this.onScreen.delete(key);
      if (this.told.has(t.where)) continue;
      this.told.add(t.where);
      out.push(`the edge of the screen cuts off ${Math.round(t.share * 100)}% of ${JSON.stringify(t.text)}, drawn at ${t.where}, and it stays there. Move it towards the middle, make it shorter or use a smaller font.`);
    }
    return out;
  }
}
