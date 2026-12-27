import { instructionSize } from "../prg/disasm.ts";
import { codePc, SPACE, space, VT, type ClassDef, type FieldDef, type Prg } from "../prg/reader.ts";
import { OP } from "../vm/vm.ts";

interface Instruction {
  pc: number;
  op: number;
  next: number;
  a: number;
  b: number;
  target?: number;
}

interface Scope {
  def: ClassDef;
  name: string;
  members: Map<number, FieldDef>;
  parent?: Scope;
  module?: Scope;
}

type Shape = "unknown" | "null" | "number" | "boolean" | "char" | "string" | "array" | "dict" | "bytes"
  | { kind: "scope"; scope: Scope; instance: boolean }
  | { kind: "native"; name: string; instance: boolean }
  | { kind: "symbol"; id: number }
  | { kind: "lookup"; receiver: Shape; sym: number; pc: number };

interface Operand {
  shape: Shape;
  path?: number[];
  calls?: number[];
}

interface State {
  stack: Operand[];
  locals: Shape[];
}

export interface BytecodeFunction {
  pc: number;
  name: string;
  qualified: string;
  argc: number;
  locals: number;
  instructions: Instruction[];
  edges: Map<number, number[]>;
  calls: Map<number, { sym: number | undefined; target?: number; lookup?: number; primitive: boolean; conversion?: boolean; native?: string; argc?: number }>;
  callbacks: Set<number>;
  reads: Map<number, { sym: number; path: number[] }>;
  members: Map<number, number | undefined>;
  writes: Map<number, { sym: number | undefined; field?: FieldDef; shape: Shape }>;
  dictWrites: Set<number>;
  concats: Set<number>;
  conditions: Map<number, number[]>;
}

interface FunctionBody extends BytecodeFunction {
  owner: Scope;
}

const UNKNOWN: Operand = { shape: "unknown" };
const OFFSET_MASK = 0xffffff;
const inApp = (ref: number) => space(ref) === SPACE.CODE || space(ref) === SPACE.EXT_CODE;

function decode(prg: Prg): Instruction[] {
  const code = prg.code;
  const dv = new DataView(code.buffer, code.byteOffset, code.byteLength);
  const out: Instruction[] = [];
  for (let pc = 0; pc < code.length;) {
    const op = code[pc]!;
    const next = pc + instructionSize(op);
    if (next > code.length) break;
    let a = code[pc + 1] ?? 0;
    let b = code[pc + 2] ?? 0;
    let target: number | undefined;
    switch (op) {
      case OP.FINDFIELD: b = dv.getUint32(pc + 5); a = dv.getUint32(pc + 1); break;
      case OP.GETLOCALFIELD: b = dv.getUint32(pc + 2); break;
      case OP.GETFIELDK: case OP.FIND: case OP.PUSHSYM: a = dv.getUint32(pc + 1); break;
      case OP.GOTO: case OP.CALLSUB: case OP.IFTRUE: case OP.IFFALSE: target = next + dv.getInt16(pc + 1); break;
      case OP.GOTOFAR: target = codePc(prg, dv.getUint32(pc + 1)); break;
    }
    out.push({ pc, op, next, a, b, target });
    pc = next;
  }
  return out;
}

function sameShape(a: Shape, b: Shape): boolean {
  if (a === b) return true;
  if (typeof a === "string" || typeof b === "string") return false;
  if (a.kind === "scope" && b.kind === "scope") return a.scope === b.scope && a.instance === b.instance;
  if (a.kind === "native" && b.kind === "native") return a.name === b.name && a.instance === b.instance;
  if (a.kind === "symbol" && b.kind === "symbol") return a.id === b.id;
  return a.kind === "lookup" && b.kind === "lookup" && a.pc === b.pc && a.sym === b.sym && sameShape(a.receiver, b.receiver);
}

function sameList(a: number[] | undefined, b: number[] | undefined): boolean {
  return a === b || (a !== undefined && b !== undefined && a.length === b.length && a.every((n, i) => n === b[i]));
}

