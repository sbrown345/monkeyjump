import type { Canvas } from "../../gfx/canvas.ts";
import type { Simulator } from "../../sim/sim.ts";
import type { BitmapNat } from "../../toybox/graphics.ts";
import { isStr, MChar, MDict, MDouble, MFloat, MLong, MModule, MObj, type Value } from "../../vm/values.ts";
import { member, moduleNamed, placesIn, text } from "./values.ts";

export interface LiveApp {
  app: unknown;
  view: unknown;
  views: unknown[];
  delegate: unknown;
  module(name: string): unknown;
}

function readOnly(): never {
  throw new Error("a tab can only read the app. Change a value in Application or the Console");
}

// The app's objects as JavaScript: fields by name, and Monkey C's numbers, lists and pictures as JavaScript's own.
export function liveApp(sim: Simulator, picture: (canvas: Canvas) => unknown): LiveApp {
  const objects = new Map<MObj | MModule, object>();

  function open(v: MObj | MModule): object {
    const what = v instanceof MModule ? v.name : v.cls.name, names = () => placesIn(sim, v).map((p) => p.name);
    return new Proxy({}, {
      get(_, name) {
        if (typeof name === "symbol") return undefined;
        const place = member(sim, v, name);
        if (!place) throw new Error(`${what} has no ${name}. It has ${names().join(", ") || "no fields"}${names().some((n) => /^sym\d+$/.test(n)) ? ". This is a release build, which cuts names" : ""}`);
        return read(place.get());
      },
      has: (_, name) => typeof name === "string" && !!member(sim, v, name),
      ownKeys: names,
      getOwnPropertyDescriptor: (_, name) => (typeof name === "string" && member(sim, v, name) ? { configurable: true, enumerable: true, value: read(member(sim, v, name)!.get()) } : undefined),
      set: readOnly,
      deleteProperty: readOnly,
    });
  }

  function read(v: Value, within = new Map<Value, unknown>()): unknown {
    if (v === null || typeof v === "number" || typeof v === "boolean") return v;
    if (isStr(v)) return String(v);
    if (v instanceof MFloat || v instanceof MDouble) return v.v;
    if (v instanceof MLong) return Number(v.v);
    if (v instanceof MChar) return String.fromCodePoint(v.c);
    if (v instanceof Uint8Array) return v.slice();
    if (within.has(v)) return within.get(v);
    if (Array.isArray(v)) {
      const list: unknown[] = [];
      within.set(v, list);
      for (const x of v) list.push(read(x, within));
      return list;
    }
    if (v instanceof MDict) {
      const map = new Map<unknown, unknown>();
      within.set(v, map);
      for (const [k, x] of v.entries()) map.set(read(k, within), read(x, within));
      return map;
    }
    if (v instanceof MObj) {
      const nat = (v.nat?.ref?.nat ?? v.nat) as Partial<BitmapNat> | undefined;
      if (nat?.canvas && nat.kind) return picture(nat.canvas);
    }
    if (v instanceof MObj || v instanceof MModule) {
      if (!objects.has(v)) objects.set(v, open(v));
      return objects.get(v);
    }
    return text(sim, v);
  }

  const top = sim.views.at(-1);
  return {
    app: read(sim.app as Value), view: read(top?.view ?? null), views: sim.views.map((v) => read(v.view)), delegate: read(top?.delegate ?? null),
    module(name) {
      const found = moduleNamed(sim, name);
      if (!found) throw new Error(`the app has no module ${name}`);
      return read(found);
    },
  };
}
