import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

export type Constant = [module: string, name: string, literal: string];
export interface BuildConstants { found: Constant[]; wrong?: string }

const OPENED_BY_REAL_PATH = "mir", OPENED_THROUGH_A_LINK = "external-mir";
const REBUILD = "Build the app again with mj build, or give mj web --build";
const TOKEN = /\bconst (\w+)(?: as [^=;]+)? = ("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[^;]+);|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\bmodule (\w+) \{|[{}]/g;

export function constantsIn(mir: string): Constant[] {
  const scopes: (string | null)[] = ["globals"], found: Constant[] = [];
  for (const [token, name, literal, module] of mir.matchAll(TOKEN)) {
    if (token === "}") scopes.pop();
    else if (token.endsWith("{")) scopes.push(module ?? null);
    else if (name && !scopes.includes(null)) found.push([scopes.join("/"), name, literal!]);
  }
  return found;
}

export function buildConstants(prgFile: string | undefined, isOurs: (source: string) => boolean): BuildConstants {
  const dirs = prgFile ? [OPENED_BY_REAL_PATH, OPENED_THROUGH_A_LINK].map((name) => join(dirname(prgFile), name)).filter((dir) => existsSync(dir)) : [], found: Constant[] = [], otherBuild: string[] = [];
  let used = 0;
  for (const [dir, file] of dirs.flatMap((dir) => readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".mir")).sort().map((f) => [dir, f] as const))) {
    const path = join(dir, file), mir = readFileSync(path, "utf8"), source = /@file = "([^"]+)"/.exec(mir)?.[1];
    // monkeyc leaves the .mir of a source file that has since been deleted.
    if (!source || !existsSync(source) || !isOurs(source)) continue;
    used++;
    // monkeyc writes a .mir some seconds before the .prg, so only a change to the source in between tells two builds apart.
    const mirMs = statSync(path).mtimeMs, prgMs = statSync(prgFile!).mtimeMs, changedMs = statSync(source).mtimeMs;
    if (changedMs > Math.min(mirMs, prgMs) && changedMs <= Math.max(mirMs, prgMs)) otherBuild.push(`${file} is ${mirMs < prgMs ? "older" : "newer"} than the app`);
    else found.push(...constantsIn(mir));
  }
  if (!used) return { found, wrong: `The constants the compiler removed are missing, because the app's build has no .mir files for its source (in mir, beside the .prg). ${REBUILD}` };
  return { found, ...(otherBuild.length && { wrong: `Some constants are missing, because ${otherBuild.join(" and ")}. ${REBUILD}` }) };
}
