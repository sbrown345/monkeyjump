import { randomBytes } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { agentsMd, className, requireEmpty, type NewApp } from "./new.ts";
import { readManifest } from "./project.ts";

const ROOT = join(import.meta.dir, "..", "..");
const DEMOS = join(ROOT, "demos");
const APP_FILE = /^(?:manifest.*\.xml|.*\.jungle|web\.json|devtools\.js|build\.ts|perf\.json|.*\.mj)$/;
const APP_FOLDER = /^(?:source|resources|(?:barrel|companion|apps)$)/;
const OUTSIDE_FOLDER = /\.\.\/([^;\s]+)/g;

export interface Remix extends Omit<NewApp, "type"> { from: string; title: string; leftOut: string[] }

export const remixable = () => readdirSync(DEMOS).filter((d) => existsSync(join(DEMOS, d, "manifest.xml"))).sort();

const spaced = (name: string) => (/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/.test(name) ? name.split(/[-_]/).map((w) => w[0]!.toUpperCase() + w.slice(1)).join(" ") : name);

function filesIn(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name));
}

function rewrite(file: string, change: (text: string) => string) {
  const was = readFileSync(file, "utf8"), now = change(was);
  if (now !== was) writeFileSync(file, now);
}

function bringInSharedFolders(demo: string, dir: string) {
  for (const jungle of readdirSync(dir).filter((f) => f.endsWith(".jungle"))) {
    rewrite(join(dir, jungle), (text) => text.replace(OUTSIDE_FOLDER, (_, path: string) => {
      cpSync(join(demo, "..", path), join(dir, "shared", path), { recursive: true });
      return `shared/${path}`;
    }));
  }
}

export function remixDemo(target: string, from: string, name?: string): Remix {
  const dir = resolve(target);
  if (!remixable().includes(from)) throw new Error(`--from takes a demo: ${remixable().join(", ")} (got ${from})`);
  const demo = join(DEMOS, from), title = name ?? spaced(basename(dir)), cls = className(title);
  if (/[&<]/.test(title)) throw new Error(`Garmin's compiler refuses & and < in an app's name: pass a --name without them (got ${title})`);
  requireEmpty(dir);
  const original = readManifest(join(demo, "manifest.xml"))!, entry = `${cls}App`;
  const names = readdirSync(demo).filter((f) => !["bin", "out", "node_modules"].includes(f) && !f.startsWith(".")), kept = names.filter((f) => APP_FILE.test(f) || APP_FOLDER.test(f));
  mkdirSync(dir, { recursive: true });
  for (const f of kept) cpSync(join(demo, f), join(dir, f), { recursive: true });
  bringInSharedFolders(demo, dir);

  const sources = filesIn(dir).filter((f) => f.endsWith(".mc"));
  if (entry !== original.entry && sources.some((f) => new RegExp(`\\b${entry}\\b`).test(readFileSync(f, "utf8")))) throw new Error(`${from} already has a class called ${entry}: pass another --name`);
  const oldEntry = new RegExp(`\\b${original.entry}\\b`, "g");
  for (const f of sources) {
    rewrite(f, (text) => text.replace(oldEntry, entry));
    if (basename(f) === `${original.entry}.mc`) renameSync(f, join(f, "..", `${entry}.mc`));
  }

  const titles = new Map<string, string>();
  for (const f of kept.filter((k) => /^manifest.*\.xml$/.test(k))) {
    rewrite(join(dir, f), (text) => text.replace(/<iq:application\b[^>]*>/, (tag) => {
      const id = /\bname="@Strings\.(\w+)"/.exec(tag)?.[1];
      if (id) titles.set(id, f === "manifest.xml" ? title : `${title} Debug`);
      return tag.replace(/\bid="[^"]*"/, `id="${randomBytes(16).toString("hex")}"`).replace(oldEntry, entry);
    }));
  }
  for (const f of filesIn(dir).filter((f) => f.endsWith(".xml"))) {
    rewrite(f, (text) => text.replace(/(<string id="(\w+)">)[^<]*(?=<\/string>)/g, (all, open: string, id: string) => (titles.has(id) ? open + titles.get(id)! : all)));
  }

  const oldPrg = original.entry.replace(/App$/, "");
  const editJson = (file: string, change: (json: Record<string, unknown>) => object) => {
    if (kept.includes(file)) rewrite(join(dir, file), (text) => `${JSON.stringify(change(JSON.parse(text)), null, 2)}\n`);
  };
  editJson("web.json", ({ get: _get, url: _url, ...page }) => ({ ...page, title }));
  editJson("perf.json", (suite) => ({ ...suite, prg: String(suite.prg).replace(`${oldPrg}.prg`, `${cls}.prg`), baselines: "perf" }));

  const release = kept.includes("release.jungle"), prg = release ? `bin/release/${cls}.prg` : `bin/${cls}.prg`;
  writeFileSync(join(dir, ".gitignore"), "bin/\nout/\n");
  writeFileSync(join(dir, "AGENTS.md"), agentsMd({
    cls, type: original.type, prg, splitRelease: release, perfSuite: kept.includes("perf.json"),
    diagnostics: sources.some((f) => existsSync(f) && readFileSync(f, "utf8").includes("DIAGNOSTICS")),
    run: `mj run . "wait 2s; shot out/start.png"`,
    perf: `mj build . --release && mj perf ${prg} "wait 2s" --budget 33.3`,
  }));
  writeFileSync(join(dir, "CLAUDE.md"), "@AGENTS.md\n");
  cpSync(join(ROOT, "LICENSE"), join(dir, "LICENSE-monkeyjump"));
  writeFileSync(join(dir, "README.md"), `# ${title}\n\nMade from [monkeyjump](https://github.com/sbrown345/monkeyjump)'s ${from} demo. [Its README](https://github.com/sbrown345/monkeyjump/tree/main/demos/${from}) explains the code. The demo's code is under the MIT licence in [LICENSE-monkeyjump](LICENSE-monkeyjump), which has to stay with it.\n`);
  return { dir, name: cls, title, from, devices: original.products, files: filesIn(dir).map((f) => relative(process.cwd(), f)), leftOut: names.filter((f) => !kept.includes(f) && f !== "README.md") };
}
