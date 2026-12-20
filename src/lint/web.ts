import { lineFor, type Prg } from "../prg/reader.ts";
import { isStr, MDict, type Value } from "../vm/values.ts";
import { OP, VM } from "../vm/vm.ts";
import type { Finding } from "./lint.ts";

export interface Instr {
  op: number;
  pc: number;
}

const PUSH = new Set<number>([
  OP.PUSHNULL, OP.PUSHINT, OP.PUSHINT0, OP.PUSHINT8, OP.PUSHINT16, OP.PUSHINT24, OP.PUSHFLOAT, OP.PUSHFLOAT0, OP.PUSHLONG, OP.PUSHLONG0, OP.PUSHDOUBLE, OP.PUSHDOUBLE0,
  OP.PUSHSYM, OP.NEWSTRING, OP.PUSHCHAR, OP.PUSHBOOL, OP.PUSHTRUE, OP.PUSHFALSE, OP.PUSHARRAY, OP.PUSHBYTES, OP.PUSHDICT, OP.PUSHSELF, OP.SELF,
  OP.FIND, OP.GETLOCAL, OP.GETLOCALFIELD, OP.FINDFIELD, OP.GETMODULE, OP.DUP,
]);
const NON_STRING_LITERAL = new Set<number>([
  OP.PUSHINT, OP.PUSHINT0, OP.PUSHINT8, OP.PUSHINT16, OP.PUSHINT24, OP.PUSHFLOAT, OP.PUSHFLOAT0, OP.PUSHLONG, OP.PUSHLONG0, OP.PUSHDOUBLE, OP.PUSHDOUBLE0,
  OP.PUSHTRUE, OP.PUSHFALSE, OP.PUSHBOOL, OP.PUSHNULL,
]);
const BINARY = new Set<number>([OP.ADD, OP.SUB, OP.MUL, OP.DIV, OP.AND, OP.OR, OP.MOD, OP.SHL, OP.SHR, OP.XOR, OP.EQ, OP.LT, OP.LTE, OP.GT, OP.GTE, OP.NE, OP.GETINDEX, OP.GETFIELD, OP.INSTANCEOF, OP.HAS]);
const UNARY = new Set<number>([OP.NEWDICT, OP.NEWARRAY, OP.NEWBYTES, OP.GETFIELDK, OP.ISNULL, OP.ISNOTNULL, OP.NOT]);
const OCTET_STREAM = 10;
const CALL_ARGS = 4;

interface Slot {
  from: number;
}

// Splits a Communications call into its argument expressions by tracking
// the operand stack from `findfield` to its `invoke 5`; null when the arguments
// branch or use an opcode this doesn't follow.
function callArgs(code: Uint8Array, instrs: Instr[], start: number): { args: Instr[][]; at: number } | null {
  const stack: Slot[] = [{ from: start }];
  for (let i = start + 1; i < instrs.length && i < start + 400; i++) {
    const { op } = instrs[i]!;
    let pops: number, pushes: number;
    if (PUSH.has(op)) [pops, pushes] = [0, 1];
    else if (BINARY.has(op)) [pops, pushes] = [2, 1];
    else if (UNARY.has(op)) [pops, pushes] = [1, 1];
    else if (op === OP.SETINDEX) [pops, pushes] = [3, 0];
    else if (op === OP.SETINDEXKEEP) [pops, pushes] = [3, 1];
    else if (op === OP.CALL) {
      const n = code[instrs[i]!.pc + 1]!;
      if (n === CALL_ARGS + 1 && stack.length === CALL_ARGS + 2) {
        const bounds = stack.slice(2).map((s) => s.from);
        const args = bounds.map((b, k) => instrs.slice(b, bounds[k + 1] ?? i));
        return { args, at: i };
      }
      [pops, pushes] = [n + 1, 1];
    } else return null;
    if (pops >= stack.length) return null;
    const popped = stack.splice(stack.length - pops, pops);
    if (pushes) stack.push({ from: popped.length ? Math.min(...popped.map((s) => s.from)) : i });
  }
  return null;
}

