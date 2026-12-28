import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { cmpVersion } from "./apimir.ts";
import { ciqHome, sdkPath } from "../sim/profile.ts";
import { searchTerms, withMostTerms, words } from "./words.ts";

export interface Note {
  from: "garmin" | "mj" | "app";
  file: string;
  line?: number;
  anchor?: string;
  heading: string;
  text: string;
}

const MJ = join(import.meta.dir, "..", "..");
const GENERATED = ["cli-reference.md", "commands.md"];
const SKIPPED_FOLDERS = /^(node_modules|bin|out|dist|vendor|third_party|\..*)$/;
const APP_NOTES_DEPTH = 3;

const cells = (row: string) => row.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim());

export function markdownNotes(from: Note["from"], file: string, source: string): Note[] {
  const notes: Note[] = [], headings: string[] = [];
  let open: { line: number; text: string[] } | null = null, tableHead: string[] | null = null, fenced = false;
  const close = () => {
    if (open) notes.push({ from, file, line: open.line, heading: headings.slice(headings.length > 1 ? 1 : 0).filter(Boolean).join(" › "), text: open.text.join("\n") });
    open = null;
  };
  const lines = source.split("\n");
  lines.forEach((line, i) => {
    const at = i + 1;
    if (/^\s*```/.test(line)) fenced = !fenced;
    else if (!fenced) {
      const heading = /^(#+) (.*)$/.exec(line);
      if (heading) {
        close();
        headings.length = heading[1]!.length - 1;
        headings.push(heading[2]!);
        return;
      }
      if (/^\s*\|/.test(line)) {
        close();
        if (!tableHead) tableHead = cells(line);
        else if (!/^\s*\|[\s:|-]+$/.test(line)) {
          const row = cells(line).map((cell, c) => (c && cell && tableHead![c] ? `${tableHead![c]}: ${cell}` : cell));
          open = { line: at, text: [row.filter(Boolean).join("; ")] };
          close();
        }
        return;
      }
      tableHead = null;
      if (!line.trim() || line.startsWith("<!--")) return close();
      if (/^\s*([-*]|\d+\.) /.test(line)) close();
    }
    open ??= { line: at, text: [] };
    open.text.push(line);
  });
  close();
  return notes;
}

function markdownIn(dir: string, depth: number): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return depth && !SKIPPED_FOLDERS.test(e.name) ? markdownIn(join(dir, e.name), depth - 1) : [];
    return e.isFile() && e.name.endsWith(".md") ? [join(dir, e.name)] : [];
  });
}

const isMj = (dir: string) => resolve(dir) === MJ || resolve(dir).startsWith(join(MJ, "demos"));

const title = (file: string) => readFileSync(file, "utf8").split("\n", 1)[0];
const outdatedCopyOfMj = (repo: string, file: string) => existsSync(join(MJ, file)) && title(join(MJ, file)) === title(join(repo, file));

function repoOf(dir: string): string | null {
  for (let d = resolve(dir); ; d = dirname(d)) {
    if (existsSync(join(d, ".git"))) return d;
    if (existsSync(join(d, "manifest.xml")) && !existsSync(join(dirname(d), ".git"))) return d;
    if (dirname(d) === d) return null;
  }
}

export function mjAndRepoNotes(cwd: string): Note[] {
  const mj = [join(MJ, "WATCH-PERF.md"), ...["docs", "skills/monkeyjump"].flatMap((d) => markdownIn(join(MJ, d), 0))].filter((f) => !GENERATED.includes(basename(f)));
  const repo = repoOf(cwd);
  const app = repo && !isMj(repo) ? markdownIn(repo, APP_NOTES_DEPTH).filter((f) => !outdatedCopyOfMj(repo, relative(repo, f))) : [];
  const read = (from: Note["from"], root: string) => (file: string) => markdownNotes(from, relative(root, file), readFileSync(file, "utf8"));
  const demos = readdirSync(join(MJ, "demos")).map((d) => join(MJ, "demos", d, "README.md")).filter(existsSync);
  return [...app.flatMap(read("app", repo ?? "")), ...[...mj, ...demos].flatMap(read("mj", MJ))];
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const plain = (html: string) =>
  html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/g, "")
    .replace(/<\/(td|th)>/g, " | ")
    .replace(/<li\b[^>]*>/g, "\n- ")
    .replace(/<\/?(p|div|tr|ul|ol|pre|table|dt|dd|h\d)\b[^>]*>|<br\s*\/?>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x?[\da-f]+|\w+);/gi, (whole, e: string) => (e[0] === "#" ? String.fromCodePoint(Number(e[1] === "x" ? `0x${e.slice(2)}` : e.slice(1))) : ENTITIES[e] ?? whole))
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n\s*\n+/g, "\n")
    .replace(/-\s*\n/g, "- ")
    .trim();

export function guideNotes(file: string, html: string): Note[] {
  const main = html.slice(Math.max(0, html.indexOf("<main"))).split("</main>")[0]!;
  const title = plain(/<h1\b[^>]*>([\s\S]*?)<\/h1>/.exec(main)?.[1] ?? basename(file));
  return main.split(/(?=<article\b)/).flatMap((part) => {
    const heading = /<h\d\b[^>]*>([\s\S]*?)<\/h\d>/.exec(part);
    if (!heading) return [];
    const text = plain(part.slice(heading.index + heading[0].length)), name = plain(heading[1]!);
    const anchor = /^<article\b[^>]*\bid="([^"]+)"/.exec(part)?.[1];
    return text ? [{ from: "garmin" as const, file, anchor, heading: name === title ? title : `${title} › ${name}`, text }] : [];
  });
}

export function garminGuides(): Note[] {
  const root = join(sdkPath(), "doc", "docs");
  if (!existsSync(root)) throw new Error(`the SDK has no guides at ${root}: download the SDK again with Garmin's SDK Manager`);
  const folders = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== "Device_Reference" && d.name !== "Readme").map((d) => d.name);
  return folders.flatMap((folder) =>
    readdirSync(join(root, folder)).filter((f) => f.endsWith(".html")).flatMap((f) => guideNotes(`${folder}/${f.slice(0, -".html".length)}`, readFileSync(join(root, folder, f), "utf8"))));
}

const DEMO_WEIGHT = 0.5, SKILL_WEIGHT = 1.3, LEAD_WEIGHT = 4;
const leadOf = (note: Note) => /^\s*(?:[-*]|\d+\.)?\s*\*\*(.+?)\*\*/.exec(note.text)?.[1] ?? "";
const pageWeight = (file: string) => (file.startsWith("demos/") ? DEMO_WEIGHT : file.startsWith("skills/") ? SKILL_WEIGHT : 1);

export function searchNotes(notes: Note[], query: string): Note[] {
  const terms = searchTerms(query);
  const split = notes.map((note) => ({ note, heading: new Set(words(note.heading)), body: words(note.text) }));
  const found = split.map(({ note, heading, body }) => {
    const uses = terms.map((names) => body.filter((w) => names.includes(w)).length), named = terms.map((names) => names.some((n) => heading.has(n)));
    return { note, body, uses, named, matched: terms.filter((_, i) => uses[i] || named[i]).length };
  });
  const rarity = terms.map((_, i) => Math.log(1 + notes.length / (1 + found.filter((f) => f.uses[i] || f.named[i]).length)));
  return withMostTerms(found, terms.length)
    .map(({ note, body, uses, named }) => {
      const lead = new Set(words(leadOf(note)));
      let score = 0;
      for (const [i, names] of terms.entries()) {
        score += rarity[i]! * ((named[i] ? 2 : 0) + (names.some((n) => lead.has(n)) ? LEAD_WEIGHT / Math.sqrt(lead.size) : 0) + uses[i]! / (uses[i]! + 1 + body.length / 100));
        if (i && body.some((w, at) => at && names.includes(w) && terms[i - 1]!.includes(body[at - 1]!))) score += rarity[i]! * 2;
      }
      return { note, score: score * pageWeight(note.file) };
    })
    .sort((a, b) => b.score - a.score)
    .map((n) => n.note);
}

const PAGE_ORDER = ["skills/", "WATCH-PERF.md", "docs/", "demos/"];
const WISHES = "sdk-wishes.md";
const PASSING_AFTER_CHARS = 150;

export function pagesForOtherWatches(device: string): string[] {
  const devices = join(ciqHome(), "Devices"), all = existsSync(devices) ? readdirSync(devices) : [];
  const pages = markdownIn(join(MJ, "skills", "monkeyjump"), 0).map((f) => basename(f, ".md"));
  return pages.filter((page) => !device.startsWith(page) && all.some((id) => id.startsWith(page))).map((page) => `${page}.md`);
}
const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function newestFirmware(note: Note): string | undefined {
  return [...`${note.heading} ${note.text}`.matchAll(/firmware (\d+\.\d+)/g)].map((m) => m[1]!).sort(cmpVersion).at(-1);
}

export function notesAbout(notes: Note[], owner: string, member: string, shared: boolean, firmware?: string, otherWatches: string[] = []): Note[] {
  const qualified = new RegExp(`\\b${escaped(owner)}\\.${escaped(member)}\\b`);
  const bare = new RegExp(`(?<![\\w])${escaped(member)}\\b`);
  const ownerNamed = new RegExp(`\\b${escaped(owner)}\\b`);
  return notes
    .map((note, order) => {
      const code = (text: string) => [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]!).filter((span) => !span.startsWith("mj "));
      const inHeading = code(note.heading).some((c) => bare.test(c)), spans = code(note.text);
      const first = spans.findIndex((c) => bare.test(c));
      const exact = spans.some((c) => qualified.test(c));
      if (first < 0 && !inHeading) return { note, order, score: 0 };
      if (shared && !exact && !ownerNamed.test(`${note.heading} ${note.text}`)) return { note, order, score: 0 };
      const page = note.from === "app" ? 0 : PAGE_ORDER.findIndex((p) => note.file.startsWith(p)) * 0.1;
      const measuredOn = newestFirmware(note), old = firmware && measuredOn && cmpVersion(measuredOn, firmware) < 0 ? 2 : 0;
      const passing = !inHeading && note.text.search(bare) > PASSING_AFTER_CHARS ? 2 : 0, aside = /^\s*```/.test(note.text) || basename(note.file) === WISHES || note.file.startsWith("demos/") || /Open questions/i.test(note.heading) ? 3 : 0;
      const elsewhere = otherWatches.includes(basename(note.file)) ? 4 : 0;
      return { note, order, score: 10 + (exact ? 1 : 0) + (inHeading ? 2 : 0) + (bare.test(leadOf(note)) ? 2 : 0) + (first === 0 ? 1 : 0) - page - old - passing - aside - elsewhere };
    })
    .filter((n) => n.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map((n) => n.note);
}
