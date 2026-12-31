// The Monkey C bytecode interpreter.
//
// Opcode numbers and operand sizes match the bytecode Garmin's compiler emits.
// The semantics are checked against Garmin's simulator output (fixtures/basic,
// fixtures/semantics).

import type { LongShiftRule } from "../sim/profile.ts";
import { codePc, containerStrings, FIELD_CONST, FIELD_STATIC, FIELD_HIDDEN, lineFor, SPACE, space, VT, type ClassDef, type Prg } from "../prg/reader.ts";
import {
  charText,
  f32,
  fmtFloat,
  isFn,
  MChar,
  MClass,
  MDict,
  MDouble,
  MFloat,
  MLong,
  MMethod,
  MModule,
  MObj,
  MStaticSelf,
  MResourceId,
  MSym,
  newBytes,
  ConstantString,
  newStr,
  isStr,
  typeName,
  type Fn,
  type NativeImpl,
  type Value,
  StoredObject,
} from "./values.ts";
import { arrayBytes, byteArrayBytes, dictBytes, ownBytes } from "../sim/heap.ts";

export const OP = {
  NOP: 0, RESERVE: 1, POP: 2, ADD: 3, SUB: 4, MUL: 5, DIV: 6, AND: 7, OR: 8, MOD: 9, SHL: 10, SHR: 11, XOR: 12,
  GETFIELD: 13, SETFIELD: 14, CALL: 15, GETINDEX: 16, SETINDEX: 17, GETLOCAL: 18, SETLOCAL: 19, NEWARRAY: 20, NEWOBJECT: 21, RETURN: 22,
  RETSUB: 23, NEWSTRING: 24, GOTO: 25, EQ: 26, LT: 27, LTE: 28, GT: 29, GTE: 30, NE: 31, ISNULL: 32, INSTANCEOF: 33,
  HAS: 34, CALLSUB: 35, SKIP: 36, PUSHINT: 37, PUSHFLOAT: 38, PUSHSYM: 39, IFTRUE: 40, IFFALSE: 41, PUSHSELF: 42, PUSHBOOL: 43,
  PUSHNULL: 44, NOT: 45, DUP: 46, NEWDICT: 47, GETMODULE: 48, PUSHLONG: 49, PUSHDOUBLE: 50, THROW: 51, PUSHCHAR: 52, ARGS: 53,
  NEWBYTES: 54, PUSHINT0: 55, PUSHINT8: 56, PUSHINT16: 57, PUSHINT24: 58, PUSHFLOAT0: 59, PUSHLONG0: 60, PUSHDOUBLE0: 61, PUSHTRUE: 62,
  PUSHFALSE: 63, PUSHARRAY: 64, PUSHBYTES: 65, PUSHDICT: 66, FIND: 67, SELF: 68, FINDFIELD: 69, GETLOCALFIELD: 70,
  GETFIELDK: 71, CALLSELF0: 72, SETINDEXKEEP: 73, ARGSRESERVE: 74, ISNOTNULL: 75, GOTOFAR: 76,
} as const;

export const OP_NAMES: string[] = [];
for (const [k, v] of Object.entries(OP)) OP_NAMES[v] = k.toLowerCase();
// A pseudo-opcode for pricing: getfieldk on a Number, Float, Long, Double, Char
// or Boolean (a method lookup such as the compiler's k.equals(x) per switch
// case) costs much less on the watch than a field read on an object.
export const OP_GETFIELDK_PRIM = 77;
OP_NAMES[OP_GETFIELDK_PRIM] = "getfieldkprim";
export const OP_COUNT = OP_GETFIELDK_PRIM + 1;
export const DEFAULT_FRAME_SLOTS = 2.4;
export const MAX_BORN = 50_000;
const isPrim = (v: unknown) => typeof v === "number" || typeof v === "boolean" || v instanceof MFloat || v instanceof MLong || v instanceof MDouble || v instanceof MChar;

// A fatal Connect IQ error (crashes the app on the watch; not catchable).
const NOT_PRINTABLE = [0xfffe, 0xffff];
export function printedChar(code: number): string {
  if (NOT_PRINTABLE.includes(code)) throw new VmError("System Error", `character ${code} can't be printed`);
  return charText(code);
}

export class VmError extends Error {
  mcStack: string[] = [];
  constructor(
    public kind: string,
    public detail: string,
  ) {
    super(`${kind}: ${detail}`);
  }
}

export class McThrow {
  constructor(public value: Value) {}
}

// Where each thrown value was first thrown, so a crash report still has the
// source stack after unwinding (and after compiler-made finally rethrows).
const throwOrigin = new WeakMap<object, string[]>();
export function thrownAt(v: Value): string[] | undefined {
  return v !== null && typeof v === "object" ? throwOrigin.get(v as object) : undefined;
}

interface Frame {
  fn: Fn;
  pc: number; // pc of the instruction being executed; in a caller, where it resumes
  opStart: number;
  locals: Value[];
  st: Value[];
  slots?: number; // stack slots used by this frame and every frame below it
}

export interface CodeProfile {
  bytecodeUs: Float64Array;
  nativeUs: Float64Array;
  functionPc: Int32Array;
  functions: Map<number, Fn>;
  nativeSites: Map<number, string>;
  opUs: Float64Array;
  scale: number;
  pc: number;
  assumedUs: Map<string, number>;
}

export interface VmHooks {
  println?: (s: string) => void;
  caught?: () => void;
}

export interface SimHost {
  chargeNative(fn: Fn): void;
  nativeCharged: boolean;
  itemsHeld(self: Value): number;
  afterNative(fn: Fn, held: number, args: Value[], result: Value): void;
  onAlloc(bytes: number, replaces?: number): void;
  onNewObject(cls: MClass): void;
  onArrayAlloc(pc: number): void;
  onCallArgs(n: number): void;
  onScopeWalk(): void;
  onAppModuleGet(): void;
  onStrConcat(length: number): void;
  onListToText(list: Value[] | Uint8Array | MDict): void;
  chargeOp(op: "op.newArray" | "op.newBytes" | "op.throwCatch", items: number): void;
  onStringEq(where: string): void;
  onWideArith(): void;
  apiHas(scope: string, name: string): boolean;
  isAlive(v: Value): boolean;
  apiAllowed(scope: string, name: string): boolean;
  refuseModule(name: string): void;
  differs(key: string, text: string): void;
  warn(kind: string, text: string): void;
  charge(name: string, us: number): void;
  cost(name: string, extra?: { items?: number }): number;
  hasCost(name: string): boolean;
}

// The fenix 9 Pro's wording for Communications.disableConnection() with its
// one parameter left out.
function nativeArgcError(fn: Fn, got: number): never {
  throw new VmError(got < fn.arity! ? "Not Enough Arguments Error" : "Too Many Arguments Error", `Failed invoking <symbol>: ${fn.name} takes ${fn.arity}, got ${got}`);
}

export type Worn = Pick<VM, "prg" | "code" | "dv" | "containerCache" | "staticsByPath">;

const NOOP_INIT: Fn = { name: "<init>", owner: null, pc: -1, native: () => null };
const EMPTY_ARGS: Value[] = [];

export class VM {
  code: Uint8Array;
  dv: DataView;
  frames: Frame[] = [];
  syms = new Map<number, MSym>();
  globals!: MModule;
  toybox: MModule;
  classByOffset = new Map<number, MClass>();
  moduleByOffset = new Map<number, MModule>();
  moduleByPath = new Map<string, MModule>();
  native = new Map<string, MClass | MModule>(); // "Toybox.Graphics.Dc" -> class/module
  containerCache = new Map<number, (vm: VM) => Value>();
  ops = 0;
  private initializersRun = 0;
  opHist = new Float64Array(80);
  watchdogOpsPerCallback = 200_000;
  watchdogBase = 0;
  threwThroughInvoke: string | null = null;
  maxDepth = 128;
  // The watch limits stack memory, not frames: each frame takes its locals
  // (arguments included) plus 1 + frameSlots, out of stackSlots in all.
  stackSlots = Infinity;
  frameSlots = DEFAULT_FRAME_SLOTS;
  nativeSelves: Value[] = [];
  nativeArgs: Value[][] = [];
  hooks: VmHooks = {};
  host: SimHost | null = null;
  longShift: LongShiftRule = "halves";
  lastObjectId = 0;
  born: MObj[] = []; // since the last leak check, which empties it
  // Breakpoints: hit(pc) runs before the instruction at any of these pcs.
  // null when none are set, so the loop pays one null check per opcode.
  breaks: { pcs: Set<number>; hit: (pc: number) => void } | null = null;
  codeProfile: CodeProfile | null = null;
  callTrace?: { enter: (fn: Fn) => void; leave: () => void };
  // A background service or a glance loads only the start of the PRG's data
  // and code sections, up to the offsets its header gives (the compiler puts
  // (:background) code first, then (:glance), then the rest).
  scope: { process: string; data: number; code: number } | null = null;

  toyboxSym = -2;
  private toyboxBySym = new Map<number, MModule | MClass>();
  private langMod: MModule | null = null;
  private clsNumber: MClass | null = null;
  private clsFloat: MClass | null = null;
  private clsDouble: MClass | null = null;
  private clsLong: MClass | null = null;
  private clsChar: MClass | null = null;
  private clsBoolean: MClass | null = null;
  private clsString: MClass | null = null;
  private clsArray: MClass | null = null;
  private clsByteArray: MClass | null = null;
  private clsDict: MClass | null = null;
  private clsSymbol: MClass | null = null;
  private clsMethod: MClass | null = null;
  private framePool: Frame[] = [];
  constructor(public prg: Prg) {
    this.code = prg.code;
    this.dv = new DataView(prg.code.buffer, prg.code.byteOffset, prg.code.byteLength);
    this.toybox = new MModule("Toybox", "Toybox", null);
    this.native.set("Toybox", this.toybox);
    this.toyboxSym = prg.symbolIds.get("Toybox") ?? -2;
  }

  // Another build's classes and modules, linked as at a launch and with the same Toybox and symbols as this app's.
  beside(prg: Prg): VM {
    const vm = new VM(prg);
    Object.assign(vm, { native: this.native, toybox: this.toybox, syms: this.syms, langMod: this.langMod });
    vm.host = this.host;
    vm.link();
    vm.host = null;
    return vm;
  }

  // Runs one piece of straight code with `self` as its self.
  runPiece(piece: Uint8Array, self: Value) {
    const { code, dv } = this;
    this.code = new Uint8Array(piece.length + 1);
    this.code.set(piece);
    this.code[piece.length] = OP.RETURN;
    this.dv = new DataView(this.code.buffer);
    try { this.call({ name: "<piece>", owner: null, pc: 0 }, self, []); } finally { Object.assign(this, { code, dv }); }
  }

  wear({ prg, code, dv, containerCache, staticsByPath }: VM | Worn) { Object.assign(this, { prg, code, dv, containerCache, staticsByPath }); }

  get worn(): Worn { return { prg: this.prg, code: this.code, dv: this.dv, containerCache: this.containerCache, staticsByPath: this.staticsByPath }; }

  private identities = new Map<object, number>();
  private lastIdentity = 0;
  identityHash(v: object): number {
    let id = this.identities.get(v);
    if (id === undefined) this.identities.set(v, (id = ++this.lastIdentity));
    return id;
  }

  sym(id: number): MSym {
    let s = this.syms.get(id);
    if (!s) {
      s = new MSym(id, this.prg.symbols.get(id) ?? `sym${id}`);
      this.syms.set(id, s);
    }
    return s;
  }
  symName(id: number) {
    return this.prg.symbols.get(id) ?? `sym${id}`;
  }
  // Symbol id for a name; -1 if this app never references it.
  idOf(name: string): number {
    return this.prg.symbolIds.get(name) ?? -1;
  }

  nativeModule(path: string): MModule {
    let m = this.native.get(path);
    if (m instanceof MModule) return m;
    const dot = path.lastIndexOf(".");
    const parent = dot > 0 ? this.nativeModule(path.slice(0, dot)) : null;
    const name = path.slice(dot + 1);
    m = new MModule(name, path, parent);
    this.native.set(path, m);
    if (path === "Toybox.Lang") this.langMod = m;
    if (parent) {
      const id = this.idOf(name);
      if (id >= 0) parent.members.set(id, m);
    }
    return m;
  }

