// Index of the Toybox API declarations in the SDK's bin/api.mir: which
// modules/classes declare which members, and since which API level. Used for
// `has` checks, for running against older firmware, and by `mj lint`.

import { existsSync, readFileSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { sdkPath } from "../sim/profile.ts";

export interface ApiMember {
  kind: "module" | "class" | "function" | "var" | "const" | "enum";
  minSdk?: string;
  maxSdk?: string;
  noBackground?: true;
  notFor?: string[]; // modules: the app types that can't use it, such as "WatchApp"
  signature?: string;
  value?: number; // enum/const members with a literal value
  float?: true;
  hidden?: true;
}

export interface ApiIndex {
  // "Toybox.Graphics.Dc" -> member name -> info
  scopes: Record<string, Record<string, ApiMember>>;
  // Scope extends (class -> parent class path)
  extends: Record<string, string>;
  types: Record<string, string>;
  version?: number;
}

// Bump when the index format changes, so old caches are rebuilt.
const INDEX_VERSION = 7;

let cached: ApiIndex | null = null;

export function useApi(index: ApiIndex) {
  cached = index;
}

export function loadApi(): ApiIndex {
  if (cached) return cached;
  const mir = join(sdkPath(), "bin", "api.mir");
  const cacheDir = join(import.meta.dir, "..", "..", ".cache");
  const cacheFile = join(cacheDir, "api-index.json");
  if (existsSync(cacheFile) && statSync(cacheFile).mtimeMs > statSync(mir).mtimeMs) {
    const c = JSON.parse(readFileSync(cacheFile, "utf8")) as ApiIndex;
    if (c.version === INDEX_VERSION) {
      cached = c;
      return c;
    }
  }
  cached = parseApiMir(readFileSync(mir, "utf8"));
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(cacheFile, JSON.stringify(cached));
  return cached;
}

export type ApiComments = Map<string, string[]>;

export function loadApiComments(): ApiComments {
  const comments: ApiComments = new Map();
  parseApiMir(readFileSync(join(sdkPath(), "bin", "api.mir"), "utf8"), comments);
  return comments;
}

export function parseApiMir(text: string, comments?: ApiComments): ApiIndex {
  const scopes: ApiIndex["scopes"] = {};
  const ext: ApiIndex["extends"] = {}, types: ApiIndex["types"] = {};
  const stack: { path: string; kind: string }[] = [];
  let ann: { minSdk?: string; maxSdk?: string; noBackground?: true } = {}, notFor: string[] = [];
  const lines = text.split("\n");
  let comment: string[] = [], described: string[] = [];
  const add = (scope: string, name: string, m: ApiMember) => {
    (scopes[scope] ??= {})[name] = m;
    if (described.length) comments?.set(`${scope}.${name}`, described);
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("//")) {
      if (comments) comment.push(raw.replace(/^\s*\/\/!? ?/, ""));
      continue;
    }
    if (line.startsWith("[")) {
      const mn = /minSdk = "([^"]+)"/.exec(line);
      const mx = /maxSdk = "([^"]+)"/.exec(line);
      notFor = Array.from(line.matchAll(/\bdisable(DataField|WatchFace|WatchApp) = true/gi), (found) => found[1]!.replace("Datafield", "DataField"));
      ann = { minSdk: mn?.[1], maxSdk: mx?.[1], ...(/disableBackground = true/.test(line) && { noBackground: true as const }) };
      continue;
    }
    described = comment;
    comment = [];
    const cur = stack.length ? stack[stack.length - 1]!.path : "";
    let m: RegExpExecArray | null;
    if ((m = /^module (\w+) \{$/.exec(line))) {
      const path = cur ? `${cur}.${m[1]}` : m[1]!;
      if (cur) add(cur, m[1]!, { kind: "module", ...ann, ...(notFor.length && { notFor }) });
      stack.push({ path, kind: "module" });
      scopes[path] ??= {};
      ann = {};
      continue;
    }
    if ((m = /^(?:(?:public|protected|private|static|hidden)\s+)*class (\w+)(?: extends ([\w.$]+))?.*\{$/.exec(line))) {
      const path = `${cur}.${m[1]}`;
      add(cur, m[1]!, { kind: "class", ...ann });
      if (m[2]) ext[path] = m[2].replace(/^\$\./, "");
      stack.push({ path, kind: "class" });
      scopes[path] ??= {};
      ann = {};
      continue;
    }
    if ((m = /^(?:(?:public|protected|private|static|hidden)\s+)*enum (\w+) \{$/.exec(line))) {
      types[`${cur}.${m[1]}`] = `enum ${m[1]}`;
      if (described.length) comments?.set(`${cur}.${m[1]}`, described);
      stack.push({ path: cur, kind: "enum" });
      ann = {};
      continue;
    }
    if (line === "<init> {" || line === "static" || line === "}" || line === "};") {
      if (line === "<init> {") stack.push({ path: cur, kind: "init" });
      else if (line === "}" || line === "};") stack.pop();
      continue;
    }
    if ((m = /^type (\w+) as .*;$/.exec(line))) {
      types[`${cur}.${m[1]}`] = line;
      if (described.length) comments?.set(`${cur}.${m[1]}`, described);
      ann = {};
      continue;
    }
    const hidden = /^(?:(?:public|static)\s+)*(?:protected|private|hidden)\b/.test(line) && { hidden: true as const };
    if ((m = /^(?:(?:public|protected|private|static|hidden)\s+)*function (\w+)\s*\(/.exec(line))) {
      add(cur, m[1]!, { kind: "function", ...ann, ...hidden, signature: line.replace(/\s*\{\}\s*$/, "") });
      ann = {};
      continue;
    }
    if ((m = /^(?:(?:public|protected|private|static|hidden)\s+)*(var|const) (\w+)(?:.* = (-?[\d.]+)(f?);$)?/.exec(line))) {
      add(cur, m[2]!, { kind: m[1] as "var" | "const", ...ann, ...hidden, ...(m[1] === "const" && m[3] && { value: Number(m[3]) }), ...(m[1] === "const" && m[4] && { float: true as const }) });
      ann = {};
      continue;
    }
    if ((m = /^([A-Z][A-Z0-9_]*) = (-?\d+),?$/.exec(line))) {
      add(cur, m[1]!, { kind: "const", ...ann, value: Number(m[2]) });
      ann = {};
      continue;
    }
  }
  return { scopes, extends: ext, types, version: INDEX_VERSION };
}

export function signatureArity(signature: string): number | undefined {
  const open = signature.indexOf("(");
  if (open < 0) return undefined;
  let depth = 0, commas = 0, named = false;
  for (let i = open + 1; i < signature.length; i++) {
    const c = signature[i]!;
    if (c === "(" || c === "{" || c === "[" || c === "<") depth++;
    else if (c === "}" || c === "]" || c === ">") depth--;
    else if (c === ")") {
      if (depth === 0) return named ? commas + 1 : 0;
      depth--;
    } else if (c === "," && depth === 0) commas++;
    else if (c.trim()) named = true;
  }
  return undefined;
}

export function cmpVersion(a: string, b: string): number {
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

// api.mir gives no `extends` for classes such as Lang.Number, which still
// inherit Lang.Object's toString, equals and hashCode.
export function apiDeclaration(api: ApiIndex, scope: string, name: string): { scope: string; member: ApiMember } | undefined {
  const own = (s: string, n: string) => {
    const members = api.scopes[s];
    return members && Object.hasOwn(members, n) ? members[n] : undefined;
  };
  for (let s: string | undefined = scope; s; s = api.extends[s]) {
    const member = own(s, name);
    if (member) return { scope: s, member };
  }
  const dot = scope.lastIndexOf(".");
  const isClass = dot > 0 && own(scope.slice(0, dot), scope.slice(dot + 1))?.kind === "class";
  const member = isClass ? own("Toybox.Lang.Object", name) : undefined;
  return member && { scope: "Toybox.Lang.Object", member };
}

export function apiMember(api: ApiIndex, scope: string, name: string): ApiMember | undefined {
  return apiDeclaration(api, scope, name)?.member;
}

export function apiHas(api: ApiIndex, scope: string, name: string, apiLevel: string): boolean {
  const m = apiMember(api, scope, name);
  if (!m) return false;
  // Garmin's docs date View.initialize to 2.1.0, but its simulator runs it on a fenix 3 (Connect IQ 1.4.4).
  if (m.minSdk && name !== "initialize" && cmpVersion(m.minSdk, apiLevel) > 0) return false;
  if (m.maxSdk && cmpVersion(m.maxSdk, apiLevel) < 0) return false;
  return true;
}
