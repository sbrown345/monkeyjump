import type { ApiIndex } from "../api/apimir.ts";
import { instructionSize } from "../prg/disasm.ts";
import { codePc, FIELD_HIDDEN, space, SPACE, VT, type Prg } from "../prg/reader.ts";
import { OP } from "../vm/vm.ts";
import type { BytecodeFunction } from "./bytecode.ts";
import type { Finding } from "./lint.ts";

// A `hidden` member read, written or called through another object from outside its class and subclasses: the
// watch stops the app with Symbol Not Found (WD Bench on the fenix 9 Pro, 2026-11-28); the compiler lets it through
// when it can't tell the object's class. An error when no class, Garmin's included, declares the name publicly; when one does, lint
// can't tell which object it is, so one info line per name (mj's VM stops the app at the read, as the watch does).
export function lintHidden(prg: Prg, api: ApiIndex, functions: BytecodeFunction[], where: (pc: number) => string): Finding[] {
  const sym = (id: number) => prg.symbols.get(id) ?? `sym${id}`;
  const parentOf = new Map<number, number>();
  const hidden = new Map<number, Set<number>>();
  const open = new Set<number>();
  const starts: { pc: number; cls: number }[] = [];
  for (const [off, cd] of prg.classdefs) {
    if (cd.moduleSym) continue;
    if (cd.extendsRef && space(cd.extendsRef) === SPACE.DATA) parentOf.set(off, cd.extendsRef & 0xffffff);
    for (const f of cd.fields) {
      if (f.flags & FIELD_HIDDEN) {
        if (!hidden.has(f.sym)) hidden.set(f.sym, new Set());
        hidden.get(f.sym)!.add(off);
      } else {
        open.add(f.sym);
      }
      if (f.type === VT.METHOD) starts.push({ pc: codePc(prg, f.value), cls: off });
    }
  }
  if (hidden.size === 0) return [];
  const garmins = publicMembers(api);
  for (const member of hidden.keys()) if (garmins.has(sym(member))) open.add(member);
  starts.sort((a, b) => a.pc - b.pc);
  const classAt = (pc: number) => {
    let lo = 0, hi = starts.length - 1, found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (starts[mid]!.pc <= pc) { found = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return found < 0 ? -1 : starts[found]!.cls;
  };
  const within = (cls: number, decl: number) => {
    for (let c: number | undefined = cls; c !== undefined && c >= 0; c = parentOf.get(c)) if (c === decl) return true;
    return false;
  };
  const code = prg.code;
  const dv = new DataView(code.buffer, code.byteOffset, code.byteLength);
  const out: Finding[] = [];
  const seen = new Set<string>();
  const maybe = new Map<number, { decls: Set<number>; sites: string[] }>();
  const members = new Map(functions.flatMap((fn) => [...fn.members]));
  for (let pc = 0; pc < code.length; pc += instructionSize(code[pc]!)) {
    const op = code[pc]!;
    let member = -1;
    if (op === OP.GETFIELDK) member = dv.getUint32(pc + 1);
    else if (op === OP.GETLOCALFIELD && code[pc + 1] !== 0) member = dv.getUint32(pc + 2);
    else if (op === OP.GETFIELD || op === OP.SETFIELD) member = members.get(pc) ?? -1;
    const decls = member >= 0 ? hidden.get(member) : undefined;
    if (!decls) continue;
    const cls = classAt(pc);
    if ([...decls].some((d) => within(cls, d))) continue;
    const at = where(pc);
    const name = sym(member);
    if (seen.has(`${at}:${name}`)) continue;
    seen.add(`${at}:${name}`);
    if (open.has(member)) {
      if (!maybe.has(member)) maybe.set(member, { decls, sites: [] });
      maybe.get(member)!.sites.push(at);
      continue;
    }
    out.push({
      severity: "error",
      rule: "hidden-member",
      at,
      message: `:${name} is hidden in ${[...decls].map((d) => classNameOf(prg, d)).join(", ")}, and this code is outside it and its subclasses: the watch stops the app with Symbol Not Found here.`,
    });
  }
  if (maybe.size > 0) {
    const names = [...maybe].map(([member, { decls, sites }]) =>
      `:${sym(member)} (hidden in ${[...decls].map((d) => classNameOf(prg, d)).join("/")}; ${sites.slice(0, 2).join(", ")}${sites.length > 2 ? ` +${sites.length - 2}` : ""})`);
    out.push({
      severity: "info",
      rule: "hidden-member",
      message: `Read through another object, these names are hidden in one class and public in another, so lint can't tell whether they crash: ${names.join("; ")}. On the watch, and in mj, the app stops with Symbol Not Found if the object is ever the hidden class.`,
    });
  }
  return out;
}

function publicMembers(api: ApiIndex): Set<string> {
  const out = new Set<string>();
  for (const [scope, members] of Object.entries(api.scopes)) {
    const cut = scope.lastIndexOf(".");
    if (api.scopes[scope.slice(0, cut)]?.[scope.slice(cut + 1)]?.kind !== "class") continue;
    for (const [name, m] of Object.entries(members)) if (!m.hidden && (m.kind === "function" || m.kind === "var")) out.add(name);
  }
  return out;
}

function classNameOf(prg: Prg, off: number): string {
  for (const [, cd] of prg.classdefs) for (const f of cd.fields) {
    if (f.type === VT.CLASS && (f.value & 0xffffff) === off) return prg.symbols.get(f.sym) ?? `class@${off}`;
  }
  return `class@${off}`;
}
