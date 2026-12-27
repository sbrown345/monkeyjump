import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..", "..");
const COPY_FILE = "mj-copy.json";
const FETCH_EVERY_MS = 3_600_000;
const QUIET_GIT = { ...process.env, GIT_TERMINAL_PROMPT: "0" };

interface CopyNote { commit: string; own: string[] }
interface Source { root: string; url: string; ref: string; commit: string; copy?: CopyNote }

function git(root: string, args: string[], input?: string) {
  const r = spawnSync("git", ["-C", root, ...args], { encoding: "utf8", env: QUIET_GIT, input, maxBuffer: 1 << 30 });
  return { ok: r.status === 0, out: (r.stdout ?? "").trim(), raw: r.stdout ?? "", problem: `${r.stderr ?? ""}`.trim() };
}

function must(root: string, args: string[], input?: string) {
  const r = git(root, args, input);
  if (!r.ok) throw new Error(`git ${args[0]} failed in ${root}: ${r.problem || r.out}`);
  return r;
}

function sourceOf(root: string): Source | null {
  if (!existsSync(join(root, ".git"))) return null;
  const file = join(root, COPY_FILE);
  if (existsSync(file)) {
    const copy = JSON.parse(readFileSync(file, "utf8")) as CopyNote;
    const { repository } = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { repository: { url: string } };
    return { root, url: process.env.MJ_UPDATE_FROM ?? repository.url.replace(/^git\+/, ""), ref: "refs/mj/main", commit: copy.commit, copy };
  }
  const origin = git(root, ["remote", "get-url", "origin"]), head = git(root, ["rev-parse", "HEAD"]);
  if (!head.ok || !/\bmonkeyjump(\.git)?\/?$/.test(origin.out)) return null;
  return { root, url: "origin", ref: "refs/remotes/origin/main", commit: head.out };
}

const fetchArgs = ({ url, ref }: Source) => ["fetch", "--quiet", "--no-tags", url, `+refs/heads/main:${ref}`];

function behind({ root, ref, commit }: Source): number {
  // A checkout with commits of its own is someone's work, and they decide when to rebase it.
  if (!git(root, ["merge-base", "--is-ancestor", commit, ref]).ok) return 0;
  return Number(git(root, ["rev-list", "--count", `${commit}..${ref}`]).out);
}

function fetchLater(source: Source) {
  const stamp = resolve(source.root, git(source.root, ["rev-parse", "--git-common-dir"]).out, "mj-fetched");
  if (existsSync(stamp) && Date.now() - statSync(stamp).mtimeMs < FETCH_EVERY_MS) return;
  writeFileSync(stamp, "");
  spawn("git", ["-C", source.root, ...fetchArgs(source)], { detached: true, stdio: "ignore", env: QUIET_GIT }).on("error", () => {}).unref();
}

export function oldNotice(root = ROOT): string | null {
  const source = sourceOf(root);
  if (!source) return null;
  fetchLater(source);
  const n = behind(source);
  return n ? `OLD MJ: ${root} is ${n} ${n === 1 ? "commit" : "commits"} behind mj's main, so it lacks fixes and can pass what the watch refuses. Run: bun ${join(root, "src", "cli.ts")} update` : null;
}

export function update(root = ROOT): string {
  const source = sourceOf(root);
  if (!source) throw new Error(`${root} is neither a clone of monkeyjump nor a copy with ${COPY_FILE}, so mj doesn't know what to update it from`);
  const changed = git(root, ["status", "--porcelain", "--untracked-files=no"]).raw.trimEnd();
  if (changed) throw new Error(`${root} has changes that aren't committed. Commit them first:\n${changed}`);
  must(root, fetchArgs(source));
  const to = must(root, ["rev-parse", source.ref]).out, many = Number(must(root, ["rev-list", "--count", `${source.commit}..${source.ref}`]).out);
  if (!many) return `Already up to date (${to.slice(0, 8)})`;
  if (!source.copy) {
    if (!git(root, ["merge-base", "--is-ancestor", "HEAD", source.ref]).ok) throw new Error(`${root} has commits that main hasn't. Rebase it yourself: git rebase origin/main`);
    must(root, ["merge", "--ff-only", "--quiet", source.ref]);
    install(root);
    return `Updated ${root} by ${many} commits, to ${to.slice(0, 8)}`;
  }
  const paths = [".", ...source.copy.own.map((p) => `:(exclude)${p}`)];
  const patch = must(root, ["diff", "--binary", "--full-index", source.commit, source.ref, "--", ...paths]).raw;
  const applied = patch ? git(root, ["apply", "--3way", "--whitespace=nowarn"], patch) : { ok: true, problem: "" };
  const torn = git(root, ["diff", "--name-only", "--diff-filter=U"]).out;
  if (!applied.ok && !torn) throw new Error(`mj's changes don't fit ${root}, and nothing was changed:\n${applied.problem}`);
  writeFileSync(join(root, COPY_FILE), `${JSON.stringify({ ...source.copy, commit: to }, null, 2)}\n`);
  must(root, ["add", COPY_FILE]);
  if (torn) return `Brought ${many} commits into ${root}, but these files changed on both sides. Settle them, then commit:\n${torn}`;
  install(root);
  return `Brought ${many} ${many === 1 ? "commit" : "commits"} into ${root}, to ${to.slice(0, 8)}. Test it, then commit.`;
}

function install(root: string) {
  const r = spawnSync(process.execPath, ["install", "--frozen-lockfile", "--ignore-scripts"], { cwd: root, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`mj is updated, but bun install failed in ${root}: ${r.stderr}`);
}
