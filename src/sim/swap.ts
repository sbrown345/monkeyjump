// Puts another build's code and resources into a running app, between two callbacks. Everything the app holds stays.

import { instructionSize } from "../prg/disasm.ts";
import { type ClassDef, codePc, type LineEntry, type LocalVar, type Prg, SPACE, space, VT } from "../prg/reader.ts";
import { isFn, isStr, MChar, MClass, MDict, MDouble, MFloat, MLong, MModule, MObj, MResourceId, MStaticSelf, MSym, type Fn, type Value } from "../vm/values.ts";
import { OP, VM, type Worn } from "../vm/vm.ts";
import type { Canvas } from "../gfx/canvas.ts";
import type { BitmapNat } from "../toybox/graphics.ts";
import { jsonPayload, layOutResources, RES_TYPE, type ResourceLayout, resourceTables } from "./resources.ts";
import type { Anchors } from "./saved-state.ts";
import { propertyDefaults } from "./settings.ts";
import type { Simulator } from "./sim.ts";
import { leftAlone, shapeOf } from "./snapshot.ts";

const FIRST_API_SYMBOL = 0x800000;
const REZ = /^globals\/(?:([^/]+)\/)?Rez(?:\/|$)/;
const NOT_THE_APPS = new Set(["born", "identities", "leaks", "debug", "frames", "log", "reportedWarnings", "webLog", "sounds", "group", "classByOffset", "moduleByOffset", "moduleByPath", "globals", "staticsByPath"]);

// The build can't go into the running app. The message ends a sentence that starts with "because".
export class CannotSwap extends Error {}

export interface BuildCode { prg: Uint8Array; lines?: LineEntry[]; locals?: LocalVar[] }