function mergeCalls(a: number[] | undefined, b: number[] | undefined): number[] | undefined {
  if (!a || !b || sameList(a, b)) return a ?? b;
  return [...new Set([...a, ...b])].sort((x, y) => x - y);
}

function mergeState(into: State, from: State): boolean {
  if (into.stack.length !== from.stack.length) return false;
  let changed = false;
  for (let i = 0; i < into.stack.length; i++) {
    const a = into.stack[i]!, b = from.stack[i]!;
    const shape = sameShape(a.shape, b.shape) ? a.shape : "unknown";
    const path = sameList(a.path, b.path) ? a.path : undefined;
    const calls = mergeCalls(a.calls, b.calls);
    if (shape !== a.shape || path !== a.path || !sameList(calls, a.calls)) {
      into.stack[i] = { shape, path, calls };
      changed = true;
    }
  }
  for (let i = 0; i < into.locals.length; i++) {
    if (into.locals[i] !== "unknown" && !sameShape(into.locals[i]!, from.locals[i] ?? "unknown")) {
      into.locals[i] = "unknown";
      changed = true;
    }
  }
  return changed;
}

function scopeValue(scope: Scope, instance = false): Shape {
  return { kind: "scope", scope, instance };
}

function valueShape(shape: Shape): Shape {
  return typeof shape === "object" && shape.kind === "lookup" ? "unknown" : shape;
}

function symbolOf(shape: Shape): number | undefined {
  return typeof shape === "object" && shape.kind === "symbol" ? shape.id : undefined;
}

function declaredShape(type: VT): Shape {
  switch (type) {
    case VT.INT: case VT.FLOAT: case VT.LONG: case VT.DOUBLE: return "number";
    case VT.BOOLEAN: return "boolean";
    case VT.CHAR: return "char";
    case VT.STRING: return "string";
    case VT.ARRAY: return "array";
    case VT.HASH: return "dict";
    case VT.BYTEARRAY: return "bytes";
    default: return "unknown";
  }
}

const CONVERSIONS = new Set(["toNumber", "toFloat"]);
const SCALAR = new Map<Shape, string>([["number", "Number"], ["boolean", "Boolean"], ["char", "Char"]]);
const COMPARISONS = new Set<number>([OP.EQ, OP.NE, OP.LT, OP.LTE, OP.GT, OP.GTE, OP.INSTANCEOF, OP.HAS]);
const BUILTIN = new Map<Shape, string>([["array", "Array"], ["dict", "Dictionary"], ["bytes", "ByteArray"], ["string", "String"]]);

