import { loadApi, type ApiIndex } from "./apimir.ts";
import { words } from "./notes.ts";

const CLOSE_ENOUGH = 0.6;

function letterPairs(name: string): Set<string> {
  const s = name.toLowerCase();
  return new Set(Array.from({ length: Math.max(0, s.length - 1) }, (_, i) => s.slice(i, i + 2)));
}

function overlap<T>(a: Set<T>, b: Set<T>): number {
  const both = [...a].filter((x) => b.has(x)).length;
  return a.size + b.size ? (2 * both) / (a.size + b.size) : 0;
}

export function nearestApis(api: ApiIndex, name: string, limit = 3): string[] {
  const pairs = letterPairs(name), parts = new Set(words(name));
  const best = new Map<string, { path: string; score: number }>();
  for (const [scope, members] of Object.entries(api.scopes)) {
    for (const [member, m] of Object.entries(members)) {
      if (m.hidden || best.has(member)) continue;
      const score = Math.max(overlap(pairs, letterPairs(member)), overlap(parts, new Set(words(member))) * 0.9);
      if (score >= CLOSE_ENOUGH) best.set(member, { path: `${scope}.${member}`.replace(/^Toybox\./, ""), score });
    }
  }
  return [...best.values()].sort((a, b) => b.score - a.score).slice(0, limit).map((b) => b.path);
}

export function errorHint(message: string, api = loadApi): string | undefined {
  const call = /'\$\.Toybox\.([\w.]+)\.(\w+)' with wrong number of arguments/.exec(message);
  if (call) {
    const path = `${call[1]}.${call[2]}`, signature = api().scopes[`Toybox.${call[1]}`]?.[call[2]!]?.signature;
    return `${signature ? `${signature.replaceAll("$.Toybox.", "")}. ` : ""}See mj docs ${path}`;
  }
  const missing = /Undefined symbol ':(\w+)'/.exec(message);
  if (missing) {
    const owners = Object.entries(api().scopes).filter(([, members]) => members[missing[1]!] && !members[missing[1]!]!.hidden).map(([scope]) => scope.replace(/^Toybox\./, ""));
    if (owners.length) return `the SDK has ${missing[1]} in ${owners.slice(0, 5).join(", ")}${owners.length > 5 ? ` and ${owners.length - 5} more` : ""}: call it there, or import that module. See mj docs ${missing[1]}`;
    const near = nearestApis(api(), missing[1]!);
    return near.length ? `if you meant an SDK call, the nearest are ${near.join(", ")}. See mj docs ${near[0]}` : undefined;
  }
  if (/Invalid explicit typing of a local variable/.test(message)) return "leave the type off, as in `var s = 5;`, or cast the value: `var s = x as String;`";
  return undefined;
}
