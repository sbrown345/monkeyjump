import { CONSTANTS, EVENTS, MANY, ONE } from "./api.ts";

const WORDS = new Set("let const function return if else for of in while do switch case default break continue true false null undefined typeof".split(" "));
const KNOWN = new Set([...ONE, ...MANY].map((n) => n.name.split(".")[0]).filter(Boolean).concat("app", "W", "H", "Math", ...Object.keys(CONSTANTS)));
const TOKENS = /(\/\/.*|\/\*[\s\S]*?(?:\*\/|$))|("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|`(?:\\.|[^`\\])*`?)|\b(\d[\w.]*)|([A-Za-z_$][\w$]*)/g;

export interface Piece { text: string; as: "" | "comment" | "text" | "number" | "word" | "known" | "event" }

export function pieces(source: string): Piece[] {
  const out: Piece[] = [];
  let at = 0;
  for (const m of source.matchAll(TOKENS)) {
    if (m.index > at) out.push({ text: source.slice(at, m.index), as: "" });
    const name = m[4];
    out.push({ text: m[0], as: m[1] ? "comment" : m[2] ? "text" : m[3] ? "number" : WORDS.has(name!) ? "word" : Object.hasOwn(EVENTS, name!) ? "event" : KNOWN.has(name!) && source[m.index - 1] !== "." ? "known" : "" });
    at = m.index + m[0].length;
  }
  if (at < source.length) out.push({ text: source.slice(at), as: "" });
  return out;
}

export function piecesByLine(source: string): Piece[][] {
  const lines: Piece[][] = [[]];
  for (const { text, as } of pieces(source)) text.split("\n").forEach((part, i) => {
    if (i) lines.push([]);
    if (part) lines.at(-1)!.push({ text: part, as });
  });
  return lines;
}
