import { CONSTANTS, EVENT_TYPES, EVENTS, type EventName, LANGUAGE, MANY, type Native, ONE, type Op, OPS, PRELUDE, T, TESTING } from "./api.ts";
import { isSentence, MOST_IN_SENTENCE, MOST_SENTENCES, unknownWord } from "./voice.ts";
import { type Expr, type Fn, parse, type Pattern, ScriptError, type Stmt } from "./parse.ts";

export type Constant = number | string | boolean | null | Constant[] | { f: number };

export interface Program {
  v: number;
  id: string;
  name: string;
  color: number;
  icon: number[];
  code: number[];
  slots: Constant[];
  size: number;
  fns: number[];
  on: Partial<Record<EventName, number>>;
  // It calls speak(), so the watch offers a switch for the voice as it opens.
  speaks?: true;
  sentences?: string[];
}

export interface Compiled { program: Program; lines: number[]; listing: string[]; about: string; globals: [from: number, to: number] }

const MAX_PLAIN = 0x1fff, MAX_SECOND = 0xfff, MAX_INT = 0x1ffffff;
const MOST_ARGS = 9;
export const MOST_IN_NAME = 24;
const ICON_PX = 16;
const DEFAULT_ICON = ["########", "#......#", "#.#..#.#", "#......#", "#.#..#.#", "#..##..#", "#......#", "########"];
const DEFAULT_COLOR = 0x4d9fff;
const HEX = /^#([0-9a-f]{6}|[0-9a-f]{3})$/i;

class Slot {
  index = -1;
  constructor(readonly name: string) {}
}

class Label { at = -1; }

interface Var {
  name: string;
  constant: boolean;
  owner: Routine;
  global: boolean;
  slot: Slot;
  type: number;
  // Lives in a one-item list, because a function that outlives its block uses it.
  boxed: boolean;
  routine?: Routine;
  literal?: number;
  words?: string;
  assigned: boolean;
}

class Routine {
  params: Var[] = [];
  gives = 0;
  parent: Routine | null = null;
  index = -1;
  start = new Label();
  temps: Slot[] = [];
  locals: Slot[] = [];
  calls = new Set<Routine>();
  callsValues = false;
  asValue = false;
  escapes = false;
  uses = new Set<Var>();
  boxes = new Map<Var, Slot>();
  recursive = false;
  constructor(readonly fn: Fn) {}
}

interface Instruction { op: Op | "DATA"; line: number; x?: Slot | number; a?: Slot | number; b?: Slot | number; to?: Label }

type Scope = { vars: Map<string, Var>; parent: Scope | null };

const isNum = (type: number) => (type & ~T.NUM) === 0;
const COMPARE: Record<string, { jump: Op; not: string; flip: string }> = {
  "<": { jump: "JLT", not: ">=", flip: ">" }, ">=": { jump: "JGE", not: "<", flip: "<=" }, "<=": { jump: "JLE", not: ">", flip: ">=" }, ">": { jump: "JGT", not: "<=", flip: "<" },
};
const BITS: Record<string, Op> = { "&": "AND", "|": "OR", "^": "XOR", "<<": "SHL", ">>": "SHR", ">>>": "SHR" };
const byName = (natives: Native[]) => new Map(natives.map((n) => [n.name, n]));
const ONES = byName(ONE), MANIES = byName([...MANY, ...TESTING]), TESTS = new Set(TESTING.map((n) => n.name));
const isTest = (s: Stmt) => s.kind === "do" && s.value.kind === "call" && s.value.callee.kind === "name" && (s.value.callee.name === "test" || s.value.callee.name === "always");
const declares = (body: Stmt[]) => body.flatMap((s): { name: string; line: number }[] => (s.kind === "function" ? [s.fn] : s.kind === "declare" ? s.items.flatMap(({ target }) => (target.kind === "name" ? [target] : [])) : []));
const ELSEWHERE: Record<string, string> = {
  Date: "use time(), clock() or now()", JSON: "use save() and load()", document: "there is no web page here: draw in draw()", window: "there is no web page here: draw in draw()", alert: "use toast(text)", prompt: "use ask(start, onText)", requestAnimationFrame: "use setInterval: the screen is drawn again after each callback", fetch: "programs can't use the web", localStorage: "use save() and load()", print: "use console.log()", Object: "only Object.keys() and Object.values() exist", Map: "use an object", Set: "use a list or an object", Promise: "use a callback",
};

export function toColor(text: string): number | null {
  if (!HEX.test(text)) return null;
  const hex = text.slice(1);
  return parseInt(hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex, 16);
}

export const idFor = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, MOST_IN_NAME) || "app";

function each(e: Expr, visit: (e: Expr) => void) {
  switch (e.kind) {
    case "template": return e.values.forEach(visit);
    case "array": return e.items.forEach((i) => visit(i.value));
    case "object": return e.fields.forEach((f) => visit(f.value));
    case "unary": return visit(e.value);
    case "binary": case "logical": visit(e.left); return visit(e.right);
    case "choose": visit(e.test); visit(e.yes); return visit(e.no);
    case "assign": visit(e.target); return visit(e.value);
    case "step": return visit(e.target);
    case "call": visit(e.callee); return e.args.forEach(visit);
    case "field": return visit(e.object);
    case "index": visit(e.object); return visit(e.index);
  }
}

function hasEffects(e: Expr): boolean {
  if (e.kind === "call" || e.kind === "assign" || e.kind === "step") return true;
  let found = false;
  each(e, (inner) => { found ||= hasEffects(inner); });
  return found;
}

const RESIZING = [".push", ".pushAll", ".pop", ".shift", ".unshift", ".splice"], resizing = { ONE: new Set(RESIZING.map((n) => ONES.get(n)?.id)), MANY: new Set(RESIZING.map((n) => MANIES.get(n)?.id)) };
const resizes = ({ op, x, b }: Instruction) => op === "CALL" || op === "CALLV" || op === "SET" || (op === "ONE" && resizing.ONE.has(x as number)) || (op === "MANY" && resizing.MANY.has((b as number) & 255));

const mayStop = (e: Expr): boolean => (e.kind === "call" ? e.optional || mayStop(e.callee) : e.kind === "field" ? e.optional || mayStop(e.object) : e.kind === "index" && mayStop(e.object));

const returnsAlways = (body: Stmt[]): boolean => {
  const last = body.at(-1);
  if (!last) return false;
  if (last.kind === "return") return true;
  if (last.kind === "block") return returnsAlways(last.body);
  return last.kind === "if" && !!last.no && returnsAlways([last.yes]) && returnsAlways([last.no]);
};

const isAbout = (s: Stmt) => s.kind === "do" && s.value.kind === "call" && s.value.callee.kind === "name" && s.value.callee.name === "app";

class Compiler {
  private code: Instruction[] = [];
  private bound = new Map<object, Var>();
  private routines: Routine[] = [];
  private routineOf = new Map<Fn, Routine>();
  private flows: { into: { type: number } | { gives: number }; from: () => number }[] = [];
  private prelude = new Map<string, Routine>();
  private preludeWanted: string[] = [];
  private constants = new Map<string, { slot: Slot; value: Constant }>();
  private globals: Slot[] = [];
  private depth = 0;
  private chainEnd: Label | null = null;
  private now!: Routine;
  private line = 1;
  private loops: { onBreak: Label; onContinue: Label | null }[] = [];
  private labelled = 0;
  private blockVars = new Map<object, Var[]>();
  private fixed = { null: new Slot("null"), true: new Slot("true"), false: new Slot("false"), W: new Slot("W"), H: new Slot("H") };
  private about: { name?: string; about?: string; color?: number; icon?: string[] } = {};
  private main: Routine;

  constructor(private body: Stmt[], private testing: boolean) {
    const own = declares(body);
    // An app may have a test() of its own.
    if (!own.some(({ name }) => name === "test" || name === "always") && body.some(isTest)) {
      const taken = own.find(({ name }) => TESTS.has(name));
      if (taken) this.fail(`${taken.name} is what a test calls: name this something else`, taken);
      if (!testing) this.body = body = body.filter((s) => !isTest(s));
    }
    this.main = this.routine({ name: "main", params: [], body, line: 1 }, null);
  }

  private fail(message: string, at?: { line: number }): never { throw new ScriptError(message, at?.line ?? this.line); }

  private routine(fn: Fn, parent: Routine | null): Routine {
    const made = new Routine(fn);
    made.parent = parent;
    made.index = this.routines.push(made) - 1;
    this.routineOf.set(fn, made);
    return made;
  }

