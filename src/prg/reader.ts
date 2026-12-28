// Reader for Connect IQ .prg files. The format is in docs/prg-format.md.

import { signerId } from "../build/keys.ts";
import { type DeclaredComplication, readComplications } from "./complications.ts";
import { readWatchFaceConfig, type WatchFaceConfigTable } from "./watchface-config.ts";

export interface FieldDef {
  sym: number;
  flags: number;
  type: VT;
  value: number; // raw 32-bit payload
}

export interface ClassDef {
  offset: number;
  extendsRef: number; // 0 = none
  staticsSym: number;
  parentModuleSym: number;
  moduleSym: number; // != 0 means this classdef is a module
  appTypes: number;
  fields: FieldDef[];
}

export interface EntryPoint {
  uuid: string;
  moduleSym: number;
  classSym: number;
  labelSym: number;
  iconOffset: number;
  appType: number;
}

// A named local: stack slot `slot` (0 is self) holds `name` for pcs in [start, end].
export interface LocalVar {
  name: string;
  slot: number;
  start: number;
  end: number;
}

export interface LineEntry {
  pc: number;
  file: string;
  symbol: string;
  line: number;
}

export interface ExceptionEntry {
  tryBegin: number;
  tryEnd: number;
  handler: number;
}

export interface Header {
  version: number;
  apiVersion: [number, number, number];
  backgroundData: number;
  backgroundCode: number;
  glanceData: number;
  glanceCode: number;
}

export interface Prg {
  bytes: Uint8Array;
  header: Header;
  entryPoints: EntryPoint[];
  permissions: number[];
  data: Uint8Array;
  code: Uint8Array;
  extCodeBase: number | null;
  classdefs: Map<number, ClassDef>;
  strings: Map<number, string>; // data offset -> string
  containers: Map<number, Uint8Array>; // data offset -> serialized constant array/dict/bytearray
  linkTable: { moduleSym: number; classSym: number }[];
  lines: LineEntry[]; // sorted by pc
  locals: LocalVar[]; // named local slots, from <app>.prg.debug.xml
  exceptions: ExceptionEntry[];
  symbols: Map<number, string>;
  symbolIds: Map<string, number>;
  renumbered?: Map<number, number>; // the file's symbol ids -> the ids a running app knows them by
  resources?: Uint8Array;
  watchFaceConfig?: WatchFaceConfigTable;
  complications?: Map<number, DeclaredComplication>;
  sections: { sentinel: number; offset: number; length: number }[];
}

export const SECTION = {
  HEADER: 0xd000d000,
  HEADER_V2: 0xd000d00d,
  ENTRY_POINTS: 0x6060c0de,
  PERMISSIONS: 0x6000db01,
  DATA: 0xda7ababe,
  CODE: 0xc0debabe,
  EXTENDED_CODE: 0xc0de10ad,
  LINK_TABLE: 0xc1a557b1,
  PC_TO_LINE_NUM: 0xc0de7ab1,
  RESOURCES: 0xf00d600d,
  BACKGROUND_RESOURCES: 0xdefeca7e,
  GLANCE_RESOURCES: 0xd00dface,
  EXCEPTIONS: 0x0ece7105,
  EXTENDED_EXCEPTIONS: 0xeece7105,
  SETTINGS: 0x5e771465,
  SYMBOLS: 0x5717b015,
  STRING_RESOURCE_SYMBOLS: 0xbaada555,
  DEVELOPER_SIGNATURE: 0xe1c0de12,
  APP_STORE_SIGNATURE: 0x00005161,
  DEBUG: 0xd0000d1e,
  WATCH_FACE_CONFIG: 0xface00ff,
  COMPLICATIONS: 0xfaceda7a,
} as const;

export const SPACE = { DATA: 0x0, CODE: 0x1, API_DATA: 0x2, API_CODE: 0x3, NATIVE: 0x4, EXT_CODE: 0x5, SYMBOL: 0x8 } as const;

export const space = (ref: number): number => ref >>> 28;

export enum VT {
  NULL = 0,
  INT = 1,
  FLOAT = 2,
  STRING = 3,
  OBJECT = 4,
  ARRAY = 5,
  METHOD = 6,
  CLASS = 7,
  SYMBOL = 8,
  BOOLEAN = 9,
  MODULE = 10,
  HASH = 11,
  LONG = 14,
  DOUBLE = 15,
  CHAR = 19,
  BYTEARRAY = 20,
}

