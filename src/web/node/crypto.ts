import { cbc, ecb } from "@noble/ciphers/aes.js";
import { p256 } from "@noble/curves/nist.js";
import { weierstrass, ecdh } from "@noble/curves/abstract/weierstrass.js";
import { hmac } from "@noble/hashes/hmac.js";
import { md5, sha1 } from "@noble/hashes/legacy.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";

const HASHES = { md5, sha1, sha256 };
type Algorithm = keyof typeof HASHES;

class Digest {
  constructor(private state: { update(data: Uint8Array): unknown; digest(): Uint8Array }) {}
  update(data: Uint8Array | string) {
    this.state.update(typeof data === "string" ? new TextEncoder().encode(data) : Uint8Array.from(data));
    return this;
  }
  digest(): Uint8Array;
  digest(encoding: "hex"): string;
  digest(encoding?: "hex") {
    const bytes = this.state.digest();
    return encoding ? bytesToHex(bytes) : bytes;
  }
}

export const createHash = (algorithm: Algorithm) => new Digest(HASHES[algorithm].create());
export const createHmac = (algorithm: Algorithm, key: Uint8Array) => new Digest(hmac.create(HASHES[algorithm], Uint8Array.from(key)));

const p224 = ecdh(weierstrass({
  p: 0xffffffffffffffffffffffffffffffff000000000000000000000001n,
  n: 0xffffffffffffffffffffffffffff16a2e0b8f03e13dd29455c5c2a3dn,
  h: 1n,
  a: 0xfffffffffffffffffffffffffffffffefffffffffffffffffffffffen,
  b: 0xb4050a850c04b3abf54132565044b0b7d7bfd8ba270b39432355ffb4n,
  Gx: 0xb70e0cbd6bb4bf7f321390b94a03c1d356c21122343280d6115c1d21n,
  Gy: 0xbd376388b5f723fb4c22dfe6cd4375a05a07476444d5819985007e34n,
}));
const CURVES = { prime256v1: p256, secp224r1: p224 };

export function createECDH(name: keyof typeof CURVES) {
  const curve = CURVES[name];
  let secret = new Uint8Array(0);
  return {
    setPrivateKey(key: Uint8Array) {
      secret = Uint8Array.from(key);
    },
    getPublicKey: () => curve.getPublicKey(secret, false),
    computeSecret: (peer: Uint8Array) => curve.getSharedSecret(secret, Uint8Array.from(peer), false).slice(1, 1 + secret.length),
  };
}

function aes(name: string, key: Uint8Array, iv: Uint8Array | null) {
  const options = { disablePadding: true };
  return name.endsWith("cbc") ? cbc(Uint8Array.from(key), Uint8Array.from(iv!), options) : ecb(Uint8Array.from(key), options);
}

export const createCipheriv = (name: string, key: Uint8Array, iv: Uint8Array | null) => ({ setAutoPadding() {}, update: (data: Uint8Array) => aes(name, key, iv).encrypt(Uint8Array.from(data)) });
export const createDecipheriv = (name: string, key: Uint8Array, iv: Uint8Array | null) => ({ setAutoPadding() {}, update: (data: Uint8Array) => aes(name, key, iv).decrypt(Uint8Array.from(data)) });

function onlyInMj(): never {
  throw new Error("a web page has no signing key");
}

export { onlyInMj as createPrivateKey, onlyInMj as generateKeyPairSync, onlyInMj as randomUUID };