  nativeClass(path: string, parentPath: string | null = "Toybox.Lang.Object"): MClass {
    let c = this.native.get(path);
    if (c instanceof MClass) return c;
    const dot = path.lastIndexOf(".");
    const mod = this.nativeModule(path.slice(0, dot));
    const name = path.slice(dot + 1);
    const parent = parentPath && parentPath !== path ? this.nativeClass(parentPath, parentPath === "Toybox.Lang.Object" ? null : undefined) : null;
    c = new MClass(name, path, parent, mod);
    c.native = {};
    if (parent) for (const [sym, decl] of parent.hidden) c.hidden.set(sym, decl);
    c.init = NOOP_INIT;
    this.native.set(path, c);
    switch (path) {
      case "Toybox.Lang.Number": this.clsNumber = c; break;
      case "Toybox.Lang.Float": this.clsFloat = c; break;
      case "Toybox.Lang.Double": this.clsDouble = c; break;
      case "Toybox.Lang.Long": this.clsLong = c; break;
      case "Toybox.Lang.Char": this.clsChar = c; break;
      case "Toybox.Lang.Boolean": this.clsBoolean = c; break;
      case "Toybox.Lang.String": this.clsString = c; break;
      case "Toybox.Lang.Array": this.clsArray = c; break;
      case "Toybox.Lang.ByteArray": this.clsByteArray = c; break;
      case "Toybox.Lang.Dictionary": this.clsDict = c; break;
      case "Toybox.Lang.Symbol": this.clsSymbol = c; break;
      case "Toybox.Lang.Method": this.clsMethod = c; break;
    }
    const id = this.idOf(name);
    if (id >= 0) mod.members.set(id, c);
    // The compiler emits `Super.<init>` calls; native classes have none.
    const initId = this.idOf("<init>");
    if (initId >= 0) c.members.set(initId, NOOP_INIT);
    return c;
  }

  defNative(owner: MClass | MModule, name: string, impl: NativeImpl, costUs?: number) {
    const id = this.idOf(name);
    if (id < 0) return;
    const ownerShort = owner.name.includes(".") ? owner.name.slice(owner.name.lastIndexOf(".") + 1) : owner.name;
    const isPrim = ownerShort === "Number" || ownerShort === "Long" || ownerShort === "Float" || ownerShort === "Double" || ownerShort === "Char" || ownerShort === "Boolean";
    owner.members.set(id, { name, owner, pc: -1, native: impl, costUs, costKey: `${ownerShort}.${name}`, ownerCostKey: `${ownerShort}.op`, isPrim });
  }

  defFns(owner: MClass | MModule, fns: Record<string, NativeImpl>) {
    for (const [k, v] of Object.entries(fns)) this.defNative(owner, k, v);
  }

  defConst(owner: MClass | MModule, name: string, v: Value) {
    const id = this.idOf(name);
    if (id >= 0) owner.members.set(id, v);
  }

  link() {
    const prg = this.prg;
    // Modules by full path ("globals/Rez/Strings").
    for (const [off, cd] of prg.classdefs) {
      if (!cd.moduleSym || this.outOfScope(off)) continue;
      const path = this.symName(cd.moduleSym);
      const name = path.split("/").pop()!;
      const m = new MModule(name, path, null);
      this.moduleByOffset.set(off, m);
      this.moduleByPath.set(path, m);
    }
    for (const [off, cd] of prg.classdefs) {
      const m = this.moduleByOffset.get(off);
      if (!m) continue;
      if (cd.parentModuleSym) m.parent = this.moduleByPath.get(this.symName(cd.parentModuleSym)) ?? null;
    }
    this.globals = this.moduleByPath.get("globals") ?? new MModule("globals", "globals", null);
    for (const [off, cd] of prg.classdefs) {
      const m = this.moduleByOffset.get(off);
      if (!m) continue;
      for (const f of cd.fields) {
        if (f.type === VT.METHOD) {
          const fn = this.fnFor(f.value, this.symName(f.sym), m);
          if (this.symName(f.sym) === "<init>") m.init = fn;
          m.members.set(f.sym, fn);
        } else {
          if (f.flags & FIELD_CONST) m.consts.add(f.sym);
          m.members.set(f.sym, this.fieldValue(f.type, f.flags, f.value, m.path));
        }
      }
    }
  }

  private outOfScope(dataOffset: number): boolean {
    return this.scope !== null && dataOffset >= this.scope.data;
  }

  notLoaded(what: string): never {
    const p = this.scope!.process;
    throw new VmError("Illegal Access (Out of Bounds)", `Failed invoking <symbol>: ${what} isn't loaded in the ${p} process (mark it (:${p}))`);
  }

  private refuse(v: MClass | MModule, what: string) {
    if (v.notLoadedIn) this.notLoaded(what);
    if (v instanceof MModule && v.notForThisApp) throw new VmError("Permission Required", v.notForThisApp);
    if (v.unavailable) throw new VmError("Symbol Not Found Error", `${what}: ${v.unavailable}`);
  }

  fnFor(ref: number, name: string, owner: MClass | MModule): Fn {
    const sp = space(ref);
    if (this.scope && (sp === SPACE.EXT_CODE || (sp === SPACE.CODE && codePc(this.prg, ref) >= this.scope.code))) {
      return { name, owner, pc: -1, native: () => this.notLoaded(`${owner.name}.${name}`) };
    }
    if (sp === SPACE.CODE || sp === SPACE.EXT_CODE) return { name, owner, pc: codePc(this.prg, ref) };
    return {
      name,
      owner,
      pc: -1,
      native: () => {
        throw new VmError("System Error", `method ${name} lives outside the app (ref 0x${(ref >>> 0).toString(16)})`);
      },
    };
  }

  classAt(ref: number): MClass {
    const sp = space(ref);
    if (sp === SPACE.NATIVE) {
      const lt = this.prg.linkTable[ref & 0xffffff];
      if (!lt) throw new VmError("System Error", `bad link table ref ${ref}`);
      const mod = this.symName(lt.moduleSym).replace(/_/g, ".");
      const path = `${mod}.${this.symName(lt.classSym)}`;
      const existing = this.native.get(path);
      if (existing instanceof MClass) return existing;
      // Unknown API class: create an empty stand-in so the app still loads
      // (and subclasses can call Super.initialize()); calling into it
      // reports which API is missing.
      const c = this.nativeClass(path);
      c.standIn = true;
      if (!c.members.has(this.idOf("initialize"))) this.defNative(c, "initialize", () => null);
      this.host?.warn?.("api", `${path} is not simulated: an empty stand-in class`);
      return c;
    }
    const off = ref & 0xffffff;
    let c = this.classByOffset.get(off);
    if (c) return c;
    const cd = this.prg.classdefs.get(off);
    if (!cd) throw new VmError("System Error", `no classdef at ${off}`);
    if (this.outOfScope(off)) {
      c = new MClass(this.classNameAt(off), this.classNameAt(off), null, null);
      c.notLoadedIn = this.scope!.process;
      this.classByOffset.set(off, c);
      return c;
    }
    c = this.buildClass(off, cd);
    return c;
  }

  private classNameAt(off: number): string {
    for (const [, pcd] of this.prg.classdefs) {
      for (const f of pcd.fields) {
        if (f.type === VT.CLASS && (f.value & 0xffffff) === off && space(f.value) === SPACE.DATA && f.flags !== 7) return this.symName(f.sym);
      }
    }
    return `class@${off}`;
  }

  private buildClass(off: number, cd: ClassDef): MClass {
    const parent = cd.extendsRef ? this.classAt(cd.extendsRef) : null;
    const mod = cd.parentModuleSym ? this.moduleByPath.get(this.symName(cd.parentModuleSym)) ?? null : null;
    const name = this.classNameAt(off);
    const path = mod && !name.startsWith("class@") ? `${mod.path}/${name}` : name;
    const c = new MClass(name, path, parent, mod);
    this.classByOffset.set(off, c);
    if (parent) {
      for (const [sym, decl] of parent.hidden) c.hidden.set(sym, decl);
      for (const [sym, decl] of parent.consts) c.consts.set(sym, decl);
    }
    for (const f of cd.fields) {
      const fname = this.symName(f.sym);
      if (f.flags & FIELD_HIDDEN && fname !== "<init>") c.hidden.set(f.sym, c);
      else c.hidden.delete(f.sym);
      if (f.flags & FIELD_CONST && f.type !== VT.METHOD) c.consts.set(f.sym, c);
      else c.consts.delete(f.sym);
      if (f.type === VT.METHOD) {
        const fn = this.fnFor(f.value, fname, c);
        c.members.set(f.sym, fn);
        if (fname === "<init>") c.init = fn;
      } else if (f.flags & FIELD_STATIC || f.type === VT.CLASS || f.type === VT.MODULE) {
        c.members.set(f.sym, this.fieldValue(f.type, f.flags, f.value, mod?.path ?? "globals"));
      } else {
        const { type, flags, value } = f;
        c.ownInstanceFields.push({ sym: f.sym, type, make: () => this.fieldValue(type, flags, value, "") });
      }
    }
    c.keyHash = this.keyMethod(c, "hashCode", parent?.keyHash);
    c.keyEquals = this.keyMethod(c, "equals", parent?.keyEquals);
    // Static functions (`static function f()`, called as Class.f()) live in
    // a separate classdef named by staticsSym ("globals/Foo/<statics>"),
    // which the PRG's "statics" table points at.
    const so = cd.staticsSym ? this.staticsOffsets().get(this.symName(cd.staticsSym)) : undefined;
    const sd = so !== undefined ? this.prg.classdefs.get(so) : undefined;
    if (sd && so !== off) {
      for (const f of sd.fields) {
        const fname = this.symName(f.sym);
        if (fname === "<init>") {
          const init = this.fnFor(f.value, "<statics>", c);
          if (init.pc >= 0) c.staticInit = init;
          continue;
        }
        if (f.flags & FIELD_CONST) c.staticConsts.add(f.sym);
        c.statics.set(f.sym, f.type === VT.METHOD ? this.fnFor(f.value, fname, c) : this.fieldValue(f.type, f.flags, f.value, mod?.path ?? "globals"));
      }
    }
    return c;
  }

  private keyMethod(c: MClass, name: string, inherited: Fn | null = null): Fn | null {
    const sym = this.idOf(name), own = c.members.get(sym);
    if (c.hidden.has(sym)) return null;
    return own === undefined ? inherited : isFn(own) ? own : null;
  }

  hashOfKey(k: MObj): number {
    return low32(this, this.call(k.cls.keyHash!, k, []));
  }

  keysEqual(wanted: MObj, stored: MObj): boolean {
    const equals = wanted.cls.keyEquals;
    return equals ? truthy(this.call(equals, wanted, [stored])) : wanted === stored;
  }

  staticsByPath: Map<string, number> | null = null;
  private staticsOffsets(): Map<string, number> {
    if (this.staticsByPath) return this.staticsByPath;
    const m = new Map<string, number>();
    for (const [, cd] of this.prg.classdefs) {
      if (!cd.moduleSym || this.symName(cd.moduleSym) !== "statics") continue;
      for (const f of cd.fields) m.set(this.symName(f.sym), f.value & 0xffffff);
    }
    return (this.staticsByPath = m);
  }