  private declare(scope: Scope, name: string, constant: boolean, key: object, inLoop: boolean, block: object, line: number): Var {
    if (scope.vars.has(name)) this.fail(`${name} is declared twice`, { line });
    const owner = this.now, global = owner === this.main && !inLoop;
    const made: Var = { name, constant, owner, global, slot: new Slot(name), type: 0, boxed: false, assigned: false };
    (global ? this.globals : owner.locals).push(made.slot);
    scope.vars.set(name, made);
    this.bound.set(key, made);
    this.blockVars.set(block, [...(this.blockVars.get(block) ?? []), made]);
    return made;
  }

  private names(p: Pattern): { name: string; line: number; key: Pattern }[] {
    if (p.kind === "name") return [{ name: p.name, line: p.line, key: p }];
    return (p.kind === "list" ? p.items.filter((i) => i !== null) : p.fields.map((f) => f.target)).flatMap((i) => this.names(i));
  }

  private flow(target: Pattern, from: () => number) {
    if (target.kind === "name") this.flows.push({ into: this.bound.get(target)!, from });
    else for (const { key } of this.names(target)) this.flows.push({ into: this.bound.get(key)!, from: () => T.ANY });
  }

  private resolveBody(body: Stmt[], scope: Scope, inLoop: boolean, block: object = body) {
    for (const s of body) {
      if (s.kind === "function") {
        const v = this.declare(scope, s.fn.name, true, s, inLoop, block, s.line);
        v.routine = this.routine(s.fn, this.now);
        this.flows.push({ into: v, from: () => T.FN });
      } else if (s.kind === "declare") this.declareAll(s, scope, inLoop, block);
    }
    for (const s of body) this.resolveStmt(s, scope, inLoop);
  }

  private declareAll(s: Stmt & { kind: "declare" }, scope: Scope, inLoop: boolean, block: object) {
    for (const { target, value } of s.items) {
      for (const { name, line, key } of this.names(target)) this.declare(scope, name, s.constant, key, inLoop, block, line);
      if (!s.constant || target.kind !== "name" || !value) continue;
      const v = this.bound.get(target)!;
      if (value.kind === "function") { v.routine = this.routine(value.fn, this.now); if (!value.fn.name) value.fn.name = v.name; }
      else if (value.kind === "number") v.literal = value.value;
      else if (value.kind === "string") v.words = value.value;
    }
  }

  private inside(parent: Scope): Scope { return { vars: new Map(), parent }; }

  private resolveStmt(s: Stmt, scope: Scope, inLoop: boolean): void {
    const expr = (e: Expr) => this.resolve(e, scope, inLoop);
    const nested = (body: Stmt, loop = inLoop, from = scope): void => (body.kind === "block" ? this.resolveBody(body.body, this.inside(from), loop) : this.resolveStmt(body, from, loop));
    switch (s.kind) {
      case "function": return this.resolveFn(this.bound.get(s)!.routine!, scope);
      case "declare":
        for (const { target, value } of s.items) {
          const own = target.kind === "name" ? this.bound.get(target)!.routine : undefined;
          if (own) this.resolveFn(own, scope);
          else if (value) expr(value);
          this.flow(target, own ? () => T.FN : value ? () => this.typeOf(value) : () => T.NULL);
        }
        return;
      case "do": return expr(s.value);
      case "if": expr(s.test); nested(s.yes); if (s.no) nested(s.no); return;
      case "while": expr(s.test); return nested(s.body, true);
      case "return":
        if (s.value) expr(s.value);
        const { now } = this;
        this.flows.push({ into: now, from: () => (s.value ? this.typeOf(s.value) : T.NULL) });
        return;
      case "block": return this.resolveBody(s.body, this.inside(scope), inLoop);
      case "for": {
        const own = this.inside(scope);
        // Its variable is new on every turn for the functions made in it, also at the top level.
        if (s.first?.kind === "declare") this.declareAll(s.first, own, true, s);
        if (s.first) this.resolveStmt(s.first, own, inLoop);
        if (s.test) this.resolve(s.test, own, true);
        for (const n of s.next) this.resolve(n, own, true);
        return nested(s.body, true, own);
      }
      case "each": {
        const own = this.inside(scope);
        expr(s.list);
        for (const { name, line, key } of this.names(s.target)) this.declare(own, name, s.constant, key, true, s, line);
        this.flow(s.target, () => (s.keys ? T.TEXT | T.INT : T.ANY));
        return nested(s.body, true, own);
      }
      case "switch": {
        const own = this.inside(scope);
        expr(s.value);
        const all = s.cases.flatMap((c) => c.body);
        for (const c of s.cases) if (c.test) expr(c.test);
        return this.resolveBody(all, own, inLoop, s);
      }
    }
  }

  private resolveFn(r: Routine, scope: Scope) {
    const was = this.now, own = this.inside(scope);
    this.now = r;
    if (r.fn.params.length > MOST_ARGS) this.fail(`a function takes ${MOST_ARGS} values at most`, r.fn);
    r.fn.params.forEach(({ target, otherwise }, i) => {
      if (target.kind === "name") r.params.push(this.declare(own, target.name, false, target, false, r, target.line));
      else {
        const whole = this.declare(own, `#${i}`, false, r.fn.params[i]!, false, r, target.line);
        r.params.push(whole);
        for (const { name, line, key } of this.names(target)) this.declare(own, name, false, key, false, r, line);
        this.flow(target, () => T.ANY);
      }
      if (!otherwise) return;
      this.resolve(otherwise, own, false);
      this.flows.push({ into: r.params[i]!, from: () => this.typeOf(otherwise) });
    });
    this.resolveBody(r.fn.body, this.inside(own), false);
    if (!returnsAlways(r.fn.body)) this.flows.push({ into: r, from: () => T.NULL });
    this.now = was;
  }

  private find(name: string, scope: Scope | null): Var | undefined {
    for (let s = scope; s; s = s.parent) if (s.vars.has(name)) return s.vars.get(name);
    return undefined;
  }

  private resolve(e: Expr, scope: Scope, inLoop: boolean): void {
    this.line = e.line;
    switch (e.kind) {
      case "name": {
        const v = this.find(e.name, scope);
        if (v) {
          this.bound.set(e, v);
          for (let r: Routine | null = this.now; r && r !== v.owner; r = r.parent) r.uses.add(v);
        } else if (!(e.name in CONSTANTS) && !["W", "H", "NaN"].includes(e.name) && !["Math", "Object", "Array", "console"].includes(e.name) && !ONES.has(e.name) && (!MANIES.has(e.name) || (TESTS.has(e.name) && !this.testing))) this.fail(TESTS.has(e.name) ? (e.name === "test" || e.name === "always" ? `${e.name}() goes at the top level, outside every function and block` : `${e.name}() only works inside test()`) : e.name in ELSEWHERE ? `${e.name} doesn't exist here: ${ELSEWHERE[e.name]}` : `${e.name} isn't defined`, e);
        return;
      }
      case "function": return this.resolveFn(this.routine(e.fn, this.now), scope);
      case "assign": case "step": {
        const { target } = e;
        if (e.kind === "assign") this.resolve(e.value, scope, inLoop);
        if (target.kind === "array") {
          for (const { value } of target.items) {
            this.resolve(value, scope, inLoop);
            if (value.kind === "name") this.assigned(value, () => T.ANY);
          }
          return;
        }
        this.resolve(target, scope, inLoop);
        if (target.kind === "name") this.assigned(target, () => (e.kind === "step" ? T.NUM & this.typeOf(target) || T.INT : this.assignedType(e)));
        return;
      }
      case "call": {
        const wanted = this.preludeName(e, scope);
        if (wanted) this.wantPrelude(wanted);
        if (e.callee.kind === "field") this.resolve(e.callee.object, scope, inLoop);
        else this.resolve(e.callee, scope, inLoop);
        for (const a of e.args) this.resolve(a, scope, inLoop);
        const native = !wanted && this.nativeName(e);
        const v = e.callee.kind === "name" ? this.bound.get(e.callee) : undefined;
        if (wanted) {
          const own = this.prelude.get(wanted)!;
          this.now.calls.add(own);
          own.params.forEach((p, i) => { const arg = this.preludeArgs(e)[i]; this.flows.push({ into: p, from: () => (arg ? this.typeOf(arg) : T.NULL) }); });
        } else if (native || (v?.routine && !v.assigned)) {
          const own = v?.routine;
          if (!own) return;
          this.now.calls.add(own);
          own.fn.params.forEach((_, i) => this.flows.push({ into: { get type() { return own.params[i]!.type; }, set type(t) { own.params[i]!.type = t; } }, from: () => (e.args[i] ? this.typeOf(e.args[i]) : own.fn.params[i]!.otherwise ? 0 : T.NULL) }));
        } else this.now.callsValues = true;
        return;
      }
      default: each(e, (inner) => this.resolve(inner, scope, inLoop));
    }
  }

