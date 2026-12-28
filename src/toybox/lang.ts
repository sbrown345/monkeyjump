// Toybox.Lang: methods on the built-in value types, Lang.format, exceptions.

import { arrayBytes, byteArrayBytes, ownBytes } from "../sim/heap.ts";
import { sortStable } from "./sort.ts";
import { byteOf, describe, dictKey, ENCODABLE, eq, isEncodable, low32, McThrow, to32, toNum, truthy, VmError, type VM, printedChar } from "../vm/vm.ts";
import { f32, fmtFloat, growBytes, isCharacter, toFixedEven, MChar, MClass, MDict, MDouble, MFloat, MLong, MMethod, MObj, MResourceId, MSym, newBytes, hashBytes, strHash, isStr, type Value } from "../vm/values.ts";

const arg = (args: Value[], i: number): Value => (i < args.length ? args[i]! : null);

const NUMBER_FORMAT_FLOAT = 0, NUMBER_FORMAT_SINT16 = 1, NUMBER_FORMAT_SINT32 = 2, NUMBER_FORMAT_SINT8 = 3, NUMBER_FORMAT_UINT16 = 4, NUMBER_FORMAT_UINT32 = 5, NUMBER_FORMAT_UINT8 = 6;
const ENDIAN_LITTLE = 0, ENDIAN_BIG = 1;