  fieldValue(type: VT, flags: number, value: number, scopePath: string): Value {
    switch (type) {
      case VT.NULL:
        return null;
      case VT.INT:
        return value | 0;
      case VT.FLOAT: {
        const b = new DataView(new ArrayBuffer(4));
        b.setUint32(0, value);
        return new MFloat(b.getFloat32(0));
      }
      case VT.BOOLEAN:
        return value !== 0;
      case VT.CHAR:
        return new MChar(value);
      case VT.SYMBOL:
        return this.sym(value);
      case VT.STRING:
        return newStr(this.prg.strings.get(value & 0xffffff) ?? "");
      case VT.ARRAY:
      case VT.HASH:
      case VT.BYTEARRAY:
        return this.container(value & 0xffffff);
      case VT.CLASS:
        return this.classAt(value);
      case VT.MODULE: {
        if (flags === 0 && this.outOfScope(value & 0xffffff)) {
          const cd = this.prg.classdefs.get(value & 0xffffff);
          const path = cd?.moduleSym ? this.symName(cd.moduleSym) : `module@${value & 0xffffff}`;
          const m = new MModule(path.split("/").pop()!, path, null);
          m.notLoadedIn = this.scope!.process;
          return m;
        }
        if (flags === 0) return this.moduleByOffset.get(value & 0xffffff) ?? null;
        const name = this.symName(value);
        // Search from the declaring scope outwards ("globals/Rez" + "Strings").
        let p = scopePath;
        while (p) {
          const m = this.moduleByPath.get(`${p}/${name}`);
          if (m) return m;
          const i = p.lastIndexOf("/");
          p = i > 0 ? p.slice(0, i) : "";
        }
        return this.moduleByPath.get(`globals/${name}`) ?? this.moduleByPath.get(name) ?? null;
      }
      case VT.LONG:
        return new MLong(BigInt.asUintN(32, BigInt(value)));
      case VT.DOUBLE:
        if (value === 0) return new MDouble(0);
    }
    throw new VmError("System Error", `field type ${type}, value ${value}`);
  }

  container(off: number): Value {
    let make = this.containerCache.get(off);
    if (!make) {
      make = this.parseContainer(off);
      this.containerCache.set(off, make);
    }
    return make(this);
  }

  private parseContainer(off: number): (vm: VM) => Value {
    const buf = this.prg.containers.get(off);
    if (!buf) throw new VmError("System Error", `no container at ${off}`);
    return this.parseContainerBytes(buf);
  }

  // A constant container (docs/prg-format.md). Returns a function that makes a fresh copy (cloneConst) per use.
  parseContainerBytes(buf: Uint8Array, sharesAll = false): (vm: VM) => Value {
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    const { strings, end } = containerStrings(buf);
    let p = end + 8;
    type Pending = { count: number; out: Value };
    const queue: Pending[] = [];
    const open = (type: number, count: number): Value => {
      let out: Value;
      if (type === VT.ARRAY) out = new Array<Value>(count).fill(null);
      else if (type === VT.HASH) out = new MDict(count);
      else if (type === VT.BYTEARRAY) out = newBytes(count);
      else throw new VmError("System Error", `container type ${type}`);
      queue.push({ count, out });
      return out;
    };
    const value = (): Value => {
      const t = dv.getUint8(p++);
      switch (t) {
        case VT.NULL: return null;
        case VT.INT: p += 4; return dv.getInt32(p - 4);
        case VT.FLOAT: p += 4; return new MFloat(dv.getFloat32(p - 4));
        case VT.STRING: p += 4; return strings.get(dv.getUint32(p - 4)) ?? "";
        case VT.BOOLEAN: return dv.getUint8(p++) === 1;
        case VT.LONG: p += 8; return new MLong(dv.getBigInt64(p - 8));
        case VT.DOUBLE: p += 8; return new MDouble(dv.getFloat64(p - 8));
        case VT.CHAR: p += 4; return new MChar(dv.getUint32(p - 4));
        case VT.SYMBOL: p += 4; return this.sym(this.prg.renumbered?.get(dv.getUint32(p - 4)) ?? dv.getUint32(p - 4));
        case VT.ARRAY: case VT.HASH: case VT.BYTEARRAY: p += 4; return open(t, dv.getUint32(p - 4));
        default: throw new VmError("System Error", `container value type ${t}`);
      }
    };
    const root = open(dv.getUint8(p), dv.getUint32(p + 1));
    p += 5;
    for (let i = 0; i < queue.length; i++) {
      const { count, out } = queue[i]!;
      if (out instanceof MDict) {
        for (let j = 0; j < count; j++) {
          const k = value();
          out.put(k, value());
        }
      } else if (out instanceof Uint8Array) {
        out.set(buf.subarray(p, p + count));
        p += count;
      } else if (Array.isArray(out)) {
        for (let j = 0; j < count; j++) out[j] = value();
      }
    }
    return () => cloneConst(root, sharesAll ? new Map() : undefined);
  }

  resourceId: (table: string, symbol: number) => number = (_table, symbol) => symbol;

  newResourceId(table: string, symbol: number): MResourceId {
    return new MResourceId(this.resourceId(table, symbol), `Rez.${table.split("/").pop()}.${this.symName(symbol)}`);
  }

  // Garmin sets a module's variables when anything first uses the module, and a class's static variables when a
  // name is first looked for among them. Making an object isn't enough. fixtures/initorder has the cases.
  private initModule(m: MModule) {
    m.used = true;
    if (m.initialized) return;
    m.initialized = true;
    if (m.init && m.init.pc >= 0) this.runInitializer(m.init, m);
  }

  private initStatics(c: MClass) {
    c.staticsUsed = true;
    const init = c.staticInit;
    if (!init) return;
    c.staticInit = null;
    this.runInitializer(init, c.staticSelf);
  }

  private runInitializer(init: Fn, self: Value) {
    this.initializersRun++;
    this.call(init, self, []);
  }

  private lookupStatic(cls: MClass, sym: number): { cls: MClass; value: Value | Fn } | undefined {
    for (let c: MClass | null = cls; c; c = c.parent) {
      this.initStatics(c);
      const value = c.statics.get(sym);
      if (value !== undefined) return { cls: c, value };
    }
    return undefined;
  }

  initModules() {
    for (const m of this.moduleByOffset.values()) {
      const rez = /^globals\/(?:([^/]+)\/)?Rez(?:\/|$)/.exec(m.path);
      if (!rez) continue;
      m.initialized = true;
      if (m.init && m.init.pc >= 0) this.runInitializer(m.init, m);
      const table = rez[1] === undefined ? m.name : `${rez[1]}/${m.name}`;
      for (const [name, v] of m.members) if (typeof v === "number") m.members.set(name, this.newResourceId(table, v));
    }
    this.initModule(this.globals);
  }

  newObject(cls: MClass): MObj {
    this.host?.onNewObject?.(cls);
    const o = new MObj(cls, ++this.lastObjectId);
    if (this.born.length < MAX_BORN) this.born.push(o);
    const chain: MClass[] = [];
    for (let c: MClass | null = cls; c; c = c.parent) chain.unshift(c);
    for (const c of chain) this.refuse(c, c.name);
    for (const c of chain) {
      c.native?.alloc?.(o);
      for (const f of c.ownInstanceFields) {
        const inherited = c.hidden.get(f.sym) === c || c.consts.get(f.sym) === c ? o.f.get(f.sym) : undefined;
        if (inherited !== undefined) (o.covered ??= new Map()).set(f.sym, inherited);
        o.f.set(f.sym, f.make());
      }
    }
    if (cls.init && (cls.init.pc >= 0 || cls.init.native !== NOOP_INIT.native)) this.call(cls.init, o, []);
    return o;
  }

  classOf(v: Value): MClass | null {
    if (v instanceof MObj) return v.cls;
    if (typeof v === "number") return this.clsNumber;
    if (v instanceof MFloat) return this.clsFloat;
    if (Array.isArray(v)) return this.clsArray;
    if (typeof v === "string" || v instanceof String) return this.clsString;
    if (typeof v === "boolean") return this.clsBoolean;
    if (v instanceof MDict) return this.clsDict;
    if (v instanceof Uint8Array) return this.clsByteArray;
    if (v instanceof MLong) return this.clsLong;
    if (v instanceof MDouble) return this.clsDouble;
    if (v instanceof MChar) return this.clsChar;
    if (v instanceof MSym) return this.clsSymbol;
    if (v instanceof MMethod) return this.clsMethod;
    if (v === null) return null;
    const c = this.native.get("Toybox.Lang." + typeName(v));
    return c instanceof MClass ? c : null;
  }

  private fromClassModule(cls: MClass, sym: number): Value | undefined {
    for (let c: MClass | null = cls; c; c = c.parent) {
      const m = c.native ? c.module?.members.get(sym) : undefined;
      if (m !== undefined && (this.host?.apiAllowed?.(c.module!.path, this.symName(sym)) ?? true)) return isFn(m) ? new MMethod(m, c.module!) : (m as Value);
    }
    return undefined;
  }

  // Member lookup (obj.sym). Returns undefined if absent.
  member(v: Value, sym: number): Value | undefined {
    const own = this.ownMember(v, sym);
    if (own !== undefined) return own;
    const cls = v instanceof MObj ? v.cls : v instanceof MModule || v instanceof MClass || v instanceof MStaticSelf ? null : this.classOf(v);
    return cls ? this.fromClassModule(cls, sym) : undefined;
  }

  private ownMember(v: Value, sym: number): Value | undefined {
    if (v instanceof MObj) {
      const own = v.f.get(sym);
      if (own !== undefined) return own;
      for (let c: MClass | null = v.cls; c; c = c.parent) {
        const m = c.members.get(sym);
        if (m !== undefined) return isFn(m) ? new MMethod(m, v) : (m as Value);
      }
      const s = this.lookupStatic(v.cls, sym)?.value;
      if (s === undefined) return undefined;
      return isFn(s) ? new MMethod(s, v) : (s as Value);
    }
    if (v instanceof MModule) {
      this.refuse(v, `${v.name}.${this.symName(sym)}`);
      this.initModule(v);
      const m = v.members.get(sym);
      if (m === undefined) {
        for (let p = v.parent; p; p = p.parent) {
          this.initModule(p);
          const x = p.members.get(sym);
          if (x !== undefined) return isFn(x) ? new MMethod(x, p) : (x as Value);
        }
        return undefined;
      }
      return isFn(m) ? new MMethod(m, v) : (m as Value);
    }
    if (v instanceof MStaticSelf) {
      this.initStatics(v.cls);
      const s = v.cls.statics.get(sym);
      return s !== undefined && isFn(s) ? new MMethod(s, v) : (s as Value | undefined);
    }
    if (v instanceof MClass) {
      this.refuse(v, `${v.name}.${this.symName(sym)}`);
      for (let c: MClass | null = v; c; c = c.parent) {
        this.initStatics(c);
        const s = c.statics.get(sym);
        if (s !== undefined) return isFn(s) ? new MMethod(s, v.staticSelf) : (s as Value);
        const m = c.members.get(sym);
        if (m !== undefined) return isFn(m) ? new MMethod(m, v) : (m as Value);
        const field = this.fieldOfClass(c, sym);
        if (field) return this.readFieldOfClass(c, field);
      }
      return undefined;
    }
    const cls = this.classOf(v);
    if (!cls) return undefined;
    const m = cls.lookup(sym);
    if (m === undefined) return undefined;
    return isFn(m) ? new MMethod(m, v) : (m as Value);
  }

  private fieldOfClass(c: MClass, sym: number) {
    return c.hidden.has(sym) ? undefined : c.ownInstanceFields.find((f) => f.sym === sym);
  }

  private readFieldOfClass(c: MClass, field: MClass["ownInstanceFields"][number]): Value {
    const what = `${c.name}.${this.symName(field.sym)} belongs to an object, so it can't be read through the class`;
    if (field.type === VT.LONG || field.type === VT.DOUBLE) throw new VmError("Invalid Value", what);
    if ([VT.STRING, VT.ARRAY, VT.HASH, VT.BYTEARRAY].includes(field.type)) throw new VmError("System Error", what);
    return field.make();
  }

  // The watch refuses a `hidden` member to code outside its class and subclasses with this error (WD Bench read
  // WristDoomView.mKnobs from another class: CIQ_LOG on the fenix 9 Pro, 2026-11-28).
  // A parent's own version, where there is one, is what that code gets instead.
  private getMemberFrom(o: Value, sym: number, fn: Fn, self: Value): Value {
    if (!this.isHiddenFrom(o, sym, self)) {
      const own = o === self ? this.ownMember(o, sym) : this.member(o, sym);
      if (own !== undefined) return own;
      // The compiler emits `self.x` for the read in a bare `x += 1`, also when x is a global.
      return o === self && o !== null ? this.lookupScoped(self, fn, sym) : this.getMember(o, sym);
    }
    const parents = this.memberUnderHidden(o, sym, self);
    if (parents === undefined) throw new VmError("Symbol Not Found Error", `Could not find symbol '${this.symName(sym)}'`);
    return parents;
  }

