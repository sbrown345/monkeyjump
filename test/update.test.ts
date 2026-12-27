import { afterAll, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { oldNotice, update } from "../src/app/update.ts";

const tmp = mkdtempSync(join(tmpdir(), "mj-update-test-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

function git(dir: string, ...args: string[]) {
  const r = spawnSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
}

function commit(dir: string, files: Record<string, string>) {
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  git(dir, "add", ".");
  git(dir, "commit", "-qm", "change");
  return git(dir, "rev-parse", "HEAD");
}

const TOOL = Array.from({ length: 30 }, (_, i) => `line ${i}`);
const tool = (changes: Record<number, string>) => TOOL.map((l, i) => changes[i] ?? l).join("\n") + "\n";

function upstream(name: string) {
  const dir = join(tmp, name, "monkeyjump");
  mkdirSync(dir, { recursive: true });
  git(dir, "init", "-q", "-b", "main");
  const first = commit(dir, { "package.json": JSON.stringify({ name: "mj", repository: { url: `git+file://${dir}` } }), "tool.ts": tool({}), "README.md": "mj\n" });
  return { dir, first };
}

function copied(name: string, own: Record<number, string>) {
  const { dir, first } = upstream(name), copy = join(tmp, name, "game");
  mkdirSync(copy);
  git(copy, "init", "-q", "-b", "main");
  commit(copy, { "package.json": readFileSync(join(dir, "package.json"), "utf8"), "tool.ts": tool(own), "README.md": "game\n", "mj-copy.json": JSON.stringify({ commit: first, own: ["README.md"] }) });
  return { dir, copy };
}

test("a clone says how far behind it is, and update brings it up to main", () => {
  const { dir } = upstream("clone"), clone = join(tmp, "clone", "mine");
  git(tmp, "clone", "-q", dir, clone);
  expect(oldNotice(clone)).toBeNull();
  commit(dir, { "tool.ts": tool({ 3: "fixed" }) });
  const to = commit(dir, { "tool.ts": tool({ 3: "fixed", 4: "too" }) });
  git(clone, "fetch", "-q");
  expect(oldNotice(clone)).toContain("is 2 commits behind mj's main");
  expect(update(clone)).toContain("by 2 commits");
  expect(git(clone, "rev-parse", "HEAD")).toBe(to);
  expect(oldNotice(clone)).toBeNull();
  expect(update(clone)).toContain("Already up to date");
}, 60_000);

test("update leaves uncommitted changes and commits of one's own alone", () => {
  const { dir } = upstream("own"), clone = join(tmp, "own", "mine");
  git(tmp, "clone", "-q", dir, clone);
  commit(dir, { "tool.ts": tool({ 3: "fixed" }) });
  writeFileSync(join(clone, "tool.ts"), tool({ 9: "mine" }));
  expect(() => update(clone)).toThrow("aren't committed");
  const mine = commit(clone, { "tool.ts": tool({ 9: "mine" }) });
  expect(() => update(clone)).toThrow("has commits that main hasn't");
  expect(oldNotice(clone)).toBeNull();
  expect(git(clone, "rev-parse", "HEAD")).toBe(mine);
}, 60_000);

test("a copy in another repository gets mj's changes and keeps its own", () => {
  const { dir, copy } = copied("copy", { 20: "the game's own" });
  const to = commit(dir, { "tool.ts": tool({ 3: "fixed" }), "README.md": "newer mj\n" });
  git(copy, "fetch", "-q", dir, "+refs/heads/main:refs/mj/main");
  expect(oldNotice(copy)).toContain("is 1 commit behind");
  expect(update(copy)).toContain("Brought 1 commit into");
  expect(readFileSync(join(copy, "tool.ts"), "utf8")).toBe(tool({ 3: "fixed", 20: "the game's own" }));
  expect(readFileSync(join(copy, "README.md"), "utf8")).toBe("game\n");
  expect(JSON.parse(readFileSync(join(copy, "mj-copy.json"), "utf8")).commit).toBe(to);
  expect(oldNotice(copy)).toBeNull();
}, 60_000);

test("where both changed the same line, update names the file and keeps both", () => {
  const { dir, copy } = copied("torn", { 3: "the game's own" });
  commit(dir, { "tool.ts": tool({ 3: "fixed" }) });
  expect(update(copy)).toMatch(/changed on both sides[^]*tool\.ts/);
  expect(readFileSync(join(copy, "tool.ts"), "utf8")).toMatch(/the game's own[^]*fixed/);
}, 60_000);

test("a repository that has nothing to do with mj is left alone", () => {
  const dir = join(tmp, "other");
  mkdirSync(dir);
  git(dir, "init", "-q");
  expect(oldNotice(dir)).toBeNull();
  expect(() => update(dir)).toThrow("neither a clone of monkeyjump nor a copy");
});