const FORMAT_SPEC = /%([-+ 0#]*)(\d+)?(?:\.(\d*))?([diuxXoeEfgGsc%])?/g;
const LONGEST_FORMATTED = 63;

// C's printf, as far as Garmin takes it.
export function sprintf(vm: VM, fmt: string, vals: Value[]): string {
  // Garmin's simulator rejects, as a fatal Invalid Value: a "%" with no
  // conversion, "%%", the "-", " " and "#" flags, and %s / %c (found by mj
  // fuzz, then one spec per run: "%5d", "%+5d", "%05d", "%.2f", "%x", "%e",
  // "%g" work).
  for (const m of fmt.matchAll(FORMAT_SPEC)) {
    if (!m[4] || m[4] === "%" || /[- #]/.test(m[1]!) || m[4] === "s" || m[4] === "c") throw new VmError("Invalid Value", `format "${fmt}"`);
  }
  let i = 0;
  return fmt.replace(FORMAT_SPEC, (_m, flags: string, width: string | undefined, precision: string | undefined, conv: string) => {
    const v = vals[i++] ?? null, p = precision === undefined ? undefined : Number(precision);
    const whole = "diuxXo".includes(conv);
    let { sign, body } = whole ? wholeDigits(vm, v, conv, p) : realDigits(toNumSafe(v), conv, p);
    if (!sign && flags.includes("+") && !"uxXo".includes(conv)) sign = "+";
    const zeros = flags.includes("0") && /^[0-9a-f]/i.test(body) && !(whole && p !== undefined);
    const text = zeros ? sign + body.padStart(Number(width ?? 0) - sign.length, "0") : (sign + body).padStart(Number(width ?? 0));
    if (text.length <= LONGEST_FORMATTED) return text;
    vm.host?.differs?.("longFormat", `format "${fmt}" at ${vm.where()}: all ${text.length} characters on the watch, the first ${LONGEST_FORMATTED} in Garmin's simulator`);
    return text;
  });
}

function wholeDigits(vm: VM, v: Value, conv: string, precision: number | undefined): { sign: string; body: string } {
  // A Float converts through 32 bits and a Double through 64; "%u", "%x" and "%o" of a negative wrap at that width.
  const bits = v instanceof MLong || v instanceof MDouble ? 64 : 32;
  const n = v instanceof MLong ? v.v : v instanceof MDouble ? to64(vm, v.v) : BigInt(to32(vm, toNumSafe(v)));
  const signed = conv === "d" || conv === "i";
  const size = signed ? (n < 0n ? -n : n) : BigInt.asUintN(bits, n);
  const digits = precision === 0 && size === 0n ? "" : size.toString(conv === "o" ? 8 : conv === "x" || conv === "X" ? 16 : 10).padStart(precision ?? 0, "0");
  return { sign: signed && n < 0n ? "-" : "", body: conv === "X" ? digits.toUpperCase() : digits };
}

function realDigits(x: number, conv: string, precision = 6): { sign: string; body: string } {
  const size = Math.abs(x), kind = conv.toLowerCase();
  const body = special(size) ?? (kind === "f" ? toFixedEven(size, precision) : kind === "e" ? cE(size, precision) : cG(size, precision || 1));
  return { sign: x < 0 || Object.is(x, -0) ? "-" : "", body: conv === kind ? body : body.toUpperCase() };
}

function toNumSafe(v: Value): number {
  if (v === null) return 0;
  return toNum(v);
}

function numFormat(vm: VM, self: Value, args: Value[]) {
  const fmt = vm.str(arg(args, 0));
  // Garmin takes a lone conversion: "x%dy" is a fatal Invalid Value.
  if (!/^%[-+ 0#]*\d*(?:\.\d*)?[diuxXoeEfgGsc]$/.test(fmt)) throw new VmError("Invalid Value", `format "${fmt}"`);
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

function parseNumber(vm: VM, s: string, base = 10): number | null {
  const v = parseWhole(vm, s, base);
  return v === null || BigInt.asIntN(32, v) !== v ? null : Number(v);
}

function parseLong(vm: VM, s: string, base = 10): MLong | null {
  const v = parseWhole(vm, s, base);
  return v === null || BigInt.asIntN(64, v) !== v ? null : new MLong(v);
}

function parseWhole(vm: VM, s: string, base: number): bigint | null {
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
  const prefixed = base === 16 && /^0x/i.test(t);
  if (prefixed) t = t.slice(2);
  if (base < 2 || base > 36) return null;
  const digits = "0123456789abcdefghijklmnopqrstuvwxyz".slice(0, base);
  let i = 0;
  let v = 0n;
  while (i < t.length && digits.includes(t[i]!.toLowerCase())) {
    v = v * BigInt(base) + BigInt(digits.indexOf(t[i]!.toLowerCase()));
    i++;
  }
  if (i === 0) {
    if (prefixed) vm.host?.differs?.("bareHexPrefix", `"${s}" read in base 16 at ${vm.where()}: null on the watch, 0 in Garmin's simulator`);
    return null;
  }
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
      const m = vm.member(self, s.id);
      if (!(m instanceof MMethod)) throw new VmError("Invalid Value", `method(:${s.name}): ${describe(self)} has no such function`);
      m.made = true;
      return m;
    },
    toString: (vm: VM, self: Value) => vm.str(self),
    equals: (_vm, self, a) => sameKindAndValue(self, arg(a, 0)),
    hashCode: (vm, self) => (self instanceof MObj ? self.id : hashOf(vm, self)),
    weak: (vm, self) => {
      if (typeof self === "number" || isStr(self) || typeof self === "boolean" || self instanceof MFloat || self instanceof MDouble || self instanceof MLong || self instanceof MChar || self instanceof MSym || self instanceof MResourceId) return self;
      if (self instanceof MObj && self.cls === Weak && self.nat) return self;
      const w = vm.newObject(vm.nativeClass(L + "WeakReference"));
      w.nat = { weakly: self };
      return w;
    },
  });
  vm.nativeClass(L + "ResourceId");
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
    compareTo: (vm: VM, self: Value, a: Value[]) => compareValues(vm, self, arg(a, 0)),
  };
  vm.defFns(num, {
    ...common,
    abs: (_vm, self) => Math.abs(self as number) | 0,
    // only a Number has toChar (a Long or Float has no such method on Garmin)
    toChar: (_vm: VM, self: Value) => new MChar(self as number),
  });
  const flt = vm.nativeClass(L + "Float");
  vm.defFns(flt, { ...common, abs: (_vm, self) => new MFloat(Math.abs((self as MFloat).v)), hashCode: (vm, self) => floatBits(vm, (self as MFloat).v) });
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
    toString: (_vm: VM, self: Value) => printedChar((self as MChar).c),
    toNumber: (_vm, self) => (self as MChar).c,
    toUpper: (_vm, self) => (isCharacter((self as MChar).c) ? new MChar(upperCode((self as MChar).c)) : self),
    toLower: (_vm, self) => (isCharacter((self as MChar).c) ? new MChar(lowerCode((self as MChar).c)) : self),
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
    substring: (vm, self, a) => {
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
      chargeItems(vm, "String.substring", Math.abs(e - s));
      chargeItems(vm, "String.substring.start", Math.min(s, e));
      return chars.slice(Math.min(s, e), Math.max(s, e)).join("");
    },
    find: (vm, self, a) => {
      const i = (self as string).indexOf(vm.str(arg(a, 0)));
      return i < 0 ? null : [...(self as string).slice(0, i)].length;
    },
    toUpper: (_vm, self) => eachCode(self as string, upperCode),
    toLower: (_vm, self) => eachCode(self as string, lowerCode),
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
    toNumber: (vm, self) => parseNumber(vm, self as string),
    toNumberWithBase: (vm, self, a) => parseNumber(vm, self as string, arg(a, 0) as number),
    toLong: (vm, self) => parseLong(vm, self as string),
    toLongWithBase: (vm, self, a) => parseLong(vm, self as string, arg(a, 0) as number),
    toFloat: (_vm, self) => {
      const v = f32(parseReal(self as string) ?? NaN);
      return Number.isFinite(v) ? new MFloat(v) : null;
    },
    toDouble: (_vm, self) => {
      const named = /^\s*([-+]?)(inf|nan)/i.exec(self as string);
      const v = named ? (named[2]!.toLowerCase() === "nan" ? NaN : named[1] === "-" ? -Infinity : Infinity) : parseReal(self as string);
      return v === null || (!named && !Number.isFinite(v)) ? null : new MDouble(v);
    },
    toCharArray: (vm, self) => made(vm, [...(self as string)].map((c) => new MChar(c.codePointAt(0)!))),
    toUtf8Array: (vm, self) => made(vm, [...new TextEncoder().encode(self as string)]),
    toString: (_vm: VM, self: Value) => self,
    equals: (_vm, self, a) => isStr(arg(a, 0)) && String(self) === String(arg(a, 0)),
    hashCode: (vm, self) => hashOf(vm, self),
    compareTo: (vm, self, a) => compareValues(vm, self, arg(a, 0)),
  });

  const arr = vm.nativeClass(L + "Array");
  vm.defFns(arr, {
    size: (_vm, self) => (self as Value[]).length,
    add: (vm, self, a) => {
      const s = self as Value[];
      vm.host?.onAlloc?.(arrayBytes(s.length + 1), arrayBytes(s.length));
      chargeItems(vm, "Array.add", s.length);
      s.push(arg(a, 0));
      return self;
    },
    addAll: (vm, self, a) => {
      const o = arg(a, 0), s = self as Value[];
      if (!Array.isArray(o)) return vm.typeMismatch("Array", o);
      vm.host?.onAlloc?.(arrayBytes(s.length + o.length), arrayBytes(s.length));
      chargeItems(vm, "Array.addAll", o.length);
      chargeItems(vm, "Array.addAll.held", s.length);
      s.push(...o);
      return self;
    },
    remove: (vm, self, a) => {
      const s = self as Value[];
      const i = s.findIndex((x) => itemEquals(vm, x, arg(a, 0)));
      if (i < 0) return false;
      vm.host?.onAlloc?.(arrayBytes(s.length - 1), arrayBytes(s.length));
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
    slice: (vm, self, a) => {
      const s = self as Value[];
      const part = s.slice(...sliceRange(s.length, a));
      chargeItems(vm, "Array.slice", part.length);
      vm.host?.onAlloc?.(arrayBytes(part.length));
      return part;
    },
    reverse: (vm, self) => {
      const s = self as Value[];
      chargeItems(vm, "Array.reverse", s.length);
      vm.host?.onAlloc?.(arrayBytes(s.length));
      return [...s].reverse();
    },
    toString: (vm: VM, self: Value) => vm.str(self),
    equals: (_vm, self, a) => self === arg(a, 0),
    hashCode: (vm, self) => hashOf(vm, self),
    sort: (vm, self, a) => {
      const cmp = arg(a, 0);
      const s = self as Value[];
      const compares = s.length > 1 ? s.length * Math.log2(s.length) : 0;
      const host = vm.host;
      if (host) host.charge("Array.sort", host.cost("Array.sort") + compares * host.cost(cmp ? "Array.sort.callback" : "Array.sort.compare"));
      sortStable(s, cmp ? (x, y) => low32(vm, vm.callValue(vm.getMember(cmp, vm.idOf("compare")), [x, y])) : (x, y) => compareValues(vm, x, y));
      return null;
    },
  });

  const ba = vm.nativeClass(L + "ByteArray");
  vm.defFns(ba, {
    size: (_vm, self) => (self as Uint8Array).length,
    toString: (vm: VM, self: Value) => vm.str(self),
    slice: (vm, self, a) => {
      const s = self as Uint8Array;
      return made(vm, newBytes(s.subarray(...sliceRange(s.length, a))));
    },
    indexOf: (vm, self, a) => (self as Uint8Array).indexOf(byteOf(vm, arg(a, 0))),
    remove: (vm, self, a) => {
      const b = self as Uint8Array;
      const i = b.indexOf(byteOf(vm, arg(a, 0)));
      if (i < 0) return false;
      b.copyWithin(i, i + 1);
      (b.buffer as ArrayBuffer & { resize(n: number): void }).resize(b.length - 1);
      return true;
    },
    add: (vm, self, a) => {
      const n = byteOf(vm, arg(a, 0));
      const { length } = self as Uint8Array;
      vm.host?.onAlloc?.(byteArrayBytes(length + 1), byteArrayBytes(length));
      if (!growBytes(self as Uint8Array, [n])) throw new VmError("System Error", "ByteArray grew past what the simulator reserved for it");
      return self;
    },
    addAll: (vm, self, a) => {
      const o = arg(a, 0);
      const bytes: ArrayLike<number> = o instanceof Uint8Array ? o : Array.isArray(o) ? o.map((x) => byteOf(vm, x)) : vm.typeMismatch("Array/ByteArray", o);
      const { length } = self as Uint8Array;
      vm.host?.onAlloc?.(byteArrayBytes(length + bytes.length), byteArrayBytes(length));
      chargeItems(vm, "ByteArray.addAll", bytes.length);
      chargeItems(vm, "ByteArray.addAll.held", length);
      if (!growBytes(self as Uint8Array, bytes)) throw new VmError("System Error", "ByteArray grew past what the simulator reserved for it");
      return self;
    },
    removeAll: (vm, self, a) => {
      const b = self as Uint8Array, value = byteOf(vm, arg(a, 0));
      const kept = b.filter((x) => x !== value), found = kept.length < b.length;
      b.set(kept);
      if (found) (b.buffer as ArrayBuffer & { resize(n: number): void }).resize(kept.length);
      return found;
    },
    reverse: (vm, self) => made(vm, newBytes([...(self as Uint8Array)].reverse())),
    decodeNumber: (vm, self, a) => {
      const { format, view, little } = numberIn(vm, self as Uint8Array, arg(a, 0), arg(a, 1));
      return format.read(view, little);
    },
    encodeNumber: (vm, self, a) => {
      const { format, view, little } = numberIn(vm, self as Uint8Array, arg(a, 1), arg(a, 2));
      format.write(vm, view, arg(a, 0), little);
      return self;
    },
    equals: (_vm, self, a) => {
      const o = arg(a, 0);
      if (!(o instanceof Uint8Array)) return false;
      const s = self as Uint8Array;
      return s.length === o.length && s.every((x, i) => x === o[i]);
    },
    hashCode: (_vm, self) => hashBytes(self as Uint8Array),
  });

  const dict = vm.nativeClass(L + "Dictionary");
  vm.defFns(dict, {
    size: (_vm, self) => (self as MDict).size,
    put: (vm, self, a) => {
      vm.putInDict(self as MDict, arg(a, 0), arg(a, 1));
      return null;
    },
    get: (vm, self, a) => (self as MDict).get(dictKey(arg(a, 0)), vm),
    hasKey: (vm, self, a) => (self as MDict).has(dictKey(arg(a, 0)), vm),
    remove: (vm, self, a) => {
      (self as MDict).remove(dictKey(arg(a, 0)), vm);
      return null;
    },
    keys: (vm, self) => made(vm, (self as MDict).entries().map((e) => e[0])),
    values: (vm, self) => made(vm, (self as MDict).entries().map((e) => e[1])),
    isEmpty: (_vm, self) => (self as MDict).size === 0,
    toString: (vm: VM, self: Value) => vm.str(self),
  });

  const meth = vm.nativeClass(L + "Method");
  vm.defFns(meth, {
    invoke: (vm, self, a) => {
      try {
        return vm.callValue(self, a);
      } catch (e) {
        if (e instanceof McThrow) vm.threwThroughInvoke = vm.where();
        throw e;
      }
    },
    toString: () => "Obj: method",
    // new Method(object, :name): the same bound method method(:name) gives.
    initialize: (vm, self, a) => {
      const s = a[1];
      if (!(s instanceof MSym)) throw new VmError("Unexpected Type Error", "new Method needs (object, :symbol)");
      const target = a[0] ?? null, m = target === null ? undefined : vm.member(target, s.id);
      (self as MObj).nat = m instanceof MMethod ? { bound: m } : { missing: { target, name: s.id } };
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
  function langFormat(vm: VM, a: Value[]) {
    const fmt = arg(a, 0), vals = arg(a, 1) ?? [];
    if (!isStr(fmt)) return vm.typeMismatch("String", fmt);
    if (!Array.isArray(vals)) return vm.typeMismatch("Array", vals);
    return fmt.replace(/\$([^$]*)(\$?)/g, (placeholder: string, n: string, end: string) => {
      if (!end || !/^\d*$/.test(n)) throw new VmError("Invalid Value", `"${placeholder}" in the format "${fmt}" is no placeholder: write $1$, or $$ for a $`);
      if (n === "") return "$";
      if (Number(n) > vals.length) throw new VmError("Array Out Of Bounds Error", `${placeholder} with ${vals.length} values`);
      return vm.strCharged(vals[Number(n) - 1] ?? null);
    });
  }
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
  if (x >= 9223372036854775807) return 9223372036854775807n;
  if (x <= -9223372036854775808) return -9223372036854775808n;
  return BigInt(Math.trunc(x));
}

// toExponential rounds a tie away from zero, where C rounds it to the even digit.
const DIGITS_THAT_SHOW_A_TIE = 60;
function exponential(x: number, precision: number): { digits: string; exponent: number } {
  const [mantissa, exponent] = x.toExponential(Math.min(100, precision)).split("e") as [string, string];
  const exact = x.toExponential(Math.min(100, precision + DIGITS_THAT_SHOW_A_TIE)).split("e")[0]!.replace(".", "");
  const kept = exact.slice(0, precision + 1), tie = /^50*$/.test(exact.slice(precision + 1)) && Number(kept.at(-1)) % 2 === 0;
  return tie ? { digits: kept, exponent: Math.floor(Math.log10(x)) } : { digits: mantissa.replace(".", ""), exponent: Number(exponent) };
}
const withPoint = (digits: string) => (digits.length > 1 ? `${digits[0]}.${digits.slice(1)}` : digits);
const powerOfTen = (e: number) => `e${e < 0 ? "-" : "+"}${String(Math.abs(e)).padStart(2, "0")}`;

function cE(x: number, precision: number): string {
  const { digits, exponent } = exponential(x, precision);
  return withPoint(digits) + powerOfTen(exponent);
}

// C's %g: P significant digits, exponential when the exponent is below -4 or
// at least P, trailing zeros dropped (2147483647 -> 2.14748e+09).
function cG(x: number, P: number): string {
  if (x === 0) return "0";
  const { digits, exponent } = exponential(x, P - 1);
  const trim = (s: string) => (s.includes(".") ? s.replace(/\.?0+$/, "") : s);
  return exponent < -4 || exponent >= P ? trim(withPoint(digits)) + powerOfTen(exponent) : trim(toFixedEven(x, P - 1 - exponent));
}

// watchTo64, noting where Garmin's simulator (signed saturation) differs.
function to64(vm: VM, x: number): bigint {
  if (Number.isNaN(x)) {
    vm.host?.differs?.("nanTo64", `NaN converted to 64 bits at ${vm.where()}: 0 on the watch, -9223372036854775808 in Garmin's simulator on an Intel or AMD computer`);
    return 0n;
  }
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

// Georgian got its capitals after the Unicode version Garmin has.
const isGeorgian = (c: number) => (c >= 0x10d0 && c <= 0x10ff) || (c >= 0x1c90 && c <= 0x1cbf);
const lowerCode = (c: number) => (isGeorgian(c) ? c : String.fromCodePoint(c).toLowerCase().codePointAt(0)!);

// Garmin turns one character into one: ß into ẞ and ᾀ into ᾈ, where toUpperCase gives SS and ἈΙ.
function upperCode(c: number): number {
  const upper = String.fromCodePoint(c).toUpperCase(), one = upper.codePointAt(0)!;
  if (isGeorgian(c)) return c;
  if (String.fromCodePoint(one) === upper) return one;
  return [0x1e9e, c + 8, c + 9].find((capital) => lowerCode(capital) === c) ?? c;
}

const eachCode = (s: string, change: (code: number) => number) => Array.from(s, (c) => String.fromCodePoint(change(c.codePointAt(0)!))).join("");

export function made<V extends Value>(vm: VM, v: V): V {
  vm.host?.onAlloc?.(ownBytes(v));
  return v;
}

export function chargeItems(vm: VM, call: string, items: number, untilTimed = call) {
  const timed = [call, untilTimed].find((key) => vm.host?.hasCost(key));
  if (timed) vm.host!.charge(timed, vm.host!.cost(timed, { items }));
}

function sliceRange(length: number, args: Value[]): [number, number] {
  const at = (v: Value, otherwise: number) => {
    const i = v === null ? otherwise : Math.trunc(toNum(v));
    return i < 0 ? Math.max(0, length + i) : i;
  };
  return [at(arg(args, 0), 0), at(arg(args, 1), length)];
}

function weakAlive(vm: VM, weak: MObj): boolean {
  if (weak.nat && !weak.nat.expired && vm.host && !vm.host.isAlive(weak.nat.weakly)) weak.nat.expired = true;
  return !weak.nat?.expired;
}

// An Array, a Dictionary, a Long or a Double hashes by which object it is: two equal Longs have different hash codes.
const NAN_BITS = 0x7fc00000;
function floatBits(vm: VM, x: number): number {
  if (Number.isNaN(x)) {
    vm.host?.differs?.("nanBits", `hashCode() of nan at ${vm.where()}: ${NAN_BITS} on the watch, sometimes ${NAN_BITS | -0x80000000} in Garmin's simulator on an Intel or AMD computer`);
    return NAN_BITS;
  }
  return new Int32Array(Float32Array.of(x).buffer)[0]!;
}

function hashOf(vm: VM, v: Value): number {
  if (typeof v === "number") return v;
  if (isStr(v)) return strHash(String(v));
  if (Array.isArray(v) || v instanceof MDict || v instanceof MLong || v instanceof MDouble) return vm.identityHash(v);
  if (v instanceof MSym || v instanceof MResourceId) return v.id | 0;
  if (v instanceof MChar) return v.c;
  if (v instanceof MObj) return v.id;
  if (v instanceof MClass) return 7;
  return 0;
}

export { fmtFloat };

const COMPARABLE = `${ENCODABLE}/Char`;

function unsigned32(vm: VM, v: Value): number {
  if (!isEncodable(v) || typeof v === "boolean") throw new VmError("Invalid Value", `can't encode ${describe(v)} as NUMBER_FORMAT_UINT32`);
  return Number(BigInt.asUintN(32, v instanceof MLong ? v.v : to64(vm, toNum(v))));
}

function encodedFloat(v: Value): number {
  if (!isEncodable(v)) throw new VmError("Invalid Value", `can't encode ${describe(v)} as NUMBER_FORMAT_FLOAT`);
  return toNum(v);
}

interface NumberFormat {
  bytes: number;
  read(view: DataView, little: boolean): Value;
  write(vm: VM, view: DataView, v: Value, little: boolean): void;
}

const NUMBER_FORMATS: Record<number, NumberFormat> = {
  [NUMBER_FORMAT_FLOAT]: { bytes: 4, read: (d, little) => new MFloat(d.getFloat32(0, little)), write: (_vm, d, v, little) => d.setFloat32(0, encodedFloat(v), little) },
  [NUMBER_FORMAT_SINT16]: { bytes: 2, read: (d, little) => d.getInt16(0, little), write: (vm, d, v, little) => d.setInt16(0, low32(vm, v), little) },
  [NUMBER_FORMAT_SINT32]: { bytes: 4, read: (d, little) => d.getInt32(0, little), write: (vm, d, v, little) => d.setInt32(0, low32(vm, v), little) },
  [NUMBER_FORMAT_SINT8]: { bytes: 1, read: (d) => d.getInt8(0), write: (vm, d, v) => d.setInt8(0, low32(vm, v)) },
  [NUMBER_FORMAT_UINT16]: { bytes: 2, read: (d, little) => d.getUint16(0, little), write: (vm, d, v, little) => d.setUint16(0, low32(vm, v), little) },
  [NUMBER_FORMAT_UINT32]: { bytes: 4, read: (d, little) => new MLong(BigInt(d.getUint32(0, little))), write: (vm, d, v, little) => d.setUint32(0, unsigned32(vm, v), little) },
  [NUMBER_FORMAT_UINT8]: { bytes: 1, read: (d) => d.getUint8(0), write: (vm, d, v) => d.setUint8(0, low32(vm, v)) },
};

function numberIn(vm: VM, bytes: Uint8Array, formatId: Value, options: Value) {
  const invalid = (message: string): never => vm.throwException("Toybox.Lang.InvalidValueException", message);
  if (options !== null && !(options instanceof MDict)) throw new VmError("Unexpected Type Error", `expected a Dictionary of options, got ${describe(options)}`);
  const option = (name: string) => {
    const key = vm.sym(vm.idOf(name));
    return options?.has(key) ? low32(vm, options.get(key)) : 0;
  };
  const offset = option("offset"), endianness = option("endianness");
  const format = NUMBER_FORMATS[low32(vm, formatId)] ?? invalid("Unknown format requested");
  if (format.bytes > bytes.length) invalid("format is too large for array");
  if (endianness !== ENDIAN_LITTLE && endianness !== ENDIAN_BIG) invalid("Unknown :endianness requested");
  if (offset < 0) invalid(":offset cannot be negative");
  if (offset + format.bytes > bytes.length) invalid(":offset is not valid for array");
  return { format, view: new DataView(bytes.buffer, bytes.byteOffset + offset, format.bytes), little: endianness === ENDIAN_LITTLE };
}

function compareValues(vm: VM, self: Value, other: Value): number {
  if (isStr(self)) {
    if (!isStr(other)) vm.typeMismatch("String", self, other);
    return compareUtf8(String(self), String(other));
  }
  const comparable = (v: Value) => isEncodable(v) || v instanceof MChar;
  if (!comparable(self)) return low32(vm, vm.callValue(vm.getMember(self, vm.idOf("compareTo")), [other]));
  if (!comparable(other)) vm.typeMismatch(COMPARABLE, self, other);
  const x = exactWhole(self), y = exactWhole(other);
  if (x !== null && y !== null) return x < y ? -1 : x > y ? 1 : 0;
  const single = ![self, other].some((v) => v instanceof MDouble || v instanceof MLong);
  const a = single ? f32(toNum(self)) : toNum(self), b = single ? f32(toNum(other)) : toNum(other);
  if (Number.isNaN(a) || Number.isNaN(b)) return Number(Number.isNaN(a)) - Number(Number.isNaN(b)); // NaN comes last
  return a < b ? -1 : a > b ? 1 : 0;
}

const exactWhole = (v: Value): bigint | null => (v instanceof MLong ? v.v : v instanceof MFloat || v instanceof MDouble ? null : BigInt(toNum(v)));

function compareUtf8(a: string, b: string): number {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let i = 0;
  while (i < x.length && x[i] === y[i]) i++;
  return (x[i] ?? 0) - (y[i] ?? 0);
}

// Toybox.StringUtil. Representation values from the SDK's api.mir.
const REP_BASE64 = 0, REP_HEX = 1, REP_PLAIN = 2, REP_BYTES = 3;
const REP_NAMES = ["base64", "hex", "text", "bytes"];
function installStringUtil(vm: VM) {
  const su = vm.nativeModule("Toybox.StringUtil");
  const hexErr = vm.nativeClass("Toybox.StringUtil.InvalidHexStringException", "Toybox.Lang.Exception");
  vm.defNative(hexErr, "initialize", (vm, self, a) => {
    (self as MObj).nat = { message: a.length ? vm.str(a[0]!) : null };
    return null;
  });
  const reject = (message: string): never => vm.throwException("Toybox.Lang.InvalidValueException", message);
  const utf8 = new TextDecoder("utf-8", { ignoreBOM: true, fatal: true });
  const textOf = (bytes: Uint8Array): string => {
    const end = bytes.indexOf(0);
    try {
      return utf8.decode(bytes.slice(0, end < 0 ? undefined : end));
    } catch {
      return reject("Invalid UTF-8 sequence");
    }
  };
  const listOf = (v: Value, ok: (x: Value) => boolean): Value[] => {
    if (!Array.isArray(v) || !v.every(ok)) throw new VmError("Unexpected Type Error", `unexpected ${describe(v)}`);
    return v;
  };
  vm.defFns(su, {
    utf8ArrayToString: (_vm, _self, a) => textOf(Uint8Array.from(listOf(arg(a, 0), (x) => typeof x === "number" && x >= 0 && x <= 255) as number[])),
    charArrayToString: (_vm, _self, a) => listOf(arg(a, 0), (x) => x instanceof MChar).map((c) => {
      const code = (c as MChar).c;
      if (!isCharacter(code)) throw new VmError("System Error", `charArrayToString: ${code} is no character`);
      return String.fromCodePoint(code);
    }).join(""),
    encodeBase64: (vm, _self, a) => Buffer.from(vm.str(arg(a, 0)), "utf8").toString("base64"),
    convertEncodedString: (vm, _self, a) => {
      const input = arg(a, 0), o = arg(a, 1);
      const opt = (k: string) => (o instanceof MDict ? o.get(vm.sym(vm.idOf(k))) : null);
      if (opt("fromRepresentation") === null) vm.throwException("Toybox.Lang.InvalidOptionsException", "Missing required :fromRepresentation option.");
      const from = toNum(opt("fromRepresentation")), to = toNum(opt("toRepresentation") ?? REP_PLAIN);
      if (from === REP_BYTES ? !(input instanceof Uint8Array) : !isStr(input)) vm.typeMismatch(from === REP_BYTES ? "ByteArray" : "String", input);
      if (from === to) vm.throwException("Toybox.Lang.InvalidOptionsException", ":toRepresentation option is not a valid REPRESENTATION_* enumeration.");
      const bytes = input instanceof Uint8Array ? input : decoded(vm, String(input), from, to);
      chargeItems(vm, `StringUtil.convertEncodedString.${REP_NAMES[from]}To${(REP_NAMES[to] ?? "text").replace(/^./, (c) => c.toUpperCase())}`, (input as Uint8Array | string).length, "StringUtil.convertEncodedString");
      if (to === REP_BYTES) return made(vm, newBytes(bytes));
      if (to === REP_BASE64) return Buffer.from(bytes).toString("base64");
      if (to === REP_HEX) return Buffer.from(bytes).toString("hex");
      return textOf(bytes);
    },
  });
}

const WHOLE_BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
function decoded(vm: VM, text: string, from: number, to: number): Uint8Array {
  if (from === REP_PLAIN) return new TextEncoder().encode(text);
  if (from === REP_HEX && !/^([0-9a-fA-F]{2})*$/.test(text)) vm.throwException("Toybox.StringUtil.InvalidHexStringException", "Invalid hex string provided");
  const room = from === REP_HEX ? text.length / 2 : Math.floor((text.length * 3) / 4);
  if (room === 0 && (to === REP_HEX || to === REP_BASE64)) throw new VmError("Invalid Value", `convertEncodedString: "${text}" holds no bytes`);
  if (from === REP_BASE64 && !WHOLE_BASE64.test(text)) {
    vm.host?.differs?.("looseBase64", `"${text}" read as Base64 at ${vm.where()}: an InvalidValueException on the watch, which wants the padding and only A-Z a-z 0-9 + /; Garmin's simulator reads what it can`);
    vm.throwException("Toybox.Lang.InvalidValueException", "Invalid base64 input");
  }
  return Buffer.from(text, from === REP_HEX ? "hex" : "base64");
}