  private isHiddenFrom(o: Value, sym: number, self: Value): o is MObj {
    if (!(o instanceof MObj) || o === self || o.cls.hidden.size === 0) return false;
    const decl = o.cls.hidden.get(sym);
    return decl !== undefined && !this.seesHidden(o.cls, decl, self);
  }

  private seesHidden(cls: MClass, decl: MClass, self: Value): boolean {
    return self instanceof MObj && (self.cls.isSubclassOf(decl) || cls.isSubclassOf(self.cls));
  }

  private memberUnderHidden(o: MObj, sym: number, self: Value): Value | undefined {
    let c: MClass | null = o.cls;
    for (let decl = c.hidden.get(sym); decl && !this.seesHidden(o.cls, decl, self); decl = c?.hidden.get(sym)) c = decl.parent;
    const field = o.covered?.get(sym);
    if (field !== undefined) return field;
    for (; c; c = c.parent) {
      const m = c.members.get(sym);
      if (m !== undefined) return isFn(m) ? new MMethod(m, o) : (m as Value);
    }
    return this.fromClassModule(o.cls, sym);
  }

  private missingMemberError(v: Value, name: string): VmError {
    const scope =
      v instanceof MModule ? v.path
      : v instanceof MClass ? v.path
      : v instanceof MObj && v.cls.native ? v.cls.path
      : null;
    if (scope && (scope === "Toybox" || scope.startsWith("Toybox.")) && this.host?.apiHas(scope, name) && this.host.apiAllowed(scope, name)) {
      return new VmError("Not Implemented in mj", `mj doesn't implement ${scope}.${name} (check with \`mj has ${scope}.${name}\`)`);
    }
    return new VmError("Symbol Not Found Error", `:${name} on ${describe(v)}`);
  }

  getMember(v: Value, sym: number): Value {
    const r = this.member(v, sym);
    if (r === undefined) {
      if (v === null) throw new VmError("Null Reference Error", `cannot read :${this.symName(sym)} of null`);
      throw this.missingMemberError(v, this.symName(sym));
    }
    return r;
  }

  private setMemberFrom(o: Value, sym: number, val: Value, fn: Fn, self: Value) {
    if (!this.isHiddenFrom(o, sym, self) && !this.isConstTo(o, sym, fn)) return this.setMember(o, sym, val, o === self);
    if (!(o instanceof MObj) || !o.covered?.has(sym)) throw new VmError("Symbol Not Found Error", `Could not find symbol '${this.symName(sym)}'`);
    o.covered.set(sym, val);
  }

  private isConstTo(o: Value, sym: number, fn: Fn): boolean {
    if (o instanceof MObj) {
      const decl = o.cls.consts.get(sym);
      return decl !== undefined && fn !== decl.init;
    }
    if (o instanceof MModule) return o.consts.has(sym) && fn !== o.init;
    if (o instanceof MClass || o instanceof MStaticSelf) return (o instanceof MClass ? o : o.cls).staticConsts.has(sym) && fn.name !== "<statics>";
    return false;
  }

  private setStatic(cls: MClass, sym: number, val: Value): boolean {
    for (let c: MClass | null = cls; c; c = c.parent) {
      this.initStatics(c);
      for (const held of [c.statics, c.members]) {
        if (!held.has(sym) || isFn(held.get(sym))) continue;
        held.set(sym, val);
        return true;
      }
    }
    return false;
  }

  // The compiler emits `self.x = v` for a bare `x = v`, also when x is a variable of an enclosing module.
  private setInModules(from: MModule | null, sym: number, val: Value): boolean {
    for (let m = from; m; m = m.parent) {
      this.initModule(m);
      const held = m.members.get(sym);
      if (held === undefined || isFn(held)) continue;
      m.members.set(sym, val);
      return true;
    }
    return false;
  }

  setMember(o: Value, sym: number, val: Value, bareAssign = false) {
    if (o instanceof MObj) {
      if (!o.f.has(sym)) {
        if (this.setStatic(o.cls, sym, val)) return;
        if (bareAssign) for (let c: MClass | null = o.cls; c; c = c.parent) if (this.setInModules(c.module, sym, val)) return;
        if (bareAssign && this.setInModules(this.globals, sym, val)) return;
        // The fenix 9 Pro stops the app with this (MJ Probe build ea877d0f3a, setting a field its bench view didn't declare).
        if (!bareAssign && !o.cls.native) throw new VmError("Symbol Not Found Error", `Could not find symbol '${this.symName(sym)}'`);
      }
      o.f.set(sym, val);
      return;
    }
    if (o instanceof MModule) {
      this.initModule(o);
      if (!bareAssign || !this.setInModules(o, sym, val)) o.members.set(sym, val);
      return;
    }
    if (o instanceof MClass || o instanceof MStaticSelf) {
      const cls = o instanceof MClass ? o : o.cls;
      if (this.setStatic(cls, sym, val) || (bareAssign && this.setInModules(cls.module ?? this.globals, sym, val))) return;
      if (!cls.native) throw new VmError("Symbol Not Found Error", `Could not find symbol '${this.symName(sym)}'`);
      cls.statics.set(sym, val);
      return;
    }
    throw new VmError("Unexpected Type Error", `cannot set :${this.symName(sym)} on ${describe(o)}`);
  }

  // Lexical lookup used by find/findfield: self, then the enclosing
  // modules of the running function, then globals, then Toybox.
  // walk: count a search past `self` (the watch pays ~17 µs more for a
  // bare name found in a module or globals than for one on self).
  lookupScoped(self: Value, fn: Fn, sym: number, walk = true): Value {
    // The compiler leaves a null placeholder named Toybox in globals.
    if (sym === this.toyboxSym) return this.toybox;
    if (self === null) {
      const tm = this.toyboxBySym.get(sym);
      if (tm !== undefined) return tm;
    }
    const own = self === null ? undefined : this.ownMember(self, sym);
    if (own !== undefined) return own;
    // A name found in the function's own module costs like a field; one
    // found further out (globals, an enclosing module) pays the walk.
    // Statics of the function's own class (a static function calling
    // another by bare name, whatever `self` is).
    if (fn.owner instanceof MClass && self !== null && !(self instanceof MStaticSelf) && fn.owner !== (self instanceof MObj ? self.cls : null)) {
      for (let c: MClass | null = fn.owner; c; c = c.parent) {
        this.initStatics(c);
        const v = c.statics.get(sym) ?? c.members.get(sym);
        if (v !== undefined) return isFn(v) ? new MMethod(v, c.staticSelf) : (v as Value);
      }
    }
    let scope: MModule | null = null;
    if (fn.owner instanceof MClass) {
      for (let c: MClass | null = fn.owner; c && !scope; c = c.parent) scope = c.module;
    } else if (fn.owner instanceof MModule) scope = fn.owner;
    if (self instanceof MObj && !scope) scope = self.cls.module;
    for (let m = scope; m; m = m.parent) {
      if (walk) this.initModule(m);
      const v = m.members.get(sym);
      if (v === null && !walk) continue;
      if (v !== undefined) {
        if (m !== fn.owner && walk) this.host?.onScopeWalk?.();
        return isFn(v) ? new MMethod(v, m) : (v as Value);
      }
    }
    if (walk) this.host?.onScopeWalk?.();
    // The modules of built-in superclasses: a class extending Test.Test sees
    // Toybox.Test's functions (the unit-test harness calls assertMessage).
    for (let c: MClass | null = fn.owner instanceof MClass ? fn.owner.parent : self instanceof MObj ? self.cls.parent : null; c; c = c.parent) {
      if (!c.path.startsWith("Toybox.")) continue;
      const mod = this.native.get(c.path.slice(0, c.path.lastIndexOf(".")));
      const v = mod instanceof MModule ? mod.members.get(sym) : undefined;
      if (v !== undefined) return isFn(v) ? new MMethod(v, mod as MModule) : (v as Value);
    }
    const g = this.globals.members.get(sym);
    if (g !== undefined && g !== null) return isFn(g) ? new MMethod(g, this.globals) : (g as Value);
    const t = this.toybox.members.get(sym);
    if (t !== undefined) return isFn(t) ? new MMethod(t, this.toybox) : (t as Value);
    // Toybox.Lang's classes and functions by bare name (Exception, format).
    const lang = this.langMod;
    const lv = lang ? lang.members.get(sym) : undefined;
    if (lv !== undefined) return isFn(lv) ? new MMethod(lv, lang!) : (lv as Value);
    const name = this.symName(sym);
    if (name === "Toybox") return this.toybox;
    {
      const m = this.moduleByPath.get(name);
      if (m) return m;
    }
    if (name.startsWith("Toybox_")) {
      const path = name.replace(/_/g, ".");
      const m = this.native.get(path);
      if (m) {
        this.toyboxBySym.set(sym, m);
        return m;
      }
      const dot = path.lastIndexOf(".");
      if (dot > 0 && this.host?.apiHas(path.slice(0, dot), path.slice(dot + 1)) && this.host.apiAllowed(path.slice(0, dot), path.slice(dot + 1))) {
        throw new VmError("Not Implemented in mj", `mj doesn't implement ${path} (check with \`mj has ${path}\`)`);
      }
    }
    throw new VmError("Symbol Not Found Error", `:${this.symName(sym)}`);
  }

  // ------------------------------------------------------------ calls
  // Call a function or method value from native code (re-entrant).
  callValue(m: Value, args: Value[], selfDefault: Value = null): Value {
    if (m instanceof MMethod) {
      const self = m.self instanceof MClass || m.self instanceof MModule ? selfDefault ?? m.self : m.self;
      return this.call(m.fn, self, args);
    }
    // An object made with `new Method(obj, :name)`.
    if (m instanceof MObj && m.nat?.bound instanceof MMethod) return this.callValue(m.nat.bound, args, selfDefault);
    if (m instanceof MObj && m.nat?.missing) return this.callValue(this.getMember(m.nat.missing.target, m.nat.missing.name), args, selfDefault);
    throw new VmError("Unexpected Type Error", `not callable: ${describe(m)}`);
  }

  call(fn: Fn, self: Value, args: Value[]): Value {
    if (fn.native) {
      if (fn.arity !== undefined && args.length !== fn.arity) nativeArgcError(fn, args.length);
      return this.runNative(fn, self, args);
    }
    const base = this.frames.length;
    if (base >= this.maxDepth) throw new VmError("Stack Overflow Error", `call depth ${base}`);
    if (args.length) this.host?.onCallArgs?.(args.length);
    const nf: Frame = { fn, pc: fn.pc, opStart: fn.pc, locals: [self, ...args], st: [] };
    this.reserve(nf, this.frames[base - 1]);
    this.frames.push(nf);
    this.callTrace?.enter(fn);
    for (;;) {
      try {
        return this.loop(base);
      } catch (e) {
        if (e instanceof McThrow) {
          const v = e.value;
          if (v !== null && typeof v === "object" && !throwOrigin.has(v as object)) throwOrigin.set(v as object, this.stackTrace());
          if (this.unwind(e, base)) continue;
        }
        if (e instanceof VmError && e.mcStack.length === 0) e.mcStack = this.stackTrace();
        if (this.callTrace) for (let i = this.frames.length; i > base; i--) this.callTrace.leave();
        this.frames.length = base;
        throw e;
      }
    }
  }

  // Count a new frame's slots against the stack; throws like the watch.
  private reserve(fr: Frame, below: Frame | undefined) {
    fr.slots = (below?.slots ?? 0) + 1 + fr.locals.length + this.frameSlots;
    if (fr.slots > this.stackSlots) throw new VmError("Stack Overflow Error", `call depth ${this.frames.length + 1}, ~${Math.round(fr.slots)} stack slots of ${this.stackSlots}`);
  }

