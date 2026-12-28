import { strFromU8, strToU8, type Unzipped, zipSync } from "fflate";
import { UNPACKED_AT_MOST, unzipWithin } from "./bundle.ts";

const BLOCK = 64;
const WORTH_A_COPY = 32;
const MANIFEST = "delta.json", FRESH = "fresh";
const HASH_STEP = 0x01000193;
const DROPPED = (() => { let power = 1; for (let i = 0; i < BLOCK - 1; i++) power = Math.imul(power, HASH_STEP); return power; })();

// Per file: its size, then for each step how many bytes to take from the new ones, and where in the older file to copy how many from.
type Steps = [fresh: number, from: number, length: number][];
type Manifest = Record<string, { bytes: number; steps: Steps }>;

const same = (a: Uint8Array, at: number, b: Uint8Array, bt: number, length: number) => {
  if (at < 0 || at + length > a.length || bt + length > b.length) return false;
  for (let i = 0; i < length; i++) if (a[at + i] !== b[bt + i]) return false;
  return true;
};

function runLength(a: Uint8Array, at: number, b: Uint8Array, bt: number): number {
  const most = Math.min(a.length - at, b.length - bt), page = 1 << 16;
  let n = 0;
  while (n + page <= most && Buffer.compare(a.subarray(at + n, at + n + page), b.subarray(bt + n, bt + n + page)) === 0) n += page;
  while (n < most && a[at + n] === b[bt + n]) n++;
  return n;
}

function blockIndex(base: Uint8Array): (hash: number) => number {
  let size = 1024;
  while (size < base.length / BLOCK * 2) size *= 2;
  const heads = new Int32Array(size).fill(-1);
  for (let at = 0; at + BLOCK <= base.length; at += BLOCK) {
    const slot = hashAt(base, at) & (size - 1);
    if (heads[slot] === -1) heads[slot] = at;
  }
  return (hash) => heads[hash & (size - 1)]!;
}

const spread = (hash: number) => (hash ^ (hash >>> 15)) >>> 0;

function rawHash(bytes: Uint8Array, at: number): number {
  let hash = 0;
  for (let i = 0; i < BLOCK; i++) hash = (Math.imul(hash, HASH_STEP) + bytes[at + i]!) | 0;
  return hash;
}
const hashAt = (bytes: Uint8Array, at: number) => spread(rawHash(bytes, at));

function stepsFrom(base: Uint8Array, next: Uint8Array): { steps: Steps; fresh: Uint8Array[] } {
  const steps: Steps = [], fresh: Uint8Array[] = [];
  let index: ((hash: number) => number) | undefined, shift = 0, unsaid = 0, hash: number | null = null;
  for (let at = 0; at < next.length;) {
    let from = same(base, at + shift, next, at, Math.min(WORTH_A_COPY, next.length - at)) ? at + shift : -1;
    if (from < 0 && at + BLOCK <= next.length) {
      index ??= blockIndex(base);
      hash ??= rawHash(next, at);
      const found = index(spread(hash));
      if (found >= 0 && same(base, found, next, at, BLOCK)) from = found;
      else hash = at + BLOCK < next.length ? (Math.imul(hash - Math.imul(next[at]!, DROPPED), HASH_STEP) + next[at + BLOCK]!) | 0 : null;
    }
    if (from < 0) { at++; continue; }
    const length = runLength(base, from, next, at);
    steps.push([at - unsaid, from, length]);
    if (at > unsaid) fresh.push(next.subarray(unsaid, at));
    shift = from - at;
    unsaid = at += length;
    hash = null;
  }
  if (unsaid < next.length) { steps.push([next.length - unsaid, 0, 0]); fresh.push(next.subarray(unsaid)); }
  return { steps, fresh };
}

export function packDelta(newer: Unzipped, older: Unzipped): Uint8Array {
  const manifest: Manifest = {}, fresh: Uint8Array[] = [];
  for (const [name, bytes] of Object.entries(older)) {
    const made = stepsFrom(newer[name] ?? new Uint8Array(0), bytes);
    manifest[name] = { bytes: bytes.length, steps: made.steps };
    fresh.push(...made.fresh);
  }
  return zipSync({ [MANIFEST]: strToU8(JSON.stringify(manifest)), [FRESH]: new Uint8Array(Buffer.concat(fresh)) }, { mtime: "1980-01-01T00:00:00" });
}

// A report's delta can come from a stranger, so every number is checked.
export function applyDelta(newer: Unzipped, delta: Uint8Array): Unzipped {
  const files = unzipWithin(delta), broken = () => new Error("an earlier build in it is damaged");
  if (!files[MANIFEST] || !files[FRESH]) throw broken();
  const manifest = JSON.parse(strFromU8(files[MANIFEST])) as Manifest, fresh = files[FRESH], count = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0;
  const out: Unzipped = {};
  let used = 0, total = 0;
  for (const [name, { bytes, steps }] of Object.entries(manifest)) {
    if (!count(bytes) || !Array.isArray(steps) || (total += bytes) > UNPACKED_AT_MOST) throw broken();
    const base = Object.hasOwn(newer, name) ? newer[name]! : new Uint8Array(0);
    if (steps.length === 1 && String(steps[0]) === String([0, 0, base.length]) && bytes === base.length) { out[name] = base; continue; }
    const made = new Uint8Array(bytes);
    let at = 0;
    for (const [added, from, length] of steps) {
      if (![added, from, length].every(count) || at + added + length > bytes || used + added > fresh.length || from + length > base.length) throw broken();
      made.set(fresh.subarray(used, used + added), at);
      made.set(base.subarray(from, from + length), at + added);
      used += added;
      at += added + length;
    }
    if (at !== bytes) throw broken();
    out[name] = made;
  }
  return out;
}
