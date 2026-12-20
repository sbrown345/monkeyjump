// Developer signing key: $CIQ_KEY, else one key per user in ~/.monkeyjump,
// shared by every checkout. A build signed with another key is another
// signer to the watch: an app update signed by a fresh per-checkout key
// lost the key the app kept in Application.Storage (2026-12-06).

import { createHash, createPrivateKey } from "node:crypto";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const USER_KEY = join(homedir(), ".monkeyjump", "developer_key.der");

export function ensureDevKey(): string {
  const chosen = process.env.CIQ_KEY;
  if (chosen) {
    if (!existsSync(chosen)) throw new Error(`CIQ_KEY names ${chosen}, which doesn't exist`);
    return chosen;
  }
  if (existsSync(USER_KEY)) return USER_KEY;
  mkdirSync(join(homedir(), ".monkeyjump"), { recursive: true, mode: 0o700 });
  const pem = `${USER_KEY}.${process.pid}.pem`;
  try {
    execFileSync("openssl", ["genrsa", "-out", pem, "4096"], { stdio: "pipe" });
    execFileSync("openssl", ["pkcs8", "-topk8", "-inform", "PEM", "-outform", "DER", "-in", pem, "-out", USER_KEY, "-nocrypt"], { stdio: "pipe" });
  } finally {
    rmSync(pem, { force: true });
  }
  chmodSync(USER_KEY, 0o600);
  console.error(`mj: made a new signing key ${keySigner(USER_KEY)} at ${USER_KEY}. Apps already on a watch were signed with another key: copy that key here (or set CIQ_KEY) before pushing updates to them.`);
  return USER_KEY;
}

export function keySigner(derFile: string): string {
  const jwk = createPrivateKey({ key: readFileSync(derFile), format: "der", type: "pkcs8" }).export({ format: "jwk" });
  return signerId(Buffer.from(jwk.n!, "base64url"));
}

export const signerId = (modulus: Uint8Array) => createHash("sha256").update(modulus).digest("hex").slice(0, 16);