  private runNative(fn: Fn, self: Value, args: Value[]): Value {
    const { host } = this, callerCharged = host?.nativeCharged ?? false, held = host?.itemsHeld(self) ?? 0;
    this.chargeNative(fn);
    this.nativeSelves.push(self);
    this.nativeArgs.push(args);
    try {
      const r = fn.native!(this, self, args) ?? null;
      host?.afterNative(fn, held, args, r);
      return typeof r === "string" ? this.newString(r) : r;
    } finally {
      this.nativeSelves.pop();
      this.nativeArgs.pop();
      if (host) host.nativeCharged = callerCharged;
    }
  }

  chargeNative(fn: Fn) {
    this.host?.chargeNative?.(fn);
  }

  private unwind(e: McThrow, base: number): boolean {
    while (this.frames.length > base) {
      const fr = this.frames[this.frames.length - 1]!;
      let best: { tryBegin: number; tryEnd: number; handler: number } | null = null;
      for (const ex of this.prg.exceptions) {
        if (fr.opStart >= ex.tryBegin && fr.opStart < ex.tryEnd) {
          if (!best || ex.tryEnd - ex.tryBegin < best.tryEnd - best.tryBegin) best = ex;
        }
      }
      if (best) {
        fr.st.length = 0;
        fr.st.push(e.value);
        fr.pc = best.handler;
        this.host?.chargeOp?.("op.throwCatch", 0);
        this.hooks.caught?.();
        return true;
      }
      this.frames.pop();
      this.callTrace?.leave();
    }
    return false;
  }

  stackTrace(): string[] {
    const out: string[] = [];
    for (let i = this.frames.length - 1; i >= 0; i--) {
      const fr = this.frames[i]!;
      const l = lineFor(this.prg, fr.pc);
      const owner = fr.fn.owner ? fr.fn.owner.name : "";
      out.push(`${owner ? owner + "." : ""}${fr.fn.name} (${l ? `${shortPath(l.file)}:${l.line}` : `pc ${fr.pc}`})`);
    }
    return out;
  }

  where(callsUp = 0): string {
    const fr = this.frames[this.frames.length - 1 - callsUp];
    if (!fr) return "";
    const l = lineFor(this.prg, fr.pc);
    return l ? `${shortPath(l.file)}:${l.line}` : `pc ${fr.pc}`;
  }

  throwException(path: string, msg: string): never {
    const cls = this.native.get(path);
    if (!(cls instanceof MClass)) throw new VmError("Unhandled Exception", `${path}: ${msg}`);
    const o = this.newObject(cls);
    o.nat = { message: msg };
    throw new McThrow(o);
  }

  private remainingWatchdogOps(): number {
    return this.watchdogOpsPerCallback - (this.ops - this.watchdogBase);
  }

