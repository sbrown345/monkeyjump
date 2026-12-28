import { apiDeclaration, loadApi, loadApiComments, type ApiComments, type ApiIndex } from "./apimir.ts";
import { lastSegment } from "./deviceapi.ts";
import { formatCost, loadProfile, timingsFrom, type Cost } from "../sim/profile.ts";
import { hasReport, runtimeText, verdictText, type HasReport } from "./lookup.ts";
import { garminGuides, notesAbout, pagesForOtherWatches, searchNotes, mjAndRepoNotes, type Note } from "./notes.ts";
import { refusalsOf, type Refusal } from "./refusals.ts";
import { searchTerms, withMostTerms, words } from "./words.ts";

export interface ApiPage {
  kind: "api";
  path: string;
  has: HasReport;
  description: string;
  costs: { name: string; cost: Cost }[];
  timingsFrom: string;
  members: { name: string; kind: string; since?: string }[];
  notes: Note[];
  refusals: Refusal[];
}

export interface TypePage {
  kind: "type";
  path: string;
  declaration: string;
  description: string;
  notes: Note[];
}

export interface NamePage {
  kind: "names";
  query: string;
  matches: { path: string; summary: string }[];
}

export interface SearchPage {
  kind: "search";
  query: string;
  apis: { path: string; summary: string }[];
  ours: Note[];
  garmin: Note[];
}

export interface GuidePage {
  kind: "guide";
  sections: Note[];
}

export interface GuideList {
  kind: "guides";
  files: { file: string; title: string }[];
}

export type DocsPage = ApiPage | TypePage | NamePage | SearchPage | GuidePage | GuideList;

const EXAMPLE_LINES = /((?:^ {4,}.*(?:\n|$))+)/m;

export function readable(comment: string[]): string {
  return comment.join("\n").split(EXAMPLE_LINES).map((part, i) => (i % 2 ? part : prose(part))).join("").replace(/\n{2,}/g, "\n").trim();
}

