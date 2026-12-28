import { codePc, lineFor, space, SPACE, type Prg } from "../prg/reader.ts";
import { functionName, NO_BYTECODE_CALLER } from "../sim/prof.ts";
import type { CodeProfile } from "../vm/vm.ts";

const NATIVE_CALL = 1, RETURN = 3;
const PRF_FULL_BYTES = 5 * 2 ** 20;
// A caller's address is just past its call instruction, by the instruction's length.
const LONGEST_CALL_BYTES = 5;

export interface PrfEvent {
  us: number;
  kind: number;
  target: number;
  caller: number;
}

export interface Prf {
  part: string;
  firmware: string;
  events: PrfEvent[];
  full: boolean;
}

export function readPrf(file: Uint8Array): Prf {
  let at = 0;
  const varint = (end: number) => {
    for (let value = 0, scale = 1; at < end; scale *= 128) {
      const byte = file[at++]!;
      value += (byte & 127) * scale;
      if (byte < 128) return value;
    }
    throw new Error("not a profile from a watch, or a damaged one: a number runs past its record");
  };
  const record = () => {
    const length = varint(file.length), end = at + length;
    if (end > file.length) return null;
    const fields = [0, 0, 0, 0, 0];
    while (at < end) {
      const key = varint(end);
      if (key & 7) throw new Error("not a profile from a watch, or a damaged one: a field isn't a number");
      fields[key >> 3] = varint(end);
    }
    return fields;
  };
  const [, part = 0, firmware = 0, ticksPerSecond = 0] = record() ?? [];
  if (!part || !ticksPerSecond) throw new Error("not a profile from a watch: it has no header");
  const events: PrfEvent[] = [];
  while (at < file.length) {
    const fields = record();
    if (!fields) break;
    const [, ticks = 0, target = 0, kind = 0, caller = 0] = fields;
    events.push({ us: ticks * 1e6 / ticksPerSecond, target, kind, caller });
  }
  return { part: `B${part}`, firmware: (firmware / 100).toFixed(2), events, full: file.length >= PRF_FULL_BYTES };
}

export interface WatchFunction {
  key: string;
  callsPerFrame: number;
  codeMs: number;
  nativeMs: number;
  totalMs: number;
}

export interface WatchNative {
  key: string;
  callsPerFrame: number;
  usPerCall: number;
  totalMs: number;
}

export interface WatchProfile {
  part: string;
  firmware: string;
  full: boolean;
  frames: number;
  seconds: number;
  totalMs: number;
  functions: WatchFunction[];
  natives: WatchNative[];
}

export function watchProfile(prf: Prf, prg: Prg, ran: CodeProfile): WatchProfile {
  const nameOf = new Map<number, string>();
  const functionAt = (address: number) => {
    let name = nameOf.get(address);
    if (name === undefined) {
      const pc = codePc(prg, address), line = lineFor(prg, pc);
      name = space(address) === SPACE.API_CODE ? "(Toybox)" : functionName(ran, pc) ?? (line ? `${line.file.split("/").pop()}:${line.line}` : `pc ${pc}`);
      nameOf.set(address, name);
    }
    return name;
  };
  const nativeName = new Map<number, string>();
  for (const { kind, target, caller } of prf.events) {
    if (kind !== NATIVE_CALL || nativeName.has(target) || !caller || space(caller) === SPACE.API_CODE) continue;
    for (let back = 1; back <= LONGEST_CALL_BYTES; back++) {
      const name = ran.nativeSites.get(codePc(prg, caller) - back);
      if (name === undefined) continue;
      nativeName.set(target, name);
      break;
    }
  }

  const functions = new Map<string, { calls: number; codeUs: number; nativeUs: number }>();
  const natives = new Map<string, { calls: number; us: number }>();
  const functionRow = (key: string) => functions.get(key) ?? functions.set(key, { calls: 0, codeUs: 0, nativeUs: 0 }).get(key)!;
  const nativeRow = (key: string) => natives.get(key) ?? natives.set(key, { calls: 0, us: 0 }).get(key)!;
  type Finished = { call: PrfEvent; parent?: PrfEvent; ownUs: number };
  const open: { call: PrfEvent; insideUs: number }[] = [];
  let callback: Finished[] = [], frames = 0;
  for (const event of prf.events) {
    if (event.kind !== RETURN) {
      open.push({ call: event, insideUs: 0 });
      continue;
    }
    const top = open.pop();
    if (!top) throw new Error("this profile is damaged: it returns from a function that it never entered");
    const us = event.us - top.call.us, parent = open.at(-1);
    if (parent) parent.insideUs += us;
    callback.push({ call: top.call, parent: parent?.call, ownUs: us - top.insideUs });
    if (parent) continue;
    if (top.call.kind !== NATIVE_CALL && /(^|\.)onUpdate$/.test(functionAt(top.call.target))) {
      frames++;
      for (const { call, parent, ownUs } of callback) {
        if (call.kind === NATIVE_CALL) {
          const row = nativeRow(nativeName.get(call.target) ?? `built-in 0x${call.target.toString(16)}`);
          row.calls++;
          row.us += ownUs;
          functionRow(parent && parent.kind !== NATIVE_CALL ? functionAt(parent.target) : NO_BYTECODE_CALLER).nativeUs += ownUs;
        } else {
          const row = functionRow(functionAt(call.target));
          row.calls++;
          row.codeUs += ownUs;
        }
      }
    }
    callback = [];
  }
  if (!frames) throw new Error("this profile holds no whole onUpdate that the script also ran: use the .prg that made it and a script that draws");
  const ms = (us: number) => us / frames / 1000;
  const rows = [...functions].map(([key, { calls, codeUs, nativeUs }]) => ({
    key, callsPerFrame: calls / frames, codeMs: ms(codeUs), nativeMs: ms(nativeUs), totalMs: ms(codeUs + nativeUs),
  })).sort((a, b) => b.totalMs - a.totalMs);
  return {
    part: prf.part, firmware: prf.firmware, full: prf.full, frames, seconds: prf.events.at(-1)!.us / 1e6,
    totalMs: rows.reduce((sum, row) => sum + row.totalMs, 0),
    functions: rows,
    natives: [...natives].map(([key, { calls, us }]) => ({ key, callsPerFrame: calls / frames, usPerCall: us / calls, totalMs: ms(us) })).sort((a, b) => b.totalMs - a.totalMs),
  };
}