  private loop(base: number): Value {
    const code = this.code;
    const dv = this.dv;
    const frames = this.frames;
    const hist = this.opHist;
    let fr = frames[frames.length - 1]!;
    let st = fr.st;
    let loc = fr.locals;
    let pc = fr.pc;
    let ops = 0;
    let limit = this.remainingWatchdogOps();
    let initializersSeen = this.initializersRun;
    // An initializer's bytecodes count against the same watchdog as the callback that set it off.
    const recount = () => {
      initializersSeen = this.initializersRun;
      this.ops += ops;
      ops = 0;
      limit = this.remainingWatchdogOps();
    };
    const profile = this.codeProfile;
    const savedProfilePc = profile?.pc ?? -1;
    if (profile) profile.functions.set(fr.fn.pc, fr.fn);
    const brk = this.breaks;
    try {
      for (;;) {
        fr.pc = fr.opStart = pc;
        if (brk !== null && brk.pcs.has(pc)) brk.hit(pc);
        const op = code[pc++]!;
        hist[op]!++;
        if (profile) {
          profile.pc = pc - 1;
          profile.functionPc[pc - 1] = fr.fn.pc;
          profile.bytecodeUs[pc - 1]! += profile.opUs[op]! * profile.scale;
        }
        if (++ops > limit) {
          throw new VmError("Watchdog Tripped Error", `Code Executed Too Long (${this.watchdogOpsPerCallback} bytecodes in one callback)`);
        }
        switch (op) {
          case OP.NOP:
            break;
          case OP.RESERVE: {
            let n = code[pc++]!;
            // Locals count against the stack like ARGSRESERVE's.
            if (fr.slots !== undefined && (fr.slots += n) > this.stackSlots) {
              fr.pc = pc;
              throw new VmError("Stack Overflow Error", `call depth ${frames.length}, ~${Math.round(fr.slots)} stack slots of ${this.stackSlots}`);
            }
            while (n--) loc.push(null);
            break;
          }
          case OP.POP:
            st.pop();
            break;
          case OP.ADD: {
            const b = st.pop()!, a = st.pop()!;
            if (typeof a === "number" && typeof b === "number") st.push((a + b) | 0);
            else {
              fr.pc = pc;
              this.ops += ops;
              ops = 0;
              st.push(this.add(a, b));
              limit = this.remainingWatchdogOps();
            }
            break;
          }
          case OP.SUB: {
            const b = st.pop()!, a = st.pop()!;
            st.push(typeof a === "number" && typeof b === "number" ? (a - b) | 0 : this.arith(op, a, b));
            break;
          }
          case OP.MUL: {
            const b = st.pop()!, a = st.pop()!;
            st.push(typeof a === "number" && typeof b === "number" ? Math.imul(a, b) : this.arith(op, a, b));
            break;
          }
          case OP.DIV: {
            const b = st.pop()!, a = st.pop()!;
            st.push(typeof a === "number" && typeof b === "number" && b !== 0 ? (a / b) | 0 : this.arith(op, a, b));
            break;
          }
          case OP.MOD: {
            const b = st.pop()!, a = st.pop()!;
            st.push(typeof a === "number" && typeof b === "number" && b !== 0 ? (a % b) | 0 : this.arith(op, a, b));
            break;
          }
          case OP.AND: {
            const b = st.pop()!, a = st.pop()!;
            st.push(typeof a === "number" && typeof b === "number" ? a & b : this.arith(op, a, b));
            break;
          }
          case OP.OR: {
            const b = st.pop()!, a = st.pop()!;
            st.push(typeof a === "number" && typeof b === "number" ? a | b : this.arith(op, a, b));
            break;
          }
          case OP.XOR: {
            const b = st.pop()!, a = st.pop()!;
            st.push(typeof a === "number" && typeof b === "number" ? a ^ b : this.arith(op, a, b));
            break;
          }
          case OP.SHL: {
            const b = st.pop()!, a = st.pop()!;
            st.push(typeof a === "number" && typeof b === "number" && b >= 0 && b <= 31 ? (a << b) | 0 : this.arith(op, a, b));
            break;
          }
          case OP.SHR: {
            const b = st.pop()!, a = st.pop()!;
            st.push(typeof a === "number" && typeof b === "number" && b >= 0 && b <= 31 ? a >> b : this.arith(op, a, b));
            break;
          }
          case OP.GETFIELD: {
            const s = st.pop() as MSym;
            const o = st.pop()!;
            st.push(this.getMemberFrom(o, s.id, fr.fn, loc[0]!));
            if (this.initializersRun !== initializersSeen) recount();
            break;
          }
          case OP.SETFIELD: {
            const v = st.pop()!;
            const s = st.pop() as MSym;
            const o = st.pop()!;
            this.setMemberFrom(o, s.id, v, fr.fn, loc[0]!);
            if (this.initializersRun !== initializersSeen) recount();
            break;
          }
          case OP.CALL:
          case OP.CALLSELF0: {
            const n = op === OP.CALL ? code[pc++]! : 0;
            const stLen = st.length;
            const mIdx = stLen - n - 1;
            const m = st[mIdx]!;
            if (!(m instanceof MMethod)) {
              st.length = mIdx;
              throw new VmError("Unexpected Type Error", `cannot invoke ${describe(m)}`);
            }
            const recv = n === 0 ? loc[0]! : st[mIdx + 1]!;
            const fn = m.fn;
            const self = m.self instanceof MClass || m.self instanceof MModule ? recv : m.self;
            if (fn.native) {
              const argc = n > 0 ? n - 1 : 0;
              let args: Value[];
              if (argc === 0) {
                args = EMPTY_ARGS;
              } else {
                args = new Array<Value>(argc);
                for (let k = 0; k < argc; k++) args[k] = st[mIdx + 2 + k]!;
              }
              st.length = mIdx;
              if (fn.arity !== undefined && argc !== fn.arity) nativeArgcError(fn, argc);
              fr.pc = pc;
              this.ops += ops;
              limit -= ops;
              ops = 0;
              const r = this.runNative(fn, self, args);
              limit = this.remainingWatchdogOps();
              st.push(r);
              break;
            }
            if (frames.length >= this.maxDepth) throw new VmError("Stack Overflow Error", `call depth ${frames.length}`);
            fr.pc = pc;
            if (n > 1) this.host?.onCallArgs?.(n - 1);
            const caller = fr;
            const nf = this.framePool.pop();
            if (nf) {
              nf.fn = fn;
              nf.pc = fn.pc;
              nf.opStart = fn.pc;
              const nl = nf.locals;
              nl.length = n > 0 ? n : 1;
              nl[0] = self;
              for (let k = 1; k < n; k++) nl[k] = st[mIdx + 1 + k]!;
              nf.st.length = 0;
              fr = nf;
            } else {
              const nl = new Array<Value>(n > 0 ? n : 1);
              nl[0] = self;
              for (let k = 1; k < n; k++) nl[k] = st[mIdx + 1 + k]!;
              fr = { fn, pc: fn.pc, opStart: fn.pc, locals: nl, st: [] };
            }
            st.length = mIdx;
            if (profile) profile.functions.set(fn.pc, fn);
            this.reserve(fr, caller);
            frames.push(fr);
            this.callTrace?.enter(fn);
            st = fr.st;
            loc = fr.locals;
            pc = fr.pc;
            break;
          }
          case OP.GETINDEX: {
            const i = st.pop()!;
            const a = st.pop()!;
            if (Array.isArray(a) && typeof i === "number" && i >= 0 && i < a.length) st.push(a[i]!);
            else if (a instanceof MDict && i instanceof MObj) {
              fr.pc = pc;
              this.ops += ops;
              ops = 0;
              st.push(a.get(i, this));
              limit = this.remainingWatchdogOps();
            } else st.push(this.aget(a, i, loc[0]!));
            break;
          }
          case OP.SETINDEX:
          case OP.SETINDEXKEEP: {
            const v = st.pop()!;
            const i = st.pop()!;
            const a = op === OP.SETINDEX ? st.pop()! : st[st.length - 1]!;
            if (Array.isArray(a) && typeof i === "number" && i >= 0 && i < a.length) a[i] = v;
            else if (a instanceof MDict && (i instanceof MObj || a.hashesOwnKeys)) {
              fr.pc = pc;
              this.ops += ops;
              ops = 0;
              this.putInDict(a, i, v);
              limit = this.remainingWatchdogOps();
            } else this.aput(a, i, v, fr.fn);
            break;
          }
          case OP.GETLOCAL:
            st.push(loc[code[pc++]!] ?? null);
            break;
          case OP.SETLOCAL:
            loc[code[pc++]!] = st.pop()!;
            break;
          case OP.NEWARRAY: {
            const n = this.sizeOf(st.pop()!);
            this.host?.onAlloc?.(arrayBytes(n));
            this.host?.onArrayAlloc(pc - 1);
            this.host?.chargeOp("op.newArray", n);
            st.push(new Array(n).fill(null));
            break;
          }
          case OP.NEWBYTES: {
            const n = this.sizeOf(st.pop()!);
            this.host?.onAlloc?.(byteArrayBytes(n));
            this.host?.chargeOp("op.newBytes", n);
            st.push(newBytes(n));
            break;
          }
          case OP.NEWDICT: {
            const hint = st.pop();
            const d = new MDict(typeof hint === "number" ? hint : 0);
            this.host?.onAlloc?.(dictBytes(d.capacity));
            st.push(d);
            break;
          }
          case OP.NEWOBJECT: {
            const c = st.pop()!;
            if (!(c instanceof MClass)) this.typeMismatch("Class definition", c);
            fr.pc = pc;
            this.ops += ops;
            limit -= ops;
            ops = 0;
            st.push(this.newObject(c));
            limit = this.remainingWatchdogOps();
            break;
          }
          case OP.RETURN: {
            const r = st.length > 0 ? st.pop()! : null;
            const done = frames.pop()!;
            if (this.framePool.length < 32) {
              done.locals.length = 0;
              done.st.length = 0;
              this.framePool.push(done);
            }
            this.callTrace?.leave();
            if (frames.length <= base) {
              return r;
            }
            fr = frames[frames.length - 1]!;
            st = fr.st;
            loc = fr.locals;
            pc = fr.pc;
            st.push(r);
            break;
          }
          case OP.RETSUB:
            pc = st.pop() as number;
            break;
          case OP.NEWSTRING:
            st.push(newStr(this.prg.strings.get(dv.getUint32(pc) & 0xffffff) ?? ""));
            pc += 4;
            break;
          case OP.GOTO:
            pc = pc + 2 + dv.getInt16(pc);
            break;
          case OP.GOTOFAR:
            pc = codePc(this.prg, dv.getUint32(pc));
            break;
          case OP.CALLSUB: {
            const target = pc + 2 + dv.getInt16(pc);
            st.push(pc + 2);
            pc = target;
            break;
          }
          case OP.IFTRUE:
          case OP.IFFALSE: {
            const v = st.pop()!;
            if (op === OP.IFTRUE ? shortCircuitsOr(v) : !truthy(v)) pc = pc + 2 + dv.getInt16(pc);
            else pc += 2;
            break;
          }
          case OP.EQ:
          case OP.NE: {
            const b = st.pop()!, a = st.pop()!;
            let r: boolean;
            if (isStr(a) && isStr(b) && (a instanceof String || b instanceof String)) {
              r = a === b;
              if (!r && String(a) === String(b)) this.host?.onStringEq?.(this.where());
            } else r = eq(a, b);
            st.push(op === OP.EQ ? r : !r);
            break;
          }
          case OP.LT:
          case OP.LTE:
          case OP.GT:
          case OP.GTE: {
            const b = st.pop()!, a = st.pop()!;
            let r: boolean;
            if (typeof a === "number" && typeof b === "number") {
              r = op === OP.LT ? a < b : op === OP.LTE ? a <= b : op === OP.GT ? a > b : a >= b;
            } else r = this.compare(op, a, b);
            st.push(r);
            break;
          }
          case OP.ISNULL:
            st.push(st.pop() === null);
            break;
          case OP.ISNOTNULL:
            st.push(st.pop() !== null);
            break;
          case OP.INSTANCEOF: {
            const c = st.pop()!;
            const v = st.pop()!;
            if (v instanceof MClass) throw new VmError("Unexpected Type Error", `instanceof needs an object on its left, not the class ${v.path}`);
            st.push(this.isA(v, c));
            break;
          }
          case OP.HAS: {
            const s = st.pop() as MSym;
            const v = st.pop()!;
            // Garmin: `null has :x` is fatal, not false
            if (v === null) throw new VmError("Null Reference Error", `has :${this.symName(s.id)} on null`);
            st.push(this.isHiddenFrom(v, s.id, loc[0]!) ? this.memberUnderHidden(v, s.id, loc[0]!) !== undefined : this.has(v, s.id));
            if (this.initializersRun !== initializersSeen) recount();
            break;
          }
          case OP.SKIP:
            break;
          case OP.PUSHINT:
            st.push(dv.getInt32(pc));
            pc += 4;
            break;
          case OP.PUSHFLOAT:
            st.push(new MFloat(dv.getFloat32(pc)));
            pc += 4;
            break;
          case OP.PUSHSYM:
            st.push(this.sym(dv.getUint32(pc)));
            pc += 4;
            break;
          case OP.PUSHSELF:
          case OP.SELF:
            st.push(loc[0]!);
            break;
          case OP.PUSHBOOL:
            st.push(code[pc++] !== 0);
            break;
          case OP.PUSHNULL:
            st.push(null);
            break;
          case OP.NOT: {
            const v = st.pop()!;
            if (typeof v === "number") st.push(~v);
            else if (typeof v === "boolean") st.push(!v);
            else if (v instanceof MLong) st.push(new MLong(BigInt.asIntN(64, ~v.v)));
            else this.typeMismatch("Number/Boolean/Long", v);
            break;
          }
          case OP.DUP:
            st.push(st[st.length - 1 - code[pc++]!]!);
            break;
          case OP.GETMODULE: {
            const s = st.pop() as MSym;
            // A module by its path (a module function's prologue): not a
            // scope search.
            const m = this.lookupScoped(null, fr.fn, s.id, false);
            if (m instanceof MModule) this.initModule(m);
            if (this.initializersRun !== initializersSeen) recount();
            st.push(m);
            break;
          }
          case OP.PUSHLONG:
            st.push(new MLong(dv.getBigInt64(pc)));
            pc += 8;
            break;
          case OP.PUSHDOUBLE:
            st.push(new MDouble(dv.getFloat64(pc)));
            pc += 8;
            break;
          case OP.THROW: {
            const v = st.pop()!;
            this.ops += ops;
            limit -= ops;
            ops = 0;
            throw new McThrow(v);
          }
          case OP.PUSHCHAR:
            st.push(new MChar(dv.getUint32(pc)));
            pc += 4;
            break;
          case OP.ARGS: {
            const n = code[pc++]!;
            if (loc.length !== n) this.argcError(fr, n);
            break;
          }
          case OP.ARGSRESERVE: {
            const n = code[pc++]!;
            let k = code[pc++]!;
            if (loc.length !== n) this.argcError(fr, n);
            if (fr.slots !== undefined && (fr.slots += k) > this.stackSlots) {
              fr.pc = pc;
              throw new VmError("Stack Overflow Error", `call depth ${frames.length}, ~${Math.round(fr.slots)} stack slots of ${this.stackSlots}`);
            }
            while (k--) loc.push(null);
            break;
          }
          case OP.PUSHINT0:
            st.push(0);
            break;
          case OP.PUSHINT8:
            st.push((code[pc++]! << 24) >> 24);
            break;
          case OP.PUSHINT16:
            st.push(dv.getInt16(pc));
            pc += 2;
            break;
          case OP.PUSHINT24:
            st.push(((code[pc]! << 24) >> 8) | (code[pc + 1]! << 8) | code[pc + 2]!);
            pc += 3;
            break;
          case OP.PUSHFLOAT0:
            st.push(new MFloat(0));
            break;
          case OP.PUSHLONG0:
            st.push(new MLong(0n));
            break;
          case OP.PUSHDOUBLE0:
            st.push(new MDouble(0));
            break;
          case OP.PUSHTRUE:
            st.push(true);
            break;
          case OP.PUSHFALSE:
            st.push(false);
            break;
          case OP.PUSHARRAY:
          case OP.PUSHBYTES:
          case OP.PUSHDICT:
            const made = this.container(dv.getUint32(pc) & 0xffffff);
            this.host?.onAlloc?.(ownBytes(made));
            st.push(made);
            if (op === OP.PUSHARRAY) this.host?.onArrayAlloc(pc - 1);
            pc += 4;
            break;
          case OP.FIND: {
            const s = dv.getUint32(pc);
            pc += 4;
            st.push(this.lookupScoped(loc[0]!, fr.fn, s));
            if (this.initializersRun !== initializersSeen) recount();
            break;
          }
          case OP.FINDFIELD: {
            const ms = dv.getUint32(pc);
            const s = dv.getUint32(pc + 4);
            pc += 8;
            const mod = this.lookupScoped(null, fr.fn, ms, false);
            // App modules and globals ($.x, PM.v) cost more than Toybox ones.
            if (mod instanceof MModule && (mod.path === "globals" || mod.path.startsWith("globals/"))) this.host?.onAppModuleGet?.();
            st.push(this.getMember(mod, s));
            if (this.initializersRun !== initializersSeen) recount();
            break;
          }
          case OP.GETLOCALFIELD: {
            const l = code[pc]!;
            const s = dv.getUint32(pc + 1);
            pc += 5;
            const lv = loc[l] ?? null;
            // b.abs() on a local Number compiles to getlocalfield too: price it
            // as a method lookup on a primitive, not a field read.
            if (isPrim(lv)) {
              hist[OP.GETLOCALFIELD]!--;
              hist[OP_GETFIELDK_PRIM]!++;
              if (profile) profile.bytecodeUs[profile.pc]! += (profile.opUs[OP_GETFIELDK_PRIM]! - profile.opUs[op]!) * profile.scale;
            }
            st.push(this.getMemberFrom(lv, s, fr.fn, loc[0]!));
            if (this.initializersRun !== initializersSeen) recount();
            break;
          }
          case OP.GETFIELDK: {
            const s = dv.getUint32(pc);
            pc += 4;
            const recv = st.pop()!;
            if (isPrim(recv)) {
              hist[OP.GETFIELDK]!--;
              hist[OP_GETFIELDK_PRIM]!++;
              if (profile) profile.bytecodeUs[profile.pc]! += (profile.opUs[OP_GETFIELDK_PRIM]! - profile.opUs[op]!) * profile.scale;
            }
            st.push(this.getMemberFrom(recv, s, fr.fn, loc[0]!));
            if (this.initializersRun !== initializersSeen) recount();
            break;
          }
          default:
            throw new VmError("System Error", `unknown opcode ${op} at pc ${pc - 1}`);
        }
      }
    } finally {
      this.ops += ops;
      if (profile) profile.pc = savedProfilePc;
    }
  }

  private argcError(fr: Frame, n: number): never {
    const got = fr.locals.length - 1;
    throw new VmError(got > n - 1 ? "Too Many Arguments Error" : "Too Few Arguments Error", `${fr.fn.name} expects ${n - 1}, got ${got}`);
  }

  add(a: Value, b: Value): Value {
    if (isStr(a) || isStr(b)) {
      const joined = this.strCharged(a) + this.strCharged(b);
      this.host?.onStrConcat?.(joined.length);
      return this.newString(joined);
    }
    return this.arith(OP.ADD, a, b);
  }

  private newString(s: string): Value {
    const made = newStr(s);
    this.host?.onAlloc?.(ownBytes(made));
    return made;
  }

  putInDict(d: MDict, key: Value, v: Value) {
    const k = dictKey(key);
    const larger = d.growsTo();
    if (larger !== null) this.host?.onAlloc?.(dictBytes(larger), dictBytes(d.capacity));
    d.put(k, v, this);
  }

  // Operators on the wrong types throw a catchable UnexpectedTypeException
  // in Garmin's simulator (SDK 9.3), naming the types the operator takes and
  // the two it got, ordered by Connect IQ's type number (found by mj fuzz).
  typeError(op: number, a: Value, b: Value): never {
    const want =
      op === OP.MUL || op === OP.DIV || op === OP.SUB ? "Number/Float/Long/Double"
      : op === OP.MOD || op === OP.SHL || op === OP.SHR || op === OP.XOR ? "Number/Long"
      : op === OP.AND || op === OP.OR ? "Number/Boolean/Long"
      : "Number/Float/Long/Double/Char";
    this.typeMismatch(want, a, b);
  }

  typeMismatch(want: string, ...given: Value[]): never {
    const kinds = new Map(given.map(typeTag).sort(([x], [y]) => x - y));
    this.throwException("Toybox.Lang.UnexpectedTypeException", `UnexpectedTypeException: Expected ${want}, given ${[...kinds.values()].join("/")}`.slice(0, GARMIN_MESSAGE_MAX));
  }