function prose(text: string): string {
  return text
    .replace(/\{[A-Z][\w:#.]*\s+([^}]+)\}/g, "$1")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replace(/\[((?:Toybox::[\w:]+(?:,\s*)?)+)\]/g, (_, types: string) => `(${types.split(/,\s*/).map((t) => t.replace(/^Toybox::/, "").replaceAll("::", ".")).join(" or ")})`)
    .replace(/Toybox::([\w:]+)/g, (_, path: string) => path.replaceAll("::", "."))
    .replace(/(?<!\w)\+([^+\n]+)\+(?!\w)/g, "`$1`")
    .replace(/^ *@option \w+ /gm, "  option ")
    .replace(/^ *@since .*\n?/gm, "")
    .replace(/^ *@(\w+)/gm, "$1");
}

const summary = (comments: ApiComments, path: string) => {
  const comment = comments.get(path) ?? [], tags = comment.findIndex((line) => /^ *@/.test(line));
  const text = readable(tags < 0 ? comment : comment.slice(0, tags)).replace(/\s+/g, " ");
  return (/^.*?[.](?=\s|$)/.exec(text)?.[0] ?? text).slice(0, 160);
};

function allPaths(api: ApiIndex): string[] {
  return Object.entries(api.scopes).flatMap(([scope, members]) => Object.entries(members).filter(([, m]) => !m.hidden).map(([name]) => `${scope}.${name}`));
}

const COSTS_UNDER_OTHER_NAMES: [api: RegExp, costs: RegExp][] = [
  [/^Toybox\.Graphics\.AffineTransform\.initialize$/, /^AffineTransform\.new$/],
  [/^Toybox\.Graphics\.AffineTransform\.(?!initialize)\w+$/, /^AffineTransform\.op$/],
  [/^Toybox\.Lang\.Object\.toString$/, /^\w+\.toString$/],
  [/^Toybox\.Lang\.Object\.hashCode$/, /^\w+\.hashCode$/],
  [/^Toybox\.Graphics\.ResourceReference\.get$/, /^BufferedBitmapReference\.get$/],
  [/^Toybox\.Communications\.make\w+Request$/, /^web\./],
  [/^Toybox\.Communications\.enableConnection$/, /^lte\./],
  [/^Toybox\.(WatchUi|Application)\.loadResource$/, /^(WatchUi\.loadResource|Resource\.\w+)$/],
  [/^Toybox\.Graphics\.Dc\.(setFill|setStroke)$/, /^Dc\.(texturedFill|alphaFill)/],
  [/^Toybox\.Audio\.Output\.play$/, /^Audio\.(play|opusWorkMs)/],
];

export function costsOf(costs: Record<string, Cost>, path: string, declared: string): { name: string; cost: Cost }[] {
  const keys = [path, declared].flatMap((p) => {
    const parts = p.split(".");
    return parts.slice(0, -1).map((_, i) => parts.slice(i).join("."));
  });
  const others = COSTS_UNDER_OTHER_NAMES.filter(([api]) => api.test(path) || api.test(declared)).map(([, names]) => names);
  return Object.entries(costs).filter(([k]) => keys.some((key) => k === key || k.startsWith(`${key}.`)) || others.some((names) => names.test(k))).map(([name, cost]) => ({ name, cost }));
}

export function pathsNamed(api: ApiIndex, query: string): string[] {
  const name = query.trim().replace(/\(\)$/, "").replace(/\s*:(?=\w+$)/, ".");
  if (!/^[\w.]+$/.test(name)) return [];
  const paths = allPaths(api), endsWith = (p: string, q: string) => p === q || p.endsWith(`.${q}`);
  const exact = paths.filter((p) => endsWith(p, name));
  if (exact.length) return exact;
  const dot = name.lastIndexOf(".");
  if (dot > 0) {
    const inherited = paths.filter((p) => endsWith(p, name.slice(0, dot)) && api.scopes[p] && apiDeclaration(api, p, name.slice(dot + 1)));
    if (inherited.length) return inherited.map((p) => `${p}.${name.slice(dot + 1)}`);
  }
  return [];
}

function pathsNamedInAnyCase(api: ApiIndex, query: string): string[] {
  const name = query.trim().replace(/\(\)$/, "");
  return /[A-Z.]/.test(name) ? allPaths(api).filter((p) => `.${p}`.toLowerCase().endsWith(`.${name.toLowerCase()}`)) : [];
}

function typesNamed(api: ApiIndex, query: string): string[] {
  const name = query.trim();
  return Object.keys(api.types).filter((p) => p === name || p.endsWith(`.${name}`));
}

function apiPage(api: ApiIndex, comments: ApiComments, path: string, device: string, cwd: string): ApiPage {
  const scope = path.slice(0, path.lastIndexOf(".")), member = lastSegment(path), owner = lastSegment(scope);
  const has = hasReport({ scope, member }, { device });
  const declared = `${has.sdk!.declaredIn}.${member}`;
  const profile = loadProfile(device);
  const shared = Object.values(api.scopes).filter((members) => Object.hasOwn(members, member)).length > 1;
  const notes = mjAndRepoNotes(cwd);
  const isScope = has.sdk!.kind === "module" || has.sdk!.kind === "class";
  return {
    kind: "api",
    path,
    has,
    description: readable(comments.get(declared) ?? []),
    costs: costsOf(profile.costs, path, declared),
    timingsFrom: timingsFrom(profile),
    members: isScope ? Object.entries(api.scopes[path] ?? {}).filter(([, m]) => !m.hidden).map(([name, m]) => ({ name, kind: m.kind, since: m.minSdk })) : [],
    notes: notesAbout(notes, owner, member, shared, profile.measuredOn?.firmware, pagesForOtherWatches(device)),
    refusals: refusalsOf(scope, member, shared),
  };
}

function searchPage(api: ApiIndex, comments: ApiComments, query: string, cwd: string): SearchPage {
  const terms = searchTerms(query);
  const scored = allPaths(api).map((path) => {
    const name = words(lastSegment(path)), text = new Set([...words(path), ...words((comments.get(path) ?? []).join(" "))]);
    const named = terms.filter((names) => names.some((t) => name.includes(t))).length, exact = terms.filter(([asked]) => name.includes(asked!)).length;
    const constant = /^[A-Z][A-Z\d_]+$/.test(lastSegment(path)) ? 1 : 0;
    return { path, named, matched: named ? terms.filter((names) => names.some((t) => text.has(t))).length : 0, score: named / name.length + named + exact * 0.1 - constant };
  });
  const apis = withMostTerms(scored, terms.length)
    .sort((a, b) => b.score - a.score)
    .map(({ path }) => ({ path, summary: summary(comments, path) }));
  return { kind: "search", query, apis, ours: searchNotes(mjAndRepoNotes(cwd), query), garmin: searchNotes(garminGuides(), query) };
}

export function docsFor(query: string, o: { device: string; cwd: string }): DocsPage {
  const [page, anchor] = query.split("#");
  if (page!.includes("/")) {
    const sections = garminGuides().filter((n) => n.file.toLowerCase() === page!.toLowerCase());
    const wanted = anchor === undefined ? sections : sections.filter((n) => n.anchor === anchor);
    const folder = garminGuides().filter((n) => n.file.toLowerCase().startsWith(`${page!.toLowerCase().replace(/\/$/, "")}/`));
    if (folder.length) return { kind: "guides", files: [...new Map(folder.map((n) => [n.file, n.heading.split(" › ")[0]!]))].map(([file, title]) => ({ file, title })) };
    if (!wanted.length) throw new Error(`no Garmin guide section ${query}. ${sections.length ? `${page} has ${sections.flatMap((n) => (n.anchor ? [`#${n.anchor}`] : [])).join(", ")}` : "Search for its topic to see the names, such as: mj docs partial update"}`);
    return { kind: "guide", sections: wanted };
  }
  const api = loadApi(), comments = loadApiComments();
  const exact = pathsNamed(api, query);
  const types = exact.length ? [] : typesNamed(api, query);
  const paths = exact.length || types.length ? exact : pathsNamedInAnyCase(api, query);
  if (types.length === 1) {
    const path = types[0]!, dot = path.lastIndexOf(".");
    return { kind: "type", path, declaration: api.types[path]!, description: readable(comments.get(path) ?? []), notes: notesAbout(mjAndRepoNotes(o.cwd), lastSegment(path.slice(0, dot)), path.slice(dot + 1), true) };
  }
  if (types.length) return { kind: "names", query, matches: types.map((path) => ({ path, summary: summary(comments, path) || api.types[path]!.replaceAll("$.Toybox.", "").slice(0, 160) })) };
  if (paths.length === 1) return apiPage(api, comments, paths[0]!, o.device, o.cwd);
  if (paths.length) return { kind: "names", query, matches: paths.map((path) => ({ path, summary: summary(comments, path) })) };
  return searchPage(api, comments, query, o.cwd);
}

const SHOWN = { notes: 6, refusals: 4, costs: 6, names: 30, members: 80, apis: 5, ours: 6, garmin: 4 };
const NOTE_CHARS = 420, COST_CHARS = 110, REFUSAL_CHARS = 220, GUIDE_CHARS = 1100, GUIDE_REST_CHARS = 160;

const short = (path: string) => path.replace(/^Toybox\./, "");
const clip = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max).replace(/\s+\S*$/, "")} …`);
const flat = (text: string) => text.replace(/\s+/g, " ").replace(/^\s*[-*] /, "").replace(/\]\([^)]*\)/g, "]").trim();
const guideRef = (n: Note) => `${n.file}${n.anchor ? `#${n.anchor}` : ""}`;

function noteLines(notes: Note[], limit: number, full: boolean): string[] {
  const shown = full ? notes : notes.slice(0, limit);
  const out = shown.flatMap((n) => [`- ${clip(flat(n.text), full ? Infinity : NOTE_CHARS)}`, `  [${n.from === "app" ? "this repo" : "mj"}] ${n.file}:${n.line}  ${n.heading}`]);
  if (shown.length < notes.length) out.push(`  ${notes.length - shown.length} more: add --full`);
  return out;
}

const named = (list: { path: string; summary: string }[]) => list.map((m) => `  ${short(m.path)}${m.summary ? `  ${m.summary}` : ""}`);

export function formatDocs(p: DocsPage, full = false): string {
  const out: string[] = [];
  const limit = (n: number) => (full ? Infinity : n);
  if (p.kind === "guide") {
    for (const n of p.sections) out.push(`## ${n.heading}  (${guideRef(n)})`, n.text, "");
  } else if (p.kind === "guides") {
    out.push("Garmin's guides", ...p.files.map((f) => `  mj docs ${f.file}  ${f.title}`));
  } else if (p.kind === "type") {
    out.push(`${p.path}  (type)`, p.declaration.replaceAll("$.Toybox.", ""));
    if (p.description) out.push("", "Garmin says", p.description);
    if (p.notes.length) out.push("", "What we found", ...noteLines(p.notes, SHOWN.notes, full));
  } else if (p.kind === "names") {
    out.push(`${p.matches.length} APIs are called ${p.query}. Ask for one with its class:`, ...named(p.matches.slice(0, limit(SHOWN.names))));
    if (p.matches.length > limit(SHOWN.names)) out.push(`  ${p.matches.length - SHOWN.names} more: add --full`);
  } else if (p.kind === "search") {
    if (p.apis.length) out.push("APIs", ...named(p.apis.slice(0, limit(SHOWN.apis))), "");
    if (p.ours.length) out.push("What we found", ...noteLines(p.ours, SHOWN.ours, full), "");
    if (p.garmin.length) {
      out.push("Garmin's guides");
      p.garmin.slice(0, limit(SHOWN.garmin)).forEach((n, i) => out.push(`- ${n.heading}  (mj docs ${guideRef(n)})`, `  ${clip(flat(n.text), i ? GUIDE_REST_CHARS : GUIDE_CHARS)}`));
      if (p.garmin.length > limit(SHOWN.garmin)) out.push(`  ${p.garmin.length - SHOWN.garmin} more: add --full`);
    }
    if (!out.length) out.push(`nothing found for "${p.query}". Try other words or the API's name.`);
  } else {
    const { sdk, target, verdict, runtime } = p.has;
    out.push(`${p.path}  (${sdk!.kind}${sdk!.minSdk ? `, since API level ${sdk!.minSdk}` : ""}${sdk!.maxSdk ? `, until ${sdk!.maxSdk}` : ""})`);
    if (sdk!.signature) out.push(sdk!.signature.replaceAll("$.Toybox.", ""));
    if (sdk!.permission) out.push(`permission: ${sdk!.permission}`);
    if (verdict === "unavailable") out.push(`NOT AVAILABLE on ${target.name}: ${verdictText(verdict)}. See mj has ${short(p.path)}`);
    else if (verdict === "not-in-mj") out.push(`in mj: not simulated, though ${target.name} has it. See mj has ${short(p.path)}`);
    else if (runtime.kind === "partial") out.push(`in mj: ${runtimeText(runtime, p.has)}`);
    if (p.description) out.push("", "Garmin says", p.description);
    if (p.members.length) {
      out.push("", "Members");
      for (const m of p.members.slice(0, limit(SHOWN.members))) out.push(`  ${m.name}  ${m.kind}${m.since ? `, ${m.since}` : ""}`);
      if (p.members.length > limit(SHOWN.members)) out.push(`  ${p.members.length - SHOWN.members} more: add --full`);
    }
    if (p.notes.length) out.push("", "What we found", ...noteLines(p.notes, SHOWN.notes, full));
    if (p.refusals.length) {
      out.push("", "What Garmin's simulator refuses");
      for (const r of p.refusals.slice(0, limit(SHOWN.refusals))) out.push(`- ${clip(flat(`\`${r.call}\` ${r.outcome}`), full ? Infinity : REFUSAL_CHARS)}`);
      if (p.refusals.length > limit(SHOWN.refusals)) out.push(`  ${p.refusals.length - SHOWN.refusals} more: add --full`);
    }
    if (p.costs.length) {
      out.push("", `Cost in µs, from ${p.timingsFrom}`, ...p.costs.slice(0, limit(SHOWN.costs)).map(({ name, cost }) => `  ${clip(formatCost(name, cost), full ? Infinity : COST_CHARS)}`));
      if (p.costs.length > limit(SHOWN.costs)) out.push(`  ${p.costs.length - SHOWN.costs} more: add --full`);
    }
  }
  return out.join("\n").trimEnd();
}