const readable = (path: string) => path.replace(/^globals\//, "").replace(/^globals$/, "").replace(/<[^<>]*<>([^<>]*)>/g, "$1").replaceAll("/", ".");
const PRIVATE_NAME = /^<.*<>(.*)>$/;

function eachInstruction(code: Uint8Array, from: number, to: number, see: (op: number, pc: number) => void) {
  for (let pc = from; pc < to; pc += instructionSize(code[pc]!)) see(code[pc]!, pc);
}

const SYMBOLS_AT = new Map<number, number[]>([[OP.PUSHSYM, [1]], [OP.FIND, [1]], [OP.GETFIELDK, [1]], [OP.FINDFIELD, [1, 5]], [OP.GETLOCALFIELD, [2]]]);

// The compiler numbers an app's names afresh in every build.
function renumber(next: Prg, running: Prg): Prg {
  let last = 0;
  for (const id of running.symbols.keys()) if (id < FIRST_API_SYMBOL && id > last) last = id;
  const renumbered = new Map<number, number>(), symbols = new Map(running.symbols), symbolIds = new Map(running.symbolIds);
  for (const [id, name] of next.symbols) {
    const known = running.symbolIds.get(name);
    if (id >= FIRST_API_SYMBOL) {
      if (known !== undefined && known !== id && next.symbolIds.get(name) === id) throw new CannotSwap("it was built with another version of Garmin's SDK");
      if (known === undefined && !name.startsWith("Toybox_")) throw new CannotSwap(`it uses ${name}, which the running app can't be given`);
      if (known === undefined) { symbols.set(id, name); symbolIds.set(name, id); }
      continue;
    }
    const to = known ?? ++last;
    if (known === undefined) { symbols.set(to, name); symbolIds.set(name, to); }
    if (to !== id) renumbered.set(id, to);
  }
  const sym = (id: number) => {
    if (id && !next.symbols.has(id)) throw new CannotSwap("the build doesn't say what its names are");
    return renumbered.get(id) ?? id;
  };
  const code = next.code.slice(), dv = new DataView(code.buffer);
  eachInstruction(code, 0, code.length, (op, pc) => {
    for (const at of SYMBOLS_AT.get(op) ?? []) if (pc + at + 4 <= code.length) dv.setUint32(pc + at, renumbered.get(dv.getUint32(pc + at)) ?? dv.getUint32(pc + at));
  });
  const classdefs = new Map<number, ClassDef>();
  for (const [off, cd] of next.classdefs) {
    const fields = cd.fields.map((f) => ({ ...f, sym: sym(f.sym), value: f.type === VT.SYMBOL || (f.type === VT.MODULE && f.flags !== 0) ? sym(f.value) : f.value }));
    classdefs.set(off, { ...cd, staticsSym: sym(cd.staticsSym), parentModuleSym: sym(cd.parentModuleSym), moduleSym: sym(cd.moduleSym), fields });
  }
  return {
    ...next, code, classdefs, symbols, symbolIds, renumbered,
    linkTable: next.linkTable.map((l) => ({ moduleSym: sym(l.moduleSym), classSym: sym(l.classSym) })),
    entryPoints: next.entryPoints.map((e) => ({ ...e, moduleSym: sym(e.moduleSym), classSym: sym(e.classSym), labelSym: sym(e.labelSym) })),
  };
}

type Start = { value: Value; make?: () => Value; piece?: Uint8Array };
interface Part {
  of: MClass | MModule;
  about: "module" | "statics" | "objects";
  starts: Map<number, Start>;
  unsure: string | null; // set when the code that sets the starts couldn't be told apart
}

class Build {
  readonly classes = new Map<string, MClass>();
  readonly parts = new Map<string, Part>();
  readonly fns = new Map<string, Fn>();
  private ends: number[];
  private mentions = new Map<Fn, Map<number, boolean>>();

  constructor(readonly vm: VM) {
    const { prg } = vm, starts = [prg.code.length, prg.extCodeBase ?? 0];
    for (const cd of prg.classdefs.values()) for (const f of cd.fields) if (f.type === VT.METHOD && [SPACE.CODE, SPACE.EXT_CODE].includes(space(f.value) as 1)) starts.push(codePc(prg, f.value));
    this.ends = [...new Set(starts)].sort((a, b) => a - b);
    for (const m of vm.moduleByOffset.values()) this.see(m, "module", m.members, m.init);
    for (const c of vm.classByOffset.values()) {
      if (c.path.includes("class@") || this.classes.has(c.path)) throw new CannotSwap("the build has a class without a name of its own");
      this.classes.set(c.path, c);
      this.see(c, "statics", new Map([...c.members, ...c.statics]), c.staticInit);
      this.see(c, "objects", new Map(c.ownInstanceFields.map((f) => [f.sym, f.make()])), c.init);
      for (const { sym, make } of c.ownInstanceFields) { const start = this.parts.get(`objects ${c.path}`)!.starts.get(sym); if (start && !start.piece) start.make = make; }
      if (c.staticInit) this.fns.set(`${c.path} <statics>`, c.staticInit);
    }
  }

  private see(of: MClass | MModule, about: Part["about"], held: Map<number, Value | Fn>, init: Fn | null) {
    const part: Part = { of, about, starts: new Map(), unsure: null }, table = REZ.exec(of.path);
    for (const [sym, v] of held) {
      if (isFn(v)) this.fns.set(`${of.path} ${of instanceof MClass && of.statics.get(sym) === v ? "static " : ""}${this.vm.symName(sym)}`, v);
      else if (!table) part.starts.set(sym, { value: v });
    }
    if (init && init.pc >= 0 && !table) this.readInit(part, init);
    this.parts.set(`${about} ${of.path}`, part);
  }

  // <init> is the parent's <init>, then `self.X = expression` for each X that isn't a plain literal.
  private readInit(part: Part, init: Fn) {
    const { code, dv } = this.vm, end = this.endOf(init);
    let from = -1, sym = -1, before = -1;
    eachInstruction(code, init.pc, end, (op, pc) => {
      if (from < 0) {
        if (op === OP.SELF || op === OP.PUSHSELF) from = pc;
      } else if (sym < 0) {
        if (op !== OP.PUSHSYM) part.unsure ??= "its starting values are set in a way mj can't take apart";
        sym = dv.getUint32(pc + 1);
      } else if (op === OP.SETFIELD) {
        part.starts.set(sym, { value: null, piece: code.slice(from, pc + 1) });
        from = sym = -1;
      }
      before = op;
    });
    if (from >= 0 || before !== OP.RETURN) part.unsure ??= "its starting values are set in a way mj can't take apart";
  }

  endOf(fn: Fn): number { return this.ends.find((end) => end > fn.pc)!; }

  namesIn(fn: Fn): Map<number, boolean> {
    let names = this.mentions.get(fn);
    if (names) return names;
    names = new Map();
    const { code, dv } = this.vm;
    if (fn.pc >= 0) eachInstruction(code, fn.pc, this.endOf(fn), (op, pc) => {
      for (const at of SYMBOLS_AT.get(op) ?? []) names!.set(dv.getUint32(pc + at), op === OP.PUSHSYM || !!names!.get(dv.getUint32(pc + at)));
    });
    this.mentions.set(fn, names);
    return names;
  }
}

type Code = Pick<VM, "prg" | "code" | "dv" | "container">;

function sameCode(va: Code, aFrom: number, aEnd: number, vb: Code, bFrom: number, bEnd: number): boolean {
  if (aEnd - aFrom !== bEnd - bFrom) return false;
  const text = (vm: Code, pc: number) => vm.prg.strings.get(vm.dv.getUint32(pc + 1) & 0xffffff);
  let same = true;
  eachInstruction(va.code, aFrom, aEnd, (op, pc) => {
    const at = pc - aFrom + bFrom;
    if (!same || vb.code[at] !== op) { same = false; return; }
    if (op === OP.NEWSTRING) same = text(va, pc) === text(vb, at);
    else if (op === OP.PUSHARRAY || op === OP.PUSHBYTES || op === OP.PUSHDICT) same = sameValue(va.container(va.dv.getUint32(pc + 1) & 0xffffff), vb.container(vb.dv.getUint32(at + 1) & 0xffffff));
    else if (op === OP.GOTOFAR) same = codePc(va.prg, va.dv.getUint32(pc + 1)) - aFrom === codePc(vb.prg, vb.dv.getUint32(at + 1)) - bFrom;
    else for (let i = 1; i < instructionSize(op) && same; i++) same = va.code[pc + i] === vb.code[at + i];
  });
  return same && caught(va.prg, aFrom, aEnd) === caught(vb.prg, bFrom, bEnd);
}

const caught = (prg: Prg, from: number, end: number) => prg.exceptions.filter((e) => e.handler >= from && e.handler < end).map((e) => [e.tryBegin - from, e.tryEnd - from, e.handler - from]).join(";");

function sameValue(a: Value, b: Value): boolean {
  if (Object.is(a, b)) return true;
  if (isStr(a)) return isStr(b) && String(a) === String(b);
  if (a instanceof MFloat) return b instanceof MFloat && Object.is(a.v, b.v);
  if (a instanceof MDouble) return b instanceof MDouble && Object.is(a.v, b.v);
  if (a instanceof MLong) return b instanceof MLong && a.v === b.v;
  if (a instanceof MChar) return b instanceof MChar && a.c === b.c;
  if (a instanceof MSym) return b instanceof MSym && a.id === b.id;
  if (a instanceof MResourceId) return b instanceof MResourceId && a.id === b.id;
  if (a instanceof MClass || a instanceof MModule) return (b instanceof MClass || b instanceof MModule) && a.path === b.path;
  if (a instanceof Uint8Array) return b instanceof Uint8Array && a.length === b.length && a.every((v, i) => v === b[i]);
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => sameValue(v as Value, b[i] as Value));
  if (a instanceof MDict) return b instanceof MDict && a.size === b.size && sameValue([...a.entries()].flat() as Value, [...b.entries()].flat() as Value);
  return false;
}

