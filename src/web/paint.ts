import { roundSpans } from "../gfx/canvas.ts";
import type { Simulator } from "../sim/sim.ts";

const RIM_PX = 3;

// The simulator blacks out the pixels outside a round screen. Enlarged, that staircase shows inside the page's smooth
// edge, so each pixel just outside takes the colour of the nearest one inside.
function rimPixels(w: number, h: number): { at: number; from: number }[] {
  const spans = roundSpans(w, h), rim: { at: number; from: number }[] = [];
  const inside = (x: number, y: number) => x >= spans[y * 2]! && x < spans[y * 2 + 1]!;
  const cx = (w - 1) / 2, cy = (h - 1) / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const away = Math.hypot(x - cx, y - cy);
      if (inside(x, y) || away > w / 2 + RIM_PX) continue;
      for (let r = away; r > 0; r -= 0.5) {
        const nx = Math.round(cx + ((x - cx) * r) / away), ny = Math.round(cy + ((y - cy) * r) / away);
        if (!inside(nx, ny)) continue;
        rim.push({ at: y * w + x, from: ny * w + nx });
        break;
      }
    }
  }
  return rim;
}

let rim: { at: number; from: number }[] | null = null;

export function paintScreen(context: CanvasRenderingContext2D, sim: Simulator) {
  const { profile } = sim, { px, w, h } = sim.screenshot(), whole = w === profile.width && h === profile.height;
  const image = context.createImageData(w, h);
  const out = new Uint32Array(image.data.buffer);
  for (let i = 0; i < px.length; i++) {
    const c = px[i]!;
    out[i] = 0xff000000 | ((c & 255) << 16) | (c & 0xff00) | ((c >>> 16) & 255);
  }
  rim ??= profile.round ? rimPixels(profile.width, profile.height) : [];
  if (whole) for (const { at, from } of rim) out[at] = out[from]!;
  else context.clearRect(0, 0, profile.width, profile.height);
  context.putImageData(image, (profile.width - w) >> 1, (profile.height - h) >> 1);
}
