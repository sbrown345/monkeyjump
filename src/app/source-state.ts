import { spawnSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { basename, dirname, relative } from "node:path";
import { z } from "zod";
import { appDir, builtForFile } from "./project.ts";

const sourceState = z.object({ branch: z.string().nullable(), commit: z.string(), changed: z.boolean() });
/** The Git state of an app's folder when it was built. `changed`: it held edits that weren't committed. */
export type SourceState = z.infer<typeof sourceState>;

function git(dir: string, ...args: string[]): string | null {
  const env = { ...process.env, GIT_OPTIONAL_LOCKS: "0" };
  // A Git hook sets these, and they would name the hook's repository instead of the app's.
  for (const name of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_PREFIX"]) delete env[name as keyof typeof env];
  const r = spawnSync("git", ["-C", dir, "-c", "core.fsmonitor=false", ...args], { encoding: "utf8", env, maxBuffer: 1 << 28 });
  return r.status === 0 ? r.stdout : null;
}

export function readSourceState(dir: string, prg: string): SourceState | null {
  const out = relative(dir, dirname(prg));
  const notOutput = out && !out.startsWith("..") ? [`:(exclude)${out}`] : out ? [] : [`:(exclude)${basename(prg)}*`];
  const lines = git(dir, "status", "--porcelain=v2", "--branch", "--", ".", ":(exclude)bin", ...notOutput)?.split("\n");
  const header = (name: string) => lines?.find((l) => l.startsWith(`# ${name} `))?.slice(name.length + 3);
  const commit = header("branch.oid"), branch = header("branch.head");
  if (!lines || !commit || commit === "(initial)") return null;
  return { branch: !branch || branch === "(detached)" ? null : branch, commit: commit.slice(0, 8), changed: lines.some((l) => l && !l.startsWith("#")) };
}

const FILE_TIME_SLACK_MS = 2000;
export function builtFrom(prg: string): SourceState | null {
  try {
    // The build writes this file last, so a newer PRG came from somewhere else.
    if (statSync(prg).mtimeMs > statSync(builtForFile(prg)).mtimeMs + FILE_TIME_SLACK_MS) return null;
    return sourceState.parse((JSON.parse(readFileSync(builtForFile(prg), "utf8")) as { source?: unknown }).source);
  } catch {
    return null;
  }
}

/** "branch menus at 1a2b3c4d with uncommitted changes, 3 commits behind origin/main", by what this checkout last fetched. */
export function describeSource(prg: string): string | null {
  const from = builtFrom(prg), dir = appDir(prg);
  if (!from) return null;
  const main = dir && git(dir, "rev-parse", "--abbrev-ref", "origin/HEAD")?.trim();
  const behind = main ? Number(git(dir, "rev-list", "--count", `${from.commit}..${main}`) ?? 0) : 0;
  return `${from.branch ? `branch ${from.branch} at ` : "commit "}${from.commit}${from.changed ? " with uncommitted changes" : ""}${behind ? `, ${behind} commit${behind === 1 ? "" : "s"} behind ${main}` : ""}`;
}
