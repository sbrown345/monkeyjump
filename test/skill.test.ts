import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const ROOT = join(import.meta.dir, "..");
const SKILL = join(ROOT, "skills", "monkeyjump");
const CLI = join(ROOT, "src", "cli.ts");
const cliSource = readFileSync(CLI, "utf8");
const pages = readdirSync(SKILL).filter((f) => f.endsWith(".md")).map((f) => ({ file: f, text: readFileSync(join(SKILL, f), "utf8") }));

function flagSet(name: string): Set<string> {
  const m = cliSource.match(new RegExp(`const ${name} = new Set\\(\\[([^\\]]*)\\]\\)`));
  if (!m) throw new Error(`${name} not found in src/cli.ts`);
  return new Set([...m[1]!.matchAll(/"([^"]+)"/g)].map((x) => x[1]!));
}

test("SKILL.md has a name and a description", () => {
  const front = pages.find((p) => p.file === "SKILL.md")?.text.match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? "";
  expect(front).toMatch(/^name: monkeyjump$/m);
  expect(front).toMatch(/^description: \S/m);
});

test("every link between the skill's pages resolves", () => {
  const broken = pages.flatMap(({ file, text }) =>
    [...text.matchAll(/\]\(([^)#:]+\.md)\)/g)].map((m) => m[1]!).filter((link) => !existsSync(resolve(dirname(join(SKILL, file)), link))).map((link) => `${file} -> ${link}`),
  );
  expect(broken).toEqual([]);
});

test("every mj command the skill names exists", () => {
  const commands = new Set([...cliSource.matchAll(/case "([a-z-]+)":/g)].map((m) => m[1]!));
  const unknown = pages.flatMap(({ file, text }) => [...text.matchAll(/`mj ([a-z-]+)/g)].map((m) => m[1]!).filter((c) => !commands.has(c)).map((c) => `${file}: mj ${c}`));
  expect(unknown).toEqual([]);
});

function cases(file: string): Set<string> {
  return new Set([...readFileSync(join(ROOT, file), "utf8").matchAll(/case "([a-z-]+)":/g)].map((m) => m[1]!));
}

test("every script step the skill names is one mj runs", () => {
  const steps = cases("src/session.ts");
  const named = pages.flatMap(({ file, text }) => {
    const lines = text.split("\n").filter((l) => l.startsWith("Script steps go in one string") || /^\| `[a-z]/.test(l));
    return lines.flatMap((l) => [...(l.startsWith("|") ? l.split("|")[1]! : l).matchAll(/`([a-z]+)[ `]/g)].map((m) => ({ file, step: m[1]! })));
  });
  expect(named.length).toBeGreaterThan(20);
  expect(named.filter((n) => !steps.has(n.step)).map((n) => `${n.file}: ${n.step}`)).toEqual([]);
});

test("every mj device subcommand the skill names exists", () => {
  const subcommands = cases("src/device/mtp.ts");
  const unknown = pages.flatMap(({ file, text }) => [...text.matchAll(/`mj device ([a-z]+)/g)].map((m) => m[1]!).filter((c) => !subcommands.has(c)).map((c) => `${file}: mj device ${c}`));
  expect(unknown).toEqual([]);
});

test("every flag the skill names is one mj parses", () => {
  const flags = new Set([...flagSet("VALUE_FLAGS"), ...flagSet("BOOLEAN_FLAGS")]);
  const unknown = pages.flatMap(({ file, text }) => [...text.matchAll(/(?<![\w-])--([a-z][a-z-]*)/g)].map((m) => m[1]!).filter((f) => !flags.has(f)).map((f) => `${file}: --${f}`));
  expect(unknown).toEqual([]);
});

test("mj version names the folder that holds README.md and WATCH-PERF.md", () => {
  const r = Bun.spawnSync(["bun", CLI, "version"]);
  const out = r.stdout.toString().trim();
  expect(out).toMatch(/^monkeyjump \S+ \S+ \//);
  const folder = out.split(" ").slice(3).join(" ");
  expect(existsSync(join(folder, "README.md"))).toBe(true);
  expect(existsSync(join(folder, "WATCH-PERF.md"))).toBe(true);
});

test("every link to monkeyjump on GitHub names a path that exists", () => {
  const missing = pages.flatMap(({ file, text }) =>
    [...text.matchAll(/https:\/\/github\.com\/sbrown345\/monkeyjump\/(?:tree|blob)\/main\/([^)#\s]+)/g)].map((m) => m[1]!).filter((path) => !existsSync(join(ROOT, path))).map((path) => `${file} -> ${path}`),
  );
  expect(missing).toEqual([]);
});

const anchors = (file: string) => new Set([...readFileSync(file, "utf8").replace(/^```[\s\S]*?^```/gm, "").matchAll(/^#+ (.+)$/gm)].map((m) => m[1]!.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").trim().replace(/\s/g, "-")));

test("every link in the README, AGENTS.md, CONTRIBUTING.md and the contributor skills resolves", () => {
  const skills = join(".claude", "skills");
  const files = ["README.md", "AGENTS.md", "CONTRIBUTING.md", ...readdirSync(join(ROOT, skills), { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".md")).map((f) => join(skills, f))];
  const broken = files.flatMap((file) =>
    [...readFileSync(join(ROOT, file), "utf8").matchAll(/\]\(([^)#:\s]*)(?:#([^)\s]*))?\)/g)].filter(([, path, anchor]) => {
      const target = path ? resolve(ROOT, dirname(file), path) : join(ROOT, file);
      return !existsSync(target) || (anchor && target.endsWith(".md") && !anchors(target).has(anchor));
    }).map(([link]) => `${file} -> ${link}`),
  );
  expect(broken).toEqual([]);
});

test("npx skills add offers app makers only the app skill", () => {
  const contributor = join(ROOT, ".claude", "skills");
  const offered = readdirSync(contributor).filter((d) => !/^---\n[\s\S]*?^metadata:\n  internal: true$[\s\S]*?^---$/m.test(readFileSync(join(contributor, d, "SKILL.md"), "utf8")));
  expect(offered).toEqual([]);
});

test("the app skill links to nothing outside its folder by path, so it works when installed on its own", () => {
  expect(pages.flatMap(({ file, text }) => [...text.matchAll(/\]\((\.\.\/[^)]*)\)/g)].map((m) => `${file} -> ${m[1]}`))).toEqual([]);
});
