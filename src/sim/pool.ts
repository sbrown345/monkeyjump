import type { Canvas } from "../gfx/canvas.ts";

export const POOL_FULL = "The requested memory could not be allocated from the graphics memory pool";

const ROW_ALIGN = 64;
const SURFACE_HEADER = 136;

export function surfaceBytes(w: number, h: number, bits: number, paletteBytes = 0): number {
  return SURFACE_HEADER + Math.ceil((w * bits) / 8 / ROW_ALIGN) * ROW_ALIGN * h + paletteBytes;
}

// Decoded resource bitmaps, least recently drawn first. The fenix 9 Pro keeps one, held or dropped, until something
// else needs the room (MJ Pool's holdBand, Film Lab's CAP runs). Both runs fit eviction by last draw or by first
// draw; by last draw is mj's assumption, because the one bitmap that survived MJ Pool's evictOrder had been redrawn.
export class DecodedImages {
  bytes = 0;
  private images = new Map<Canvas, number>();

  draw(image: Canvas, bytes: number): "cached" | "evicted" | "new" {
    const cached = this.images.delete(image);
    this.images.set(image, bytes);
    if (cached) return "cached";
    this.bytes += bytes;
    const evicted = image.evictedFromPool;
    image.evictedFromPool = false;
    return evicted ? "evicted" : "new";
  }

  has(image: Canvas): boolean {
    return this.images.has(image);
  }

  shrinkTo(room: number, locked: ReadonlyMap<object, number>, drawn?: Canvas): void {
    for (const [image, bytes] of this.images) {
      if (this.bytes <= room) return;
      if (image === drawn || locked.has(image)) continue;
      this.images.delete(image);
      this.bytes -= bytes;
      image.evictedFromPool = true;
    }
  }
}

// Pretends the pool has no room for one BufferedBitmap: the one with this number since launch, or the first one made
// from this call stack. With neither, it only notes where each one is made.
export class FullPool {
  made = 0;
  refused: { n: number; at: string } | undefined;
  readonly sites = new Map<string, number>();
  constructor(private readonly at?: number | string) {}

  refuses(stack: () => string[]): boolean {
    const n = ++this.made;
    if (typeof this.at === "number" && n !== this.at) return false;
    const at = stack().join(" < ");
    if (!this.sites.has(at)) this.sites.set(at, n);
    if (this.refused || (n !== this.at && at !== this.at)) return false;
    this.refused = { n, at };
    return true;
  }
}
