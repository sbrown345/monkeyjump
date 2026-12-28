import { loadApi, type ApiIndex } from "./apimir.ts";
import { lastSegment } from "./deviceapi.ts";
import { alike, words } from "./words.ts";

export interface ErrorPlace {
  line?: string;
  appNames?: Iterable<string>;
}

const CLOSE_ENOUGH = 0.75;
const SHARED_WORDS_ENOUGH = 0.6;

function editsBetween(a: string, b: string): number {
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const swapped = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? rows[i - 2]![j - 2]! + 1 : Infinity;
      row.push(Math.min(rows[i - 1]![j]! + 1, row[j - 1]! + 1, rows[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1), swapped));
    }
    rows.push(row);
  }
  return rows[a.length]![b.length]!;
}

function spelling(a: string, b: string): number {
  const longest = Math.max(a.length, b.length);
  return Math.abs(a.length - b.length) / longest > 1 - CLOSE_ENOUGH ? 0 : 1 - editsBetween(a.toLowerCase(), b.toLowerCase()) / longest;
}

function sharedWords(a: string, b: string): number {
  const left = new Set(words(a).map(alike)), right = new Set(words(b).map(alike));
  const both = [...left].filter((w) => right.has(w)).length;
  return both < 2 ? 0 : (2 * both) / (left.size + right.size);
}

function nearest<T extends { name: string }>(names: Iterable<T>, wanted: string): (T & { score: number })[] {
  const best = new Map<string, T & { score: number }>();
  for (const candidate of names) {
    if (best.has(candidate.name)) continue;
    const typo = spelling(wanted, candidate.name), shared = sharedWords(wanted, candidate.name);
    if (typo >= CLOSE_ENOUGH || shared >= SHARED_WORDS_ENOUGH) best.set(candidate.name, { ...candidate, score: Math.max(typo, shared * 0.95) });
  }
  return [...best.values()].sort((a, b) => b.score - a.score);
}

const short = (path: string) => path.replace(/^(\$\.)?Toybox\./, "");
const isType = (kind: string) => kind === "module" || kind === "class";

function sdkNames(api: ApiIndex): { name: string; path: string; kind: string }[] {
  return Object.entries(api.scopes).flatMap(([scope, members]) => Object.entries(members).filter(([, m]) => !m.hidden).map(([name, m]) => ({ name, path: short(`${scope}.${name}`), kind: m.kind })));
}

function misspelt(name: string, place: ErrorPlace, api: ApiIndex): string | undefined {
  const own = nearest([...(place.appNames ?? [])].filter((n) => n !== name).map((n) => ({ name: n })), name)[0];
  const isField = /^m[A-Z]/.test(name);
  const calledBare = place.line !== undefined && new RegExp(`(?<![\\w.:])${name}\\b`).test(place.line) && !new RegExp(`\\b${name}\\s*\\.`).test(place.line);
  const names = sdkNames(api), sdk = (isField ? [] : nearest(names.filter((n) => !calledBare || n.kind === "function"), name).slice(0, 3))
    .map((near) => (names.filter((n) => n.name === near.name).length > 1 ? { ...near, path: near.name } : near));
  if (own && own.score >= (sdk[0]?.score ?? 0)) return `your app has ${own.name}`;
  return sdk.length ? `if you meant an SDK call, the nearest are ${sdk.map((n) => n.path).join(", ")}. See mj docs ${sdk[0]!.path}` : undefined;
}

function sdkOwners(name: string, api: ApiIndex): string | undefined {
  const owners = sdkNames(api).filter((n) => n.name === name).map((n) => n.path.slice(0, -name.length - 1) || "Toybox");
  if (!owners.length) return undefined;
  return `the SDK has ${name} in ${owners.slice(0, 5).join(", ")}${owners.length > 5 ? ` and ${owners.length - 5} more` : ""}: call it there, or import that module. See mj docs ${name}`;
}