  arith(op: number, a: Value, b: Value): Value {
    if (a instanceof MFloat) {
      if (b instanceof MFloat || typeof b === "number") {
        const x = a.v, y = asFloat(b);
        switch (op) {
          case OP.ADD: return new MFloat(f32(x + y));
          case OP.SUB: return new MFloat(f32(x - y));
          case OP.MUL: return new MFloat(f32(x * y));
          case OP.DIV:
            if (y === 0) throw new VmError("Invalid Value", `${x} / 0`);
            return new MFloat(f32(x / y));
          default: this.typeError(op, a, b);
        }
      }
    } else if (typeof a === "number" && b instanceof MFloat) {
      const x = f32(a), y = b.v;
      switch (op) {
        case OP.ADD: return new MFloat(f32(x + y));
        case OP.SUB: return new MFloat(f32(x - y));
        case OP.MUL: return new MFloat(f32(x * y));
        case OP.DIV:
          if (y === 0) throw new VmError("Invalid Value", `${a} / 0`);
          return new MFloat(f32(x / y));
        default: this.typeError(op, a, b);
      }
    }
    if (a instanceof MLong || b instanceof MLong || a instanceof MDouble || b instanceof MDouble) this.host?.onWideArith?.();
    if (typeof a === "number" && typeof b === "number") {
      switch (op) {
        case OP.ADD:
          return (a + b) | 0;
        case OP.SUB:
          return (a - b) | 0;
        case OP.MUL:
          return Math.imul(a, b);
        case OP.DIV:
          if (b === 0) throw new VmError("Invalid Value", `divide by zero (${a} / 0)`);
          return (a / b) | 0;
        case OP.MOD:
          if (b === 0) throw new VmError("Invalid Value", `divide by zero (${a} % 0)`);
          return a % b | 0;
        case OP.AND:
          return a & b;
        case OP.OR:
          return a | b;
        case OP.XOR:
          return a ^ b;
        case OP.SHL:
          if (b < 0 || b > 31) this.host?.differs?.("shift", `Number shifted by ${b} at ${this.where()}: ${a << (b & 31)} in Garmin's simulator (count masked to 0..31), ${armLsl(a, b)} on the watch`);
          return armLsl(a, b);
        case OP.SHR:
          if (b < 0 || b > 31) this.host?.differs?.("shift", `Number shifted by ${b} at ${this.where()}: ${a >> (b & 31)} in Garmin's simulator (count masked to 0..31), ${armAsr(a, b)} on the watch`);
          return armAsr(a, b);
      }
    }
    if (typeof a === "boolean" || typeof b === "boolean") {
      // & and | take Booleans, also mixed with a whole number (Garmin:
      // (1l & false) is false); the number counts as true when non-zero.
      const truth = (v: Value) => (typeof v === "boolean" ? v : typeof v === "number" ? v !== 0 : v instanceof MLong ? v.v !== 0n : null);
      const x = truth(a), y = truth(b);
      if ((op === OP.AND || op === OP.OR) && x !== null && y !== null) return op === OP.AND ? x && y : x || y;
      this.typeError(op, a, b);
    }
    // A Char mixes only with a Number or Long, and only in +: Char + n and
    // n + Char give a Char. Char - anything throws on Garmin.
    const ca = a instanceof MChar, cb = b instanceof MChar;
    if (ca || cb) {
      const whole = (v: Value) => typeof v === "number" || v instanceof MLong;
      if (op === OP.ADD) {
        if (ca && whole(b)) return new MChar(((a as MChar).c + Number(BigInt.asIntN(32, toBig(b)))) | 0);
        if (cb && whole(a)) return new MChar(((b as MChar).c + Number(BigInt.asIntN(32, toBig(a)))) | 0);
        if (ca && cb) return newStr(this.str(a) + this.str(b));
      }
      this.typeError(op, a, b);
    }
    const ra = rank(a), rb = rank(b);
    if (ra === RANK.NONE || rb === RANK.NONE) this.typeError(op, a, b);
    const r = Math.max(ra, rb) === RANK.FLOAT && (ra === RANK.LONG || rb === RANK.LONG) ? RANK.DOUBLE : Math.max(ra, rb);
    if (r === RANK.LONG) {
      const x = toBig(a), y = toBig(b);
      let v: bigint;
      switch (op) {
        case OP.ADD: v = x + y; break;
        case OP.SUB: v = x - y; break;
        case OP.MUL: v = x * y; break;
        case OP.DIV:
          if (y === 0n) throw new VmError("Invalid Value", `${x} / 0`);
          v = x / y; break;
        case OP.MOD:
          if (y === 0n) throw new VmError("Invalid Value", `${x} % 0`);
          v = x % y; break;
        case OP.AND: v = x & y; break;
        case OP.OR: v = x | y; break;
        case OP.XOR: v = x ^ y; break;
        case OP.SHL:
        case OP.SHR:
          if (y < 0n || y > 63n) this.host?.differs?.("shift", `Long shifted by ${y} at ${this.where()}: Garmin's simulator masks the count to 0..63, the watch ${this.longShift === "halves" ? "shifts in two 32-bit halves" : "reads the count's low byte as signed and shifts the other way when it is negative"}`);
          v = this.longShift === "signedCount" ? longShiftSigned(x, Number(BigInt.asIntN(32, y)), op === OP.SHL) : op === OP.SHL ? longShl(x, Number(BigInt.asIntN(32, y))) : longShr(x, Number(BigInt.asIntN(32, y)));
          break;
        default: throw new VmError("Unexpected Type Error", `op ${op} on Long`);
      }
      return new MLong(BigInt.asIntN(64, v));
    }
    const x = toNum(a), y = toNum(b);
    let v: number;
    switch (op) {
      case OP.ADD: v = x + y; break;
      case OP.SUB: v = x - y; break;
      case OP.MUL: v = x * y; break;
      case OP.DIV:
        // Garmin: dividing a Float or Double by zero (0 or 0.0) is fatal.
        if (y === 0) throw new VmError("Invalid Value", `${x} / 0`);
        v = x / y; break;
      default:
        // %, &, |, ^, <<, >> take whole numbers only
        this.typeError(op, a, b);
    }
    return r === RANK.DOUBLE ? new MDouble(v) : new MFloat(f32(v));
  }

  compare(op: number, a: Value, b: Value): boolean {
    if (a instanceof MFloat && b instanceof MFloat) return inOrder(op, a.v, b.v);
    if (isNumberOrFloat(a) && isNumberOrFloat(b)) return compareNumbers(op, a, b);
    const ra = rank(a), rb = rank(b);
    // A Char compares with a Number or a Char only (not Long, Float, Double).
    const charVsFloat = (a instanceof MChar && rb >= RANK.LONG) || (b instanceof MChar && ra >= RANK.LONG);
    if (ra === RANK.NONE || rb === RANK.NONE || charVsFloat) this.typeError(op, a, b);
    return compareNumbers(op, a, b);
  }

  private sizeOf(v: Value): number {
    const n = low32(this, v);
    if (n < 0) throw new VmError("Invalid Value", `new array of size ${n}`);
    return n;
  }

  private checkIndex(a: Value[] | Uint8Array, i: Value): asserts i is number {
    if (typeof i !== "number") this.typeMismatch("Number", i);
    if (i < 0 || i >= a.length) throw new VmError("Array Out Of Bounds Error", `index ${i}, size ${a.length}`);
  }

  private aget(a: Value, i: Value, self: Value): Value {
    if (Array.isArray(a) || a instanceof Uint8Array) {
      this.checkIndex(a, i);
      return a[i]!;
    }
    if (a instanceof MDict) return a.get(dictKey(i));
    if (hasMembersByIndex(a)) {
      if (!(i instanceof MSym)) this.typeMismatch("Symbol", i);
      const v = this.isHiddenFrom(a, i.id, self) ? this.memberUnderHidden(a, i.id, self) : this.member(a, i.id);
      if (v === undefined) throw this.missingMemberError(a, i.name);
      if (v instanceof MMethod && !v.made) throw new VmError("Unexpected Type Error", `[:${i.name}] reads a function`);
      return v;
    }
    this.typeMismatch("Object/Array/Dictionary/ByteArray", a);
  }

  private aput(a: Value, i: Value, v: Value, fn: Fn) {
    if (Array.isArray(a)) {
      this.checkIndex(a, i);
      a[i] = v;
    } else if (a instanceof Uint8Array) {
      if (typeof i !== "number") this.typeMismatch("Number", i);
      const byte = byteOf(this, v);
      this.checkIndex(a, i);
      a[i] = byte;
    } else if (a instanceof MDict) this.putInDict(a, i, v);
    else if (hasMembersByIndex(a)) {
      if (!(i instanceof MSym)) this.typeMismatch("Symbol", i);
      if (this.member(a, i.id) === undefined) throw this.missingMemberError(a, i.name);
      // Even a class's own code can't write its hidden fields this way, though it can read them.
      this.setMemberFrom(a, i.id, v, fn, null);
    } else this.typeMismatch("Float/Object/Array/Dictionary", a);
  }

  isA(v: Value, c: Value): boolean {
    if (v instanceof MStaticSelf) return false;
    if (c instanceof MClass) {
      const vc = this.classOf(v);
      if (vc && vc.isSubclassOf(c)) return true;
      if (c.path === "Toybox.Lang.Object" && v !== null) return true;
      return false;
    }
    if (c instanceof MModule) return v === c;
    return false;
  }

  has(v: Value, sym: number): boolean {
    if (v instanceof MModule) {
      if (v === this.toybox) this.host?.refuseModule(this.symName(sym));
      this.initModule(v);
      const m = v.members.get(sym);
      if (m instanceof MClass && m.standIn) return this.host?.apiHas?.(v.path, this.symName(sym)) ?? false;
      if (m !== undefined) return this.host?.apiAllowed?.(v.path, this.symName(sym)) ?? true;
      // Toybox modules: ask the API declarations (has-checks on things this
      // simulator has not implemented still answer like the device).
      return this.host?.apiHas?.(v.path, this.symName(sym)) ?? false;
    }
    if (v instanceof MStaticSelf) return false;
    if (v instanceof MClass) {
      for (let c: MClass | null = v; c; c = c.parent) if (this.fieldOfClass(c, sym)) return true;
      if (this.member(v, sym) !== undefined) return !(v.native && v.hidden.has(sym)) && (this.host?.apiAllowed?.(v.path, this.symName(sym)) ?? true);
      return this.host?.apiHas?.(v.path, this.symName(sym)) ?? false;
    }
    if (v === null) return false;
    let c = this.classOf(v);
    for (; c && !c.native; c = c.parent) if (c.members.has(sym)) return true;
    if (this.member(v, sym) !== undefined) return c ? this.host?.apiAllowed?.(c.path, this.symName(sym)) ?? true : true;
    const name = this.symName(sym);
    for (let own = c; own; own = own.parent) if (this.host?.apiHas?.(own.path, name) || (own.module && this.host?.apiHas?.(own.module.path, name))) return true;
    return false;
  }

  strCharged(v: Value): string {
    if (Array.isArray(v) || v instanceof Uint8Array || v instanceof MDict) this.host?.onListToText?.(v);
    return this.str(v);
  }

  str(v: Value): string {
    if (v === null) return "null";
    if (typeof v === "string") return v;
    if (v instanceof String) return v.valueOf();
    if (typeof v === "number" || typeof v === "boolean") return String(v);
    if (v instanceof MFloat || v instanceof MDouble) {
      return fmtFloat(v.v);
    }
    if (v instanceof MLong) return v.v.toString();
    if (v instanceof MChar) return printedChar(v.c);
    if (v instanceof MSym) return `symbol (${v.id})`;
    if (v instanceof MResourceId) return "ResourceId";
    if (Array.isArray(v)) return "[" + v.map((x) => this.str(x)).join(", ") + "]";
    if (v instanceof Uint8Array) return "[" + [...v].join(", ") + "]";
    if (v instanceof MDict) return "{" + v.entries().map(([k, x]) => `${this.str(k)}=>${this.str(k instanceof MObj ? v.get(k, this) : x)}`).join(", ") + "}";
    if (v instanceof MObj) {
      const ts = this.idOf("toString");
      const m = ts >= 0 ? v.cls.lookup(ts) : undefined;
      if (m && isFn(m) && !m.native) return this.str(this.call(m, v, []));
      if (v.nat?.toString && typeof v.nat.str === "function") return v.nat.str();
      return `Obj: ${v.id}`;
    }
    if (v instanceof StoredObject) return v.image ? `${v.className} ${v.image.canvas.w}x${v.image.canvas.h}` : v.className;
    if (v instanceof MMethod) return `Obj: method`;
    if (v instanceof MClass) return `Class: ${v.name}`;
    if (v instanceof MModule) return `Module: ${v.name}`;
    return String(v);
  }
}

