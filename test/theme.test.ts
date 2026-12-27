import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { COLORS, SLIME_SHAPES } from "../src/web/theme.ts";

const ROOT = join(import.meta.dir, ".."), read = (path: string) => readFileSync(join(ROOT, path), "utf8");

test("the logo and MJ Link, which can't import the theme, match it", () => {
  for (const path of ["assets/icon.svg", "controller/resources/drawables/slime.svg"]) for (const shape of SLIME_SHAPES) expect(read(path)).toContain(shape);
  const app = read("controller/source/LinkApp.mc");
  for (const name of ["night", "slime", "text", "quiet"] as const) expect(app).toContain(`const ${name.toUpperCase()} = 0x${COLORS[name].slice(1).toUpperCase()};`);
});

test("only the theme spells out its colours", () => {
  const files = readdirSync(join(ROOT, "src"), { recursive: true, encoding: "utf8" }).filter((path) => /\.(ts|css|html)$/.test(path) && path !== join("web", "theme.ts"));
  const copies = files.filter((path) => Object.values(COLORS).some((color) => read(join("src", path)).toLowerCase().includes(color)));
  expect(copies).toEqual([]);
});

test("the play page and DevTools use only colours that exist", () => {
  const setByThePage = read("src/web/page.html") + read("src/web/debug/debugger.ts");
  for (const [path, others] of [["src/web/play-page.html", ""], ["src/web/debug/debugger.css", setByThePage]] as const) {
    const css = read(path), missing = [...css.matchAll(/var\((--[\w-]+)\)/g)].map(([, name]) => name!).filter((name) => !(name.slice(2) in COLORS) && !(css + others).includes(name + (others ? "" : ":")));
    expect({ path, missing: [...new Set(missing)] }).toEqual({ path, missing: [] });
  }
});