  private assigned(target: Expr & { kind: "name" }, from: () => number) {
    const v = this.bound.get(target);
    if (!v) return this.fail(`${target.name} is built in, so it can't be changed: choose another name`, target);
    if (v.constant) this.fail(`${v.name} is ${v.routine ? "a function" : "a const"}, so it can't be changed${v.routine ? "" : ": declare it with let"}`, target);
    v.assigned = true;
    this.flows.push({ into: v, from });
  }

  private assignedType(e: Expr & { kind: "assign" }): number {
    if (!e.op) return this.typeOf(e.value);
    if (e.op === "&&" || e.op === "||" || e.op === "??") return this.typeOf(e.target) | this.typeOf(e.value);
    return this.binaryType(e.op, this.typeOf(e.target), this.typeOf(e.value));
  }

  private builtIn(e: Expr): string | null {
    if (e.kind === "name") return this.bound.has(e) ? null : e.name;
    return e.kind === "field" && e.object.kind === "name" && !this.bound.has(e.object) && ["Math", "Object", "Array", "console"].includes(e.object.name) ? `${e.object.name}.${e.key}` : null;
  }

  private preludeName(e: Expr & { kind: "call" }, scope: Scope): string | null {
    const { callee } = e;
    if (callee.kind !== "field") return null;
    if (callee.object.kind === "name" && callee.object.name === "Array" && !this.find("Array", scope)) return callee.key === "from" ? "Array.from" : null;
    const name = `.${callee.key}`;
    return Object.hasOwn(PRELUDE, name) && (name !== ".sort" || e.args.length > 0) ? name : null;
  }

  private preludeOf(e: Expr & { kind: "call" }): Routine | undefined {
    const { callee } = e;
    if (callee.kind !== "field") return undefined;
    const name = this.builtIn(callee) ?? `.${callee.key}`;
    return name === ".sort" && !e.args.length ? undefined : this.prelude.get(name);
  }

  private preludeArgs(e: Expr & { kind: "call" }): Expr[] {
    return this.builtIn(e.callee) || e.callee.kind !== "field" ? e.args : [e.callee.object, ...e.args];
  }

  private wantPrelude(name: string) {
    if (this.prelude.has(name)) return;
    const [stmt] = parse(PRELUDE[name]!);
    if (stmt?.kind !== "function") throw new Error(`${name}: not a function`);
    this.prelude.set(name, this.routine(stmt.fn, this.main));
    this.preludeWanted.push(name);
    this.resolveFn(this.prelude.get(name)!, { vars: new Map(), parent: null });
  }

  private nativeName(e: Expr & { kind: "call" }): Native | null {
    const { callee } = e, name = this.builtIn(callee);
    if (name !== null) {
      const native = ONES.get(name === "clearTimeout" ? "clearInterval" : name) ?? MANIES.get(name);
      if (!native) this.fail(`${name}() doesn't exist here${callee.kind === "name" && callee.name in ELSEWHERE ? `: ${ELSEWHERE[callee.name]}` : ""}`, e);
      return native;
    }
    if (callee.kind !== "field") return null;
    return ONES.get(`.${callee.key}`) ?? MANIES.get(`.${callee.key}`) ?? null;
  }

  private binaryType(op: string, a: number, b: number): number {
    if (op === "+") {
      if (isNum(a) && isNum(b)) return a === T.INT && b === T.INT ? T.INT : a | b;
      return a === T.TEXT || b === T.TEXT ? T.TEXT : T.NUM | T.TEXT;
    }
    if (op in BITS) return T.INT;
    if (op === "-" || op === "*" || op === "%") return a === T.INT && b === T.INT ? T.INT : T.NUM;
    return T.NUM;
  }

  private typeOf(e: Expr): number { return this.ownType(e) | (mayStop(e) ? T.NULL : 0); }

  private ownType(e: Expr): number {
    switch (e.kind) {
      case "number": return (e.value | 0) === e.value ? T.INT : T.FLOAT;
      case "string": return T.TEXT;
      case "template": return T.TEXT;
      case "literal": return e.value === null ? T.NULL : T.BOOL;
      case "name": {
        const v = this.bound.get(e);
        if (v) return v.type;
        return e.name === "W" || e.name === "H" ? T.INT : e.name in CONSTANTS ? T.INT : T.NULL;
      }
      case "array": return T.LIST;
      case "object": return T.OBJECT;
      case "function": return T.FN;
      case "unary": return e.op === "!" ? T.BOOL : e.op === "typeof" ? T.TEXT : e.op === "~" ? T.INT : e.op === "+" ? T.NUM | T.NULL : isNum(this.typeOf(e.value)) ? this.typeOf(e.value) : T.NUM;
      case "binary": return e.op in COMPARE || e.op === "==" || e.op === "!=" ? T.BOOL : this.binaryType(e.op, this.typeOf(e.left), this.typeOf(e.right));
      case "logical": return this.typeOf(e.left) | this.typeOf(e.right);
      case "choose": return this.typeOf(e.yes) | this.typeOf(e.no);
      case "assign": return e.target.kind === "name" || !e.op ? this.assignedType(e) : T.ANY;
      case "step": return T.NUM;
      case "call": {
        const own = this.preludeOf(e) ?? this.direct(e.callee), native = own ? null : this.nativeName(e);
        return (own ?? native)?.gives ?? T.ANY;
      }
      case "field": return e.key === "length" ? T.INT : this.builtIn(e) === "Math.PI" ? T.FLOAT : T.ANY;
      case "index": return T.ANY;
    }
  }

  private direct(callee: Expr): Routine | undefined {
    const v = callee.kind === "name" ? this.bound.get(callee) : undefined;
    return v?.assigned ? undefined : v?.routine;
  }

  private settleTypes() {
    for (let changed = true; changed;) {
      changed = false;
      for (const { into, from } of this.flows) {
        const was = "gives" in into ? into.gives : into.type, now = was | from();
        if (now === was) continue;
        changed = true;
        if ("gives" in into) into.gives = now;
        else into.type = now;
      }
    }
  }

  // Which functions are values, which outlive their block, and which can be running twice at once.
  private settleCalls() {
    const inPlace = new Set<Fn>();
    const look = (e: Expr, r: Routine) => {
      if (e.kind === "call") {
        const own = this.preludeOf(e), called = this.direct(e.callee);
        if (own) for (const a of e.args) if (a.kind === "function") inPlace.add(a.fn);
        if (called) e.args.forEach((a) => look(a, r));
        else each(e, (inner) => look(inner, r));
        return;
      }
      if (e.kind === "function") {
        const made = this.routineOf.get(e.fn)!;
        made.asValue = true;
        if (!inPlace.has(e.fn)) made.escapes = true;
        return walkFn(made);
      }
      if (e.kind === "name") {
        const own = this.direct(e);
        if (own) own.asValue = own.escapes = true;
        return;
      }
      each(e, (inner) => look(inner, r));
    };
    const walkFn = (r: Routine) => { for (const p of r.fn.params) if (p.otherwise) look(p.otherwise, r); walk(r.fn.body, r); };
    const walk = (body: Stmt[], r: Routine) => {
      for (const s of body) {
        switch (s.kind) {
          case "function": walkFn(this.routineOf.get(s.fn)!); break;
          case "declare": for (const { target, value } of s.items) {
            const own = target.kind === "name" ? this.bound.get(target)!.routine : undefined;
            if (own) walkFn(own);
            else if (value) look(value, r);
          } break;
          case "do": look(s.value, r); break;
          case "return": if (s.value) look(s.value, r); break;
          case "if": look(s.test, r); walk([s.yes, ...(s.no ? [s.no] : [])], r); break;
          case "for": if (s.first) walk([s.first], r); if (s.test) look(s.test, r); s.next.forEach((n) => look(n, r)); walk([s.body], r); break;
          case "each": look(s.list, r); walk([s.body], r); break;
          case "while": look(s.test, r); walk([s.body], r); break;
          case "switch": look(s.value, r); for (const c of s.cases) { if (c.test) look(c.test, r); walk(c.body, r); } break;
          case "block": walk(s.body, r); break;
        }
      }
    };
    walkFn(this.main);
    for (const r of this.prelude.values()) walkFn(r);
    for (let changed = true; changed;) {
      changed = false;
      for (const r of this.routines) for (const called of r.calls) {
        if (called.escapes || !r.escapes || called.parent === null || called.uses.size === 0) continue;
        for (let at = r.parent; at; at = at.parent) if (at === called.parent && at !== this.main) { called.escapes = changed = true; break; }
      }
    }
    for (let changed = true; changed;) {
      changed = false;
      for (const r of this.routines) if (r.escapes) for (const v of r.uses) {
        if (v.boxed || v.global || v.literal !== undefined || (v.routine && !this.captures(v.routine).length)) continue;
        v.boxed = changed = true;
      }
    }
    const values = this.routines.filter((r) => r.asValue);
    for (const r of values) for (const p of r.params) p.type = T.ANY;
    const next = (r: Routine) => [...r.calls, ...(r.callsValues ? values : [])];
    for (const r of this.routines) {
      const seen = new Set<Routine>(), queue = next(r);
      while (queue.length) {
        const at = queue.pop()!;
        if (seen.has(at)) continue;
        seen.add(at);
        queue.push(...next(at));
      }
      r.recursive = seen.has(r);
    }
  }

