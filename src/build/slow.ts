import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

export interface BigFunction {
  at: string;
  name: string;
  branches: number;
  tokens: number;
  longestArray: number;
}

const MIN_BRANCHES_TIMES_TOKENS = 3_000_000;
const MIN_ARRAY_ITEMS = 10_000;

// The files and folders of these jungle paths that exist, without the ones it builds from another variable.
export function pathsNamedIn(jungle: string, keys = ["sourcePath", "resourcePath"]): string[] {
  if (!existsSync(jungle)) return [];
  const listed = [...readFileSync(jungle, "utf8").matchAll(new RegExp(`^\\s*[\\w.-]+\\.(?:${keys.join("|")})\\s*=\\s*(.+)$`, "gm"))].flatMap((m) => m[1]!.split(";"));
  const paths = listed.map((p) => p.trim()).filter((p) => p && !p.startsWith("$(")).map((p) => resolve(dirname(jungle), p.replace(/[^/\\]*\*.*$/, "")));
  return [...new Set(paths)].filter(existsSync);
}

function usesDefaultSource(jungle: string): boolean {
  if (!existsSync(jungle)) return false;
  const base = /^\s*base\.sourcePath\s*=\s*(.+)$/m.exec(readFileSync(jungle, "utf8"))?.[1];
  return base === undefined || base.includes("$(base.sourcePath)");
}

export function compiledFiles(dir: string, jungle: string): string[] {
  const paths = pathsNamedIn(jungle, ["sourcePath"]), standard = join(dirname(jungle), "source");
  if (paths.length && usesDefaultSource(jungle) && existsSync(standard)) paths.unshift(standard);
  const roots = paths.length ? paths : [dir];
  const files = roots.flatMap((root) => statSync(root).isDirectory() ? readdirSync(root, { recursive: true, encoding: "utf8" }).map((f) => join(root, f)) : [root]);
  return [...new Set(files)].filter((f) => f.endsWith(".mc"));
}

const blank = (text: string) => text.replace(/[^\n]/g, " ");

function longestArray(body: string): number {
  let longest = 0;
  for (const [literal] of body.matchAll(/\[[^\[\]]*\]/g)) longest = Math.max(longest, literal.split(",").length);
  return longest;
}

export const withoutCommentsAndStrings = (source: string) =>
  source.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, blank);

export function bigFunctions(source: string, file: string): BigFunction[] {
  const code = withoutCommentsAndStrings(source);
  const found: BigFunction[] = [];
  for (const start of code.matchAll(/\bfunction\s+(\w+)\s*\(/g)) {
    const open = code.indexOf("{", start.index);
    if (open < 0) break;
    let depth = 0, end = open;
    do {
      if (code[end] === "{") depth++;
      else if (code[end] === "}") depth--;
      end++;
    } while (depth && end < code.length);
    const body = code.slice(open, end);
    const branches = body.match(/\b(?:if|case|while|for)\b|&&|\|\|/g)?.length ?? 0;
    const tokens = body.match(/\w+|[^\s\w]/g)?.length ?? 0;
    const items = longestArray(body);
    if (branches * tokens < MIN_BRANCHES_TIMES_TOKENS && items < MIN_ARRAY_ITEMS) continue;
    found.push({ at: `${file}:${code.slice(0, start.index).split("\n").length}`, name: start[1]!, branches, tokens, longestArray: items });
  }
  return found;
}

export function slowBuildWarning(found: BigFunction[]): string | undefined {
  if (!found.length) return undefined;
  const worst = found.toSorted((a, b) => b.branches * b.tokens - a.branches * a.tokens || b.longestArray - a.longestArray);
  const named = worst.slice(0, 5).map((f) => {
    const size = f.branches * f.tokens >= MIN_BRANCHES_TIMES_TOKENS ? `${f.branches} branches among ${f.tokens} words and symbols` : `an array of ${f.longestArray} items`;
    return `\n  ${f.at} ${f.name}: ${size}`;
  });
  const more = worst.length > named.length ? `\n  and ${worst.length - named.length} more` : "";
  return `[slow-build] Garmin's compiler slows down sharply as one function or array grows. Split these into smaller ones ("When a build takes minutes" in mj's skills/monkeyjump/perf.md):${named.join("")}${more}`;
}

export function findBigFunctions(dir: string, jungle: string): BigFunction[] {
  return compiledFiles(dir, jungle).flatMap((file) => bigFunctions(readFileSync(file, "utf8"), relative(dir, file)));
}