const PLAIN_OPS = new Set<number>([
  OP.SELF, OP.PUSHSELF, OP.PUSHSYM, OP.SETFIELD, OP.NEWARRAY, OP.NEWBYTES, OP.NEWDICT, OP.DUP, OP.SETINDEX, OP.SETINDEXKEEP, OP.NEWSTRING, OP.PUSHARRAY, OP.PUSHBYTES, OP.PUSHDICT,
  OP.PUSHINT, OP.PUSHINT0, OP.PUSHINT8, OP.PUSHINT16, OP.PUSHINT24, OP.PUSHFLOAT, OP.PUSHFLOAT0, OP.PUSHLONG, OP.PUSHLONG0, OP.PUSHDOUBLE, OP.PUSHDOUBLE0, OP.PUSHCHAR, OP.PUSHBOOL, OP.PUSHTRUE, OP.PUSHFALSE, OP.PUSHNULL,
  OP.ADD, OP.SUB, OP.MUL, OP.DIV, OP.MOD, OP.AND, OP.OR, OP.XOR, OP.SHL, OP.SHR, OP.NOT,
]);

// A new copy of a starting value, or undefined when only running the app could tell.
function startOf(build: Build, start: Start, sym: number): Value | undefined {
  if (!start.piece) return start.make ? start.make() : start.value;
  let plain = true;
  eachInstruction(start.piece, 0, start.piece.length, (op) => { plain &&= PLAIN_OPS.has(op); });
  if (!plain) return undefined;
  const scratch = new MModule("", "", null);
  scratch.members.set(sym, null);
  build.vm.runPiece(start.piece, scratch);
  return scratch.members.get(sym) as Value;
}

function sameStart(was: Build, a: Start, is: Build, b: Start): boolean {
  if (!a.piece || !b.piece) return !a.piece && !b.piece && sameValue(a.value, b.value);
  const alone = (vm: VM, piece: Uint8Array): Code => ({ prg: { ...vm.prg, exceptions: [] }, code: piece, dv: new DataView(piece.buffer), container: (off) => vm.container(off) });
  return sameCode(alone(was.vm, a.piece), 0, a.piece.length, alone(is.vm, b.piece), 0, b.piece.length);
}

interface Live {
  objects: MObj[];
  classes: Set<object>;
  methods: Set<Fn>;
  resources: Map<number, string>;
  texts: Set<string>;
  inBuffers: boolean;
  holders: Map<object, object[]>;
}