  private emit(op: Instruction["op"], parts: Partial<Instruction> = {}) {
    const last = this.code.at(-1);
    if (op === "LOAD" && last?.op === "STORE" && last.x === parts.x && this.labelled !== this.code.length) return;
    this.code.push({ op, line: this.line, ...parts });
  }

  private put(label: Label) { label.at = this.labelled = this.code.length; }

  private constant(value: Constant): Slot {
    if (value === null) return this.fixed.null;
    if (value === true) return this.fixed.true;
    if (value === false) return this.fixed.false;
    const key = JSON.stringify(value) + (typeof value === "number" && !Number.isInteger(value) ? "f" : "");
    const kept = this.constants.get(key);
    if (kept) return kept.slot;
    const slot = new Slot(key.slice(0, 24));
    this.constants.set(key, { slot, value });
    return slot;
  }

  private temps(count = 1): Slot[] {
    const { now } = this, from = this.depth;
    this.depth += count;
    while (now.temps.length < this.depth) now.temps.push(new Slot(`~${now.temps.length}`));
    return now.temps.slice(from, this.depth);
  }

  private free(count = 1) { this.depth -= count; }

  // Where the running function finds a boxed variable: its own copy of the box if it may outlive the owner.
  private home(v: Var): Slot {
    if (!v.boxed) return v.slot;
    let r: Routine = this.now;
    while (r !== v.owner && !r.escapes) r = r.parent!;
    if (r === v.owner) return v.slot;
    let own = r.boxes.get(v);
    if (!own) r.boxes.set(v, (own = new Slot(`[${v.name}]`)));
    return own;
  }

  private speaks = false;
  private sentences = new Set<string>();
  private literal(e: Expr): number | undefined {
    switch (e.kind) {
      case "number": return e.value;
      case "name": {
        const v = this.bound.get(e);
        return v ? v.literal : CONSTANTS[e.name];
      }
      case "field": return this.builtIn(e) === "Math.PI" ? Math.PI : undefined;
      case "unary": { const v = e.op === "-" ? this.literal(e.value) : undefined; return v === undefined ? undefined : -v; }
      case "binary": {
        const a = this.literal(e.left), b = this.literal(e.right);
        if (a === undefined || b === undefined || !Number.isInteger(a) || !Number.isInteger(b)) return undefined;
        const v = e.op === "+" ? a + b : e.op === "-" ? a - b : e.op === "*" ? a * b : e.op === "/" && b !== 0 ? a / b : undefined;
        return v !== undefined && Math.abs(v) < 2 ** 31 ? v : undefined;
      }
      default: return undefined;
    }
  }

  private plain(e: Expr): Slot | null {
    const value = this.literal(e);
    if (value !== undefined) return this.constant(value);
    if (e.kind === "string") return this.constant(e.value);
    if (e.kind === "literal") return this.constant(e.value);
    if (e.kind === "function" && this.routineOf.get(e.fn)!.boxes.size === 0 && !this.captures(this.routineOf.get(e.fn)!).length) return this.constant({ f: this.routineOf.get(e.fn)!.index });
    if (e.kind !== "name") return null;
    const v = this.bound.get(e);
    if (!v) return e.name === "W" ? this.fixed.W : e.name === "H" ? this.fixed.H : e.name === "NaN" ? this.fixed.null : null;
    if (v.routine && !v.assigned && !this.captures(v.routine).length) return this.constant({ f: v.routine.index });
    return v.boxed ? null : v.slot;
  }

  private captures(r: Routine): Var[] { return r.escapes ? [...r.uses].filter((v) => v.boxed) : []; }

  private slotFor(e: Expr): { slot: Slot; temps: number } {
    const slot = this.plain(e);
    if (slot) return { slot, temps: 0 };
    this.expr(e);
    const [t] = this.temps();
    this.emit("STORE", { x: t });
    return { slot: t!, temps: 1 };
  }

  private closure(r: Routine) {
    const caught = this.captures(r);
    if (!caught.length) return this.emit("LOAD", { x: this.constant({ f: r.index }) });
    const at = this.temps(caught.length);
    caught.forEach((v, i) => {
      if (!r.boxes.has(v)) r.boxes.set(v, new Slot(`[${v.name}]`));
      this.emit("LOAD", { x: this.home(v) });
      this.emit("STORE", { x: at[i] });
    });
    this.emit("CLOSE", { a: at[0], b: r.index });
    this.free(caught.length);
  }

  private load(v: Var) {
    if (v.routine && !v.assigned && !this.captures(v.routine).length) return this.emit("LOAD", { x: this.constant({ f: v.routine.index }) });
    this.emit(v.boxed ? "GETC" : "LOAD", { x: this.home(v) });
  }

  private store(v: Var) { this.emit(v.boxed ? "SETC" : "STORE", { x: this.home(v) }); }

  private isInt(n: number | undefined): n is number { return n !== undefined && Number.isInteger(n) && Math.abs(n) <= MAX_INT; }

  private expr(e: Expr): void {
    this.line = e.line;
    const known = this.literal(e);
    if (this.isInt(known)) return this.emit("INT", { x: known });
    const slot = this.plain(e);
    if (slot) return this.emit("LOAD", { x: slot });
    switch (e.kind) {
      case "name": {
        const v = this.bound.get(e);
        if (!v) this.fail(`${e.name} is a function: call it, as in ${e.name}(), or wrap it: () => ${e.name}()`, e);
        return this.load(v!);
      }
      case "function": return this.closure(this.routineOf.get(e.fn)!);
      case "template": return this.template(e);
      case "array": return this.array(e);
      case "object": return this.object(e);
      case "unary": return this.unary(e);
      case "binary":
        if (e.op in COMPARE || e.op === "==" || e.op === "!=") return this.asBoolean(e);
        return this.binary(e.op, e.left, e.right);
      case "logical": return this.logical(e);
      case "choose": {
        const no = new Label(), end = new Label();
        this.jump(e.test, no, false);
        this.expr(e.yes);
        this.emit("JUMP", { to: end });
        this.put(no);
        this.expr(e.no);
        return this.put(end);
      }
      case "assign": return this.assign(e, true);
      case "step": return this.step(e, true);
      case "call": case "field": case "index": return this.chain(e);
    }
  }

  private chain(e: Expr) {
    const was = this.chainEnd;
    this.chainEnd = null;
    this.onChain(e);
    if (this.chainEnd) this.put(this.chainEnd);
    this.chainEnd = was;
  }

  private linkOrGroup(e: Expr) {
    if (e.grouped) this.chain(e);
    else this.onChain(e);
  }

  private onChain(e: Expr): void {
    switch (e.kind) {
      case "call": return this.call(e);
      case "field": {
        if (e.key === "length") return this.length(e);
        const name = this.builtIn(e);
        if (name) this.fail(`${name} doesn't exist here, or has to be called`, e);
        const key = this.constant(e.key), object = this.plain(e.object);
        if (object && !e.optional) return this.emit("GET", { a: object, b: key });
        this.linkOrGroup(e.object);
        this.optional(e);
        return this.emit("FIELD", { x: key });
      }
      case "index": return this.index(e);
      default: return this.expr(e);
    }
  }

  private optional(e: Expr) {
    if ((e.kind === "field" || e.kind === "call") && e.optional) this.emit("JEQ", { a: this.fixed.null, to: (this.chainEnd ??= new Label()) });
  }

  private length(e: Expr & { kind: "field" }) {
    this.linkOrGroup(e.object);
    this.optional(e);
    this.emit("ONE", { x: ONES.get(".length")!.id });
  }

  private index(e: Expr & { kind: "index" }) {
    const list = hasEffects(e.index) && !this.isConstant(e.object) ? null : this.plain(e.object), at = this.plain(e.index);
    if (list && at) return this.emit("GET", { a: list, b: at });
    if (list) { this.expr(e.index); return this.emit("GETI", { x: list }); }
    this.linkOrGroup(e.object);
    const [t] = this.temps();
    this.emit("STORE", { x: t });
    if (at) this.emit("GET", { a: t, b: at });
    else { this.expr(e.index); this.emit("GETI", { x: t }); }
    this.free();
  }

