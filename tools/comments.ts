// Lists the comments in the repo's tracked .ts and .mc sources (probe/source is generated, so skipped).
//   bun tools/comments.ts                  JSONL, one comment per line
//   bun tools/comments.ts --write-baseline  rewrite test/comment-baseline.json from the current counts
//   bun tools/comments.ts --delete x.jsonl  remove the comments listed (lines as printed above)
//   bun tools/comments.ts --verify [ref]    fail if any code changed since ref (default HEAD), not just comments
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export type Comment = {
  file: string;
  line: number;
  endLine: number;
  kind: "block" | "trailing" | "template";
  text: string;
  code: string;
};

export const BASELINE = "test/comment-baseline.json";
export const TIMING = /\d(\.\d+)?\s?(ms|µs|us)\b|~\d+(\.\d+)?x\b/;

export function sourceFiles(repo: string): string[] {
  return Bun.spawnSync(["git", "ls-files", "--cached", "--others", "--exclude-standard", "src", "tools", "test", "demos", "lab"], { cwd: repo })
    .stdout.toString()
    .split("\n")
    .filter((f) => /\.(ts|mc)$/.test(f) && !f.includes("/_generated/"));
}

type Raw = { line: number; text: string; own: boolean; template: boolean };

const REGEX_BEFORE = /[(,=:[!&|?{};+\-*%<>~^]$|^$|\b(return|typeof|case|do|else|in|of)$/;

function scan(src: string): Raw[] {
  const out: Raw[] = [];
  let line = 0;
  let lineStart = 0;
  let i = 0;
  const stack: string[] = [];
  const ownLine = (at: number) => src.slice(lineStart, at).trim() === "";
  const skipRegex = () => {
    let inClass = false;
    i++;
    while (i < src.length && src[i] !== "\n") {
      const c = src[i];
      if (c === "\\") i++;
      else if (c === "[") inClass = true;
      else if (c === "]") inClass = false;
      else if (c === "/" && !inClass) { i++; return; }
      i++;
    }
  };
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (c === "\n") {
      line++;
      lineStart = i + 1;
      i++;
      continue;
    }
    if (stack.length && stack[stack.length - 1] === "`") {
      if (c === "\\") i += 2;
      else if (c === "`") { stack.pop(); i++; }
      else if (c === "$" && n === "{") { stack.push("{"); i += 2; }
      else if (c === "/" && n === "/" && /\s/.test(src[i - 1] ?? " ")) {
        const end = src.indexOf("\n", i);
        const text = src.slice(i, end < 0 ? undefined : end).replace(/`.*$/, "");
        out.push({ line, text, own: ownLine(i), template: true });
        i += text.length;
      } else i++;
      continue;
    }
    if (c === "}" && stack.length && stack[stack.length - 1] === "{") { stack.pop(); i++; continue; }
    if (c === "{" && stack.length) { stack.push("{"); i++; continue; }
    if (c === "`") { stack.push("`"); i++; continue; }
    if (c === '"' || c === "'") {
      i++;
      while (i < src.length && src[i] !== c && src[i] !== "\n") i += src[i] === "\\" ? 2 : 1;
      if (src[i] === c) i++;
      continue;
    }
    if (c === "/" && n === "/") {
      const end = src.indexOf("\n", i);
      out.push({ line, text: src.slice(i, end < 0 ? undefined : end), own: ownLine(i), template: false });
      i = end < 0 ? src.length : end;
      continue;
    }
    if (c === "/" && n === "*") {
      const end = src.indexOf("*/", i + 2);
      const body = src.slice(i, end < 0 ? undefined : end + 2);
      const own = ownLine(i);
      body.split("\n").forEach((t, k) => out.push({ line: line + k, text: t.trim(), own: own || k > 0, template: false }));
      const nl = body.split("\n").length - 1;
      if (nl) {
        line += nl;
        lineStart = i + body.lastIndexOf("\n") + 1;
      }
      i += body.length;
      continue;
    }
    if (c === "/" && REGEX_BEFORE.test(src.slice(lineStart, i).trimEnd())) {
      skipRegex();
      continue;
    }
    i++;
  }
  return out;
}

export function extract(src: string, file: string): Comment[] {
  const lines = src.split("\n");
  const nextCode = (from: number) => {
    for (let k = from; k < lines.length; k++) {
      if (lines[k]!.trim() && !/^\s*(\/\/|\/\*|\*)/.test(lines[k]!)) return lines[k]!.trim().slice(0, 140);
    }
    return "";
  };
  const items: Comment[] = [];
  let block: Comment | null = null;
  const flush = () => {
    if (!block) return;
    block.code = nextCode(block.endLine);
    items.push(block);
    block = null;
  };
  for (const c of scan(src)) {
    const kind = c.template ? "template" : "block";
    if (!c.own) {
      flush();
      items.push({ file, line: c.line + 1, endLine: c.line + 1, kind: c.template ? "template" : "trailing", text: c.text, code: lines[c.line]!.trim().slice(0, 160) });
    } else if (block && block.endLine === c.line && block.kind === kind) {
      block.text += "\n" + c.text;
      block.endLine = c.line + 1;
    } else {
      flush();
      block = { file, line: c.line + 1, endLine: c.line + 1, kind, text: c.text, code: "" };
    }
  }
  flush();
  return items;
}

export function extractRepo(repo: string): Comment[] {
  return sourceFiles(repo).flatMap((f) => extract(readFileSync(join(repo, f), "utf8"), f));
}

export function counts(comments: Comment[]): { files: Record<string, number>; timings: number } {
  const files: Record<string, number> = {};
  for (const c of comments) files[c.file] = (files[c.file] ?? 0) + 1;
  return { files: Object.fromEntries(Object.entries(files).sort()), timings: comments.filter((c) => TIMING.test(c.text)).length };
}

const cutsInLine = (c: Comment, line: string) => c.kind === "trailing" || (c.kind === "template" && !line.trim().startsWith("//"));

// The file's code with every comment and blank line gone: what a comment-only edit must leave unchanged.
export function codeOnly(src: string, file: string): string {
  const lines = src.split("\n");
  for (const c of extract(src, file).sort((a, b) => b.line - a.line)) {
    const l = lines[c.line - 1]!;
    if (cutsInLine(c, l)) lines[c.line - 1] = l.slice(0, l.lastIndexOf(c.text));
    else for (let k = c.line - 1; k < c.endLine; k++) lines[k] = "";
  }
  return lines.map((l) => l.trimEnd()).filter((l) => l.trim() !== "").join("\n");
}

// Files whose code differs from `ref` beyond comments and blank lines.
export function codeChangedSince(repo: string, ref: string): string[] {
  const git = (...a: string[]) => Bun.spawnSync(["git", ...a], { cwd: repo }).stdout.toString();
  return git("diff", "--name-only", ref, "--", "src", "tools", "test", "demos", "lab")
    .trim()
    .split("\n")
    .filter((f) => /\.(ts|mc)$/.test(f) && f !== "tools/comments.ts")
    .filter((f) => {
      const before = git("show", `${ref}:${f}`);
      const after = readFileSync(join(repo, f), "utf8");
      return codeOnly(before, f) !== codeOnly(after, f);
    });
}

// Removes the given comments. Each must still sit at its recorded line with the same text,
// or the file is left alone and named in the result.
export function deleteComments(repo: string, doomed: Comment[]): { removed: number; skipped: string[] } {
  const byFile = new Map<string, Comment[]>();
  for (const c of doomed) byFile.set(c.file, [...(byFile.get(c.file) ?? []), c]);
  let removed = 0;
  const skipped: string[] = [];
  for (const [file, list] of byFile) {
    const path = join(repo, file);
    const src = readFileSync(path, "utf8");
    const lines = src.split("\n");
    const current = new Set(extract(src, file).map((c) => `${c.line}:${c.text}`));
    const inPlace = (c: Comment) =>
      current.has(`${c.line}:${c.text}`) &&
      c.text.split("\n").every((t, k) => lines[c.line - 1 + k]?.includes(t.trim()));
    const stale = list.filter((c) => !inPlace(c));
    if (stale.length) {
      skipped.push(...stale.map((c) => `${file}:${c.line}`));
      continue;
    }
    for (const c of [...list].sort((a, b) => b.line - a.line)) {
      if (cutsInLine(c, lines[c.line - 1]!)) {
        const l = lines[c.line - 1]!;
        lines[c.line - 1] = l.slice(0, l.lastIndexOf(c.text)).trimEnd();
      } else {
        lines.splice(c.line - 1, c.endLine - c.line + 1);
        const before = lines[c.line - 2];
        const after = lines[c.line - 1];
        const blank = (s: string | undefined) => s !== undefined && s.trim() === "";
        if ((c.line === 1 || blank(before)) && (blank(after) || /^\s*[}\])]/.test(after ?? ""))) {
          lines.splice(c.line === 1 || !blank(before) ? c.line - 1 : c.line - 2, 1);
        }
      }
      removed++;
    }
    writeFileSync(path, lines.join("\n"));
  }
  return { removed, skipped };
}

if (import.meta.main) {
  const repo = join(import.meta.dir, "..");
  const del = process.argv.indexOf("--delete");
  if (del > 0) {
    const doomed = readFileSync(process.argv[del + 1]!, "utf8").trim().split("\n").map((l) => JSON.parse(l) as Comment);
    const r = deleteComments(repo, doomed);
    console.log(`removed ${r.removed}` + (r.skipped.length ? `; skipped (moved or changed): ${r.skipped.join(" ")}` : ""));
    process.exit(0);
  }
  const ver = process.argv.indexOf("--verify");
  if (ver > 0) {
    const changed = codeChangedSince(repo, process.argv[ver + 1] ?? "HEAD");
    console.log(changed.length ? `code changed beyond comments in: ${changed.join(" ")}` : "only comments changed");
    process.exit(changed.length ? 1 : 0);
  }
  const all = extractRepo(repo);
  if (process.argv.includes("--write-baseline")) {
    writeFileSync(join(repo, BASELINE), JSON.stringify(counts(all), null, 2) + "\n");
    console.log(`${BASELINE}: ${all.length} comments`);
  } else {
    for (const c of all) console.log(JSON.stringify(c));
  }
}