function unresolvedType(type: string, api: ApiIndex): string | undefined {
  const types = [...sdkNames(api).filter((n) => isType(n.kind)), ...Object.keys(api.types).map((p) => ({ name: lastSegment(p), path: short(p), kind: "type" }))];
  const imports = (paths: string[]) => paths.map((p) => `import Toybox.${p};`).join(" or ");
  if (type.includes(".")) {
    const module = type.slice(0, type.indexOf("."));
    if (types.some((t) => t.path === type)) return `add ${imports([module])}`;
    const named = types.filter((t) => t.name === lastSegment(type) && t.path.includes("."));
    const meant = nearest(named.map((t) => ({ name: t.path })), type)[0] ?? (named.length === 1 ? { name: named[0]!.path } : undefined);
    if (meant) return `the SDK's type is ${meant.name}`;
    const near = nearest(types.filter((t) => t.path.startsWith(`${module}.`)), lastSegment(type))[0];
    if (near) return `the nearest SDK type is ${near.path}`;
    return undefined;
  }
  const same = types.filter((t) => t.name === lastSegment(type));
  if (same.length) return `add ${imports(same.slice(0, 3).map((t) => (t.path.includes(".") ? t.path.slice(0, t.path.lastIndexOf(".")) : t.path)))}`;
  const near = nearest(types, lastSegment(type)).slice(0, 3);
  return near.length ? `the nearest SDK types are ${near.map((n) => n.path).join(", ")}` : undefined;
}

export function errorHint(message: string, place: ErrorPlace = {}, api = loadApi): string | undefined {
  const signature = (path: string) => {
    const dot = path.lastIndexOf("."), declared = api().scopes[`Toybox.${path.slice(0, dot)}`]?.[path.slice(dot + 1)]?.signature;
    return `${declared ? `${declared.replaceAll("$.Toybox.", "")}. ` : ""}See mj docs ${path}`;
  };
  const call = /'\$\.Toybox\.([\w.]+)' with (?:the )?wrong number of arguments/.exec(message) ?? /Cannot override '\$\.Toybox\.([\w.]+)'/.exec(message);
  if (call) return signature(call[1]!);
  const permission = /Permission '(\w+)' required/.exec(message);
  if (permission) return `add <iq:uses-permission id="${permission[1]}"/> inside <iq:permissions> in manifest.xml`;
  const type = /Cannot resolve type '([\w.]+)'/.exec(message);
  if (type) return unresolvedType(type[1]!, api());
  const method = /Could not find method '(\w+)' on object/.exec(message);
  if (method) {
    const own = nearest([...(place.appNames ?? [])].map((name) => ({ name })), method[1]!)[0];
    return own && `your app has ${own.name}`;
  }
  const undefinedSymbol = /Undefined symbol ':(\w+)'/.exec(message)?.[1];
  if (undefinedSymbol) {
    const resource = new RegExp(`\\bRez(?:\\.\\w+)*\\.${undefinedSymbol}\\b`).exec(place.line ?? "")?.[0];
    if (resource) return `no resource file in this build defines ${resource}: check its id, and that the jungle includes the file`;
    return sdkOwners(undefinedSymbol, api()) ?? misspelt(undefinedSymbol, place, api());
  }
  const elsewhere = /Cannot find symbol ':(\w+)' on type '([^']+)'/.exec(message);
  if (elsewhere) {
    const [, name, on] = elsewhere, isCall = new RegExp(`\\b${name}\\s*\\(`).test(place.line ?? `${name}(`);
    return isCall || on !== "self" ? sdkOwners(name!, api()) : undefined;
  }
  if (/Invalid explicit typing of a local variable/.test(message)) return "leave the type off, as in `var s = 5;`, or cast the value: `var s = x as String;`";
  if (/mismatched input 'as' expecting/.test(message) && /^\s*import\b/.test(place.line ?? "")) return "`import` can't rename a module: write `using Toybox.Communications as C;`";
  return undefined;
}
