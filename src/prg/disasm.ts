// Bytecode listing with symbol names and source lines (`mj disasm`).

import { OP, OP_NAMES } from "../vm/vm.ts";
import { codePc, lineFor, type Prg } from "./reader.ts";

const SIZE: Record<number, number> = {};
for (const op of [OP.PUSHLONG, OP.PUSHDOUBLE, OP.FINDFIELD]) SIZE[op] = 9;
SIZE[OP.GETLOCALFIELD] = 6;
for (const op of [OP.NEWSTRING, OP.PUSHINT, OP.PUSHFLOAT, OP.PUSHSYM, OP.PUSHCHAR, OP.PUSHARRAY, OP.PUSHBYTES, OP.PUSHDICT, OP.FIND, OP.GETFIELDK, OP.GOTOFAR]) SIZE[op] = 5;
SIZE[OP.PUSHINT24] = 4;
for (const op of [OP.GOTO, OP.CALLSUB, OP.IFTRUE, OP.IFFALSE, OP.PUSHINT16, OP.ARGSRESERVE]) SIZE[op] = 3;
for (const op of [OP.RESERVE, OP.CALL, OP.GETLOCAL, OP.SETLOCAL, OP.PUSHBOOL, OP.DUP, OP.ARGS, OP.PUSHINT8]) SIZE[op] = 2;

export function instructionSize(op: number): number {
  return SIZE[op] ?? 1;
}

export function disasm(prg: Prg, opts: { from?: number; to?: number; fn?: string } = {}): string {
  const code = prg.code;
  const dv = new DataView(code.buffer, code.byteOffset, code.byteLength);
  const sym = (id: number) => prg.symbols.get(id) ?? `sym${id}`;
  const out: string[] = [];
  let lastLine = "";
  let pc = opts.from ?? 0;
  const end = opts.to ?? code.length;
  while (pc < end) {
    const op = code[pc]!;
    const name = OP_NAMES[op] ?? `op${op}`;
    let arg = "";
    switch (op) {
      case OP.PUSHINT: arg = String(dv.getInt32(pc + 1)); break;
      case OP.PUSHINT8: arg = String(dv.getInt8(pc + 1)); break;
      case OP.PUSHINT16: arg = String(dv.getInt16(pc + 1)); break;
      case OP.PUSHINT24: arg = String(((code[pc + 1]! << 24) >> 8) | (code[pc + 2]! << 8) | code[pc + 3]!); break;
      case OP.PUSHFLOAT: arg = String(dv.getFloat32(pc + 1)); break;
      case OP.PUSHLONG: arg = String(dv.getBigInt64(pc + 1)) + "L"; break;
      case OP.PUSHDOUBLE: arg = String(dv.getFloat64(pc + 1)) + "d"; break;
      case OP.PUSHCHAR: arg = `'${String.fromCodePoint(dv.getUint32(pc + 1))}'`; break;
      case OP.PUSHSYM: case OP.FIND: case OP.GETFIELDK: arg = ":" + sym(dv.getUint32(pc + 1)); break;
      case OP.FINDFIELD: arg = `${sym(dv.getUint32(pc + 1))}.${sym(dv.getUint32(pc + 5))}`; break;
      case OP.GETLOCALFIELD: arg = `l${code[pc + 1]}.${sym(dv.getUint32(pc + 2))}`; break;
      case OP.NEWSTRING: arg = JSON.stringify(prg.strings.get(dv.getUint32(pc + 1) & 0xffffff) ?? "?"); break;
      case OP.GOTO: case OP.IFTRUE: case OP.IFFALSE: case OP.CALLSUB: arg = `-> ${pc + 3 + dv.getInt16(pc + 1)}`; break;
      case OP.GOTOFAR: arg = `-> ${codePc(prg, dv.getUint32(pc + 1))}`; break;
      case OP.ARGSRESERVE: arg = `${code[pc + 1]} +${code[pc + 2]}`; break;
      case OP.PUSHARRAY: case OP.PUSHDICT: case OP.PUSHBYTES: arg = `@${dv.getUint32(pc + 1) & 0xffffff}`; break;
      default:
        if (instructionSize(op) === 2) arg = String(code[pc + 1]);
    }
    const l = lineFor(prg, pc);
    const where = l ? `${l.file.split("/").pop()}:${l.line} ${l.symbol}` : "";
    if (where && where !== lastLine) {
      out.push(`; ${where}`);
      lastLine = where;
    }
    out.push(`${String(pc).padStart(6)}  ${name.padEnd(10)} ${arg}`);
    pc += instructionSize(op);
  }
  return out.join("\n");
}