function lookAt(sim: Simulator): Live {
  const live: Live = { objects: [], classes: new Set(), methods: new Set(), resources: new Map(), texts: new Set(), inBuffers: false, holders: new Map() };
  const seen = new Set<object>(), queue: object[] = [];
  const visit = (v: unknown, holder: object) => {
    if (typeof v === "string") { live.texts.add(v); return; }
    if (typeof v !== "object" || v === null) return;
    if (Array.isArray(v) || v instanceof MDict || v instanceof String || v instanceof Uint8Array) {
      const holders = live.holders.get(v);
      if (holders) holders.push(holder);
      else live.holders.set(v, [holder]);
    }
    if (seen.has(v)) return;
    seen.add(v);
    if (v instanceof String) live.texts.add(String(v));
    else if (v instanceof MResourceId) live.resources.set(v.id, v.name);
    else if (v instanceof MStaticSelf) live.classes.add(v.cls);
    else if (v instanceof MClass || v instanceof MModule) live.classes.add(v);
    else if (isFn(v as Value)) live.methods.add(v as unknown as Fn);
    else {
      if (v instanceof MObj) { live.objects.push(v); live.classes.add(v.cls); }
      if ((v as Partial<BitmapNat>).kind === "buffered") live.inBuffers = true;
      queue.push(v);
    }
  };
  for (const of of [...sim.vm.moduleByOffset.values(), ...sim.vm.classByOffset.values()]) {
    if (REZ.test(of.path)) continue;
    for (const held of of instanceof MClass ? [of.members, of.statics] : [of.members]) for (const v of held.values()) if (!isFn(v) && !(v instanceof MClass) && !(v instanceof MModule)) visit(v, of);
  }
  visit(sim, sim);
  for (let i = 0; i < queue.length; i++) {
    const o = queue[i]!, shape = shapeOf(o);
    if (shape === "leaf" || shape === "typed") continue;
    if (shape === "list" || shape === "set") for (const v of o as Iterable<unknown>) visit(v, o);
    else if (shape === "map") for (const [k, v] of o as Map<unknown, unknown>) { visit(k, o); visit(v, o); }
    else {
      const skip = leftAlone(o), app = o === sim || o === sim.vm;
      for (const k of Object.keys(o)) if (!skip.has(k) && !(app && NOT_THE_APPS.has(k))) visit((o as Record<string, unknown>)[k], o);
    }
  }
  return live;
}

const partsOf = (v: Value, into = new Set<object>()): Set<object> => {
  if (typeof v !== "object" || v === null || into.has(v)) return into;
  if (Array.isArray(v)) { into.add(v); for (const x of v) partsOf(x as Value, into); }
  else if (v instanceof MDict) { into.add(v); for (const [k, x] of v.entries()) { partsOf(k as Value, into); partsOf(x as Value, into); } }
  else if (v instanceof String || v instanceof Uint8Array) into.add(v);
  return into;
};

const lengthOf = (v: Value[] | MDict) => (v instanceof MDict ? `{${v.size}` : `[${v.length}`);

function textOf(v: Value): string {
  if (Array.isArray(v)) return `${lengthOf(v)}:${v.map((x) => textOf(x as Value)).join()}]`;
  if (v instanceof MDict) return `${lengthOf(v)}:${[...v.entries()].map(([k, x]) => `${textOf(k as Value)}=${textOf(x as Value)}`).join()}}`;
  if (isStr(v)) return JSON.stringify(String(v));
  if (v instanceof MFloat || v instanceof MDouble || v instanceof MLong) return `${v.constructor.name}${v.v}`;
  return v instanceof MSym ? `:${v.id}` : v instanceof MChar ? `'${v.c}` : String(v);
}

function containerParts(v: Value): Set<string> {
  return new Set([...partsOf(v)].filter((part) => Array.isArray(part) || part instanceof MDict).map((part) => textOf(part as Value)));
}

class Changes {
  private live: Live;
  private work: (() => void)[] = [];
  private newStarts = new Map<number, string>();
  private keys = new Map<Fn, string>();
  private running = new Map<string, MClass | MModule>();

  constructor(private sim: Simulator, private was: Build, private is: Build, private res: ResourceLayout) {
    this.live = lookAt(sim);
    for (const of of [...sim.vm.moduleByOffset.values(), ...sim.vm.classByOffset.values()]) {
      this.running.set(of.path, of);
      for (const [held, kind] of of instanceof MClass ? [[of.members, ""], [of.statics, "static "]] as const : [[of.members, ""]] as const) for (const [sym, v] of held) if (isFn(v)) this.keys.set(v, `${of.path} ${kind}${sim.vm.symName(sym)}`);
    }
  }

  plan(): (() => void)[] {
    this.checkGone();
    for (const [key, part] of this.was.parts) this.comparePart(part, this.is.parts.get(key));
    this.checkSetUp();
    this.compareResources();
    return this.work;
  }

  private name(of: { path: string }, sym?: number) {
    return [readable(of.path), sym === undefined ? "" : this.is.vm.symName(sym).replace(PRIVATE_NAME, "$1")].filter(Boolean).join(".");
  }

  private objectsOf(cls: MClass): MObj[] { return this.live.objects.filter((o) => o.cls.isSubclassOf(cls)); }

  private checkGone() {
    for (const [path, of] of this.running) {
      const now = of instanceof MClass ? this.is.classes.get(path) : this.is.parts.has(`module ${path}`);
      if (!now && this.live.classes.has(of)) throw new CannotSwap(`the game still uses ${this.name(of)}, and the edit took it away`);
      if (!(of instanceof MClass) || !(now instanceof MClass)) continue;
      if (of.parent?.path !== now.parent?.path && this.objectsOf(of).length) throw new CannotSwap(`${this.name(of)} extends another class now, and the game already has one`);
    }
    for (const fn of this.live.methods) {
      const key = this.keys.get(fn);
      if (key && !this.is.fns.has(key)) throw new CannotSwap(`the game is still going to call ${this.told(key)}, and the edit took it away`);
    }
  }