export function lintWeb(prg: Prg, instrs: Instr[], where: (pc: number) => string): Finding[] {
  const code = prg.code;
  const dv = new DataView(code.buffer, code.byteOffset, code.byteLength);
  const sym = (pc: number) => prg.symbols.get(dv.getUint32(pc + 1)) ?? "";
  const str = (pc: number) => prg.strings.get(dv.getUint32(pc + 1) & 0xffffff) ?? "";
  const out: Finding[] = [];
  let vm: VM | null = null;
  const constDict = (x: Instr): MDict | null => {
    if (x.op !== OP.PUSHDICT) return null;
    vm ??= new VM(prg);
    const v = vm.container(dv.getUint32(x.pc + 1) & 0xffffff);
    return v instanceof MDict ? v : null;
  };
  const nonString = (v: Value) => v !== null && !isStr(v);

  const arity = new Map<string, Set<number>>();
  for (const { op, pc } of instrs) {
    if (op !== OP.ARGS && op !== OP.ARGSRESERVE) continue;
    const name = lineFor(prg, pc)?.symbol;
    if (name) arity.set(name, (arity.get(name) ?? new Set()).add(code[pc + 1]! - 1));
  }

  let usesWeb = false;
  for (let i = 0; i < instrs.length; i++) {
    const { op, pc } = instrs[i]!;
    if (op !== OP.FINDFIELD || !/Communications$/.test(prg.symbols.get(dv.getUint32(pc + 1)) ?? "")) continue;
    const fn = prg.symbols.get(dv.getUint32(pc + 5)) ?? "";
    if (fn !== "makeWebRequest" && fn !== "makeImageRequest") continue;
    usesWeb = true;
    const call = callArgs(code, instrs, i);
    if (!call) continue;
    const [, params, options, callback] = call.args as [Instr[], Instr[], Instr[], Instr[]];
    const at = where(instrs[call.at]!.pc);

    if (fn === "makeWebRequest" && options.length === 1 && options[0]!.op === OP.PUSHNULL) {
      out.push({ severity: "error", rule: "web-null-options", at, message: "makeWebRequest with null options stops the app (Unexpected Type Error, not catchable) in Garmin's simulator, whatever the docs say. Pass {} instead." });
    }

    const rawBytes = options.some((x, k) => x.op === OP.PUSHSYM && (sym(x.pc) === "body" || (sym(x.pc) === "responseType" && options[k + 1]?.op === OP.PUSHINT8 && code[options[k + 1]!.pc + 1] === OCTET_STREAM)));
    const isPut = (x: Instr | undefined) => x?.op === OP.SETINDEX || x?.op === OP.SETINDEXKEEP;
    for (let k = 0; k + 2 < options.length; k++) {
      const [key, value, put] = [options[k]!, options[k + 1]!, options[k + 2]];
      if (key.op !== OP.NEWSTRING || !isPut(put)) continue;
      const name = str(key.pc);
      if (name.toLowerCase() === "content-type" ? value.op === OP.NEWSTRING && !rawBytes : NON_STRING_LITERAL.has(value.op)) {
        out.push({ severity: "error", rule: "web-header", at, message: `Header "${name}" fails the request with -200 (INVALID_HTTP_HEADER_FIELDS_IN_REQUEST): ${name.toLowerCase() === "content-type" ? "give Content-Type as a REQUEST_CONTENT_TYPE_* constant (a String only works with :body or OCTET_STREAM)" : "header values must be Strings"}.` });
      }
    }
    for (const x of options) {
      for (const [k, v] of constDict(x)?.entries() ?? []) {
        const name = isStr(k) ? String(k) : "";
        if (name.toLowerCase() === "content-type" ? isStr(v) && !rawBytes : nonString(v)) {
          out.push({ severity: "error", rule: "web-header", at, message: `Header "${name}" fails the request with -200 (INVALID_HTTP_HEADER_FIELDS_IN_REQUEST): ${name.toLowerCase() === "content-type" ? "give Content-Type as a REQUEST_CONTENT_TYPE_* constant (a String only works with :body or OCTET_STREAM)" : "header values must be Strings"}.` });
        }
      }
    }
    const constParams = params.length === 1 ? constDict(params[0]!) : null;
    if (rawBytes && (params.some((x, k) => NON_STRING_LITERAL.has(x.op) && x.op !== OP.PUSHNULL && isPut(params[k + 1])) || constParams?.entries().some(([k, v]) => nonString(k) || nonString(v)))) {
      out.push({ severity: "error", rule: "web-raw-params", at, message: "A request with :body or HTTP_RESPONSE_CONTENT_TYPE_OCTET_STREAM throws when a parameter isn't a String (unless it POSTs JSON). Convert the values with toString()." });
    }

    const named = callback.length === 4 && callback[2]!.op === OP.PUSHSYM && callback[3]!.op === OP.CALL ? sym(callback[2]!.pc) : null;
    const counts = named ? arity.get(named) : undefined;
    if (counts && counts.size === 1 && counts.has(3)) {
      out.push({ severity: "warn", rule: "web-callback-context", at, message: `${named} takes the :context argument, but a request refused because 4 are already out (-101) or cancelled by cancelAllRequests (-1003) calls it with two arguments, and the app stops. Keep at most 4 requests out and don't cancel, or take context from a field instead.` });
    }
    if (fn === "makeImageRequest") {
      out.push({ severity: "info", rule: "web-image-service", at, message: "makeImageRequest goes through Garmin's image service (Garmin's simulator asks for a Garmin sign-in), so the URL must be public and Garmin sees it. For a private server, use makeWebRequest with HTTP_RESPONSE_CONTENT_TYPE_OCTET_STREAM." });
    }
  }

  if (usesWeb) {
    for (const { op, pc } of instrs) {
      if (op === OP.NEWSTRING && /^http:\/\//i.test(str(pc))) {
        out.push({ severity: "warn", rule: "web-http", at: where(pc), message: `"${str(pc)}": plain http fails with -1001 (SECURE_CONNECTION_REQUIRED) through the phone and in Garmin's simulator by default. Use https.` });
      }
    }
  }
  return out;
}
