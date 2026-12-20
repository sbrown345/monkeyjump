import { toNum, type VM } from "../vm/vm.ts";
import { MObj, type Value } from "../vm/values.ts";

interface Box { x: number | null; y: number | null; width: number; height: number }
const FIELDS = ["x", "y", "width", "height"] as const;

export function installBoundingBox(vm: VM) {
  const BB = vm.nativeClass("Toybox.Graphics.BoundingBox");
  const ids = Object.fromEntries(FIELDS.map((k) => [k, vm.idOf(k)])) as Record<(typeof FIELDS)[number], number>;
  const field = (o: MObj, k: (typeof FIELDS)[number]): Value => (ids[k] >= 0 ? (o.f.get(ids[k]) ?? null) : ((o.nat as Box)[k] ?? null));
  const read = (self: Value): Box => {
    const o = self as MObj;
    const x = field(o, "x"), y = field(o, "y");
    return { x: x === null ? null : toNum(x), y: y === null ? null : toNum(y), width: toNum(field(o, "width")), height: toNum(field(o, "height")) };
  };
  const write = (self: Value, b: Box) => {
    const o = self as MObj;
    o.nat = b;
    for (const k of FIELDS) if (ids[k] >= 0) o.f.set(ids[k], b[k]);
    return null;
  };
  const whole = (v: Value): number => {
    if (typeof v !== "number") vm.throwException("Toybox.Lang.UnexpectedTypeException", "BoundingBox takes Number coordinates");
    return v;
  };
  const withPoint = (b: Box, px: number, py: number): Box => {
    if (b.x === null || b.y === null) return { x: px, y: py, width: 0, height: 0 };
    const x0 = Math.min(b.x, b.x + b.width, px), x1 = Math.max(b.x, b.x + b.width, px);
    const y0 = Math.min(b.y, b.y + b.height, py), y1 = Math.max(b.y, b.y + b.height, py);
    return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
  };
  const addCorners = (self: Value, x0: number, y0: number, x1: number, y1: number) => write(self, withPoint(withPoint(read(self), x0, y0), x1, y1));
  const N = (a: Value[], i: number) => whole(a[i] ?? null);

  vm.defFns(BB, {
    initialize: (_vm, self) => write(self, { x: null, y: null, width: 0, height: 0 }),
    reset: (_vm, self) => write(self, { x: null, y: null, width: 0, height: 0 }),
    valid: (_vm, self) => read(self).x !== null && read(self).y !== null,
    addPoint: (_vm, self, a) => write(self, withPoint(read(self), N(a, 0), N(a, 1))),
    addPoints: (_vm, self, a) => {
      let b = read(self);
      for (const p of (a[0] ?? []) as Value[][]) b = withPoint(b, whole(p[0] ?? null), whole(p[1] ?? null));
      return write(self, b);
    },
    addRectangle: (_vm, self, a) => addCorners(self, N(a, 0), N(a, 1), N(a, 0) + N(a, 2), N(a, 1) + N(a, 3)),
    addCircle: (_vm, self, a) => addCorners(self, N(a, 0) - N(a, 2), N(a, 1) - N(a, 2), N(a, 0) + N(a, 2), N(a, 1) + N(a, 2)),
    addEllipse: (_vm, self, a) => addCorners(self, N(a, 0) - N(a, 2), N(a, 1) - N(a, 3), N(a, 0) + N(a, 2), N(a, 1) + N(a, 3)),
    addBoundingBox: (_vm, self, a) => {
      const o = read(a[0] ?? null);
      return o.x === null || o.y === null ? null : addCorners(self, o.x, o.y, o.x + o.width, o.y + o.height);
    },
    includesPoint: (_vm, self, a) => {
      const b = read(self), px = N(a, 0), py = N(a, 1);
      if (b.x === null || b.y === null) return false;
      return px >= Math.min(b.x, b.x + b.width) && px <= Math.max(b.x, b.x + b.width) && py >= Math.min(b.y, b.y + b.height) && py <= Math.max(b.y, b.y + b.height);
    },
    expand: (_vm, self, a) => {
      const b = read(self), dx = N(a, 0), dy = N(a, 1);
      return b.x === null || b.y === null ? null : write(self, { x: b.x - dx, y: b.y - dy, width: b.width + 2 * dx, height: b.height + 2 * dy });
    },
    normalize: (_vm, self) => {
      const b = read(self);
      if (b.x === null || b.y === null) return null;
      return write(self, { x: Math.min(b.x, b.x + b.width), y: Math.min(b.y, b.y + b.height), width: Math.abs(b.width), height: Math.abs(b.height) });
    },
  });
}
