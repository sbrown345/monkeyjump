import { readFileSync } from "node:fs";
import { join } from "node:path";
import { lastSegment } from "./deviceapi.ts";

export interface Refusal {
  call: string;
  outcome: string;
}

interface CheckedCall {
  call: string;
  garmin: string;
  why?: string;
}

const FIXTURES = join(import.meta.dir, "..", "..", "fixtures");
const LONGEST_CALL = 160;
const ENDS_APP = "ends the app, and no `catch` stops it";

function outcomeOf({ garmin, why }: CheckedCall): string | undefined {
  const thrown = /^! (\w+) (?:\1: |Exception )?([\s\S]*)$/.exec(garmin), fatal = /^Error: (.*)$/.exec(garmin);
  const did = thrown ? `throws ${thrown[1]}${thrown[2] ? `: ${thrown[2]}` : ""}` : fatal ? `${ENDS_APP}: ${fatal[1]}` : undefined;
  if (did) return why ? `${did}. ${why}` : did;
  return why && `gives ${garmin.replace(/^= /, "")}. ${why}`;
}

const withoutTestHelpers = (call: string) => call.replace(/^var dc=DC\(\);\s*/, "").replace(/;\s*return d\((?:1|true)\)$/, "").replace(/\breturn d\((.*)\)$/, "return $1").replaceAll("DC()", "dc");

function sdkCallsIn(code: string): { name: string; text: string }[] {
  return [...code.matchAll(/\bnew\s+([\w.]+)\s*\(|(?<!\$)(?:\b[A-Z]\w*)?\.(\w+)\s*\(/g)].map((m) => {
    let depth = 1, end = m.index + m[0].length;
    for (; depth && end < code.length; end++) depth += code[end] === "(" ? 1 : code[end] === ")" ? -1 : 0;
    return { name: lastSegment(m[1] ?? m[2]!), text: code.slice(m.index, end) };
  });
}

function callThatFailed(code: string, workedInOtherChecks: Set<string>): string | undefined {
  if (/\]\s*=[^=>]/.test(code)) return undefined;
  const calls = sdkCallsIn(code), suspects = calls.length > 1 ? calls.filter((c) => !workedInOtherChecks.has(c.text)) : calls;
  return new Set(suspects.map((c) => c.text)).size === 1 ? suspects[0]!.name : undefined;
}

function checkedCalls(scope: string, member: string, shared: boolean): Refusal[] {
  const file = JSON.parse(readFileSync(join(FIXTURES, "api-calls", "calls.json"), "utf8")) as Record<string, Record<string, CheckedCall[]>>;
  const owner = lastSegment(scope), used = `\\.${member}\\s*\\(`;
  const qualified = new RegExp(`\\b${owner}${used}|\\bnew ${owner}\\.${member}\\s*\\(`), called = new RegExp(used);
  const groups = [file.app!, file.publisher!, file.watchFace!].flatMap((app) => Object.entries(app));
  const worked = new Set(groups.flatMap(([, calls]) => calls.filter((c) => c.garmin.startsWith("= ") && !c.why).flatMap((c) => sdkCallsIn(c.call).map((k) => k.text))));
  return groups.flatMap(([group, calls]) =>
    calls.flatMap((c) => {
      const outcome = outcomeOf(c), mine = qualified.test(c.call) || (called.test(c.call) && (!shared || group.toLowerCase() === owner.toLowerCase()));
      return outcome && mine && c.call.length <= LONGEST_CALL && callThatFailed(c.call, worked) === member ? [{ call: withoutTestHelpers(c.call), outcome }] : [];
    }));
}

function drawingContracts(scope: string, member: string): Refusal[] {
  if (!scope.startsWith("Toybox.Graphics")) return [];
  return readFileSync(join(FIXTURES, "contracts", "expected-garmin.txt"), "utf8").split("\n").flatMap((line) => {
    const [, name, given, outcome] = /^(\w+)([#: ].*?) ((?:ok|fatal|[A-Z]\w+:).*)$/.exec(line) ?? [];
    if (name !== member || !outcome || outcome.startsWith("ok")) return [];
    const call = given!.replace(/^#(\d+)=/, (_, n: string) => ` with argument ${Number(n) + 1} = `).replace(/^:/, " with :");
    return [{ call: `${name}${call}`, outcome: outcome === "fatal" ? ENDS_APP : `throws ${outcome.replace(/^(\w+):\s*(?:\1Exception: )?/, "$1Exception: ")}` }];
  });
}

export function refusalsOf(scope: string, member: string, shared: boolean): Refusal[] {
  const byOutcome = new Map<string, string>();
  for (const { call, outcome } of [...drawingContracts(scope, member), ...checkedCalls(scope, member, shared)]) {
    const known = byOutcome.get(outcome);
    if (known === undefined || call.length < known.length) byOutcome.set(outcome, call);
  }
  if ([...byOutcome.keys()].some((o) => o.startsWith(`${ENDS_APP}:`))) byOutcome.delete(ENDS_APP);
  return [...byOutcome].map(([outcome, call]) => ({ call, outcome })).sort((a, b) => a.call.length - b.call.length);
}