  private isConstant(e: Expr) { return e.kind === "name" && !!this.bound.get(e)?.constant; }

  private template(e: Expr & { kind: "template" }) {
    const at = this.temps(e.values.length);
    const slots = e.values.map((v, i) => {
      const slot = e.values.slice(i + 1).some(hasEffects) ? null : this.plain(v);
      if (slot) return slot;
      this.expr(v);
      this.emit("STORE", { x: at[i] });
      return at[i]!;
    });
    this.emit("LOAD", { x: this.constant(e.texts[0]!) });
    slots.forEach((slot, i) => {
      this.emit("ADD", { x: slot });
      if (e.texts[i + 1]) this.emit("ADD", { x: this.constant(e.texts[i + 1]!) });
    });
    this.free(e.values.length);
  }

  private constantList(e: Expr): Constant | undefined {
    if (e.kind === "array") {
      const items = e.items.map((i) => (i.spread ? undefined : this.constantList(i.value)));
      return items.includes(undefined) ? undefined : (items as Constant[]);
    }
    const n = this.literal(e);
    return n !== undefined ? n : e.kind === "string" ? e.value : e.kind === "literal" ? e.value : undefined;
  }

  private array(e: Expr & { kind: "array" }) {
    const fixed = e.items.length ? this.constantList(e) : undefined;
    if (fixed !== undefined) {
      this.emit("LOAD", { x: this.constant(fixed) });
      return this.emit("ONE", { x: ONES.get("copy")!.id });
    }
    if (e.items.length <= MOST_ARGS && !e.items.some((i) => i.spread)) {
      const at = this.fill(e.items.map((i) => i.value));
      this.emit("LIST", { a: at[0] ?? 0, b: at.length });
      return this.free(at.length);
    }
    const [list] = this.temps();
    this.emit("LIST", { a: 0, b: 0 });
    this.emit("STORE", { x: list });
    for (const { value, spread } of e.items) {
      const args = this.temps(2);
      this.expr(value);
      this.emit("STORE", { x: args[1] });
      this.emit("LOAD", { x: list });
      this.emit("STORE", { x: args[0] });
      this.many(spread ? ".concat" : ".push", args);
      if (spread) this.emit("STORE", { x: list });
      this.free(2);
    }
    this.emit("LOAD", { x: list });
    this.free();
  }

  private object(e: Expr & { kind: "object" }) {
    this.emit("OBJECT");
    if (!e.fields.length) return;
    const [made] = this.temps();
    this.emit("STORE", { x: made });
    for (const { key, value } of e.fields) {
      if (key !== "length" && (ONES.has(`.${key}`) || MANIES.has(`.${key}`) || Object.hasOwn(PRELUDE, `.${key}`))) this.fail(`${key} is the name of something lists and texts have built in: call this field something else`, value);
      this.expr(value);
      this.emit("SET", { a: made, b: this.constant(key) });
    }
    this.emit("LOAD", { x: made });
    this.free();
  }

  private number(e: Expr) {
    this.expr(e);
    if (!isNum(this.typeOf(e))) this.emit("CHECK");
  }

  private integer(e: Expr) {
    this.expr(e);
    if (this.typeOf(e) !== T.INT) this.emit("TOINT");
  }

  private unary(e: Expr & { kind: "unary" }) {
    if (e.op === "!") return this.asBoolean(e);
    if (e.op === "-") { this.number(e.value); return this.emit("NEG"); }
    if (e.op === "~") { this.integer(e.value); return this.emit("XOR", { x: this.constant(-1) }); }
    this.expr(e.value);
    this.emit("ONE", { x: ONES.get(e.op === "+" ? "Number" : "typeof")!.id });
  }

  // Leaves the left side in the accumulator, and returns where the right side is.
  private sides(left: Expr, right: Expr, side: (e: Expr) => void, ready = this.plain(right)): { slot: Slot; temps: number } {
    if (ready) { side(left); return { slot: ready, temps: 0 }; }
    if ((hasEffects(right) || hasEffects(left)) && this.literal(left) === undefined) {
      const [a, b] = this.temps(2);
      side(left);
      this.emit("STORE", { x: a });
      side(right);
      this.emit("STORE", { x: b });
      this.emit("LOAD", { x: a });
      return { slot: b!, temps: 2 };
    }
    side(right);
    const [t] = this.temps();
    this.emit("STORE", { x: t });
    side(left);
    return { slot: t!, temps: 1 };
  }

  private binary(op: string, left: Expr, right: Expr) {
    const a = this.typeOf(left), b = this.typeOf(right), n = this.literal(right);
    if (op === "**") { const at = this.fill([left, right]); this.many("Math.pow", at); return this.free(2); }
    if (op in BITS) {
      if (op === "|" && n === 0) return this.integer(left);
      const { slot, temps } = this.sides(left, right, (e) => this.integer(e), b === T.INT ? this.plain(right) : null);
      this.emit(BITS[op]!, { x: slot });
      return this.free(temps);
    }
    const numbers = isNum(a) && isNum(b);
    if ((op === "+" || op === "-") && isNum(a) && this.isInt(n)) { this.expr(left); return this.emit("ADDI", { x: op === "+" ? n : -n }); }
    if (op === "%" && a === T.INT && this.isInt(n) && n > 0) { this.expr(left); return this.emit("MODI", { x: n }); }
    if ((op === "+" && numbers || op === "*") && this.plain(left) && !this.plain(right) && !hasEffects(right)) [left, right] = [right, left];
    const { slot, temps } = this.sides(left, right, (e) => this.expr(e));
    if (op === "+") this.emit(numbers ? "ADDN" : "ADD", { x: slot });
    else if (op === "-") this.emit(numbers ? "SUBN" : "SUB", { x: slot });
    else if (op === "*") {
      if (!numbers) this.checkBoth(left, right, slot);
      this.emit("MULN", { x: slot });
    } else this.emit(op === "/" ? "DIV" : "MOD", { x: slot });
    this.free(temps);
  }

  private checkBoth(left: Expr, right: Expr, slot: Slot) {
    if (!isNum(this.typeOf(left))) this.emit("CHECK");
    if (!isNum(this.typeOf(right))) this.emit("CHECKS", { x: slot });
  }

  private logical(e: Expr & { kind: "logical" }) {
    const end = new Label();
    this.expr(e.left);
    if (e.op === "??") this.emit("JNE", { a: this.fixed.null, to: end });
    else this.emit(e.op === "&&" ? "JF" : "JT", { to: end });
    this.expr(e.right);
    this.put(end);
  }

  private asBoolean(e: Expr) {
    const no = new Label(), end = new Label();
    this.jump(e, no, false);
    this.emit("LOAD", { x: this.fixed.true });
    this.emit("JUMP", { to: end });
    this.put(no);
    this.emit("LOAD", { x: this.fixed.false });
    this.put(end);
  }

  // Goes to `to` if the test comes out as `when`, and otherwise carries on.
  private jump(e: Expr, to: Label, when: boolean): void {
    this.line = e.line;
    if (e.kind === "unary" && e.op === "!") return this.jump(e.value, to, !when);
    if (e.kind === "logical" && e.op !== "??") {
      if ((e.op === "&&") !== when) { this.jump(e.left, to, when); return this.jump(e.right, to, when); }
      const past = new Label();
      this.jump(e.left, past, !when);
      this.jump(e.right, to, when);
      return this.put(past);
    }
    if (e.kind === "literal") { if (!!e.value === when) this.emit("JUMP", { to }); return; }
    if (e.kind === "binary" && (e.op === "==" || e.op === "!=")) return this.jumpEqual(e.left, e.right, to, (e.op === "==") === when);
    if (e.kind === "binary" && e.op in COMPARE) return this.jumpOrder(when ? e.op : COMPARE[e.op]!.not, e.left, e.right, to);
    this.expr(e);
    this.emit(this.typeOf(e) === T.BOOL ? (when ? "JTB" : "JFB") : when ? "JT" : "JF", { to });
  }

  private jumpEqual(left: Expr, right: Expr, to: Label, equal: boolean) {
    if (this.literal(left) !== undefined) [left, right] = [right, left];
    const n = this.literal(right);
    if (this.isInt(n) && n >= 0 && n <= MAX_PLAIN) { this.expr(left); return this.emit(equal ? "JEQI" : "JNEI", { a: n, to }); }
    const { slot, temps } = this.sides(left, right, (e) => this.expr(e));
    this.emit(equal ? "JEQ" : "JNE", { a: slot, to });
    this.free(temps);
  }