  private told(key: string) {
    const at = key.indexOf(" "), name = key.slice(at + 1).replace(/^static /, "").replace(PRIVATE_NAME, "$1");
    return [readable(key.slice(0, at)), name].filter(Boolean).join(".");
  }

  private holders({ of, about }: Part): { held: Map<number, unknown>; holder: object }[] {
    const running = this.running.get(of.path);
    if (about === "objects") return this.objectsOf(running as MClass).map(({ f }) => ({ held: f, holder: f }));
    if (running instanceof MModule) return running.initialized ? [{ held: running.members, holder: running }] : [];
    return running instanceof MClass && running.staticsUsed ? [{ held: running.statics, holder: running }] : [];
  }

  private comparePart(was: Part, is: Part | undefined) {
    if (!is) return;
    if (REZ.test(was.of.path)) return this.compareStyles(was.of, is.of);
    const holders = this.holders(was);
    if (!holders.length) {
      const running = this.running.get(was.of.path)!;
      if (was.about !== "objects") this.work.push(() => {
        const held = running instanceof MClass ? running.statics : running.members;
        for (const sym of was.starts.keys()) if (!is.starts.has(sym)) held.delete(sym);
        for (const [sym, start] of is.starts) if (held.has(sym) && start.value !== null) held.set(sym, start.value);
      });
      return;
    }
    const inits = [was, is].map(({ of, about }) => (about === "statics" ? (of as MClass).staticInit : of.init));
    if ((was.unsure ?? is.unsure) && !this.sameFn(inits[0], inits[1])) throw new CannotSwap(`${this.name(was.of)} is already set up, and ${was.unsure ?? is.unsure}`);
    for (const [sym, start] of is.starts) {
      const before = was.starts.get(sym);
      if (!before) this.add(is, sym, start, holders);
      else if (!sameStart(this.was, before, this.is, start)) this.change(is, sym, before, start, holders);
    }
    for (const sym of was.starts.keys()) if (!is.starts.has(sym)) this.work.push(() => { for (const { held } of holders) held.delete(sym); });
  }

  private freshStart({ of }: Part, sym: number, start: Start): () => Value {
    if (startOf(this.is, start, sym) === undefined) throw new CannotSwap(`${this.name(of, sym)} is new or starts another way, and only running the game from the start can work out its value`);
    return () => startOf(this.is, start, sym)!;
  }

  private add(part: Part, sym: number, start: Start, holders: { held: Map<number, unknown> }[]) {
    const fresh = this.freshStart(part, sym, start);
    for (const { held } of holders) if (part.about === "objects" && held.has(sym)) throw new CannotSwap(`${this.name(part.of, sym)} has the name of something its parent class already has`);
    this.work.push(() => { for (const { held } of holders) held.set(sym, fresh()); });
  }

  private change(part: Part, sym: number, before: Start, start: Start, holders: { held: Map<number, unknown>; holder: object }[]) {
    const name = this.name(part.of, sym), old = startOf(this.was, before, sym), fresh = this.freshStart(part, sym, start);
    this.newStarts.set(sym, name);
    for (const build of [this.was, this.is]) for (const [key, fn] of build.fns) {
      if (!/ (static )?<(init|statics)>$/.test(key) && build.namesIn(fn).get(sym)) throw new CannotSwap(`${name} starts with another value now, and the game can have changed it since`);
    }
    for (const { held, holder } of holders) {
      const value = held.get(sym) as Value, pieces = partsOf(value);
      if (old === undefined || !sameValue(value, old)) throw new CannotSwap(`${name} starts with another value now, and the game has changed it since`);
      for (const piece of pieces) {
        const others = (this.live.holders.get(piece) ?? []).filter((h) => !pieces.has(h));
        if (others.length > (piece === value ? 1 : 0) || others.some((h) => h !== holder)) throw new CannotSwap(`${name} changed, and the game still holds a part of the old one`);
      }
    }
    this.work.push(() => { for (const { held } of holders) held.set(sym, fresh()); });
  }

  private compareStyles(was: MClass | MModule, is: MClass | MModule) {
    if (!was.path.includes("/Styles")) return;
    for (const [sym, v] of is.members) if (!isFn(v) && was.members.has(sym) && !sameValue(was.members.get(sym) as Value, v as Value)) throw new CannotSwap(`the layout style ${this.name(is, sym)} changed`);
  }

  private sameFn(a: Fn | null | undefined, b: Fn | null | undefined): boolean {
    if (!a || !b) return !a && !b;
    if (a.pc < 0 || b.pc < 0) return a.pc === b.pc;
    return sameCode(this.was.vm, a.pc, this.was.endOf(a), this.is.vm, b.pc, this.is.endOf(b));
  }

  // What ran once to set up things the game still has, as function keys, with what to say about it.
  private ranOnce(): Map<string, string> {
    const once = new Map<string, string>(), { sim } = this;
    const add = (cls: MClass | null, names: string[], why: string) => {
      for (let c = cls; c && !c.native; c = c.parent) for (const name of names) once.set(`${c.path} ${name}`, why);
    };
    for (const cls of new Set(this.live.objects.map((o) => o.cls))) {
      add(cls, ["initialize"], "it has already run for something the game still has");
      add(cls, ["hashCode", "equals"], "the game can already have put such keys in a Dictionary");
    }
    if (sim.app) add(sim.app.cls, ["onStart", "getInitialView"], "it ran when the app opened");
    for (const { view, loop } of sim.views) for (const v of [view, loop]) if (v) add(v.cls, ["onLayout", "onShow"], "it ran when the view on the screen opened");
    return once;
  }

