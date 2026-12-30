import { Canvas, roundSpans } from "../gfx/canvas.ts";
import type { Font } from "../gfx/font.ts";
import { Raster } from "../gfx/raster.ts";

const STILL_US = 1_000_000;
const LEAST_CUT = 0.02, LEFT_OFF_ON_PURPOSE = 0.98, LEAST_LEFT_UNCOVERED = 0.25;
const SOLID_ALPHA = 128, OPAQUE = 255, MARGIN_PX = 8;

interface Drawn {
  font: Font;
  text: string;
  color: number;
  x: number;
  y: number;
  where: string;
  /** What stays the same while a number in the text changes: the point the app passed, not the left edge. */
  anchor: string;
}
interface Candidate extends Drawn { sinceUs: number; frame: number }
export interface Screen { canvas: Canvas; round: boolean; channelBits: readonly number[] | undefined; hasPixels: boolean }

const visibleOn = ({ canvas: { w, h }, round }: Screen) => {
  const spans = round && w === h ? roundSpans(w, h) : null;
  return (x: number, y: number) => y >= 0 && y < h && x >= (spans ? spans[y * 2]! : 0) && x < (spans ? spans[y * 2 + 1]! : w);
};

/** How much of the text is off the screen, or 0 when something drawn later covers the rest of it. */
function shareCut(t: Drawn, screen: Screen): number {
  const { canvas } = screen, visible = visibleOn(screen);
  const ink = new Canvas(Math.ceil(t.font.width(t.text)) + 2 * MARGIN_PX, t.font.height + 2 * MARGIN_PX, true);
  t.font.draw(new Raster(ink), MARGIN_PX, MARGIN_PX, t.text, 0xffffffff);
  const sameColor = (p: number) => [16, 8, 0].every((shift, i) => Math.abs(((p >>> shift) & 255) - ((t.color >>> shift) & 255)) <= 256 >> (screen.channelBits?.[i] ?? 8));
  let all = 0, off = 0, opaque = 0, uncovered = 0;
  for (let i = 0; i < ink.px.length; i++) {
    const alpha = ink.px[i]! >>> 24;
    if (alpha <= SOLID_ALPHA) continue;
    const x = t.x + (i % ink.w) - MARGIN_PX, y = t.y + Math.floor(i / ink.w) - MARGIN_PX;
    all++;
    if (!visible(x, y)) off++;
    else if (alpha === OPAQUE) {
      opaque++;
      if (sameColor(canvas.px[y * canvas.w + x]!)) uncovered++;
    }
  }
  return screen.hasPixels && uncovered < opaque * LEAST_LEFT_UNCOVERED ? 0 : off / all;
}

/** Finds text that stays in one place, partly off the visible screen. Text that scrolls past the edge moves, so it is left out. */
export class CutTexts {
  private onScreen = new Map<string, Candidate>();
  private told = new Set<string>();
  private frame = 0;

  drawn(t: Omit<Drawn, "where">, whereNow: () => string, screen: Screen, clip: { x0: number; y0: number; xEnd: number; yEnd: number }, nowUs: number) {
    const { w, h } = screen.canvas, right = Math.ceil(t.x + t.font.width(t.text)), bottom = t.y + t.font.height, visible = visibleOn(screen);
    if (visible(t.x, t.y) && visible(right, t.y) && visible(t.x, bottom) && visible(right, bottom)) return;
    const clipCutsIt = clip.x0 > Math.max(0, t.x) || clip.y0 > Math.max(0, t.y) || clip.xEnd < Math.min(w, right) || clip.yEnd < Math.min(h, bottom);
    if (clipCutsIt || !t.text.trim()) return;
    const where = whereNow(), key = `${where} ${t.anchor}`;
    if (this.told.has(where)) return;
    this.onScreen.set(key, { ...t, where, sinceUs: this.onScreen.get(key)?.sinceUs ?? nowUs, frame: this.frame });
  }

  frameStarts() {
    this.frame++;
  }

  cleared() {
    for (const t of this.onScreen.values()) t.frame = this.frame - 1;
  }

  frameEnds() {
    for (const [key, t] of this.onScreen) if (t.frame !== this.frame) this.onScreen.delete(key);
  }

  hidden() {
    this.onScreen.clear();
  }

  stuck(nowUs: number, screen: () => Screen): string[] {
    const out: string[] = [];
    for (const t of this.onScreen.values()) {
      if (nowUs - t.sinceUs < STILL_US || this.told.has(t.where)) continue;
      t.sinceUs = nowUs;
      const share = shareCut(t, screen());
      if (!(share >= LEAST_CUT && share <= LEFT_OFF_ON_PURPOSE)) continue;
      this.told.add(t.where);
      out.push(`the edge of the screen cuts off ${Math.round(share * 100)}% of ${JSON.stringify(t.text)}, drawn at ${t.where}, and it stays there. Move it towards the middle, make it shorter or use a smaller font.`);
    }
    return out;
  }
}
