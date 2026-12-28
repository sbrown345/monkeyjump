// bun demos/vitrine/faces.ts: copies the faces that bake.ts wrote into source/ to the TILES in devtools.js.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type Vec = [number, number, number];
interface Tile { kind: string; middle: Vec; halfRight: Vec; halfDown: Vec }

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const NUMBER = String.raw`(-?[0-9.]+(?:e-?\d+)?)`;

const source = (file: string) => readFileSync(join(import.meta.dir, "source", file), "utf8");
const vec = (of: (k: number) => number): Vec => [of(0), of(1), of(2)];

function encode(v: number): string {
  const n = Math.round(v * 1800) + 2048;
  if (n < 0 || n >= 4096) throw new Error(`${v} is too far from the middle for two letters`);
  return LETTERS[n >> 6]! + LETTERS[n & 63]!;
}

/** The atlas cells a face is cut into, by cell number. `layout` packs the first cell, how many there are and their size. */
function cut(cells: Tile[][], kind: string, corner: Vec, right: Vec, down: Vec, layout: number) {
  const wide = layout & 255, high = layout >> 8 & 255, across = (layout >> 16 & 3) + 1, rows = (layout >> 18 & 3) + 1;
  const halfRight = vec((k) => right[k]! * wide / 2), halfDown = vec((k) => down[k]! * high / 2);
  let cell = layout >>> 22;
  for (let j = 0; j < rows; j++) for (let i = 0; i < across; i++) {
    (cells[cell++] ??= []).push({ kind, middle: vec((k) => corner[k]! + 2 * halfRight[k]! * i + 2 * halfDown[k]! * j), halfRight, halfDown });
  }
}

function chest(): Tile[][] {
  const mc = source("Chest.mc"), cells: Tile[][] = [];
  const place = (code: string) => {
    const at = mc.indexOf(code);
    if (at < 0) throw new Error(`Chest.mc has no "${code}" any more, so its inside and lid can't be told apart`);
    return at;
  };
  const lid = place("function drawLid"), outside = place("part != BODY_INNER"), lidOutside = place("if (fz >= 0.0)");
  const along = (sum: string, axis: string) => [...sum.matchAll(new RegExp(String.raw`\b(?:${axis}) \* ${NUMBER}`, "g"))].reduce((t, m) => t + Number(m[1]), 0);
  const read = (sum: string): Vec => [along(sum, "ax"), along(sum, "ay|lay2"), along(sum, "az|laz2")];
  for (const { index, 1: args, 2: layout, 3: tint } of mc.matchAll(/otherMode\(dc, mode, (.*?), 0x([0-9a-f]+), 0x[0-9a-f]+, (\w+), outlines\)/g)) {
    const sums = args!.split(", "), kind = index > lid ? (index < lidOutside ? "L" : "l") : index > outside ? "o" : tint === "tint" ? "i" : "c";
    cut(cells, kind, read(sums[0]!), read(sums[3]!), read(sums[6]!), parseInt(layout!, 16));
  }
  return cells;
}

function models(): [string, Tile[][]][] {
  return source("Models.mc").split(/\nclass (?=\w+Mesh )/).slice(1).map((part) => {
    const cells: Tile[][] = [];
    for (const [, numbers, layout] of part.matchAll(/otherModeAt\(dc, mode, ax, ay, az, ad, bx, by, bz, bd, wx, wy, wz, dist, (.*?), 0x([0-9a-f]+), /g)) {
      const n = numbers!.split(",").map(Number);
      cut(cells, "o", vec((k) => n[k]!), vec((k) => n[3 + k]!), vec((k) => n[6 + k]!), parseInt(layout!, 16));
    }
    return [/initialize\("(\w+)"/.exec(part)![1]!, cells];
  });
}

const flat = ({ middle, halfRight, halfDown }: Tile) => [...middle, ...halfRight, ...halfDown];

const lines = [["Chest", chest()] as [string, Tile[][]], ...models()].map(([name, cells]) => {
  const text = Array.from(cells, (faces, cell) => {
    const first = faces?.[0];
    if (!first) throw new Error(`no face of ${name} uses cell ${cell}`);
    // A model's face that shows from both sides is in the source twice, once for each. The chest's repeats are its paint orders.
    const both = name !== "Chest" && faces.length > 1;
    return (both ? "b" : first.kind) + flat(first).map(encode).join("");
  }).join("");
  return `  ${name}: "${text}",`;
});

const file = join(import.meta.dir, "devtools.js"), tab = readFileSync(file, "utf8"), block = /const TILES = \{\n[^}]*\};/;
if (!block.test(tab)) throw new Error("devtools.js has no TILES to replace");
writeFileSync(file, tab.replace(block, () => `const TILES = {\n${lines.join("\n")}\n};`));