  private jumpOrder(op: string, left: Expr, right: Expr, to: Label) {
    if (this.typeOf(left) === T.TEXT || this.typeOf(right) === T.TEXT) {
      this.many("Text.order", this.fill([left, right]));
      this.free(2);
      return this.emit(`${COMPARE[op]!.jump}I` as Op, { a: 0, to });
    }
    if (this.plain(left) && !this.plain(right) && !hasEffects(right)) { [left, right] = [right, left]; op = COMPARE[op]!.flip; }
    const { jump } = COMPARE[op]!, n = this.literal(right);
    if (this.isInt(n) && n >= 0 && n <= MAX_PLAIN) { this.number(left); return this.emit(`${jump}I` as Op, { a: n, to }); }
    const { slot, temps } = this.sides(left, right, (e) => this.expr(e));
    this.checkBoth(left, right, slot);
    this.emit(jump, { a: slot, to });
    this.free(temps);
  }

  private step(e: Expr & { kind: "step" }, wanted: boolean) {
    const { target } = e;
    const v = target.kind === "name" ? this.bound.get(target) : undefined;
    if (v && !v.boxed && isNum(v.type)) {
      if (wanted && !e.before) this.emit("LOAD", { x: v.slot });
      this.emit("INC", { a: v.slot, b: e.by });
      if (wanted && e.before) this.emit("LOAD", { x: v.slot });
      return;
    }
    // Taking away -1 insists on a number, where adding 1 would also accept text.
    const one: Expr = { kind: "number", value: -e.by, line: e.line };
    this.assign({ kind: "assign", op: "-", target, value: one, line: e.line }, wanted);
    if (wanted && !e.before) this.emit("ADDI", { x: -e.by });
  }

  private assign(e: Expr & { kind: "assign" }, wanted: boolean): void {
    this.line = e.line;
    const { target, value, op } = e;
    if (target.kind === "array") return this.takeApart(target, value);
    const end = new Label(), settled = op === "&&" || op === "||" || op === "??";
    const settle = () => this.emit(op === "??" ? "JNE" : op === "&&" ? "JF" : "JT", { ...(op === "??" && { a: this.fixed.null }), to: end });
    if (target.kind === "name") {
      if (settled) {
        this.expr(target);
        settle();
        this.assign({ ...e, op: "" }, true);
        return this.put(end);
      }
      const v = this.bound.get(target)!;
      const numbers = !v.boxed && isNum(v.type) && isNum(this.typeOf(value)), n = this.literal(value);
      if (numbers && (op === "+" || op === "-") && this.isInt(n) && Math.abs(n) <= MAX_SECOND) this.emit("INC", { a: v.slot, b: op === "+" ? n : -n });
      else if (numbers && op === "+" && !hasEffects(value)) { this.expr(value); this.emit("ADDTO", { x: v.slot }); }
      else {
        if (op) this.binary(op, target, value);
        else this.expr(value);
        return this.store(v);
      }
      if (wanted) this.emit("LOAD", { x: v.slot });
      return;
    }
    if (target.kind !== "index" && target.kind !== "field") return this.fail("this can't be assigned to", target);
    if (target.kind === "field" && target.key === "length") this.fail("a list's length can't be set: use pop(), splice() or a new list", target);
    const key: Expr = target.kind === "index" ? target.index : { kind: "string", value: target.key, line: target.line };
    const moves = hasEffects(value), was = this.depth;
    const pin = (x: Expr) => {
      const slot = this.plain(x);
      if (slot && (!moves || this.literal(x) !== undefined || x.kind === "string" || this.isConstant(x))) return slot;
      const [t] = this.temps();
      this.expr(x);
      this.emit("STORE", { x: t });
      return t!;
    };
    const list = pin(target.object), at = target.kind === "field" ? this.constant(target.key) : pin(key);
    if (settled) {
      this.emit("GET", { a: list, b: at });
      settle();
      this.expr(value);
    } else if (op) {
      const [old] = this.temps();
      this.emit("GET", { a: list, b: at });
      this.emit("STORE", { x: old });
      const kept: Expr = { kind: "name", name: "", line: e.line };
      this.bound.set(kept, { name: "", constant: false, owner: this.now, global: false, slot: old!, type: T.ANY, boxed: false, assigned: true });
      this.binary(op, kept, value);
    } else this.expr(value);
    this.emit("SET", { a: list, b: at });
    this.put(end);
    this.depth = was;
  }

  private takeApart(target: Expr & { kind: "array" }, value: Expr) {
    const { items } = target;
    if (value.kind === "array" && value.items.length === items.length && !value.items.some((i) => i.spread)) {
      const at = this.fill(value.items.map((i) => i.value));
      items.forEach(({ value: into }, i) => this.assignSlot(into, at[i]!));
      return this.free(at.length);
    }
    const [whole] = this.temps();
    this.expr(value);
    this.emit("STORE", { x: whole });
    items.forEach(({ value: into }, i) => {
      const [t] = this.temps();
      this.emit("GET", { a: whole, b: this.constant(i) });
      this.emit("STORE", { x: t });
      this.assignSlot(into, t!);
      this.free();
    });
    this.free();
  }

  private held(slot: Slot, line: number): Expr {
    const e: Expr = { kind: "name", name: slot.name, line };
    this.bound.set(e, { name: slot.name, constant: true, owner: this.now, global: false, slot, type: T.ANY, boxed: false, assigned: true });
    return e;
  }

  private assignSlot(target: Expr, slot: Slot) { this.assign({ kind: "assign", op: "", target, value: this.held(slot, target.line), line: target.line }, false); }

  private bindPattern(p: Pattern, from: Slot) {
    if (p.kind === "name") {
      this.emit("LOAD", { x: from });
      return this.store(this.bound.get(p)!);
    }
    const parts = p.kind === "list" ? p.items.map((target, i) => ({ key: i as Constant, target })) : p.fields.map(({ key, target }) => ({ key: key as Constant, target }));
    for (const { key, target } of parts) {
      if (!target) continue;
      this.emit("GET", { a: from, b: this.constant(key) });
      if (target.kind === "name") { this.store(this.bound.get(target)!); continue; }
      const [t] = this.temps();
      this.emit("STORE", { x: t });
      this.bindPattern(target, t!);
      this.free();
    }
  }

  private fill(args: Expr[], of?: Expr): Slot[] {
    const at = this.temps(args.length);
    args.forEach((a, i) => { this.callValue(a, of); this.emit("STORE", { x: at[i] }); });
    return at;
  }

  private callValue(a: Expr, of?: Expr) {
    if (of?.kind !== "call" || of.callee.kind !== "field" || of.callee.object !== a) return this.expr(a);
    this.linkOrGroup(a);
    this.optional(of.callee);
  }

  private many(name: string, at: Slot[]) {
    this.emit("MANY", { a: at[0] ?? 0, b: MANIES.get(name)!.id | (at.length << 8) });
  }

  private call(e: Expr & { kind: "call" }) {
    const own = this.preludeOf(e) ?? this.direct(e.callee), native = own ? null : this.nativeName(e);
    if (native) return this.callNative(e, native);
    const args = this.preludeOf(e) ? this.preludeArgs(e) : e.args;
    if (args.length > MOST_ARGS) this.fail(`a call takes ${MOST_ARGS} values at most`, e);
    if (own && !own.recursive && !this.captures(own).length) {
      const params = own.params.map((p) => p.slot);
      const late = args.findLastIndex((a) => hasEffects(a));
      const early = this.temps(Math.max(0, Math.min(late, params.length)));
      args.forEach((a, i) => {
        if (i >= params.length) { if (hasEffects(a)) this.expr(a); return; }
        this.callValue(a, e);
        this.emit("STORE", { x: early[i] ?? params[i] });
      });
      early.forEach((t, i) => { this.emit("LOAD", { x: t }); this.emit("STORE", { x: params[i] }); });
      for (const missing of params.slice(args.length)) { this.emit("LOAD", { x: this.fixed.null }); this.emit("STORE", { x: missing }); }
      this.free(early.length);
      this.line = e.line;
      return this.emit("CALL", { to: own.start });
    }
    const [callee] = this.temps();
    if (own && this.preludeOf(e)) this.closure(own);
    else this.linkOrGroup(e.callee);
    this.optional(e);
    this.emit("STORE", { x: callee });
    const at = this.fill(args, own && e);
    this.emit("LOAD", { x: callee });
    this.line = e.line;
    this.emit("CALLV", { a: at[0] ?? 0, b: at.length });
    this.free(at.length + 1);
  }