export const FIELD_STATIC = 4;
export const FIELD_CONST = 1;
export const FIELD_HIDDEN = 2;

export const utf8KeepBom = new TextDecoder("utf-8", { ignoreBOM: true });

const CLASSDEF_FIXED = 0xc1a55def;
const CLASSDEF_VARIABLE = 0xc2a55def;
const DATA_STRING = 1;
const DATA_CONTAINER = 3;
const SIGNATURE_BYTES = 512;

const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const u24 = (dv: DataView, p: number) => (dv.getUint8(p) << 16) | dv.getUint16(p + 1);

function readStringEntry(b: Uint8Array, p: number): { text: string; next: number } {
  const start = p + 3;
  let end = b.indexOf(0, start);
  if (end < 0) end = b.length;
  return { text: utf8KeepBom.decode(b.subarray(start, end)), next: end + 1 };
}

function readHeader(b: Uint8Array): Header {
  const dv = view(b);
  const h: Header = { version: b[0] ?? 0, apiVersion: [b[1] ?? 0, b[2] ?? 0, b[3] ?? 0], backgroundData: 0, backgroundCode: 0, glanceData: 0, glanceCode: 0 };
  let p = 4;
  if (b.length - p < 8) return h;
  h.backgroundData = dv.getUint32(p);
  h.backgroundCode = dv.getUint32(p + 4);
  p += 8;
  if (b.length - p < 1) return h;
  p += 1;
  if (b.length - p < 16) return h;
  h.glanceData = dv.getUint32(p + 8);
  h.glanceCode = dv.getUint32(p + 12);
  return h;
}

function readEntryPoints(b: Uint8Array): EntryPoint[] {
  const dv = view(b);
  const out: EntryPoint[] = [];
  let p = 2;
  for (let i = 0; i < dv.getUint16(0); i++, p += 36) {
    out.push({
      uuid: [...b.subarray(p, p + 16)].map((x) => x.toString(16).padStart(2, "0")).join(""),
      moduleSym: dv.getUint32(p + 16),
      classSym: dv.getUint32(p + 20),
      labelSym: dv.getUint32(p + 24),
      iconOffset: dv.getUint32(p + 28),
      appType: dv.getUint32(p + 32) & 0xff,
    });
  }
  return out;
}

function readPermissions(b: Uint8Array): number[] {
  const dv = view(b);
  const out: number[] = [];
  for (let i = 0, p = 2; i < dv.getUint16(0) && p + 4 <= b.length; i++, p += 4) out.push(dv.getUint32(p));
  return out;
}

function readLinkTable(b: Uint8Array): Prg["linkTable"] {
  const dv = view(b);
  const out: Prg["linkTable"] = [];
  for (let i = 0, p = 2; i < dv.getUint16(0); i++, p += 8) out.push({ moduleSym: dv.getUint32(p), classSym: dv.getUint32(p + 4) });
  return out;
}

function readExceptions(b: Uint8Array): ExceptionEntry[] {
  const dv = view(b);
  const out: ExceptionEntry[] = [];
  for (let i = 0, p = 2; i < dv.getUint16(0); i++, p += 9) out.push({ tryBegin: u24(dv, p), tryEnd: u24(dv, p + 3), handler: u24(dv, p + 6) });
  return out;
}

function readExtendedCode(b: Uint8Array): Uint8Array {
  const dv = view(b);
  const pages = dv.getUint32(4);
  let p = 8 + 4 * pages;
  p += 4 + dv.getUint32(p);
  return b.subarray(p);
}

function readSymbols(b: Uint8Array, prg: Prg) {
  const dv = view(b);
  for (let i = 0, p = 2; i < dv.getUint16(0); i++, p += 8) {
    const id = dv.getUint32(p);
    const name = readStringEntry(b, dv.getUint32(p + 4)).text;
    prg.symbols.set(id, name);
    if (!prg.symbolIds.has(name)) prg.symbolIds.set(name, id);
  }
}

function readDebugStrings(b: Uint8Array): Map<number, string> {
  const out = new Map<number, string>();
  let p = 0;
  while (b.length - p > 3 && b[p] === DATA_STRING) {
    const { text, next } = readStringEntry(b, p);
    out.set(p, text);
    p = next;
  }
  return out;
}