export function shortPath(p: string) {
  const i = p.lastIndexOf("/source/");
  if (i >= 0) return p.slice(i + 1);
  return p.split("/").slice(-2).join("/");
}

// Equal strings in one constant array or dictionary are one String. A nested one has its own, except in a jsonData
// resource (fixtures/semantics).
function cloneConst(v: Value, shared?: Map<string, String>): Value {
  if (v instanceof Uint8Array) return newBytes(v);
  const strings = shared ?? new Map<string, String>();
  const held = (x: Value): Value => {
    if (typeof x !== "string") return cloneConst(x, shared);
    let made = strings.get(x);
    if (!made) strings.set(x, (made = new ConstantString(x)));
    return made;
  };
  if (Array.isArray(v)) return v.map(held);
  if (v instanceof MDict) {
    const d = new MDict(v.size);
    for (const [k, val] of v.entries()) d.put(held(k), held(val));
    return d;
  }
  return v;
}

// `iftrue` is what `a || b` compiles to. Garmin's simulator takes it for a true Boolean, Number or Long only, so
// `object || b` still runs b, and `if (object)` (iffalse) counts as true. fixtures/semantics or.dict.
const shortCircuitsOr = (v: Value): boolean => (typeof v === "boolean" || typeof v === "number" || v instanceof MLong) && truthy(v);

export function truthy(v: Value): boolean {
  if (typeof v === "boolean") return v;
  if (v === null) return false;
  if (typeof v === "number") return v !== 0;
  if (v instanceof MLong) return v.v !== 0n;
  return true;
}

// Shifts as the fenix 9 Pro's 32-bit ARM does them (the watch, not Garmin's
// simulator, which masks the count): a register shift uses the count's low
// byte, so 32..255 (and -7, which is 249) shift everything out.
function armLsl(x: number, n: number): number {
  const c = n & 255;
  return c >= 32 ? 0 : (x << c) | 0;
}
function armLsr(x: number, n: number): number {
  const c = n & 255;
  return c >= 32 ? 0 : (x >>> c) | 0;
}
function armAsr(x: number, n: number): number {
  const c = n & 255;
  return c >= 32 ? (x < 0 ? -1 : 0) : x >> c;
}
// Long shifts on the fenix 9 Pro, from its fuzz stage (profile facts.longShift).
// "halves", 288 results on firmware 6.74 and 7.22: << is a 64-bit shift by the
// count's low byte (64..255 give 0, 256 shifts by 0); >> runs on two 32-bit
// halves: a shortcut when the top half is 0, else a signed n < 32 test (so
// Long.MIN >> -7 is -4294967296 and Long.MIN >> 256 is 0x80000000FFFFFFFF).
// "signedCount", 58 changed results on firmware 8.26: the count's low byte is
// signed, and a negative one shifts the other way, << turning into >>> (so
// -5l << -1 is 0x7FFFFFFFFFFFFFFD). Counts of 64 and more weren't tested.
function longShl(x: bigint, n: number): bigint {
  const c = n & 255;
  return c >= 64 ? 0n : BigInt.asIntN(64, x << BigInt(c));
}
function longShiftSigned(x: bigint, n: number, left: boolean): bigint {
  const c = (n << 24) >> 24;
  if (c < 0) return -c >= 64 ? 0n : left ? BigInt.asIntN(64, BigInt.asUintN(64, x) >> BigInt(-c)) : BigInt.asIntN(64, x << BigInt(-c));
  if (left) return c >= 64 ? 0n : BigInt.asIntN(64, x << BigInt(c));
  return x >> BigInt(Math.min(c, 63));
}
function longShr(x: bigint, n: number): bigint {
  const lo = Number(BigInt.asIntN(32, x)), hi = Number(BigInt.asIntN(32, x >> 32n));
  const join = (h: number, l: number) => BigInt.asIntN(64, (BigInt(h) << 32n) | BigInt(l >>> 0));
  if (hi === 0) return BigInt(armLsr(lo, n) >>> 0);
  if (n < 32) return join(armAsr(hi, n), armLsr(lo, n) | armLsl(hi, 32 - n));
  return join(armAsr(hi, n), armAsr(hi, n - 32));
}

const isToybox = (m: MModule) => m.path === "Toybox" || m.path.startsWith("Toybox.");

const hasMembersByIndex = (v: Value) => v instanceof MObj || (v instanceof MModule && !isToybox(v)) || v instanceof MMethod;

const GARMIN_MESSAGE_MAX = 127;

// Connect IQ's type numbers and names, as Garmin's error messages use them.
function typeTag(v: Value): [number, string] {
  if (v === null || v === undefined) return [0, "null"];
  if (typeof v === "number") return [1, "Number"];
  if (v instanceof MFloat) return [2, "Float"];
  if (isStr(v)) return [3, "String"];
  if (Array.isArray(v)) return [5, "Array"];
  if (v instanceof MMethod) return [6, "Method"];
  if (v instanceof MClass) return [7, "Class definition"];
  if (v instanceof MSym) return [8, "Symbol"];
  if (v instanceof MResourceId) return [8, "ResourceId"];
  if (typeof v === "boolean") return [9, "Boolean"];
  if (v instanceof MModule) return v.path.startsWith("Toybox") ? [10, "Primitive Module"] : [4, "Object"];
  if (v instanceof MDict) return [11, "Dictionary"];
  if (v instanceof MLong) return [14, "Long"];
  if (v instanceof MDouble) return [15, "Double"];
  if (v instanceof MChar) return [19, "Char"];
  if (v instanceof Uint8Array) return [20, "ByteArray"];
  if (v instanceof MObj && v.cls.path === "Toybox.Lang.WeakReference") return [16, "Weak reference"];
  return [4, "Object"];
}

const RANK = { NONE: 0, NUMBER: 1, LONG: 2, FLOAT: 3, DOUBLE: 4 } as const;
type Rank = (typeof RANK)[keyof typeof RANK];

function rank(v: Value): Rank {
  if (typeof v === "number") return RANK.NUMBER;
  if (v instanceof MLong) return RANK.LONG;
  if (v instanceof MFloat) return RANK.FLOAT;
  if (v instanceof MDouble) return RANK.DOUBLE;
  if (v instanceof MChar) return RANK.NUMBER;
  return RANK.NONE;
}

export function toNum(v: Value): number {
  if (typeof v === "number") return v;
  if (v instanceof MFloat || v instanceof MDouble) return v.v;
  if (v instanceof MLong) return Number(v.v);
  if (v instanceof MChar) return v.c;
  if (typeof v === "boolean") return v ? 1 : 0;
  throw new VmError("Unexpected Type Error", `expected a number, got ${describe(v)}`);
}

export function to32(vm: VM, x: number): number {
  if (Number.isNaN(x)) {
    vm.host?.differs?.("nanTo32", `NaN converted to a Number at ${vm.where()}: 0 on the watch, -2147483648 in Garmin's simulator on an Intel or AMD computer`);
    return 0;
  }
  if (x >= 2147483648) {
    vm.host?.differs?.("floatTo32", `${x} converted to a Number at ${vm.where()}: 2147483647 on the watch, -2147483648 in Garmin's simulator on an Intel or AMD computer`);
  }
  return Math.max(-2147483648, Math.min(2147483647, x)) | 0;
}

export const ENCODABLE = "Number/Float/Boolean/Long/Double";
export const isEncodable = (v: Value) => typeof v === "number" || typeof v === "boolean" || v instanceof MFloat || v instanceof MLong || v instanceof MDouble;

export function low32(vm: VM, v: Value): number {
  if (!isEncodable(v)) vm.typeMismatch(ENCODABLE, v);
  return v instanceof MLong ? Number(BigInt.asIntN(32, v.v)) : to32(vm, toNum(v));
}

export function dictKey(k: Value): Value {
  if (k === null) throw new VmError("Unexpected Type Error", "null as a Dictionary key");
  return k;
}

export function byteOf(vm: VM, v: Value): number {
  if (typeof v !== "number" && !(v instanceof MChar)) vm.typeMismatch("Number/Char", v);
  const n = toNum(v);
  if (n < -128 || n > (v instanceof MChar ? 127 : 255)) vm.throwException("Toybox.Lang.ValueOutOfBoundsException", "Number is too large to fit within a byte");
  return n & 255;
}

function toBig(v: Value): bigint {
  if (typeof v === "number") return BigInt(v);
  if (v instanceof MLong) return v.v;
  if (v instanceof MChar) return BigInt(v.c);
  return BigInt(Math.trunc(toNum(v)));
}

const isNumberOrFloat = (v: Value): v is number | MFloat => typeof v === "number" || v instanceof MFloat;
const asFloat = (v: number | MFloat): number => (typeof v === "number" ? f32(v) : v.v);

export function compareNumbers(op: number, a: Value, b: Value): boolean {
  if (typeof a === "number" && typeof b === "number") return inOrder(op, a, b);
  if (isNumberOrFloat(a) && isNumberOrFloat(b)) return inOrder(op, asFloat(a), asFloat(b));
  if (rank(a) === RANK.LONG && rank(b) === RANK.LONG) return inOrder(op, toBig(a), toBig(b));
  return inOrder(op, toNum(a), toNum(b));
}

export function inOrder<T extends number | bigint | string>(op: number, x: T, y: T): boolean {
  switch (op) {
    case OP.LT: return x < y;
    case OP.LTE: return !(x > y);
    case OP.GT: return x > y;
    default: return !(x < y);
  }
}

// Garmin compares a Boolean with another value by the 32 bits the value is stored in, so `true == 1` but not 1.0.
function rawBits(v: Value): number | null {
  if (typeof v === "number") return v;
  if (v instanceof MChar) return v.c;
  if (v instanceof MFloat) return new Int32Array(Float32Array.of(v.v).buffer)[0]!;
  return null;
}

export function eq(a: Value, b: Value): boolean {
  if (a instanceof MFloat && isNumberOrFloat(b)) return a.v === asFloat(b);
  if (typeof a === "number" && b instanceof MFloat) return f32(a) === b.v;
  if ((a instanceof MFloat || a instanceof MDouble) && Number.isNaN(a.v)) return false;
  if ((b instanceof MFloat || b instanceof MDouble) && Number.isNaN(b.v)) return false;
  if (a === b) return true;
  if (a === null || b === null) return false;
  const ra = rank(a), rb = rank(b);
  if (ra !== RANK.NONE && rb !== RANK.NONE) {
    if (ra === RANK.LONG || rb === RANK.LONG) {
      if (ra <= RANK.LONG && rb <= RANK.LONG) return toBig(a) === toBig(b);
    }
    return toNum(a) === toNum(b);
  }
  if (typeof a === "boolean") return Number(a) === rawBits(b);
  if (typeof b === "boolean") return Number(b) === rawBits(a);
  if (isStr(a) && isStr(b)) return String(a) === String(b); // by text (equals, indexOf, keys)
  if (a instanceof MSym && b instanceof MSym) return a.id === b.id;
  if (a instanceof MResourceId && b instanceof MResourceId) return a.id === b.id;
  if (a instanceof MObj && b instanceof MObj) return a.nat?.weakly !== undefined && a.nat.weakly === b.nat?.weakly;
  return false;
}


export function describe(v: Value): string {
  if (v === null) return "null";
  if (isStr(v)) { const t = String(v); return `String "${t.length > 20 ? t.slice(0, 20) + "…" : t}"`; }
  if (typeof v === "number") return `Number ${v}`;
  if (v instanceof MFloat) return `Float ${v.v}`;
  if (v instanceof MSym) return `Symbol :${v.name}`;
  return typeName(v);
}