export function analyzeBytecode(prg: Prg): BytecodeFunction[] {
  const name = (sym: number) => prg.symbols.get(sym) ?? `sym${sym}`;
  const scopes = new Map<number, Scope>();
  const modules = new Map<number, Scope>();
  for (const def of prg.classdefs.values()) {
    const scope = { def, name: def.moduleSym ? name(def.moduleSym) : `class@${def.offset}`, members: new Map(def.fields.map((f) => [f.sym, f])) };
    scopes.set(def.offset, scope);
    if (def.moduleSym) modules.set(def.moduleSym, scope);
  }
  const globals = modules.get(prg.symbolIds.get("globals") ?? -1);
  const statics = modules.get(prg.symbolIds.get("statics") ?? -1);
  const staticOwners = new Map<Scope, Scope>();
  const classStatics = new Map<Scope, Scope>();
  for (const scope of scopes.values()) {
    scope.module = modules.get(scope.def.parentModuleSym);
    if (space(scope.def.extendsRef) === SPACE.DATA && scope.def.extendsRef !== 0) scope.parent = scopes.get(scope.def.extendsRef & OFFSET_MASK);
    for (const f of scope.members.values()) {
      if (f.type !== VT.CLASS || f.flags === 7 || space(f.value) !== SPACE.DATA) continue;
      const cls = scopes.get(f.value & OFFSET_MASK);
      if (cls) cls.name = [scope.name, name(f.sym)].filter((s) => s !== "globals").join("/");
    }
    const staticDef = statics?.members.get(scope.def.staticsSym);
    const staticScope = staticDef && scopes.get(staticDef.value & OFFSET_MASK);
    if (staticScope && staticScope !== scope) {
      staticOwners.set(staticScope, scope);
      classStatics.set(scope, staticScope);
    }
  }

  const functions = new Map<number, FunctionBody>();
  for (const scope of scopes.values()) {
    for (const field of scope.members.values()) {
      if (field.type !== VT.METHOD || !inApp(field.value)) continue;
      const pc = codePc(prg, field.value);
      const shared = functions.get(pc);
      if (shared) {
        shared.qualified = `shared ${shared.name}@${pc}`;
        continue;
      }
      const shortName = name(field.sym);
      const owner = staticOwners.get(scope) ?? scope;
      functions.set(pc, {
        pc, name: shortName, qualified: `${owner.name}.${shortName}`, owner, argc: 1, locals: 0, instructions: [],
        edges: new Map(), calls: new Map(), callbacks: new Set(), reads: new Map(), members: new Map(), writes: new Map(),
        dictWrites: new Set(), concats: new Set(), conditions: new Map(),
      });
    }
  }

  const bodies = [...functions.values()].sort((a, b) => a.pc - b.pc);
  let current: FunctionBody | undefined;
  let nextBody = 0;
  for (const ins of decode(prg)) {
    if (ins.pc === bodies[nextBody]?.pc) current = bodies[nextBody++];
    current?.instructions.push(ins);
  }
  for (const fn of bodies) {
    for (const { op, a, b } of fn.instructions) {
      if (op === OP.ARGS || op === OP.ARGSRESERVE) fn.argc = a;
      if (op === OP.ARGSRESERVE) fn.locals += b;
      else if (op === OP.RESERVE) fn.locals += a;
      else if (op !== OP.ARGS && op !== OP.NOP) break;
    }
  }

  const fieldShapes = new Map<FieldDef, Shape>();
  const unknownWrites = new Set<number>();
  const nativeScope = (sym: number): Shape => {
    const label = name(sym);
    return label === "Toybox" || label.startsWith("Toybox_") ? { kind: "native", name: label.replace(/^Toybox_?/, "").replaceAll("_", "."), instance: false } : "unknown";
  };
  function member(scope: Scope, sym: number): FieldDef | undefined {
    for (let owner: Scope | undefined = scope; owner; owner = owner.parent) {
      const found = owner.members.get(sym) ?? classStatics.get(owner)?.members.get(sym);
      if (found) return found;
    }
    if (scope.def.moduleSym) {
      for (let parent = scope.module; parent; parent = parent.module) {
        const found = parent.members.get(sym);
        if (found) return found;
      }
    }
    return undefined;
  }
  function fieldShape(field: FieldDef): Shape {
    if (field.type === VT.MODULE) {
      const scope = modules.get(field.value);
      return scope ? scopeValue(scope) : nativeScope(field.value);
    }
    if (field.type === VT.CLASS) {
      if (space(field.value) === SPACE.NATIVE) {
        const link = prg.linkTable[field.value & OFFSET_MASK];
        return link ? { kind: "native", name: name(link.classSym), instance: false } : "unknown";
      }
      const scope = scopes.get(field.value & OFFSET_MASK);
      return scope ? scopeValue(scope) : "unknown";
    }
    return declaredShape(field.type);
  }

  function binding(fn: FunctionBody, shape: Shape, sym: number, lexical: boolean): { field?: FieldDef; receiver: Shape } {
    if (typeof shape === "object" && shape.kind === "scope") {
      const field = member(shape.scope, sym);
      if (field) return { field, receiver: shape };
    }
    if (lexical) {
      for (let scope = fn.owner.def.moduleSym ? fn.owner : fn.owner.module; scope; scope = scope.module) {
        const field = scope.members.get(sym);
        if (field) return { field, receiver: scopeValue(scope) };
      }
      const field = globals?.members.get(sym);
      if (field && globals) return { field, receiver: scopeValue(globals) };
    }
    return { receiver: shape };
  }

  function read(fn: FunctionBody, receiver: Operand, sym: number, pc: number, lexical = false): Operand {
    const { field, receiver: bound } = binding(fn, valueShape(receiver.shape), sym, lexical);
    if (lexical && !field) {
      const scope = modules.get(sym);
      const native = nativeScope(sym);
      if (scope || native !== "unknown") return { shape: scope ? scopeValue(scope) : native };
    }
    const path = receiver.path && [...receiver.path, sym];
    if (path && (!field || (field.type !== VT.METHOD && field.type !== VT.CLASS && field.type !== VT.MODULE))) fn.reads.set(pc, { sym, path });
    else fn.reads.delete(pc);
    if (field?.type === VT.METHOD) return { shape: { kind: "lookup", receiver: bound, sym, pc } };
    const known = field && !unknownWrites.has(sym) ? fieldShapes.get(field) ?? fieldShape(field) : "unknown";
    return { shape: known === "unknown" ? { kind: "lookup", receiver: bound, sym, pc } : known, path };
  }

  function analyze(fn: FunctionBody, capture: boolean) {
    const byPc = new Map(fn.instructions.map((x) => [x.pc, x]));
    const states = new Map<number, State>();
    const pending = new Set<number>();
    const handlers = prg.exceptions.filter((ex) => byPc.has(ex.handler));
    const visit = (pc: number, state: State) => {
      if (!byPc.has(pc)) return;
      const prev = states.get(pc);
      if (!prev) states.set(pc, { stack: state.stack.slice(), locals: state.locals.slice() });
      if (!prev || mergeState(prev, state)) pending.add(pc);
    };
    const locals: Shape[] = Array.from({ length: fn.argc + fn.locals }, () => "unknown");
    locals[0] = scopeValue(fn.owner, !fn.owner.def.moduleSym);
    visit(fn.pc, { stack: [], locals });

    for (const pc of pending) {
      pending.delete(pc);
      const { op, a, b, next, target } = byPc.get(pc)!;
      const stored = states.get(pc)!;
      const state = { stack: stored.stack.slice(), locals: stored.locals.slice() };
      const { stack, locals } = state;
      const pop = () => stack.pop() ?? UNKNOWN;
      const push = (shape: Shape, calls?: number[]) => stack.push({ shape, calls });
      const local = (slot: number): Operand => ({ shape: locals[slot] ?? "unknown", path: [slot] });
      const edges: number[] = [];
      const follow = (to: number, value = state) => {
        if (!byPc.has(to)) return;
        edges.push(to);
        visit(to, value);
      };

      switch (op) {
        case OP.NOP: case OP.SKIP: case OP.ARGS: case OP.RESERVE: case OP.ARGSRESERVE: break;
        case OP.POP: pop(); break;
        case OP.PUSHSELF: case OP.SELF: stack.push(local(0)); break;
        case OP.GETLOCAL: stack.push(local(a)); break;
        case OP.SETLOCAL: locals[a] = pop().shape; break;
        case OP.DUP: stack.push(stack[stack.length - 1 - a] ?? UNKNOWN); break;
        case OP.FIND: stack.push(read(fn, local(0), a, pc, true)); break;
        case OP.GETLOCALFIELD: stack.push(read(fn, local(a), b, pc)); break;
        case OP.GETFIELDK: stack.push(read(fn, pop(), a, pc)); break;
        case OP.GETFIELD: {
          const sym = symbolOf(pop().shape);
          const receiver = pop();
          fn.members.set(pc, sym);
          stack.push(sym === undefined ? UNKNOWN : read(fn, receiver, sym, pc));
          break;
        }
        case OP.FINDFIELD: {
          const scope = modules.get(a);
          stack.push(read(fn, scope ? { shape: scopeValue(scope) } : read(fn, UNKNOWN, a, pc, true), b, pc));
          break;
        }
        case OP.SETFIELD: {
          const { shape } = pop();
          const sym = symbolOf(pop().shape);
          const receiver = pop();
          const field = sym === undefined ? undefined : binding(fn, receiver.shape, sym, sameList(receiver.path, [0])).field;
          fn.members.set(pc, sym);
          fn.writes.set(pc, { sym, field, shape });
          break;
        }
        case OP.GETMODULE: {
          const sym = symbolOf(pop().shape);
          stack.push(sym === undefined ? UNKNOWN : read(fn, UNKNOWN, sym, pc, true));
          break;
        }
        case OP.NEWOBJECT: {
          const { shape } = pop();
          if (typeof shape === "object" && shape.kind === "scope") {
            const init = prg.symbolIds.get("<init>");
            const field = init === undefined ? undefined : shape.scope.members.get(init);
            if (capture && field?.type === VT.METHOD && inApp(field.value)) {
              fn.calls.set(pc, { sym: init, target: field.value & OFFSET_MASK, primitive: false });
            }
            push(scopeValue(shape.scope, true));
          } else {
            if (capture) fn.calls.set(pc, { sym: undefined, primitive: false, native: typeof shape === "object" && shape.kind === "native" ? shape.name : undefined });
            push(typeof shape === "object" && shape.kind === "native" ? { ...shape, instance: true } : "unknown");
          }
          break;
        }
        case OP.CALL: case OP.CALLSELF0: {
          const args = op === OP.CALLSELF0 || a === 0 ? [] : stack.splice(Math.max(0, stack.length - (a - 1)), a - 1);
          if (op === OP.CALL && a !== 0) pop();
          const { shape } = pop();
          const lookup = typeof shape === "object" && shape.kind === "lookup" ? shape : undefined;
          const sym = lookup?.sym;
          const label = sym === undefined ? "" : name(sym);
          const receiver = lookup?.receiver ?? "unknown";
          const scope = typeof receiver === "object" && receiver.kind === "scope" ? receiver.scope : undefined;
          const field = scope && sym !== undefined ? member(scope, sym) : undefined;
          const callee = field?.type === VT.METHOD && inApp(field.value) ? codePc(prg, field.value) : undefined;
          const conversion = !field && (SCALAR.has(receiver) || receiver === "string" || receiver === "unknown") && CONVERSIONS.has(label);
          const primitive = SCALAR.has(receiver) || (receiver === "unknown" && conversion);
          let native: string | undefined;
          if (!field && label !== "invoke") {
            if (typeof receiver === "object" && receiver.kind === "native") native = `${receiver.name}.${label}`;
            else if (BUILTIN.has(receiver)) native = `${BUILTIN.get(receiver)}.${label}`;
            else if (SCALAR.has(receiver)) native = `${SCALAR.get(receiver)}.${label}`;
            else if (scope && label === "method") native = "Object.method";
          }
          if (capture) {
            fn.calls.set(pc, { sym, lookup: lookup?.pc, target: callee, primitive, conversion, native, argc: op === OP.CALLSELF0 || a === 0 ? 0 : a - 1 });
            if (scope && native === "Object.method" && args[0]) {
              const cb = symbolOf(args[0].shape);
              const method = cb === undefined ? undefined : member(scope, cb);
              if (method?.type === VT.METHOD && inApp(method.value)) fn.callbacks.add(codePc(prg, method.value));
            }
          }
          const returns = conversion || native?.endsWith(".size") ? "number"
            : native && (label === "format" || label === "toString") ? "string" : "unknown";
          push(returns, [pc]);
          break;
        }
        case OP.NEWARRAY: case OP.NEWBYTES: case OP.NEWDICT:
          pop();
          push(op === OP.NEWARRAY ? "array" : op === OP.NEWBYTES ? "bytes" : "dict");
          break;
        case OP.SETINDEX: case OP.SETINDEXKEEP: {
          pop();
          const key = pop().shape;
          const container = valueShape((op === OP.SETINDEX ? pop() : stack.at(-1) ?? UNKNOWN).shape);
          const nonIndex = key === "string" || symbolOf(key) !== undefined;
          if (container === "dict" || (container === "unknown" && nonIndex)) fn.dictWrites.add(pc);
          else fn.dictWrites.delete(pc);
          break;
        }
        case OP.ADD: case OP.SUB: case OP.MUL: case OP.DIV: case OP.MOD:
        case OP.AND: case OP.OR: case OP.XOR: case OP.SHL: case OP.SHR:
        case OP.EQ: case OP.NE: case OP.LT: case OP.LTE: case OP.GT: case OP.GTE:
        case OP.INSTANCEOF: case OP.HAS: case OP.GETINDEX: {
          const right = pop(), left = pop();
          const leftShape = valueShape(left.shape), rightShape = valueShape(right.shape);
          const concat = op === OP.ADD && (leftShape === "string" || rightShape === "string");
          if (concat) fn.concats.add(pc);
          else fn.concats.delete(pc);
          const chars = op === OP.ADD && leftShape === "char" && rightShape === "char";
          const shape = concat || chars ? "string"
            : COMPARISONS.has(op) || ((op === OP.AND || op === OP.OR) && leftShape === "boolean" && rightShape === "boolean") ? "boolean"
            : op === OP.GETINDEX || (op === OP.ADD && (leftShape === "unknown" || rightShape === "unknown")) ? "unknown" : "number";
          push(shape, mergeCalls(left.calls, right.calls));
          break;
        }
        case OP.ISNULL: case OP.ISNOTNULL: push("boolean", pop().calls); break;
        case OP.NOT: {
          const { shape, calls } = pop();
          push(shape === "boolean" ? "boolean" : "number", calls);
          break;
        }
        case OP.PUSHSYM: push({ kind: "symbol", id: a }); break;
        case OP.PUSHNULL: push("null"); break;
        case OP.NEWSTRING: push("string"); break;
        case OP.PUSHARRAY: push("array"); break;
        case OP.PUSHDICT: push("dict"); break;
        case OP.PUSHBYTES: push("bytes"); break;
        case OP.PUSHCHAR: push("char"); break;
        case OP.IFTRUE: case OP.IFFALSE:
          fn.conditions.set(pc, pop().calls ?? []);
          if (target !== undefined) follow(target);
          break;
        case OP.CALLSUB:
          if (target !== undefined) follow(target, { stack: [...stack, UNKNOWN], locals });
          break;
        case OP.GOTO: case OP.GOTOFAR:
          if (target !== undefined) follow(target);
          break;
        case OP.RETSUB: case OP.RETURN: case OP.THROW: break;
        case OP.PUSHINT: case OP.PUSHINT0: case OP.PUSHINT8: case OP.PUSHINT16: case OP.PUSHINT24:
        case OP.PUSHLONG: case OP.PUSHLONG0: case OP.PUSHFLOAT: case OP.PUSHFLOAT0: case OP.PUSHDOUBLE: case OP.PUSHDOUBLE0: push("number"); break;
        case OP.PUSHBOOL: case OP.PUSHTRUE: case OP.PUSHFALSE: push("boolean"); break;
      }

      for (const ex of handlers) {
        if (pc >= ex.tryBegin && pc < ex.tryEnd) visit(ex.handler, { stack: [UNKNOWN], locals: stored.locals });
      }
      if (op !== OP.GOTO && op !== OP.GOTOFAR && op !== OP.RETSUB && op !== OP.RETURN && op !== OP.THROW) follow(next);
      fn.edges.set(pc, edges);
    }
  }

  for (const fn of bodies) analyze(fn, false);
  for (const fn of bodies) {
    for (const write of fn.writes.values()) {
      const { sym, field } = write;
      const shape = valueShape(write.shape);
      if (sym === undefined || shape === "null") continue;
      if (!field) {
        unknownWrites.add(sym);
        continue;
      }
      const prior = fieldShapes.get(field);
      fieldShapes.set(field, prior === undefined || sameShape(prior, shape) ? shape : "unknown");
    }
  }
  for (const fn of bodies) analyze(fn, true);
  return bodies;
}