  // Reading "#ff0000" here saves the watch from doing it in every draw().
  private tinted(e: Expr): Expr {
    const words = e.kind === "string" ? e.value : e.kind === "name" ? this.bound.get(e)?.words : undefined, color = words === undefined ? null : toColor(words);
    return color === null ? e : { kind: "number", value: color, line: e.line };
  }

  private callNative(e: Expr & { kind: "call" }, native: Native) {
    const method = native.name.startsWith(".") && e.callee.kind === "field", args = method ? [(e.callee as Expr & { kind: "field" }).object, ...e.args] : [...e.args];
    const shown = method ? native.name.slice(1) : native.name, extra = method ? 1 : 0;
    if (native.name === "console.log" && args.length > 1) args.splice(0, args.length, { kind: "template", texts: args.map((_, i) => (i ? " " : "")).concat(""), values: [...args], line: e.line });
    if (native.name === "parseInt" && args[1] && this.literal(args[1]) !== 10) this.fail("parseInt() only reads base 10 here", e);
    if (["String", "Number", "parseInt"].includes(native.name)) args.splice(1);
    if (native.name === "speak" || native.name === "hear") for (const a of args) {
      if (a.kind === "string" && isSentence(a.value)) {
        if (args.length > 1) this.fail(`a sentence of your own has to be the only part of ${native.name}()`, a);
        if (a.value.length > MOST_IN_SENTENCE) this.fail(`speak() takes a sentence of ${MOST_IN_SENTENCE} characters at most`, a);
        if (native.name === "speak") this.sentences.add(a.value);
        if (this.sentences.size > MOST_SENTENCES) this.fail(`an app has ${MOST_SENTENCES} sentences of its own at most`, a);
        continue;
      }
      const wrong = a.kind === "string" && unknownWord(a.value);
      if (wrong) this.fail(wrong, a);
    }
    if (native.name === "speak") this.speaks = true;
    if (native.name === "color" || native.name === "clear") args.splice(0, 1, ...args.slice(0, 1).map((a) => this.tinted(a)));
    if (native.name === "grid" && args[2]?.kind === "array") args[2] = { ...args[2], items: args[2].items.map((i) => ({ ...i, value: this.tinted(i.value) })) };
    if (args.length < native.least || args.length > native.most) this.fail(`${shown}() takes ${native.least === native.most ? native.least - extra : `${native.least - extra} to ${native.most - extra}`} value${native.most - extra === 1 ? "" : "s"}, and here it gets ${args.length - extra}${native.help ? `. ${native.help}` : ""}`, e);
    if (ONES.get(native.name) === native) {
      this.callValue(args[0]!, e);
      this.line = e.line;
      return this.emit("ONE", { x: native.id });
    }
    const at = this.fill(args, e);
    this.line = e.line;
    this.many(native.name, at);
    this.free(at.length);
  }

  private blank(v: Var) { return v.type && isNum(v.type) ? this.constant(0) : this.fixed.null; }

  private boxUp(block: object) {
    for (const v of this.blockVars.get(block) ?? []) {
      if (!v.boxed || this.now.params.includes(v)) continue;
      this.emit("LOAD", { x: this.blank(v) });
      this.emit("CELL");
      this.emit("STORE", { x: v.slot });
    }
  }

  private enter(body: Stmt[], key: object) {
    this.boxUp(key);
    for (const s of body) {
      if (s.kind !== "function") continue;
      const v = this.bound.get(s)!;
      if (!this.captures(v.routine!).length) continue;
      this.line = s.line;
      this.closure(v.routine!);
      this.store(v);
    }
  }

  private block(body: Stmt[]) {
    this.enter(body, body);
    for (const s of body) this.stmt(s);
  }

  private stmt(s: Stmt): void {
    this.line = s.line;
    switch (s.kind) {
      case "function": return;
      case "block": return this.block(s.body);
      case "do": return this.effect(s.value);
      case "return":
        if (s.value) this.expr(s.value);
        else this.emit("LOAD", { x: this.fixed.null });
        return this.emit("RET");
      case "declare": return s.items.forEach(({ target, value }) => this.declaration(target, value));
      case "if": {
        const no = new Label(), end = new Label();
        this.jump(s.test, no, false);
        this.stmt(s.yes);
        if (s.no) {
          if (!returnsAlways([s.yes])) this.emit("JUMP", { to: end });
          this.put(no);
          this.stmt(s.no);
        } else this.put(no);
        return this.put(end);
      }
      case "while": {
        const top = new Label(), test = new Label(), end = new Label();
        if (!s.after) this.jump(s.test, end, false);
        this.put(top);
        this.inLoop(end, test, s.body);
        this.put(test);
        this.jump(s.test, top, true);
        return this.put(end);
      }
      case "for": return this.forLoop(s);
      case "each": return this.eachLoop(s);
      case "switch": return this.choose(s);
      case "break": {
        const loop = this.loops.at(-1);
        if (!loop) this.fail("break is only for loops and switch", s);
        return this.emit("JUMP", { to: loop!.onBreak });
      }
      case "continue": {
        const loop = this.loops.findLast((l) => l.onContinue);
        if (!loop) this.fail("continue is only for loops", s);
        return this.emit("JUMP", { to: loop!.onContinue! });
      }
    }
  }

  private inLoop(onBreak: Label, onContinue: Label, body: Stmt) {
    this.loops.push({ onBreak, onContinue });
    this.stmt(body);
    this.loops.pop();
  }

  private effect(e: Expr) {
    this.line = e.line;
    if (e.kind === "assign") this.assign(e, false);
    else if (e.kind === "step") this.step(e, false);
    else this.expr(e);
  }

  private declaration(target: Pattern, value?: Expr) {
    if (target.kind === "name") {
      const v = this.bound.get(target)!;
      if (v.literal !== undefined) return;
      if (v.routine) {
        if (!this.captures(v.routine).length) return;
        this.closure(v.routine);
      } else if (value) this.expr(value);
      else this.emit("LOAD", { x: this.fixed.null });
      return this.store(v);
    }
    const [t] = this.temps();
    this.expr(value!);
    this.emit("STORE", { x: t });
    this.bindPattern(target, t!);
    this.free();
  }

  private forLoop(s: Stmt & { kind: "for" }) {
    const top = new Label(), next = new Label(), end = new Label();
    this.boxUp(s);
    if (s.first) this.stmt(s.first);
    if (s.test) this.jump(s.test, end, false);
    this.put(top);
    this.inLoop(end, next, s.body);
    this.put(next);
    for (const v of this.blockVars.get(s) ?? []) {
      if (!v.boxed) continue;
      this.emit("GETC", { x: v.slot });
      this.emit("CELL");
      this.emit("STORE", { x: v.slot });
    }
    const counts = this.counts(s);
    if (counts) {
      this.emit("LOOP", { a: counts.variable, to: top });
      this.emit("DATA", { x: counts.limit });
    } else {
      s.next.forEach((n) => this.effect(n));
      if (s.test) this.jump(s.test, top, true);
      else this.emit("JUMP", { to: top });
    }
    this.put(end);
  }

  // for (…; i < limit; i++) needs one instruction a turn.
  private counts({ test, next }: Stmt & { kind: "for" }): { variable: Slot; limit: Slot } | null {
    const [step] = next;
    if (next.length !== 1 || step?.kind !== "step" || step.by !== 1 || step.target.kind !== "name" || test?.kind !== "binary" || (test.op !== "<" && test.op !== "<=") || test.left.kind !== "name") return null;
    const v = this.bound.get(step.target)!, limit = this.literal(test.right);
    if (this.bound.get(test.left) !== v || v.boxed || !isNum(v.type)) return null;
    if (test.op === "<=") return v.type === T.INT && this.isInt(limit) ? { variable: v.slot, limit: this.constant(limit + 1) } : null;
    const slot = isNum(this.typeOf(test.right)) ? this.plain(test.right) : null;
    return slot && { variable: v.slot, limit: slot };
  }

  private eachLoop(s: Stmt & { kind: "each" }) {
    const [list, at, size] = this.temps(3), top = new Label(), next = new Label(), end = new Label();
    this.expr(s.list);
    if (s.keys) this.emit("ONE", { x: ONES.get("Object.keys")!.id });
    this.emit("STORE", { x: list });
    this.emit("INT", { x: 0 });
    this.emit("STORE", { x: at });
    this.emit("LOAD", { x: list });
    this.emit("ONE", { x: ONES.get(".length")!.id });
    this.emit("STORE", { x: size });
    this.emit("JEQI", { a: 0, to: end });
    this.put(top);
    this.boxUp(s);
    this.emit("GET", { a: list, b: at });
    if (s.target.kind === "name") this.store(this.bound.get(s.target)!);
    else {
      const [t] = this.temps();
      this.emit("STORE", { x: t });
      this.bindPattern(s.target, t!);
      this.free();
    }
    const from = this.code.length;
    this.inLoop(end, next, s.body);
    this.put(next);
    if (!s.keys && this.code.slice(from).some(resizes)) {
      this.emit("LOAD", { x: list });
      this.emit("ONE", { x: ONES.get(".length")!.id });
      this.emit("STORE", { x: size });
    }
    this.emit("LOOP", { a: at, to: top });
    this.emit("DATA", { x: size });
    this.put(end);
    this.free(3);
  }