  private checkSetUp() {
    const once = this.ranOnce(), { was, is } = this, callers = new Map<number, Set<string>>(), handedOn = new Set<number>();
    const isInit = (key: string) => / (static )?<(init|statics)>$/.test(key), inUse = (key: string) => this.setsUp(key);
    for (const [key, fn] of was.fns) for (const [sym, pushed] of was.namesIn(fn)) {
      if (pushed && !isInit(key)) handedOn.add(sym);
      const by = callers.get(sym) ?? new Set();
      callers.set(sym, by.add(key));
    }
    // A function whose every caller ran only then ran only then too.
    for (let grew = true; grew;) {
      grew = false;
      for (const [key, fn] of was.fns) {
        const sym = was.vm.idOf(fn.name);
        if (once.has(key) || isInit(key) || sym >= FIRST_API_SYMBOL || handedOn.has(sym)) continue;
        const by = [...callers.get(sym) ?? []].filter((k) => k !== key);
        if (!by.length || !by.every((k) => once.has(k) || (isInit(k) && inUse(k)))) continue;
        once.set(key, "it only runs while the game sets itself up, which it has done");
        grew = true;
      }
    }
    for (const [key, why] of once) {
      const before = was.fns.get(key), after = is.fns.get(key);
      if (!this.sameFn(before, after)) throw new CannotSwap(`${this.told(key)} changed, and ${why}`);
      if (before) this.checkMentions(this.told(key), was.namesIn(before).keys());
    }
    for (const [key, part] of was.parts) {
      if (!part.starts.size || !this.is.parts.has(key) || !this.holders(part).length) continue;
      for (const [sym, { piece }] of part.starts) {
        if (!piece) continue;
        const dv = new DataView(piece.buffer), names: number[] = [];
        eachInstruction(piece, 0, piece.length, (op, pc) => { for (const at of SYMBOLS_AT.get(op) ?? []) names.push(dv.getUint32(pc + at)); });
        this.checkMentions(this.name(part.of, sym), names.slice(1));
      }
    }
  }

  private setsUp(key: string): boolean {
    const path = key.slice(0, key.indexOf(" ")), of = this.running.get(path);
    if (of instanceof MModule) return of.initialized;
    return !!of && (key.endsWith("<statics>") ? of.staticsUsed : this.objectsOf(of).length > 0);
  }

  private checkMentions(who: string, names: Iterable<number>) {
    for (const sym of names) {
      const changed = this.newStarts.get(sym);
      if (changed) throw new CannotSwap(`${changed} changed, and ${who} has already used the old one to set the game up`);
    }
  }

  private compareResources() {
    const { sim: { res: old }, sim, live, res } = this, bytes = [sizedResources(sim.prg, old), sizedResources(this.is.vm.prg, res)] as const;
    const name = (id: number) => {
      for (const [table, ids] of res.idsByTable) for (const [sym, i] of ids) if (i === id) return `Rez.${table.replace("/", ".")}.${this.is.vm.symName(sym)}`;
      return "a resource";
    };
    for (const id of live.resources.keys()) if (old.bySymbol.has(id) && !res.bySymbol.has(id)) throw new CannotSwap(`the game still refers to ${name(id)}, and the edit took it away`);
    for (const id of old.loaded) {
      const [was, is] = [bytes[0](id), bytes[1](id)];
      if (!was || (is && was.length === is.length && was.every((b, i) => b === is[i]))) continue;
      const type = old.type(id);
      if (type === RES_TYPE.STRING) {
        const text = old.string(id)!;
        if (live.texts.has(text)) throw new CannotSwap(`the text ${name(id)} changed, and the game still holds the old one`);
      } else if (!is || is[0] !== type) throw new CannotSwap(`the game has loaded ${name(id)}, and the edit took it away`);
      else if (type === RES_TYPE.BITMAP) this.redraw(id, name(id));
      else if (type === RES_TYPE.AUDIO) this.changeSound(id);
      else if (type === RES_TYPE.JSON) this.checkData(id, name(id));
      else throw new CannotSwap(`${name(id)} changed, and the game has already loaded the old one`);
    }
  }

  private redraw(id: number, name: string) {
    const { res } = this.sim, held: Canvas | undefined = res.bitmapCache.get(id);
    if (!held) return;
    const next = res.decodeFrom(this.res, id), [was, is] = [res.format.get(held), next?.format];
    if (!next || next.canvas.w !== held.w || next.canvas.h !== held.h || was?.packing !== is?.packing || was?.bpp !== is?.bpp || was?.palette !== is?.palette) throw new CannotSwap(`the picture ${name} is another size or kind now, and the game has already loaded the old one`);
    if (this.live.inBuffers) throw new CannotSwap(`the picture ${name} changed, and the game can have copied the old one into a BufferedBitmap`);
    this.work.push(() => {
      held.px.set(next.canvas.px);
      held.hasAlpha = next.canvas.hasAlpha;
      held.version++;
      held.forgetCopies();
      if (is) res.format.set(held, is);
    });
  }

