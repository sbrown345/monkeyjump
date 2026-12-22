import type { Canvas } from "../../gfx/canvas.ts";
import { surfaceBytes } from "../../sim/pool.ts";
import type { Simulator } from "../../sim/sim.ts";
import type { BitmapNat } from "../../toybox/graphics.ts";
import { isFn, MClass, MDict, MMethod, MModule, MObj, type Value } from "../../vm/values.ts";
import { plain } from "../../sim/debug.ts";

export interface HeldBitmap {
  nat: BitmapNat;
  holder: string;
  at: string;
  bytes: number;
}

export function heldBitmaps(sim: Simulator): Map<Canvas, HeldBitmap> {
  const { vm } = sim, out = new Map<Canvas, HeldBitmap>(), seen = new Set<object>();
  const decoded = (sim as unknown as { decodedImages: { images?: Map<Canvas, number> } }).decodedImages?.images;
  const queue: { v: unknown; holder: string; at: string }[] = [];
  const push = (v: unknown, holder: string, at = "") => { if (typeof v === "object" && v !== null) queue.push({ v, holder, at }); };
  push(sim.app, "app");
  for (const { view, delegate } of sim.views) { push(view, "view"); push(delegate, "delegate"); }
  for (const c of vm.classByOffset.values()) for (const [k, v] of c.members) if (!isFn(v)) push(v, `${c.name}.${plain(vm.symName(k))}`);
  for (const m of vm.moduleByOffset.values()) for (const [k, v] of m.members) if (!isFn(v)) push(v, `${m.name}.${plain(vm.symName(k))}`);
  for (let i = 0; i < queue.length; i++) {
    const { v, holder, at } = queue[i]!;
    if (seen.has(v as object) || v instanceof MClass || v instanceof MModule) continue;
    seen.add(v as object);
    if (Array.isArray(v)) v.forEach((x: Value, n) => push(x, holder, `${at}[${n}]`));
    else if (v instanceof MDict) for (const [k, x] of v.entries()) push(x, holder, `${at}[${vm.str(k)}]`);
    else if (v instanceof MMethod) push(v.self, holder, at);
    else if (v instanceof MObj) {
      const nat = v.nat as (Partial<BitmapNat> & { ref?: unknown; poolBytes?: number }) | undefined;
      if (nat?.canvas && nat.kind && !out.has(nat.canvas)) {
        const { canvas } = nat;
        out.set(canvas, { nat: nat as BitmapNat, holder, at, bytes: nat.poolBytes ?? decoded?.get(canvas) ?? surfaceBytes(canvas.w, canvas.h, nat.paletted ? nat.bpp ?? 8 : 16) });
      }
      if (nat?.ref) push(nat.ref, holder, at);
      for (const [k, x] of v.f) push(x, `${v.cls.name}.${plain(vm.symName(k))}`);
    }
  }
  return out;
}
