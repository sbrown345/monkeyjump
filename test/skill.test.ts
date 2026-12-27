import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { children, topics } from "../src/cli-help.ts";
import { FINDING_KINDS } from "../src/sim/findings.ts";
import { WATCH_KEYS } from "../src/sim/watch.ts";
import { pages as generated } from "../tools/docs.ts";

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

test("every command has help and every related topic exists", () => {
  expect(new Set(children())).toEqual(new Set([...cases("src/cli.ts"), "help", "script"]));
  for (const topic of Object.values(topics)) {
    for (const path of topic.related ?? []) expect(Object.hasOwn(topics, path), path).toBe(true);
  }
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

test("every flag the skill names is one mj parses", () => {
  const unknown = pages.flatMap(({ file, text }) => longFlags(text).filter((f) => !parsedFlags.has(f)).map((f) => `${file}: --${f}`));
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
    [...text.matchAll(/https:\/\/github\.com\/sbrown345\/monkeyjump\/(?:tree|blob)\/main\/([^)#\s]+)(?:#([^)\s]+))?/g)].filter(([, path, anchor]) => !existsSync(join(ROOT, path!)) || (anchor && path!.endsWith(".md") && !anchors(join(ROOT, path!)).has(anchor))).map(([link]) => `${file} -> ${link}`),
  );
  expect(missing).toEqual([]);
});

const markdown = Bun.spawnSync(["git", "ls-files", "--cached", "--others", "--exclude-standard", "*.md"], { cwd: ROOT }).stdout.toString().trim().split("\n").filter((f) => existsSync(join(ROOT, f)));
const prose = (file: string) => readFileSync(file, "utf8").replace(/^```[\s\S]*?^```/gm, "");
const anchors = (file: string) => new Set([
  ...[...prose(file).matchAll(/^#+ (.+)$/gm)].map((m) => m[1]!.replace(/\]\([^)]*\)/g, "").toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").trim().replace(/\s/g, "-")),
  ...[...prose(file).matchAll(/<a id="([^"]+)"/g)].map((m) => m[1]!),
]);

test("every local link and picture in the repo's Markdown resolves, down to the heading", () => {
  expect(markdown).toContain("docs/commands.md");
  const broken = markdown.flatMap((file) =>
    [...prose(join(ROOT, file)).matchAll(/\]\(([^)\s]+)\)|\b(?:src|srcset|href)="([^"]+)"/g)].map((m) => m[1] ?? m[2]!).filter((link) => !/^[a-z]+:/.test(link)).filter((link) => {
      const [path, anchor] = link.split("#");
      const target = path ? resolve(ROOT, dirname(file), path) : join(ROOT, file);
      return !existsSync(target) || (anchor && (statSync(target).isDirectory() || (target.endsWith(".md") && !anchors(target).has(anchor))));
    }).map((link) => `${file} -> ${link}`),
  );
  expect(broken).toEqual([]);
});

test("generated pages and blocks are up to date (bun tools/docs.ts)", () => {
  for (const [file, text] of Object.entries(generated)) expect(readFileSync(join(ROOT, file), "utf8"), file).toBe(text);
});

const MISTYPED_ON_PURPOSE = new Set(["buidl"]);
const OTHER_TOOLS_FLAGS = new Set(["network", "root", "unit-test"]);
const PAGE_COLOURS = new Set(["bg", "fg", "muted", "raised", "hover", "accent", "on-accent"]);
const parsedFlags = new Set([...flagSet("VALUE_FLAGS"), ...flagSet("BOOLEAN_FLAGS")]);
const longFlags = (text: string) => [...text.matchAll(/(?<![\w-])--([a-z][a-z-]*)/g)].map((m) => m[1]!);

function commandLines(text: string): string[] {
  const fenced = [...text.matchAll(/^```[^\n]*\n([\s\S]*?)^```/gm)].flatMap((m) => m[1]!.replace(/\\\n/g, " ").split("\n"));
  const inline = [...text.replace(/^```[\s\S]*?^```/gm, "").matchAll(/`([^`\n]+)`/g)].map((m) => m[1]!);
  return [...fenced, ...inline].map((line) => line.trim().match(/^(?:mj|bun src\/cli\.ts) ([a-z-].*)/)?.[1]?.replace(/ #.*| (?:&&|;) .*/, "")).filter((line) => line !== undefined);
}

test("every mj command and flag written in the repo's Markdown exists", () => {
  const unknown = markdown.flatMap((file) => commandLines(readFileSync(join(ROOT, file), "utf8")).flatMap((line) => {
    const [command = "", subcommand = ""] = line.split(/[\s|\\]+/);
    if (MISTYPED_ON_PURPOSE.has(command)) return [];
    const known = command.startsWith("-") || Object.hasOwn(topics, command);
    const missingSubcommand = ["device", "lab", "probe"].includes(command) && /^[a-z]/.test(subcommand) && !Object.hasOwn(topics, `${command} ${subcommand}`);
    return [...(known && !missingSubcommand ? [] : [`${file}: mj ${command} ${subcommand}`]), ...longFlags(line).filter((f) => !parsedFlags.has(f)).map((f) => `${file}: mj ${command} --${f}`)];
  }));
  expect(unknown).toEqual([]);
});

test("every flag named on its own in README.md and docs/ is one mj parses", () => {
  const unknown = markdown.filter((f) => f === "README.md" || f.startsWith("docs/")).flatMap((file) =>
    [...prose(join(ROOT, file)).matchAll(/`(--[a-z][^`\n]*)`/g)].flatMap((m) => longFlags(m[1]!)).filter((f) => !parsedFlags.has(f) && !OTHER_TOOLS_FLAGS.has(f) && !PAGE_COLOURS.has(f)).map((f) => `${file}: --${f}`));
  expect(unknown).toEqual([]);
});

test("the hand-written lists of state keys, perf findings and demos are complete", () => {
  const read = (file: string) => readFileSync(join(ROOT, file), "utf8");
  const stateKeys = [...read("docs/scripting.md").matchAll(/^\| (`.*?) \|/gm)].map((m) => m[1]!).join("\n");
  const demos = readdirSync(join(ROOT, "demos")).filter((d) => existsSync(join(ROOT, "demos", d, "monkey.jungle")));
  expect(WATCH_KEYS.map((key) => key.replace(/[[<].*/, "")).filter((key) => !stateKeys.includes(`\`${key}`))).toEqual([]);
  expect(FINDING_KINDS.filter((kind) => !read("docs/debugging.md").includes(`| \`${kind}\` |`))).toEqual([]);
  expect(demos.filter((demo) => !new RegExp(`\\.\\./demos/${demo}[/)]`).test(read("docs/demos.md")))).toEqual([]);
});

test("every contributor skill is marked internal, so app makers are offered only the app skill", () => {
  const contributor = join(ROOT, ".claude", "skills");
  const offered = readdirSync(contributor).filter((d) => !/^---\n[\s\S]*?^metadata:\n  internal: true$[\s\S]*?^---$/m.test(readFileSync(join(contributor, d, "SKILL.md"), "utf8")));
  expect(offered).toEqual([]);
});

test("the app skill links to nothing outside its folder by path, so it works when installed on its own", () => {
  expect(pages.flatMap(({ file, text }) => [...text.matchAll(/\]\((\.\.\/[^)]*)\)/g)].map((m) => `${file} -> ${m[1]}`))).toEqual([]);
});
