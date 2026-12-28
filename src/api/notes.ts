import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { cmpVersion } from "./apimir.ts";
import { sdkPath } from "../sim/profile.ts";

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
  return [...app.flatMap(read("app", repo ?? "")), ...mj.flatMap(read("mj", MJ))];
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

export const words = (text: string) =>
  text.replace(/([a-z\d])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z\d]+/).filter(Boolean).map((w) => (w.length > 3 ? w.replace(/(?<!s)s$/, "") : w));

export function searchNotes(notes: Note[], query: string): Note[] {
  const terms = [...new Set(words(query))];
  const split = notes.map((note) => ({ note, heading: new Set(words(note.heading)), body: words(note.text) }));
  const rarity = terms.map((t) => Math.log(1 + notes.length / (1 + split.filter((n) => n.heading.has(t) || n.body.includes(t)).length)));
  return split
    .map(({ note, heading, body }) => {
      let score = 0;
      for (const [i, t] of terms.entries()) {
        const uses = body.filter((w) => w === t).length;
        if (!uses && !heading.has(t)) return { note, score: 0 };
        score += rarity[i]! * ((heading.has(t) ? 2 : 0) + uses / (uses + 1 + body.length / 100));
        if (i && body.some((w, at) => w === t && body[at - 1] === terms[i - 1])) score += rarity[i]! * 2;
      }
      return { note, score };
    })
    .filter((n) => n.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((n) => n.note);
}

const PAGE_ORDER = ["skills/", "WATCH-PERF.md", "docs/"];
const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function newestFirmware(note: Note): string | undefined {
  return [...`${note.heading} ${note.text}`.matchAll(/firmware (\d+\.\d+)/g)].map((m) => m[1]!).sort(cmpVersion).at(-1);
}

export function notesAbout(notes: Note[], owner: string, member: string, shared: boolean, firmware?: string): Note[] {
  const qualified = new RegExp(`\\b${escaped(owner)}\\.${escaped(member)}\\b`);
  const bare = new RegExp(`(?<![\\w])${escaped(member)}\\b`);
  const ownerNamed = new RegExp(`\\b${escaped(owner)}\\b`);
  return notes
    .map((note, order) => {
      const code = (text: string) => [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);
      const inHeading = code(note.heading).some((c) => bare.test(c)), spans = code(note.text);
      const first = spans.findIndex((c) => bare.test(c));
      const exact = spans.some((c) => qualified.test(c));
      if (first < 0 && !inHeading) return { note, order, score: 0 };
      if (shared && !exact && !ownerNamed.test(`${note.heading} ${note.text}`)) return { note, order, score: 0 };
      const lead = /^\s*(?:[-*]|\d+\.)?\s*\*\*(.+?)\*\*/.exec(note.text)?.[1] ?? "";
      const page = note.from === "app" ? 0 : PAGE_ORDER.findIndex((p) => note.file.startsWith(p)) * 0.1;
      const measuredOn = newestFirmware(note), old = firmware && measuredOn && cmpVersion(measuredOn, firmware) < 0 ? 2 : 0;
      return { note, order, score: 5 + (exact ? 1 : 0) + (inHeading ? 2 : 0) + (bare.test(lead) ? 2 : 0) + (first === 0 ? 1 : 0) - page - old };
    })
    .filter((n) => n.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map((n) => n.note);
}