  // Only a list or table that the edit changed, and that the game still holds, stands in the way.
  private checkData(id: number, name: string) {
    const { is, live, sim, res } = this, [was, now] = [containerParts(sim.vm.parseContainerBytes(jsonPayload(sim.res, id), true)(sim.vm)), containerParts(is.vm.parseContainerBytes(jsonPayload(res, id), true)(is.vm))];
    const changed = new Set([...was].filter((text) => !now.has(text))), lengths = new Set([...changed].map((text) => text.slice(0, text.indexOf(":"))));
    for (const held of live.holders.keys()) if ((Array.isArray(held) || held instanceof MDict) && lengths.has(lengthOf(held)) && changed.has(textOf(held))) throw new CannotSwap(`${name} changed, and the game still holds data it read from the old one`);
  }

  // A sound that is playing plays on to its end.
  private changeSound(id: number) {
    const { res } = this.sim;
    const loaded = this.live.objects.filter((o) => o.nat?.audio === id);
    this.work.push(() => {
      const before = res.worn;
      res.wear(this.res);
      for (const { nat } of loaded) Object.assign(nat, { bytes: res.audioBytes(id), durUs: res.audioDurationUs(id) });
      res.wear(before);
    });
  }
}

// A resource's bytes run to where the next thing in the section starts.
function sizedResources(prg: Prg, { buf, bySymbol }: Pick<ResourceLayout, "buf" | "bySymbol">): (id: number) => Uint8Array | null {
  const starts: number[] = [];
  resourceTables(prg, starts);
  const sorted = [...new Set(starts)].sort((a, b) => a - b), ends = new Map(sorted.map((at, i) => [at, sorted[i + 1] ?? buf?.length ?? 0]));
  return (id) => {
    const at = bySymbol.get(id)?.offset;
    return buf && at !== undefined ? buf.subarray(at, ends.get(at)) : null;
  };
}

export interface CodeImage { prg: Prg; prgBytes: Uint8Array; vm: Worn; res: ResourceLayout; pcs: Map<Fn, number> }

function* fnsOf(vm: VM): Generator<Fn> {
  for (const of of [...vm.moduleByOffset.values(), ...vm.classByOffset.values()]) {
    for (const held of of instanceof MClass ? [of.members, of.statics] : [of.members]) for (const v of held.values()) if (isFn(v)) yield v;
    if (of.init) yield of.init;
    if (of instanceof MClass && of.staticInit) yield of.staticInit;
  }
}

export const imageOf = (sim: Simulator): CodeImage => ({ prg: sim.prg, prgBytes: sim.runsFrom, vm: sim.vm.worn, res: sim.res.worn, pcs: new Map([...fnsOf(sim.vm)].map((fn) => [fn, fn.pc])) });

export function wearImage(sim: Simulator, { prg, prgBytes, vm, res, pcs }: CodeImage) {
  sim.runFrom(prg, prgBytes);
  sim.vm.wear(vm);
  sim.res.wear(res);
  for (const [fn, pc] of pcs) fn.pc = pc;
}

// Checks that `build` can go in and returns what puts it in, or throws CannotSwap with nothing changed. With `blank` the
// app has just been launched and a saved state goes over it next, so what it holds isn't looked at.
export function planSwap(sim: Simulator, build: BuildCode, blank = false): (anchors: Anchors | null) => void {
  const { vm } = sim;
  if (!blank) {
    if (sim.process !== "app") throw new CannotSwap("only an open app can change its build, not a glance or a service");
    if (sim.crash || sim.exited) throw new CannotSwap("the app isn't running any more");
    if (vm.frames.length) throw new CannotSwap("the app is in the middle of running something");
  }
  const running = sim.prg, next = renumber(sim.readBuild(build.prg), running);
  Object.assign(next, { lines: build.lines ?? next.lines, locals: build.locals ?? next.locals });
  const [entry, newEntry] = [running.entryPoints[0], next.entryPoints[0]];
  if (!entry || !newEntry || entry.uuid !== newEntry.uuid) throw new CannotSwap("it is another app");
  if (entry.appType !== newEntry.appType || entry.classSym !== newEntry.classSym || entry.moduleSym !== newEntry.moduleSym) throw new CannotSwap("the app starts from another class or is of another type now");
  if (String([...running.permissions].sort()) !== String([...next.permissions].sort())) throw new CannotSwap("the app's permissions changed");
  if (!sameValue([...propertyDefaults(running)].flat(), [...propertyDefaults(next)].flat())) throw new CannotSwap("the settings the app starts with changed");
  if (JSON.stringify([running.watchFaceConfig, [...running.complications ?? []]]) !== JSON.stringify([next.watchFaceConfig, [...next.complications ?? []]])) throw new CannotSwap("the watch face's settings or complications changed");
  const was = new Build(vm.beside(running)), is = new Build(vm.beside(next)), res = layOutResources(next, sim.res.idsByTable);
  const work = blank ? [] : new Changes(sim, was, is, res).plan();
  return (anchors) => {
    for (const change of work) change();
    const made = merge(vm, is.vm);
    sim.runFrom(next, build.prg);
    vm.wear(is.vm);
    sim.res.wear(res);
    nameResources(sim);
    sim.forgetPlaces();
    anchors?.also(made);
  };
}

