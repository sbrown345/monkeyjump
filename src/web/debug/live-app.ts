import type { Canvas } from "../../gfx/canvas.ts";
import type { Simulator } from "../../sim/sim.ts";
import type { BitmapNat } from "../../toybox/graphics.ts";
import type { BuildConstants } from "../constants.ts";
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

const ESCAPES: Record<string, string> = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f" };

function readLiteral(literal: string): unknown {
  if (/^["']/.test(literal)) return literal.slice(1, -1).replace(/\\(?:u([\da-f]{4})|(.))/gi, (_, code, char) => (code ? String.fromCharCode(parseInt(code, 16)) : ESCAPES[char] ?? char));
  if (/^(?:true|false|null)$/.test(literal)) return JSON.parse(literal);
  if (literal.startsWith(":")) return literal;
  const [, sign, digits, hex, kind] = /^(-?)((0x)[\da-f]+|[\d.]+(?:e[+-]?\d+)?)([ldf]?)$/i.exec(literal) ?? [], value = Number(digits) * (sign ? -1 : 1);
  if (Number.isNaN(value)) throw new Error(`mj can't read ${literal}`);
  if (/[ld]/i.test(kind!)) return value;
  return !hex && (kind || /[.e]/i.test(digits!)) ? Math.fround(value) : value | 0;
}

// The app's objects as JavaScript: fields by name, and Monkey C's numbers, lists and pictures as JavaScript's own.
export function liveApp(sim: Simulator, picture: (canvas: Canvas) => unknown, constants: BuildConstants = { found: [] }): LiveApp {
  const objects = new Map<MObj | MModule, object>();

  function open(v: MObj | MModule): object {
    const what = v instanceof MModule ? v.name : v.cls.name, removed = new Map<string, Set<string>>();
    if (v instanceof MModule) for (const [module, name, literal] of constants.found) if (module === v.path) removed.set(name, (removed.get(name) ?? new Set()).add(literal));
    const names = () => [...new Set([...placesIn(sim, v).map((p) => p.name), ...removed.keys()])];
    const has = (name: string) => removed.has(name) || !!member(sim, v, name);
    const get = (name: string) => {
      const place = member(sim, v, name);
      if (place) return read(place.get());
      const literals = [...removed.get(name) ?? []];
      if (literals.length > 1) throw new Error(`${what}.${name} is written as ${literals.join(" and as ")}, and the build doesn't say which one the app uses. Write it in the tab's file`);
      if (literals.length) return readLiteral(literals[0]!);
      throw new Error(`${what} has no ${name}. It has ${names().join(", ") || "no fields"}${names().some((n) => /^sym\d+$/.test(n)) ? ". This is a release build, which cuts names" : ""}${v instanceof MModule && constants.wrong ? `. ${constants.wrong}` : ""}`);
    };
    return new Proxy({}, {
      get: (_, name) => (typeof name === "string" ? get(name) : undefined),
      has: (_, name) => typeof name === "string" && has(name),
      ownKeys: names,
      getOwnPropertyDescriptor: (_, name) => (typeof name === "string" && has(name) ? { configurable: true, enumerable: true, value: get(name) } : undefined),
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
      const path = constants.found.find(([module]) => module.split("/").at(-1) === name)?.[0];
      const found = moduleNamed(sim, name) ?? (path && new MModule(name, path, null));
      if (!found) throw new Error(`the app has no module ${name}${constants.wrong ? `. ${constants.wrong}` : ""}`);
      return read(found);
    },
  };
}