function readLines(b: Uint8Array, prg: Prg, debug: Map<number, string>): LineEntry[] {
  const dv = view(b);
  const out: LineEntry[] = [];
  const name = (off: number) => debug.get(off) ?? `?${off}`;
  for (let i = 0, p = 2; i < dv.getUint16(0) && p + 16 <= b.length; i++, p += 16) {
    out.push({ pc: codePc(prg, dv.getUint32(p)), file: name(dv.getUint32(p + 4)), symbol: name(dv.getUint32(p + 8)), line: dv.getUint32(p + 12) });
  }
  return out.sort((x, y) => x.pc - y.pc);
}

function readField(key: number, type: number, value: number): FieldDef {
  return { sym: key >>> 8, flags: (key >>> 4) & 0xf, type: type as VT, value };
}

function readClassDef(dv: DataView, off: number, variable: boolean): { cd: ClassDef; end: number } {
  let p = off + 4;
  const cd: ClassDef = { offset: off, extendsRef: 0, staticsSym: 0, parentModuleSym: 0, moduleSym: 0, appTypes: 0, fields: [] };
  if (variable) {
    const bits = dv.getUint8(p++);
    const opt = (bit: number) => {
      if (!(bits & bit)) return 0;
      p += 4;
      return dv.getUint32(p - 4);
    };
    cd.extendsRef = opt(1);
    cd.staticsSym = opt(2);
    cd.parentModuleSym = opt(4);
    cd.moduleSym = opt(8);
    cd.appTypes = dv.getUint16(p) & 0x7fff;
    const n = dv.getUint16(p + 2);
    p += 4;
    for (let i = 0; i < n; i++, p += 9) cd.fields.push(readField(dv.getUint32(p), dv.getUint8(p + 4), dv.getUint32(p + 5)));
  } else {
    cd.extendsRef = dv.getUint32(p);
    cd.staticsSym = dv.getUint32(p + 4);
    cd.parentModuleSym = dv.getUint32(p + 8);
    cd.moduleSym = dv.getUint32(p + 12);
    cd.appTypes = dv.getUint16(p + 16) & 0x7fff;
    const n = dv.getUint8(p + 18);
    p += 19;
    for (let i = 0; i < n; i++, p += 8) {
      const key = dv.getUint32(p);
      cd.fields.push(readField(key, key & 0xf, dv.getUint32(p + 4)));
    }
  }
  return { cd, end: p };
}

function readData(prg: Prg) {
  const b = prg.data;
  const dv = view(b);
  let p = 0;
  while (p < b.length) {
    const tag = p + 4 <= b.length ? dv.getUint32(p) : 0;
    if (tag === CLASSDEF_FIXED || tag === CLASSDEF_VARIABLE) {
      const { cd, end } = readClassDef(dv, p, tag === CLASSDEF_VARIABLE);
      prg.classdefs.set(p, cd);
      p = end;
      continue;
    }
    const marker = b[p];
    if (marker === DATA_STRING) {
      const { text, next } = readStringEntry(b, p);
      prg.strings.set(p, text);
      p = next;
    } else if (marker === DATA_CONTAINER) {
      const len = dv.getUint32(p + 1);
      prg.containers.set(p, b.subarray(p + 5, p + 5 + len));
      p += 5 + len + 1;
    } else {
      throw new Error(`unsupported data entry at ${p} (marker ${marker})`);
    }
  }
}

export function containerStrings(container: Uint8Array): { strings: Map<number, string>; end: number } {
  const dv = view(container), strings = new Map<number, string>();
  if (dv.getUint32(0) !== 0xabcdabcd) return { strings, end: 0 };
  const start = 8, end = start + dv.getUint32(4);
  for (let p = start; p < end; ) {
    const len = dv.getUint16(p);
    let bytes = container.subarray(p + 2, p + 2 + len);
    while (bytes.length && bytes[bytes.length - 1] === 0) bytes = bytes.subarray(0, -1);
    strings.set(p - start, utf8KeepBom.decode(bytes));
    p += 2 + len;
  }
  return { strings, end };
}