// Gives the running classes and modules the other build's code and shape. What they hold and who holds them stays.
// Returns what is new, in an order that only the two builds decide.
function merge(vm: VM, next: VM): object[] {
  const made: object[] = [], fns = new Map<Fn, Fn>(), modules = new Map(vm.moduleByPath), classes = new Map([...vm.classByOffset.values()].map((c) => [c.path, c]));
  const to = <T>(v: T): T => (v instanceof MClass ? classes.get(v.path) ?? v : v instanceof MModule ? modules.get(v.path) ?? v : v) as T;
  const fnOf = (is: Fn, was: unknown, owner: MClass | MModule): Fn => {
    let fn = fns.get(is);
    if (fn) return fn;
    if (isFn(was as Value) && !(was as Fn).native && !is.native) {
      fn = was as Fn;
      fn.pc = is.pc;
    } else {
      fn = is;
      fn.owner = owner;
      made.push(fn);
    }
    fns.set(is, fn);
    return fn;
  };
  const mergeHeld = (held: Map<number, Value | Fn>, from: Map<number, Value | Fn>, owner: MClass | MModule) => {
    const was = new Map(held), is = new Map(from);
    held.clear();
    for (const [sym, v] of is) {
      const before = was.get(sym);
      held.set(sym, isFn(v) ? fnOf(v, before, owner) : to(before === undefined || isFn(before) ? v : before));
    }
    for (const [sym, v] of was) if (!is.has(sym) && !isFn(v)) held.set(sym, v);
  };
  const refill = <K, V>(map: Map<K, V>, from: Map<K, V>) => {
    const entries = [...from];
    map.clear();
    for (const [k, v] of entries) map.set(k, to(v));
  };
  const reset = <V>(set: Set<V>, from: Set<V>) => {
    const values = [...from];
    set.clear();
    for (const v of values) set.add(v);
  };
  for (const m of next.moduleByOffset.values()) {
    const target = to(m), init = target.init;
    if (target === m) made.push(m);
    target.parent = to(m.parent);
    mergeHeld(target.members, m.members, target);
    reset(target.consts, m.consts);
    target.init = m.init && fnOf(m.init, init, target);
  }
  for (const c of next.classByOffset.values()) {
    const target = to(c), { init, staticInit } = target;
    if (target === c) made.push(c, c.staticSelf);
    Object.assign(target, { parent: to(c.parent), module: to(c.module) });
    mergeHeld(target.members, c.members, target);
    mergeHeld(target.statics, c.statics, target);
    refill(target.hidden, c.hidden);
    refill(target.consts, c.consts);
    reset(target.staticConsts, c.staticConsts);
    target.ownInstanceFields = c.ownInstanceFields;
    made.push(...c.ownInstanceFields.map((f) => f.make));
    target.init = c.init && fnOf(c.init, init, target);
    // Whether it has run already differs between two runs, so it isn't in `made`.
    if (target.staticsUsed || !c.staticInit) target.staticInit = null;
    else if (staticInit) staticInit.pc = c.staticInit.pc;
    else target.staticInit = Object.assign(c.staticInit, { owner: target });
  }
  for (const c of next.classByOffset.values()) {
    const target = to(c), [hash, equals] = [c.keyHash, c.keyEquals];
    target.keyHash = hash && (fns.get(hash) ?? hash);
    target.keyEquals = equals && (fns.get(equals) ?? equals);
  }
  refill(vm.classByOffset, next.classByOffset);
  refill(vm.moduleByOffset, next.moduleByOffset);
  refill(vm.moduleByPath, next.moduleByPath);
  vm.globals = to(next.globals);
  return made;
}

// Rez.Strings.Title and the rest, which the app's own start gives their numbers.
function nameResources(sim: Simulator) {
  const { vm, res } = sim;
  for (const m of vm.moduleByOffset.values()) {
    const rez = REZ.exec(m.path);
    if (!rez) continue;
    m.initialized = true;
    const table = rez[1] === undefined ? m.name : `${rez[1]}/${m.name}`, list = res.byTable.get(table);
    const listed = new Set(list?.map((e) => e.sym));
    for (const [sym, v] of [...m.members]) {
      if (v instanceof MResourceId && list && !listed.has(sym)) m.members.delete(sym);
      else if (typeof v === "number" && !list) m.members.set(sym, vm.newResourceId(table, sim.prg.renumbered?.get(v) ?? v));
    }
    for (const { sym } of list ?? []) {
      const was = m.members.get(sym);
      if (!(was instanceof MResourceId) || was.id !== vm.resourceId(table, sym)) m.members.set(sym, vm.newResourceId(table, sym));
    }
  }
}