  private choose(s: Stmt & { kind: "switch" }) {
    const { slot, temps } = this.slotFor(s.value), end = new Label(), labels = s.cases.map(() => new Label());
    const held = this.held(slot, s.line);
    this.enter(s.cases.flatMap((c) => c.body), s);
    s.cases.forEach((c, i) => { if (c.test) this.jumpEqual(held, c.test, labels[i]!, true); });
    const otherwise = s.cases.findIndex((c) => !c.test);
    this.emit("JUMP", { to: labels[otherwise] ?? end });
    this.loops.push({ onBreak: end, onContinue: null });
    s.cases.forEach((c, i) => { this.put(labels[i]!); for (const inner of c.body) this.stmt(inner); });
    this.loops.pop();
    this.put(end);
    this.free(temps);
  }

  private routineCode(r: Routine) {
    this.now = r;
    this.depth = 0;
    this.line = r.fn.line;
    this.put(r.start);
    this.boxUp(r);
    r.params.forEach((p, i) => {
      const { target, otherwise } = r.fn.params[i]!, has = new Label();
      if (otherwise) {
        this.emit("LOAD", { x: p.slot });
        this.emit("JNE", { a: this.fixed.null, to: has });
        this.expr(otherwise);
        this.emit("STORE", { x: p.slot });
        this.put(has);
      }
      if (p.boxed) { this.emit("LOAD", { x: p.slot }); this.emit("CELL"); this.emit("STORE", { x: p.slot }); }
      if (target.kind !== "name") this.bindPattern(target, p.slot);
    });
    this.block(r.fn.body);
    if (returnsAlways(r.fn.body)) return;
    this.emit("LOAD", { x: this.fixed.null });
    this.emit("RET");
  }

  // app({ name, color, icon }) describes the program and never runs.
  private readAbout() {
    const at = this.body.findIndex(isAbout);
    if (at < 0) return;
    const [{ value }] = this.body.splice(at, 1) as [Stmt & { kind: "do" }];
    const [fields] = (value as Expr & { kind: "call" }).args;
    if (fields?.kind !== "object") this.fail('app() takes an object, such as app({ name: "Dice", color: "#e4572e" })', value);
    for (const { key, value: v } of (fields as Expr & { kind: "object" }).fields) {
      if (key === "name" && v.kind === "string" && v.value.trim()) this.about.name = v.value.trim().slice(0, MOST_IN_NAME);
      else if (key === "about" && v.kind === "string") this.about.about = v.value.trim();
      else if (key === "color" && (v.kind === "string" ? toColor(v.value) : v.kind === "name" ? CONSTANTS[v.name] : null) != null) this.about.color = v.kind === "string" ? toColor(v.value)! : CONSTANTS[(v as Expr & { kind: "name" }).name];
      else if (key === "icon" && v.kind === "array" && v.items.length && v.items.length <= ICON_PX && v.items.every((i) => i.value.kind === "string" && i.value.value.length <= ICON_PX)) this.about.icon = v.items.map((i) => (i.value as Expr & { kind: "string" }).value);
      else this.fail(`app() takes a name, a line about it, a color such as "#e4572e", and an icon: up to ${ICON_PX} texts of # and ., all written out (${key} isn't one, or has another form)`, v);
    }
  }

  compile(fallbackName: string): Compiled {
    this.readAbout();
    this.now = this.main;
    const top: Scope = { vars: new Map(), parent: null };
    this.resolveBody(this.body, top, false);
    const on: Program["on"] = {};
    for (const [name, takes] of Object.entries(EVENTS) as [EventName, number][]) {
      const v = top.vars.get(name);
      if (!v) continue;
      if (!v.routine) this.fail(`${name} has to be a function`);
      if (v.routine!.params.length > takes) this.fail(`${name}() is given ${takes} value${takes === 1 ? "" : "s"} at most`, v.routine!.fn);
      for (const p of v.routine!.params) this.flows.push({ into: p, from: () => EVENT_TYPES[name] ?? T.ANY });
      on[name] = v.routine!.index;
    }
    this.settleCalls();
    this.settleTypes();
    this.routines.forEach((r) => this.routineCode(r));
    return this.link(on, fallbackName);
  }

  private link(on: Program["on"], fallbackName: string): Compiled {
    let index = 0;
    const lay = (slots: Iterable<Slot>) => { for (const s of slots) s.index = index++; };
    lay(Object.values(this.fixed));
    const constants = [...this.constants.values()];
    lay(constants.map((c) => c.slot));
    const from = index;
    lay(this.globals);
    const globals: Compiled["globals"] = [from, index];
    const fns: number[] = [];
    for (const r of this.routines) {
      const from = index, params = r.params.map((p) => p.slot), caught = this.captures(r);
      lay(params);
      const boxes = index;
      lay(caught.map((v) => r.boxes.get(v) ?? new Slot(v.name)));
      lay(r.locals.filter((s) => !params.includes(s)));
      lay(r.temps);
      fns.push(r.start.at, from, params.length, r.recursive ? from : 0, r.recursive ? index : 0, boxes, caught.length);
    }
    const zeros = new Map<number, number>();
    for (const v of this.bound.values()) if (v.slot.index >= 0 && !v.boxed && v.type && isNum(v.type)) zeros.set(v.slot.index, 0);
    const slots: Constant[] = [null, true, false, 0, 0, ...constants.map((c) => c.value)];
    for (let i = slots.length; i < index; i++) slots.push(zeros.get(i) ?? null);
    while (slots.length > 5 && slots.at(-1) === null) slots.pop();
    const listing: string[] = [];
    const code = this.code.map((i, pc) => this.pack(i, pc, listing));
    if (index > MAX_SECOND || code.length > MAX_SECOND) this.fail(`this program is too big: it needs ${code.length} instructions and ${index} values, and the most is ${MAX_SECOND} of each`);
    const name = this.about.name ?? fallbackName, icon = this.about.icon ?? DEFAULT_ICON;
    const width = Math.max(...icon.map((row) => row.length));
    const program: Program = { v: LANGUAGE, id: idFor(name), name, color: this.about.color ?? DEFAULT_COLOR, icon: [width, ...icon.map((row) => [...row.padEnd(width, ".")].reduce((bits, c) => bits * 2 + (c === "." || c === " " ? 0 : 1), 0))], code, slots, size: index, fns, on, ...(this.speaks && { speaks: true as const }), ...(this.sentences.size && { sentences: [...this.sentences] }) };
    return { program, lines: this.code.map((i) => i.line), listing, about: this.about.about ?? "", globals };
  }

  private pack({ op, x, a, b, to }: Instruction, pc: number, listing: string[]): number {
    const at = (v: Slot | number | undefined) => (v instanceof Slot ? v.index : v ?? 0), show = (v: Slot | number | undefined) => (v instanceof Slot ? v.name : v);
    listing.push([String(pc).padStart(4), op, ...[x, a, b].filter((v) => v !== undefined).map(show), ...(to ? [`→ ${to.at}`] : [])].join(" "));
    if (op === "DATA") return at(x);
    const code = OPS.indexOf(op);
    return a === undefined ? code | (at(to ? to.at : x) << 6) : code | (at(a) << 6) | ((to ? to.at : at(b)) << 19);
  }
}

export { ScriptError };
// With `testing` it keeps test() and always(). A watch gets the program without them.
export const compile = (source: string, name = "My app", testing = false): Compiled => new Compiler(parse(source), testing).compile(name);

export function renamed(source: string, name: string): string {
  const about = parse(source).find(isAbout) as (Stmt & { kind: "do" }) | undefined, words = JSON.stringify(name);
  const put = (from: number, to: number, text: string) => source.slice(0, from) + text + source.slice(to);
  const [fields] = about ? (about.value as Expr & { kind: "call" }).args : [];
  if (fields?.kind !== "object") return `app({ name: ${words} });\n${source}`;
  const was = fields.fields.findLast((f) => f.key === "name")?.value;
  return was?.kind === "string" ? put(was.from!, was.to!, words) : put(fields.from!, fields.from!, ` name: ${words},`);
}