export function parsePrg(bytes: Uint8Array): Prg {
  const prg: Prg = {
    bytes,
    header: readHeader(new Uint8Array(0)),
    entryPoints: [],
    permissions: [],
    data: new Uint8Array(0),
    code: new Uint8Array(0),
    extCodeBase: null,
    classdefs: new Map(),
    strings: new Map(),
    containers: new Map(),
    linkTable: [],
    lines: [],
    locals: [],
    exceptions: [],
    symbols: new Map(),
    symbolIds: new Map(),
    sections: [],
  };
  const dv = view(bytes);
  let extPages: Uint8Array | null = null;
  let extExceptions: ExceptionEntry[] = [];
  let lineTable: Uint8Array | null = null;
  let debug = new Map<number, string>();
  let p = 0;
  while (bytes.length - p >= 8) {
    const tag = dv.getUint32(p), length = dv.getUint32(p + 4);
    if (tag === 0 && length === 0) break;
    const left = bytes.length - p - 8;
    if (length > left) throw new Error(`truncated PRG: section 0x${tag.toString(16)} at byte ${p} is ${length} bytes long, but only ${left} are left`);
    prg.sections.push({ sentinel: tag, offset: p, length });
    const body = bytes.subarray(p + 8, p + 8 + length);
    switch (tag) {
      case SECTION.HEADER:
      case SECTION.HEADER_V2: prg.header = readHeader(body); break;
      case SECTION.ENTRY_POINTS: prg.entryPoints = readEntryPoints(body); break;
      case SECTION.PERMISSIONS: prg.permissions = readPermissions(body); break;
      case SECTION.DATA: prg.data = body; break;
      case SECTION.CODE: prg.code = body; break;
      case SECTION.EXTENDED_CODE: extPages = readExtendedCode(body); break;
      case SECTION.LINK_TABLE: prg.linkTable = readLinkTable(body); break;
      case SECTION.PC_TO_LINE_NUM: lineTable = body; break;
      case SECTION.RESOURCES: prg.resources = body; break;
      case SECTION.EXCEPTIONS: prg.exceptions.push(...readExceptions(body)); break;
      case SECTION.EXTENDED_EXCEPTIONS: extExceptions = readExceptions(body); break;
      case SECTION.SYMBOLS: readSymbols(body, prg); break;
      case SECTION.DEBUG: debug = readDebugStrings(body); break;
      case SECTION.WATCH_FACE_CONFIG: prg.watchFaceConfig = readWatchFaceConfig(body); break;
      case SECTION.COMPLICATIONS: prg.complications = readComplications(body); break;
    }
    p += 8 + length;
  }
  if (extPages) {
    const code = new Uint8Array(prg.code.length + extPages.length);
    code.set(prg.code);
    code.set(extPages, prg.code.length);
    prg.extCodeBase = prg.code.length;
    prg.code = code;
    const base = prg.extCodeBase;
    for (const e of extExceptions) prg.exceptions.push({ tryBegin: e.tryBegin + base, tryEnd: e.tryEnd + base, handler: e.handler + base });
  }
  if (lineTable) prg.lines = readLines(lineTable, prg, debug);
  readData(prg);
  return prg;
}

export function codePc(prg: Prg, ref: number): number {
  const off = ref & 0xffffff;
  return space(ref) === SPACE.EXT_CODE && prg.extCodeBase !== null ? prg.extCodeBase + off : off;
}

export function lineFor(prg: Prg, pc: number): LineEntry | undefined {
  const lines = prg.lines;
  let lo = 0, hi = lines.length - 1, found: LineEntry | undefined;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const e = lines[mid]!;
    if (e.pc <= pc) {
      found = e;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

export const isReleaseBuild = (prg: Prg): boolean => !prg.sections.some((s) => s.sentinel === SECTION.DEBUG);

export function signerOf(prg: Prg): string | null {
  const s = prg.sections.find((x) => x.sentinel === SECTION.DEVELOPER_SIGNATURE);
  if (!s || s.length < 2 * SIGNATURE_BYTES) return null;
  const body = s.offset + 8;
  return signerId(prg.bytes.subarray(body + SIGNATURE_BYTES, body + 2 * SIGNATURE_BYTES));
}

const PERMISSION_SYMBOL: Record<string, string> = {
  AudioInput: "AudioCapture",
  Positioning: "Position",
};

export function prgHasPermission(prg: Prg, manifestId: string): boolean {
  const name = `Toybox_${PERMISSION_SYMBOL[manifestId] ?? manifestId}`;
  return prg.permissions.some((id) => prg.symbols.get(id) === name);
}
