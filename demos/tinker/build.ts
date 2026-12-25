// bun build.ts                      compiles apps/*/*.js for the watch, and writes the barrel's tables from companion/api.ts
// bun build.ts dice.js dice.json    compiles one script, for an app of your own
// bun build.ts check dice.js        runs its tests, looks for presses that break it, and says in English what it does
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { LANGUAGE, MANY, type Native, ONE } from "./companion/api.ts";
import { check, mistakes, passed, promises } from "./companion/check.ts";
import { compile, ScriptError } from "./companion/compile.ts";

const HERE = import.meta.dir;
const CATEGORIES = ["games", "puzzles", "words", "cards", "time", "lists", "health", "sport", "tools"];
const ON_THE_DESKTOP = ["notes", "tic-tac-toe", "2048", "timer", "tally", "lights-out"];
export const APPS = CATEGORIES.map((category) => ({ category, ids: readdirSync(join(HERE, "apps", category)).filter((f) => f.endsWith(".js")).map((f) => basename(f, ".js")).sort() }));
const MADE = "Made by build.ts, so change that instead.";

const methodName = (kind: string, { name }: Native) => kind + name.split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w[0]!.toUpperCase() + w.slice(1)).join("");
const table = (fn: string, kind: string, natives: Native[]) => `    function ${fn}(n as Natives) as Array<Method> {
        return [
${natives.map((native) => `            n.${native.home ? `${native.home}.` : ""}method(:${methodName(kind, native)})`).join(",\n")}
        ] as Array<Method>;
    }`;

const title = (word: string) => word[0]!.toUpperCase() + word.slice(1);
const json = (value: unknown) => `${JSON.stringify(value)}\n`;

export function generated(): Record<string, string> {
  const shelves = APPS.map(({ category, ids }) => ({
    category,
    apps: ids.map((id) => {
      const { program, about } = compile(readFileSync(join(HERE, "apps", category, `${id}.js`), "utf8"), id);
      if (!about) throw new Error(`apps/${category}/${id}.js: app({ about }) says what it is for`);
      return { file: id, program, about };
    }),
  }));
  const all = shelves.flatMap(({ apps }) => apps), rez = (i: number) => `App${i}`;
  const entry = ({ program: { id, name, color, icon } }: (typeof all)[number]) => ({ id, name, color, icon });
  const same = all.find(({ program }, i) => all.findIndex((a) => a.program.id === program.id) !== i);
  if (same) throw new Error(`two apps are called ${same.program.name}`);
  return {
    "barrel/source/Table.mc": `import Toybox.Lang;\n\n// ${MADE}\nmodule Tinker {\n    const LANGUAGE = ${LANGUAGE};\n\n${table("oneTable", "one", ONE)}\n\n${table("manyTable", "many", MANY)}\n}\n`,
    "source/BuiltIn.mc": `import Toybox.Lang;\n\n// ${MADE}\nfunction builtInPrograms() as Array<Lang.ResourceId> {\n    return [\n${all.map((_, i) => `        Rez.JsonData.${rez(i)}`).join(",\n")}\n    ] as Array<Lang.ResourceId>;\n}\n\nfunction storeCategories() as Array<[String, Lang.ResourceId]> {\n    return [\n${shelves.map(({ category }) => `        ["${title(category)}", Rez.JsonData.${title(category)}]`).join(",\n")}\n    ] as Array<[String, Lang.ResourceId]>;\n}\n`,
    "resources/apps/apps.xml": `<!-- ${MADE} -->\n<resources>\n    <jsonData id="Shelf" filename="shelf.json"/>\n    <jsonData id="Ids" filename="ids.json"/>\n${shelves.map(({ category }) => `    <jsonData id="${title(category)}" filename="store/${category}.json"/>`).join("\n")}\n${all.map(({ file }, i) => `    <jsonData id="${rez(i)}" filename="programs/${file}.json"/>`).join("\n")}\n</resources>\n`,
    "resources/apps/shelf.json": json(ON_THE_DESKTOP.map((file) => entry(all.find((a) => a.file === file)!))),
    "resources/apps/ids.json": json(all.map(({ program }) => program.id)),
    ...Object.fromEntries(shelves.map(({ category, apps }) => [`resources/apps/store/${category}.json`, json(apps.map((a) => ({ ...entry(a), about: a.about })))])),
    ...Object.fromEntries(all.map(({ file, program }) => [`resources/apps/programs/${file}.json`, json(program)])),
    "companion/gallery.ts": `// ${MADE}\n${shelves.flatMap(({ category, apps }) => apps.map(({ file }) => ({ category, file }))).map(({ category, file }, i) => `import app${i} from "../apps/${category}/${file}.js" with { type: "text" };`).join("\n")}\n\nexport const GALLERY = {\n${(() => { let i = 0; return shelves.map(({ category, apps }) => `  ${title(category)}: [${apps.map(() => `app${i++}`).join(", ")}],`).join("\n"); })()}\n};\n`,
  };
}

if (import.meta.main) {
  const [script, out] = process.argv.slice(2);
  if (!script) {
    const files = generated();
    rmSync(join(HERE, "resources/apps"), { recursive: true, force: true });
    for (const folder of ["programs", "store"]) mkdirSync(join(HERE, "resources/apps", folder), { recursive: true });
    for (const [path, text] of Object.entries(files)) writeFileSync(join(HERE, path), text);
  } else {
    if (!out) throw new Error("usage: bun build.ts [script.js program.json | check script.js]");
    try {
      if (script === "check") {
        const report = check(readFileSync(out, "utf8"));
        console.log(passed(report) ? promises(report) : mistakes(report));
        process.exit(passed(report) ? 0 : 1);
      }
      const { program, lines } = compile(readFileSync(script, "utf8"), basename(script, ".js"));
      writeFileSync(out, `${JSON.stringify(program)}\n`);
      console.log(`${program.name}: ${lines.length} instructions`);
    } catch (e) {
      if (!(e instanceof ScriptError)) throw e;
      console.error(`${script === "check" ? out : script}:${e.line}: ${e.message}`);
      process.exit(1);
    }
  }
}
