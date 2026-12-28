import { createCipheriv, createDecipheriv, createECDH, createHash, createHmac, type Hash, type Hmac } from "node:crypto";
import type { Simulator } from "../sim/sim.ts";
import { toNum, type VM } from "../vm/vm.ts";
import { made } from "./lang.ts";
import { MDict, MObj, newBytes, type Value } from "../vm/values.ts";

const HASHES: Record<number, string> = { 0: "sha1", 1: "sha256", 2: "md5" };
const HMAC_HASHES: Record<number, string> = { 1: "sha256" };
const CURVES: Record<number, { name: string; bytes: number }> = { 0: { name: "secp224r1", bytes: 28 }, 1: { name: "prime256v1", bytes: 32 } };
const CIPHER_BITS: Record<number, number> = { 0: 128, 1: 256 };
const MODES: Record<number, string> = { 0: "ecb", 1: "cbc" };
const BLOCK = 16;

interface HashNat { algorithm: string; key: Uint8Array | null; h: Hash | Hmac }
interface CipherNat { name: string; key: Uint8Array; iv: Uint8Array | null }

export function installCryptography(vm: VM, sim: Simulator) {
  const C = "Toybox.Cryptography.";
  const opt = (o: Value, name: string): Value => (o instanceof MDict ? o.get(vm.sym(vm.idOf(name))) : null);
  const bytes = (v: Value): Uint8Array => (v instanceof Uint8Array ? v : vm.typeMismatch("ByteArray", v));
  const choice = <T>(table: Record<number, T>, v: Value, what: string): T => {
    const t = typeof v === "number" ? table[v] : undefined;
    if (t === undefined) vm.throwException("Toybox.Lang.InvalidOptionsException", `${what} ${String(v)} isn't one of Cryptography's`);
    return t;
  };

  const hashOf = (options: Value, keyed: boolean): string => {
    const asked = opt(options, "algorithm");
    if (asked === null) vm.throwException("Toybox.Lang.InvalidOptionsException", "Missing required :algorithm option.");
    const algorithm = (keyed ? HMAC_HASHES : HASHES)[toNum(asked)];
    return algorithm ?? vm.throwException("Toybox.Lang.InvalidOptionsException", keyed ? "Invalid :algorithm option value specified." : ":algorithm option is not a valid HASH_* enumeration.");
  };

  // Deterministic, like Math.rand, so a checkpoint or a replay sees the same
  // bytes; --wall-clock runs get a random salt, so they differ from each
  // other as a server that remembers nonces needs. Not for real keys.
  const drawn = sim.keep({ counter: 0 });
  const random = (n: number) => {
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i += 32) out.set(createHash("sha256").update(`mj-random-${sim.randomSalt}-${drawn.counter++}`).digest().subarray(0, Math.min(32, n - i)), i);
    return out;
  };

  const rev = (b: Uint8Array) => Uint8Array.from(b).reverse();
  const KeyCls = vm.nativeClass(C + "Key");
  vm.defFns(KeyCls, { getBytes: (_vm, self) => newBytes((self as MObj).nat.bytes as Uint8Array) });
  const makeKey = (bytes: Uint8Array, curve: { name: string; bytes: number }, isPrivate: boolean) => {
    const k = vm.newObject(KeyCls);
    k.nat = { bytes, curve, isPrivate };
    return k;
  };
  const publicOf = (curve: { name: string; bytes: number }, priv: Uint8Array): Uint8Array => {
    const e = createECDH(curve.name);
    e.setPrivateKey(rev(priv));
    const pub = e.getPublicKey();
    return Uint8Array.from([...rev(pub.subarray(1, 1 + curve.bytes)), ...rev(pub.subarray(1 + curve.bytes))]);
  };

  vm.defFns(vm.nativeModule("Toybox.Cryptography"), {
    randomBytes: (_vm, _s, a) => {
      const n = typeof a[0] === "number" ? a[0] : -1;
      if (n < 0) vm.typeMismatch("ByteArray", null);
      sim.charge("Cryptography.randomBytes", sim.cost("Cryptography.randomBytes"));
      return newBytes(random(n));
    },
    createPublicKey: (_vm, _s, a) => {
      const curve = choice(CURVES, a[0] ?? null, "algorithm");
      const b = bytes(a[1] ?? null);
      if (b.length !== curve.bytes * 2) vm.throwException("Toybox.Lang.InvalidValueException", `a ${curve.name} public key is ${curve.bytes * 2} bytes, not ${b.length}`);
      return makeKey(Uint8Array.from(b), curve, false);
    },
  });

  vm.defFns(vm.nativeClass(C + "KeyPair"), {
    initialize: (_vm, self, a) => {
      const curve = choice(CURVES, opt(a[0] ?? null, "algorithm"), ":algorithm");
      const given = opt(a[0] ?? null, "privateKey");
      let priv: Uint8Array;
      if (given !== null) {
        priv = Uint8Array.from(bytes(given));
        if (priv.length !== curve.bytes) vm.throwException("Toybox.Lang.InvalidValueException", `a ${curve.name} private key is ${curve.bytes} bytes, not ${priv.length}`);
      } else {
        for (;;) {
          priv = random(curve.bytes);
          try {
            publicOf(curve, priv);
            break;
          } catch {
            continue;
          }
        }
      }
      (self as MObj).nat = { priv: makeKey(priv, curve, true), pub: makeKey(publicOf(curve, priv), curve, false) };
      sim.charge("Cryptography.KeyPair", sim.cost("Cryptography.KeyPair"));
      return null;
    },
    getPrivateKey: (_vm, self) => (self as MObj).nat.priv,
    getPublicKey: (_vm, self) => (self as MObj).nat.pub,
  });

  vm.defFns(vm.nativeClass(C + "KeyAgreement"), {
    initialize: (_vm, self, a) => {
      const key = opt(a[0] ?? null, "privateKey");
      if (!(key instanceof MObj) || !key.nat?.isPrivate) vm.throwException("Toybox.Lang.UnexpectedTypeException", ":privateKey must be a private Key");
      (self as MObj).nat = { priv: key.nat, peer: null };
      return null;
    },
    addKey: (_vm, self, a) => {
      const key = a[0] ?? null;
      if (!(key instanceof MObj) || key.nat?.isPrivate !== false) vm.throwException("Toybox.Lang.UnexpectedTypeException", "addKey takes a public Key");
      (self as MObj).nat.peer = key.nat;
      return null;
    },
    generateSecret: (_vm, self) => {
      const n = (self as MObj).nat as { priv: { bytes: Uint8Array; curve: { name: string; bytes: number } }; peer: { bytes: Uint8Array } | null };
      if (!n.peer) vm.throwException("Toybox.Lang.InvalidValueException", "generateSecret needs a public key from addKey");
      const e = createECDH(n.priv.curve.name);
      e.setPrivateKey(rev(n.priv.bytes));
      const w = n.priv.curve.bytes;
      const peer = Buffer.from([4, ...rev(n.peer.bytes.subarray(0, w)), ...rev(n.peer.bytes.subarray(w))]);
      sim.charge("Cryptography.KeyAgreement.generateSecret", sim.cost("Cryptography.KeyAgreement.generateSecret"));
      return newBytes(rev(e.computeSecret(peer)));
    },
  });

  const exc = vm.nativeClass(C + "InvalidBlockSizeException", "Toybox.Lang.Exception");
  vm.defNative(exc, "initialize", (vm, self, a) => {
    (self as MObj).nat = { message: a.length ? vm.str(a[0]!) : null };
    return null;
  });

  const fresh = (n: HashNat): Hash | Hmac => (n.key ? createHmac(n.algorithm, n.key) : createHash(n.algorithm));
  const hashLike = (path: string, keyed: boolean) => {
    vm.defFns(vm.nativeClass(C + path), {
      initialize: (_vm, self, a) => {
        const algorithm = hashOf(a[0] ?? null, keyed);
        const key = keyed ? Uint8Array.from(bytes(opt(a[0] ?? null, "key"))) : null;
        const nat: HashNat = { algorithm, key, h: createHash("md5") };
        nat.h = fresh(nat);
        (self as MObj).nat = nat;
        return null;
      },
      update: (_vm, self, a) => {
        const m = bytes(a[0] ?? null);
        const nat = (self as MObj).nat as HashNat, call = `Cryptography.${path}.update`, own = `${call}.${nat.algorithm}`;
        nat.h.update(m);
        sim.charge(call, sim.cost(sim.hasCost(own) ? own : call, { bytes: m.length }));
        return null;
      },
      digest: (_vm, self) => {
        const nat = (self as MObj).nat as HashNat;
        const d = nat.h.digest();
        nat.h = fresh(nat);
        return newBytes(d);
      },
    });
  };
  hashLike("Hash", false);
  hashLike("HashBasedMessageAuthenticationCode", true);

  vm.defFns(vm.nativeClass(C + "Cipher"), {
    initialize: (_vm, self, a) => {
      const o = a[0] ?? null;
      const bits = choice(CIPHER_BITS, opt(o, "algorithm"), ":algorithm");
      const mode = choice(MODES, opt(o, "mode"), ":mode");
      const key = Uint8Array.from(bytes(opt(o, "key")));
      if (key.length * 8 !== bits) vm.throwException("Toybox.Lang.InvalidOptionsException", "Invalid length of :key for requested cipher.");
      const iv = mode === "cbc" ? Uint8Array.from(bytes(opt(o, "iv"))) : null;
      if (iv && iv.length !== BLOCK) vm.throwException("Toybox.Lang.InvalidOptionsException", `the :iv is ${BLOCK} bytes, not ${iv.length}`);
      const nat: CipherNat = { name: `aes-${bits}-${mode}`, key, iv };
      (self as MObj).nat = nat;
      return null;
    },
    encrypt: (_vm, self, a) => run(self as MObj, bytes(a[0] ?? null), true),
    decrypt: (_vm, self, a) => run(self as MObj, bytes(a[0] ?? null), false),
  });

  function run(self: MObj, data: Uint8Array, encrypt: boolean): Uint8Array {
    if (data.length % BLOCK !== 0) vm.throwException(C + "InvalidBlockSizeException", "Invalid block size provided");
    const nat = self.nat as CipherNat;
    const c = encrypt ? createCipheriv(nat.name, nat.key, nat.iv) : createDecipheriv(nat.name, nat.key, nat.iv);
    c.setAutoPadding(false);
    const call = `Cryptography.Cipher.${encrypt ? "encrypt" : "decrypt"}`, own = `${call}.${nat.name}`;
    sim.charge(call, sim.cost(sim.hasCost(own) ? own : call, { bytes: data.length }));
    return made(sim.vm, newBytes(c.update(data)));
  }
}
