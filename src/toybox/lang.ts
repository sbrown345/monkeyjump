// Toybox.Lang: methods on the built-in value types, Lang.format, exceptions.

import { eq, toNum, truthy, VmError, type VM } from "../vm/vm.ts";
import { f32, fmtFloat, growBytes, toFixedEven, MChar, MClass, MDict, MDouble, MFloat, MLong, MMethod, MObj, MSym, newBytes, strHash, isStr, type Value } from "../vm/values.ts";

const arg = (args: Value[], i: number): Value => (i < args.length ? args[i]! : null);

const NUMBER_FORMAT_FLOAT = 0, NUMBER_FORMAT_SINT16 = 1, NUMBER_FORMAT_SINT32 = 2, NUMBER_FORMAT_SINT8 = 3, NUMBER_FORMAT_UINT16 = 4, NUMBER_FORMAT_UINT32 = 5, NUMBER_FORMAT_UINT8 = 6;
const ENDIAN_LITTLE = 0;

export function sprintf(vm: VM, fmt: string, vals: Value[]): string {
  // Garmin's simulator rejects, as a fatal Invalid Value: a "%" with no
  // conversion, "%%", the "-", " " and "#" flags, and %s / %c (found by mj
  // fuzz, then one spec per run: "%5d", "%+5d", "%05d", "%.2f", "%x", "%e",
  // "%g" work).
  for (const m of fmt.matchAll(/%([-+ 0#]*)(\d+)?(?:\.(\d+))?([diuxXoeEfgGsc%])?/g)) {
    if (!m[4] || m[4] === "%" || /[- #]/.test(m[1]!) || m[4] === "s" || m[4] === "c") throw new VmError("Invalid Value", `format "${fmt}"`);
  }
  let i = 0;
  return fmt.replace(/%([-+ 0#]*)(\d+)?(?:\.(\d+))?([diuxXoeEfgGsc%])/g, (_m, flags: string, width: string, prec: string, conv: string) => {
    if (conv === "%") return "%";
    const v = vals[i++] ?? null;
    let s: string;
    const p = prec !== undefined ? Number(prec) : undefined;
    switch (conv) {
      case "d":
      case "i":
      case "u": {
        // A Float converts through 32 bits and a Double through 64, both
        // saturating (inf -> 2147483647); "%u" of a negative wraps at that width.
        const bits = v instanceof MLong || v instanceof MDouble ? 64 : 32;
        const n0 = v instanceof MLong ? v.v : v instanceof MDouble ? to64(vm, v.v) : BigInt(to32(vm, toNumSafe(v)));
        s = (conv === "u" && n0 < 0n ? BigInt.asUintN(bits, n0) : n0).toString();
        if (p !== undefined) s = s.replace(/^(-?)(\d+)$/, (_x, sg, d) => sg + d.padStart(p, "0"));
        break;
      }
      case "x":
      case "X":
      case "o": {
        const n = v instanceof MLong ? BigInt.asUintN(64, v.v) : v instanceof MDouble ? BigInt.asUintN(64, to64(vm, v.v)) : BigInt.asUintN(32, BigInt(to32(vm, toNumSafe(v))));
        s = n.toString(conv === "o" ? 8 : 16);
        if (conv === "X") s = s.toUpperCase();
        if (p !== undefined) s = s.padStart(p, "0");
        break;
      }
      case "e":
      case "E":
        s = special(toNumSafe(v)) ?? (Object.is(toNumSafe(v), -0) ? "-" : "") + toNumSafe(v).toExponential(p ?? 6).replace(/e([+-])(\d)$/, "e$10$2");
        if (conv === "E") s = s.toUpperCase();
        break;
      case "f":
        s = special(toNumSafe(v)) ?? toFixedEven(toNumSafe(v), p ?? 6).slice(0, 63);
        break;
      case "g":
      case "G":
        s = special(toNumSafe(v)) ?? cG(toNumSafe(v), p === undefined ? 6 : p || 1);
        if (conv === "G") s = s.toUpperCase();
        break;
      case "c":
        s = v instanceof MChar ? String.fromCodePoint(v.c) : String.fromCodePoint(toNumSafe(v));
        break;
      default:
        s = vm.str(v);
    }
    if (flags.includes("+") && /^[0-9]/.test(s) && "dieEfgG".includes(conv)) s = "+" + s;
    const w = width ? Number(width) : 0;
    if (s.length < w) {
      if (flags.includes("-")) s = s.padEnd(w);
      else if (flags.includes("0") && conv !== "s") {
        const neg = s.startsWith("-") || s.startsWith("+");
        s = neg ? s[0] + s.slice(1).padStart(w - 1, "0") : s.padStart(w, "0");
      } else s = s.padStart(w);
    }
    return s;
  });
}

function toNumSafe(v: Value): number {
  if (v === null) return 0;
  return toNum(v);
}

function numFormat(vm: VM, self: Value, args: Value[]) {
  const fmt = vm.str(arg(args, 0));
  // Garmin takes a lone conversion: "x%dy" is a fatal Invalid Value.
  if (!/^%[-+ 0#]*\d*(?:\.\d+)?[diuxXoeEfgGsc]$/.test(fmt)) throw new VmError("Invalid Value", `format "${fmt}"`);
  return sprintf(vm, fmt, [self]);
}

// String.toNumber / toNumberWithBase. Base 0 reads a 0x (hex) or 0 (octal)
// prefix; out-of-range values give null, as on Garmin's VM.
// The start of the text as C's strtod reads it: also hexadecimal, as in 0x1.8p3.
function parseReal(s: string): number | null {
  const hex = /^\s*([-+]?)0x([0-9a-f]*)(?:\.([0-9a-f]*))?(?:p([-+]?\d+))?/i.exec(s);
  if (hex && (hex[2] || hex[3])) {
    const digits = (hex[2] ?? "") + (hex[3] ?? "");
    const v = Number(BigInt(`0x${digits}`)) * 2 ** (Number(hex[4] ?? 0) - 4 * (hex[3] ?? "").length);
    return hex[1] === "-" ? -v : v;
  }
  const v = parseFloat(s);
  return Number.isNaN(v) ? null : v;
}

function parseNumber(s: string, base = 10): number | null {
  const v = parseWhole(s, base);
  return v === null || BigInt.asIntN(32, v) !== v ? null : Number(v);
}

function parseLong(s: string, base = 10): MLong | null {
  const v = parseWhole(s, base);
  return v === null || BigInt.asIntN(64, v) !== v ? null : new MLong(v);
}

function parseWhole(s: string, base: number): bigint | null {
  let t = s.trim();
  let sign = 1;
  if (t[0] === "+" || t[0] === "-") {
    if (t[0] === "-") sign = -1;
    t = t.slice(1);
  }
  if (base === 0) {
    if (/^0[xX]/.test(t)) base = 16;
    else if (/^0\d/.test(t)) base = 8;
    else base = 10;
  }
  if (base === 16) t = t.replace(/^0[xX]/, "");
  if (base < 2 || base > 36) return null;
  const digits = "0123456789abcdefghijklmnopqrstuvwxyz".slice(0, base);
  let i = 0;
  let v = 0n;
  while (i < t.length && digits.includes(t[i]!.toLowerCase())) {
    v = v * BigInt(base) + BigInt(digits.indexOf(t[i]!.toLowerCase()));
    i++;
  }
  if (i === 0) return null;
  return BigInt(sign) * v;
}

export function installLang(vm: VM) {
  const L = "Toybox.Lang.";
  const Obj = vm.nativeClass(L + "Object", null);
  vm.defFns(Obj, {
    initialize: () => null,
    method: (vm, self, a) => {
      const s = a[0];
      if (!(s instanceof MSym)) throw new VmError("Unexpected Type Error", "method() needs a Symbol");
      const m = vm.getMember(self, s.id);
      if (!(m instanceof MMethod)) throw new VmError("Symbol Not Found Error", `method :${s.name}`);
      return m;
    },
    toString: (vm: VM, self: Value) => vm.str(self),
    equals: (_vm, self, a) => sameKindAndValue(self, arg(a, 0)),
    hashCode: (vm, self) => (self instanceof MObj ? self.id : hashOf(vm, self)),
    weak: (vm, self) => {
      if (typeof self === "number" || isStr(self) || typeof self === "boolean" || self instanceof MFloat || self instanceof MDouble || self instanceof MLong || self instanceof MChar || self instanceof MSym) return self;
      if (self instanceof MObj && self.cls === Weak && self.nat) return self;
      const w = vm.newObject(vm.nativeClass(L + "WeakReference"));
      w.nat = { weakly: self };
      return w;
    },
  });
  const Weak = vm.nativeClass(L + "WeakReference");
  vm.defFns(Weak, {
    get: (vm, self) => (weakAlive(vm, self as MObj) ? (self as MObj).nat?.weakly ?? self : null),
    stillAlive: (vm, self) => weakAlive(vm, self as MObj),
    equals: (_vm, self, a) => eq(self, arg(a, 0)),
  });

  const num = vm.nativeClass(L + "Number");
  const common: Record<string, import("../vm/values.ts").NativeImpl> = {
    // a Float's or Double's toString() stops at 63 characters, as its
    // format() does
    toString: (vm: VM, self: Value) => (self instanceof MFloat || self instanceof MDouble ? vm.str(self).slice(0, 63) : vm.str(self)),
    format: numFormat,
    // Floats and Doubles saturate (1e300 -> 2147483647); NaN gives 0.
    toNumber: (vm: VM, self: Value) => to32(vm, toNum(self)),
    toFloat: (_vm: VM, self: Value) => new MFloat(f32(toNum(self))),
    toDouble: (_vm: VM, self: Value) => new MDouble(toNum(self)),
    toLong: (vm: VM, self: Value) => (self instanceof MLong ? new MLong(self.v) : new MLong(to64(vm, toNum(self)))),
    equals: (_vm: VM, self: Value, a: Value[]) => sameKindAndValue(self, arg(a, 0)),
    hashCode: (vm: VM, self: Value) => hashOf(vm, self),
    compareTo: (_vm: VM, self: Value, a: Value[]) => Math.sign(toNum(self) - toNum(arg(a, 0))),
  };
  vm.defFns(num, {
    ...common,
    abs: (_vm, self) => Math.abs(self as number) | 0,
    // only a Number has toChar (a Long or Float has no such method on Garmin)
    toChar: (_vm: VM, self: Value) => new MChar(self as number),
  });
  const flt = vm.nativeClass(L + "Float");
  vm.defFns(flt, { ...common, abs: (_vm, self) => new MFloat(Math.abs((self as MFloat).v)), hashCode: (_vm, self) => { const d = new DataView(new ArrayBuffer(4)); d.setFloat32(0, (self as MFloat).v); return d.getInt32(0); } });
  const dbl = vm.nativeClass(L + "Double");
  vm.defFns(dbl, { ...common, abs: (_vm, self) => new MDouble(Math.abs((self as MDouble).v)) });
  const lng = vm.nativeClass(L + "Long");
  vm.defFns(lng, {
    ...common,
    // the most negative Long's abs() is 0 on the watch (Garmin's simulator: itself)
    // On the watch abs() works on the low 32 bits only, as a 32-bit Number,
    // sign-extended back: abs(2147483648l) is -2147483648, abs(Long.MIN) 0
    // (fuzz stage, Nov 2026). Right for |x| < 2^31; Garmin's simulator is right
    // for all.
    abs: (vm, self) => {
      const v = (self as MLong).v;
      const lo = Number(BigInt.asIntN(32, v));
      const w = BigInt(lo < 0 ? -lo | 0 : lo);
      const g = BigInt.asIntN(64, v < 0n ? -v : v);
      if (w !== g) vm.host?.differs?.("longAbs", `abs() of ${v}l at ${vm.where()}: ${w} on the watch (it uses the low 32 bits), ${g} in Garmin's simulator`);
      return new MLong(w);
    },
    toNumber: (_vm, self) => Number(BigInt.asIntN(32, (self as MLong).v)),
  });

  const chr = vm.nativeClass(L + "Char");
  vm.defFns(chr, {
    toString: (_vm: VM, self: Value) => String.fromCodePoint((self as MChar).c),
    toNumber: (_vm, self) => (self as MChar).c,
    toUpper: (_vm, self) => { const c = (self as MChar).c; if (c === 0xdf) return new MChar(0x1e9e); const u = String.fromCodePoint(c).toUpperCase(); return new MChar([...u].length === 1 ? u.codePointAt(0)! : c); },
    toLower: (_vm, self) => new MChar(String.fromCodePoint((self as MChar).c).toLowerCase().codePointAt(0)!),
    equals: (_vm, self, a) => sameKindAndValue(self, arg(a, 0)),
    hashCode: (_vm, self) => (self as MChar).c,
    compareTo: common.compareTo!,
  });

  const bool = vm.nativeClass(L + "Boolean");
  vm.defFns(bool, { toString: (_vm: VM, self: Value) => String(self), equals: (_vm, self, a) => self === arg(a, 0), hashCode: (_vm, self) => (self ? 1 : 0), compareTo: common.compareTo! });

  const sym = vm.nativeClass(L + "Symbol");
  vm.defFns(sym, { toString: (_vm: VM, self: Value) => (self as MSym).name, equals: (_vm, self, a) => eq(self, arg(a, 0)), hashCode: (_vm, self) => (self as MSym).id, toNumber: (_vm, self) => (self as MSym).id });

  const str = vm.nativeClass(L + "String");
  vm.defFns(str, {
    length: (_vm, self) => [...(self as string)].length,
    substring: (_vm, self, a) => {
      // As Garmin's: negative indices count from the end, out-of-range ones
      // are clamped, and reversed bounds are swapped ("hello".substring(3, 1)
      // is "el").
      const chars = [...(self as string)];
      const n = chars.length;
      const ix = (v: Value, dflt: number) => {
        if (v === null) return dflt;
        const i = toNum(v);
        return Math.max(0, Math.min(n, i < 0 ? n + i : i));
      };
      const s = ix(arg(a, 0), 0), e = ix(arg(a, 1), n);
      return chars.slice(Math.min(s, e), Math.max(s, e)).join("");
    },
    find: (vm, self, a) => {
      const i = (self as string).indexOf(vm.str(arg(a, 0)));
      return i < 0 ? null : [...(self as string).slice(0, i)].length;
    },
    toUpper: (_vm, self) => (self as string).toUpperCase(),
    toLower: (_vm, self) => (self as string).toLowerCase(),
    split: (vm, self, a) => {
      const delim = vm.str(arg(a, 0));
      if (delim === "") throw new VmError("Watchdog Tripped Error", "String.split with an empty delimiter never returns in Garmin's simulator");
      const max = arg(a, 1) === null ? -1 : toNum(arg(a, 1));
      const parts = (self as string).split(delim);
      return max < 0 || max >= parts.length - 1 ? parts : [...parts.slice(0, max), parts.slice(max).join(delim)];
    },
    join: (vm, self, a) => {
      const seq = arg(a, 0);
      const items = seq instanceof MDict ? seq.entries().map(([k]) => k) : (seq as Value[]);
      return items.map((v) => vm.str(v)).join(self as string);
    },
    toNumber: (_vm, self) => parseNumber(self as string),
    toNumberWithBase: (_vm, self, a) => parseNumber(self as string, arg(a, 0) as number),
    toLong: (_vm, self) => parseLong(self as string),
    toLongWithBase: (_vm, self, a) => parseLong(self as string, arg(a, 0) as number),
    toFloat: (_vm, self) => {
      const v = f32(parseReal(self as string) ?? NaN);
      return Number.isFinite(v) ? new MFloat(v) : null;
    },
    toDouble: (_vm, self) => {
      const named = /^\s*([-+]?)(inf|nan)/i.exec(self as string);
      const v = named ? (named[2]!.toLowerCase() === "nan" ? NaN : named[1] === "-" ? -Infinity : Infinity) : parseReal(self as string);
      return v === null || (!named && !Number.isFinite(v)) ? null : new MDouble(v);
    },
    toCharArray: (_vm, self) => [...(self as string)].map((c) => new MChar(c.codePointAt(0)!)),
    toUtf8Array: (_vm, self) => [...new TextEncoder().encode(self as string)],
    toString: (_vm: VM, self: Value) => self,
    equals: (_vm, self, a) => isStr(arg(a, 0)) && String(self) === String(arg(a, 0)),
    hashCode: (vm, self) => hashOf(vm, self),
    compareTo: (vm, self, a) => {
      const [x, y] = [self, arg(a, 0)].map((s) => new TextEncoder().encode(vm.str(s))) as [Uint8Array, Uint8Array];
      let i = 0;
      while (i < x.length && x[i] === y[i]) i++;
      return (x[i] ?? 0) - (y[i] ?? 0);
    },
  });

  const arr = vm.nativeClass(L + "Array");
  vm.defFns(arr, {
    size: (_vm, self) => (self as Value[]).length,
    add: (vm, self, a) => {
      (self as Value[]).push(arg(a, 0));
      vm.host?.alloc?.(8);
      return self;
    },
    addAll: (vm, self, a) => {
      const o = arg(a, 0);
      if (Array.isArray(o)) (self as Value[]).push(...o);
      vm.host?.alloc?.(8 * (Array.isArray(o) ? o.length : 0));
      return self;
    },
    remove: (vm, self, a) => {
      const s = self as Value[];
      const i = s.findIndex((x) => itemEquals(vm, x, arg(a, 0)));
      if (i < 0) return false;
      s.splice(i, 1);
      return true;
    },
    removeAll: (vm, self, a) => {
      const s = self as Value[];
      let found = false;
      for (let i = s.length - 1; i >= 0; i--) if (itemEquals(vm, s[i]!, arg(a, 0))) {
        s.splice(i, 1);
        found = true;
      }
      return found;
    },
    indexOf: (vm, self, a) => (self as Value[]).findIndex((x) => itemEquals(vm, x, arg(a, 0))),
    slice: (_vm, self, a) => {
      const s = self as Value[];
      const st = arg(a, 0) === null ? 0 : (arg(a, 0) as number);
      const en = arg(a, 1) === null ? s.length : (arg(a, 1) as number);
      return s.slice(st < 0 ? s.length + st : st, en < 0 ? s.length + en : en);
    },
    reverse: (_vm, self) => [...(self as Value[])].reverse(),
    toString: (vm: VM, self: Value) => vm.str(self),
    equals: (_vm, self, a) => self === arg(a, 0),
    hashCode: (vm, self) => hashOf(vm, self),
    sort: (vm, self, a) => {
      const cmp = arg(a, 0);
      const s = self as Value[];
      const compares = s.length > 1 ? s.length * Math.log2(s.length) : 0;
      const host = vm.host;
      if (host) host.charge("Array.sort", host.cost("Array.sort") + compares * host.cost(cmp ? "Array.sort.callback" : "Array.sort.compare"));
      if (cmp) s.sort((x, y) => toNum(vm.callValue(vm.getMember(cmp, vm.idOf("compare")), [x, y])));
      else {
        // Numbers of any type compare with each other; Strings, Chars and
        // Booleans only with their own kind. Anything else throws.
        const kind = (v: Value) => (typeof v === "number" || v instanceof MFloat || v instanceof MDouble || v instanceof MLong ? "num" : isStr(v) ? "str" : v instanceof MChar ? "chr" : typeof v === "boolean" ? "bool" : "other");
        const k0 = s.length ? kind(s[0]!) : "num";
        if (s.some((x) => kind(x) !== k0 || kind(x) === "other")) vm.throwException("Toybox.Lang.UnexpectedTypeException", "Array.sort: values cannot be compared");
        if (k0 === "str") s.sort((x, y) => ((x as string) < (y as string) ? -1 : (x as string) > (y as string) ? 1 : 0));
        else if (k0 === "chr") s.sort((x, y) => (x as MChar).c - (y as MChar).c);
        else if (k0 === "bool") s.sort((x, y) => Number(x) - Number(y));
        else {
          const exact = (v: Value): bigint | null => (v instanceof MLong ? v.v : typeof v === "number" ? BigInt(v) : null);
          s.sort((x, y) => {
            const bx = exact(x), by = exact(y);
            if (bx !== null && by !== null) return bx < by ? -1 : bx > by ? 1 : 0;
            return toNum(x) - toNum(y);
          });
        }
      }
      return null;
    },
  });

  const ba = vm.nativeClass(L + "ByteArray");
  vm.defFns(ba, {
    size: (_vm, self) => (self as Uint8Array).length,
    toString: (vm: VM, self: Value) => vm.str(self),
    slice: (_vm, self, a) => {
      const s = self as Uint8Array;
      const st = arg(a, 0) === null ? 0 : (arg(a, 0) as number);
      const en = arg(a, 1) === null ? s.length : (arg(a, 1) as number);
      return newBytes(s.subarray(st < 0 ? s.length + st : st, en < 0 ? s.length + en : en));
    },
    indexOf: (vm, self, a) => (self as Uint8Array).indexOf(byteOf(vm, arg(a, 0), "indexOf")),
    remove: (vm, self, a) => {
      const b = self as Uint8Array;
      const i = b.indexOf(byteOf(vm, arg(a, 0), "remove"));
      if (i < 0) return false;
      b.copyWithin(i, i + 1);
      (b.buffer as ArrayBuffer & { resize(n: number): void }).resize(b.length - 1);
      return true;
    },
    add: (vm, self, a) => {
      const n = byteOf(vm, arg(a, 0), "add");
      vm.host?.alloc?.(1);
      if (!growBytes(self as Uint8Array, [n])) throw new VmError("System Error", "ByteArray grew past what the simulator reserved for it");
      return self;
    },
    addAll: (vm, self, a) => {
      const o = arg(a, 0);
      const bytes = o instanceof Uint8Array ? o : Array.isArray(o) ? o.map((x) => toNum(x) & 255) : null;
      if (!bytes) throw new VmError("Unexpected Type Error", "addAll needs a ByteArray or Array");
      vm.host?.alloc?.(bytes.length);
      if (!growBytes(self as Uint8Array, bytes)) throw new VmError("System Error", "ByteArray grew past what the simulator reserved for it");
      return self;
    },
    removeAll: (vm, self, a) => {
      const b = self as Uint8Array, value = byteOf(vm, arg(a, 0), "removeAll");
      const kept = b.filter((x) => x !== value), found = kept.length < b.length;
      b.set(kept);
      if (found) (b.buffer as ArrayBuffer & { resize(n: number): void }).resize(kept.length);
      return found;
    },
    reverse: (_vm, self) => newBytes([...(self as Uint8Array)].reverse()),
    decodeNumber: (vm, self, a) => {
      const b = self as Uint8Array;
      const { fmt, off, little, size } = numberFormat(vm, a);
      if (off < 0 || off + size > b.length) vm.throwException("Toybox.Lang.ValueOutOfBoundsException", `decodeNumber reads ${size} bytes at ${off} of ${b.length}`);
      const dv = new DataView(b.buffer, b.byteOffset + off, size);
      switch (fmt) {
        case NUMBER_FORMAT_FLOAT:
          return new MFloat(dv.getFloat32(0, little));
        case NUMBER_FORMAT_SINT16:
          return dv.getInt16(0, little);
        case NUMBER_FORMAT_SINT32:
          return dv.getInt32(0, little);
        case NUMBER_FORMAT_SINT8:
          return dv.getInt8(0);
        case NUMBER_FORMAT_UINT16:
          return dv.getUint16(0, little);
        case NUMBER_FORMAT_UINT32:
          return new MLong(BigInt(dv.getUint32(0, little)));
        default:
          return dv.getUint8(0);
      }
    },
    encodeNumber: (vm, self, a) => {
      const b = self as Uint8Array;
      const { fmt, off, little, size } = numberFormat(vm, a.slice(1));
      if (off < 0 || off + size > b.length) vm.throwException("Toybox.Lang.ValueOutOfBoundsException", `encodeNumber writes ${size} bytes at ${off} of ${b.length}`);
      const v = arg(a, 0);
      const dv = new DataView(b.buffer, b.byteOffset + off, size);
      const n = v instanceof MLong ? Number(BigInt.asIntN(64, v.v)) : toNum(v);
      switch (fmt) {
        case NUMBER_FORMAT_FLOAT:
          dv.setFloat32(0, n, little);
          break;
        case NUMBER_FORMAT_SINT16:
        case NUMBER_FORMAT_UINT16:
          dv.setUint16(0, n & 0xffff, little);
          break;
        case NUMBER_FORMAT_SINT32:
        case NUMBER_FORMAT_UINT32:
          dv.setUint32(0, n >>> 0, little);
          break;
        default:
          dv.setUint8(0, n & 0xff);
      }
      return self;
    },
    equals: (_vm, self, a) => {
      const o = arg(a, 0);
      if (!(o instanceof Uint8Array)) return false;
      const s = self as Uint8Array;
      return s.length === o.length && s.every((x, i) => x === o[i]);
    },
    hashCode: (_vm, self) => strHash(String.fromCharCode(...(self as Uint8Array))),
  });

  const dict = vm.nativeClass(L + "Dictionary");
  vm.defFns(dict, {
    size: (_vm, self) => (self as MDict).size,
    put: (vm, self, a) => {
      (self as MDict).put(arg(a, 0), arg(a, 1));
      vm.host?.alloc?.(16);
      return null;
    },
    get: (_vm, self, a) => (self as MDict).get(arg(a, 0)),
    hasKey: (_vm, self, a) => (self as MDict).has(arg(a, 0)),
    remove: (_vm, self, a) => {
      (self as MDict).remove(arg(a, 0));
      return null;
    },
    keys: (_vm, self) => (self as MDict).entries().map((e) => e[0]),
    values: (_vm, self) => (self as MDict).entries().map((e) => e[1]),
    isEmpty: (_vm, self) => (self as MDict).size === 0,
    toString: (vm: VM, self: Value) => vm.str(self),
  });

  const meth = vm.nativeClass(L + "Method");
  vm.defFns(meth, {
    invoke: (vm, self, a) => {
      try {
        return vm.callValue(self, a);
      } catch (e) {
        vm.threwThroughInvoke = vm.where();
        throw e;
      }
    },
    toString: () => "Obj: method",
    // new Method(object, :name): the same bound method method(:name) gives.
    initialize: (vm, self, a) => {
      const s = a[1];
      if (!(s instanceof MSym)) throw new VmError("Unexpected Type Error", "new Method needs (object, :symbol)");
      const m = vm.getMember(a[0] ?? null, s.id);
      if (!(m instanceof MMethod)) throw new VmError("Unexpected Type Error", `:${s.name} is not a method`);
      (self as MObj).nat = { bound: m };
      return null;
    },
  });

  const exc = vm.nativeClass(L + "Exception");
  vm.defFns(exc, {
    initialize: (vm, self, a) => {
      (self as MObj).nat = { message: a.length ? vm.str(a[0]!) : null };
      return null;
    },
    getErrorMessage: (_vm, self) => (self as MObj).nat?.message ?? null,
    printStackTrace: (vm, self) => {
      vm.hooks.println?.(`${(self as MObj).cls.name}: ${(self as MObj).nat?.message ?? ""}`);
      return null;
    },
  });
  for (const e of [
    "InvalidValueException",
    "UnexpectedTypeException",
    "ValueOutOfBoundsException",
    "SerializationException",
    "StorageFullException",
    "OperationNotAllowedException",
    "InvalidOptionsException",
    "SymbolNotAllowedException",
  ]) {
    const c = vm.nativeClass(L + e, L + "Exception");
    vm.defNative(c, "initialize", (vm, self, a) => {
      (self as MObj).nat = { message: a.length ? vm.str(a[0]!) : null };
      return null;
    });
  }
  // Graphics' own exceptions (catchable; subclasses of Lang.Exception).
  for (const e of ["InvalidPaletteException", "InvalidBitmapResourceException", "OutOfGraphicsMemoryException"]) {
    const c = vm.nativeClass("Toybox.Graphics." + e, L + "Exception");
    vm.defNative(c, "initialize", (vm, self, a) => {
      (self as MObj).nat = { message: a.length ? vm.str(a[0]!) : null };
      return null;
    });
  }

  installStringUtil(vm);

  const lang = vm.nativeModule("Toybox.Lang");
  vm.defFns(lang, {
    format: (vm, _self, a) => langFormat(vm, a),
  });
  // Every non-number value has :format on Garmin, taking Lang.format's two
  // arguments: 'a'.format("%d") is a fatal Not Enough Arguments Error.
  const objFormat = (vm: VM, _self: Value, a: Value[]) => {
    if (a.length < 2) throw new VmError("Not Enough Arguments Error", "format(format, params) takes 2 arguments");
    return langFormat(vm, a);
  };
  for (const t of [chr, bool, sym, str, arr, dict]) vm.defFns(t, { format: objFormat });
  function langFormat(vm: VM, a: Value[]) {
    {
      const fmt = vm.str(arg(a, 0));
      const vals = (arg(a, 1) as Value[]) ?? [];
      return fmt.replace(/\$(\d+)\$/g, (_m: string, n: string) => {
        // A placeholder past the end of the array is fatal on Garmin.
        if (Number(n) < 1 || Number(n) > vals.length) throw new VmError("Array Out Of Bounds Error", `${_m} with ${vals.length} values`);
        return vm.str(vals[Number(n) - 1] ?? null);
      });
    }
  }
}

function to32(vm: VM, x: number): number {
  if (Number.isNaN(x)) return 0;
  if (x >= 2147483648) {
    vm.host?.differs?.("floatTo32", `${x} converted to a Number at ${vm.where()}: 2147483647 on the watch, -2147483648 in Garmin's simulator on an Intel or AMD computer`);
  }
  return Math.max(-2147483648, Math.min(2147483647, Math.trunc(x))) + 0; // never -0
}
// A Float or Double to 64 bits on the watch (fuzz stage, Nov 2026): through an
// unsigned 64-bit conversion of |x| that saturates at 2^64 - 1, negated for
// a negative x, then read as signed. So 1e19 is 1e19 - 2^64, 1e300 and inf
// are -1, -inf is 1. Garmin's simulator saturates at the signed range.
export function watchTo64(x: number): bigint {
  if (Number.isNaN(x)) return 0n;
  const a = Math.abs(x);
  let u = a >= 18446744073709551616 ? (1n << 64n) - 1n : BigInt(Math.trunc(a));
  if (x < 0) u = BigInt.asUintN(64, -u);
  return BigInt.asIntN(64, u);
}

function satBig(x: number): bigint {
  if (Number.isNaN(x)) return 0n;
  if (x >= 9223372036854775807) return 9223372036854775807n;
  if (x <= -9223372036854775808) return -9223372036854775808n;
  return BigInt(Math.trunc(x));
}

// C's %g: P significant digits, exponential when the exponent is below -4 or
// at least P, trailing zeros dropped (2147483647 -> 2.14748e+09).
function cG(x: number, P: number): string {
  if (x === 0) return Object.is(x, -0) ? "-0" : "0";
  const e = Number(x.toExponential(P - 1).split("e")[1]);
  const trim = (s: string) => (s.includes(".") ? s.replace(/\.?0+$/, "") : s);
  if (e < -4 || e >= P) {
    const [m, ex] = x.toExponential(P - 1).split("e");
    const n = Number(ex);
    return `${trim(m!)}e${n < 0 ? "-" : "+"}${String(Math.abs(n)).padStart(2, "0")}`;
  }
  return trim(toFixedEven(x, P - 1 - e));
}

// watchTo64, noting where Garmin's simulator (signed saturation) differs.
function to64(vm: VM, x: number): bigint {
  const w = watchTo64(x), g = satBig(x);
  if (w !== g) vm.host?.differs?.("floatTo64", `${x} converted to 64 bits at ${vm.where()}: ${w} on the watch (unsigned, wrapping), ${g} in Garmin's simulator`);
  return w;
}

// nan, inf, -inf as Garmin prints them in any float conversion.
function special(x: number): string | null {
  return Number.isNaN(x) ? "nan" : x === Infinity ? "inf" : x === -Infinity ? "-inf" : null;
}
function sameKindAndValue(a: Value, b: Value): boolean {
  const boxed = typeof a === "object" && a !== null && !isStr(a);
  if (boxed ? !(b instanceof (a.constructor as new () => object)) : typeof a !== typeof b && !(isStr(a) && isStr(b))) return false;
  if ((a instanceof MFloat || a instanceof MDouble) && Number.isNaN(a.v) && Number.isNaN((b as MFloat).v)) return true;
  return eq(a, b);
}

// Garmin asks the value it looks for, not the item: [3].indexOf(object) calls object.equals(3).
function itemEquals(vm: VM, item: Value, wanted: Value): boolean {
  if (typeof wanted === "number") return item === wanted;
  const equals = wanted instanceof MObj || wanted instanceof Uint8Array ? vm.member(wanted, vm.idOf("equals")) : undefined;
  return equals instanceof MMethod ? truthy(vm.call(equals.fn, wanted, [item])) : sameKindAndValue(item, wanted);
}

function byteOf(vm: VM, v: Value, method: string): number {
  if (v instanceof MChar && v.c > 127) vm.throwException("Toybox.Lang.ValueOutOfBoundsException", `ByteArray.${method} takes ASCII Chars only`);
  if (typeof v !== "number" && !(v instanceof MChar)) vm.throwException("Toybox.Lang.UnexpectedTypeException", `ByteArray.${method} takes a Number or Char`);
  const n = toNum(v);
  if (n < -128 || n > 255) vm.throwException("Toybox.Lang.ValueOutOfBoundsException", `${n} does not fit in a byte`);
  return n & 255;
}

function weakAlive(vm: VM, weak: MObj): boolean {
  if (weak.nat && !weak.nat.expired && vm.host && !vm.host.isAlive(weak.nat.weakly)) weak.nat.expired = true;
  return !weak.nat?.expired;
}

// An Array, a Dictionary, a Long or a Double hashes by which object it is: two equal Longs have different hash codes.
function hashOf(vm: VM, v: Value): number {
  if (typeof v === "number") return v;
  if (isStr(v)) return strHash(String(v));
  if (Array.isArray(v) || v instanceof MDict || v instanceof MLong || v instanceof MDouble) return vm.identityHash(v);
  if (v instanceof MSym) return v.id;
  if (v instanceof MChar) return v.c;
  if (v instanceof MObj) return v.id;
  if (v instanceof MClass) return 7;
  return 0;
}

export { fmtFloat };

function numberFormat(vm: VM, a: Value[]) {
  const fmt = toNum(arg(a, 0));
  const o = arg(a, 1);
  const opt = (k: string) => (o instanceof MDict ? o.get(vm.sym(vm.idOf(k))) : null);
  const off = opt("offset") === null ? 0 : toNum(opt("offset"));
  const little = opt("endianness") === null ? true : toNum(opt("endianness")) === ENDIAN_LITTLE;
  const size = fmt === NUMBER_FORMAT_SINT8 || fmt === NUMBER_FORMAT_UINT8 ? 1 : fmt === NUMBER_FORMAT_SINT16 || fmt === NUMBER_FORMAT_UINT16 ? 2 : 4;
  return { fmt, off, little, size };
}

// Toybox.StringUtil. Representation values from the SDK's api.mir.
const REP_BASE64 = 0, REP_HEX = 1, REP_PLAIN = 2, REP_BYTES = 3;
function installStringUtil(vm: VM) {
  const su = vm.nativeModule("Toybox.StringUtil");
  const hexErr = vm.nativeClass("Toybox.StringUtil.InvalidHexStringException", "Toybox.Lang.Exception");
  vm.defNative(hexErr, "initialize", (vm, self, a) => {
    (self as MObj).nat = { message: a.length ? vm.str(a[0]!) : null };
    return null;
  });
  const utf8 = new TextDecoder("utf-8", { ignoreBOM: true });
  const textOf = (resizable: Uint8Array) => utf8.decode(resizable.slice());
  const bytesOf = (v: Value): Uint8Array => {
    if (v instanceof Uint8Array) return v;
    if (Array.isArray(v)) return Uint8Array.from(v.map((x) => toNum(x) & 255));
    throw new VmError("Unexpected Type Error", "expected a ByteArray");
  };
  vm.defFns(su, {
    utf8ArrayToString: (_vm, _self, a) => textOf(bytesOf(arg(a, 0))),
    charArrayToString: (_vm, _self, a) => ((arg(a, 0) as Value[]) ?? []).map((c) => (c instanceof MChar ? String.fromCodePoint(c.c) : "")).join(""),
    encodeBase64: (vm, _self, a) => Buffer.from(vm.str(arg(a, 0)), "utf8").toString("base64"),
    convertEncodedString: (vm, _self, a) => {
      const input = arg(a, 0), o = arg(a, 1);
      const opt = (k: string) => (o instanceof MDict ? o.get(vm.sym(vm.idOf(k))) : null);
      const from = toNum(opt("fromRepresentation") ?? REP_PLAIN), to = toNum(opt("toRepresentation") ?? REP_PLAIN);
      let bytes: Uint8Array;
      if (from === REP_BYTES) bytes = bytesOf(input);
      else {
        const s = vm.str(input);
        if (from === REP_BASE64) bytes = new Uint8Array(Buffer.from(s, "base64"));
        else if (from === REP_HEX) {
          if (!/^([0-9a-fA-F]{2})*$/.test(s)) vm.throwException("Toybox.StringUtil.InvalidHexStringException", "invalid hex string");
          bytes = new Uint8Array(Buffer.from(s, "hex"));
        } else bytes = new TextEncoder().encode(s);
      }
      vm.host?.alloc?.(bytes.length + 16);
      if (to === REP_BYTES) return newBytes(bytes);
      if (to === REP_BASE64) return Buffer.from(bytes).toString("base64");
      if (to === REP_HEX) return Buffer.from(bytes).toString("hex");
      return textOf(bytes);
    },
  });
}
