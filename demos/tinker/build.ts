// bun build.ts                      compiles apps/*.js for the watch, and writes the barrel's tables from companion/api.ts
// bun build.ts dice.js dice.json    compiles one script, for an app of your own
import { readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { MANY, type Native, ONE } from "./companion/api.ts";
import { compile, ScriptError } from "./companion/compile.ts";

const HERE = import.meta.dir;
export const BUILT_IN = ["notes", "tic-tac-toe", "2048", "timer", "tally", "lights-out"];
const MADE = "Made by build.ts, so change that instead.";

const methodName = (kind: string, { name }: Native) => kind + name.split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w[0]!.toUpperCase() + w.slice(1)).join("");
const table = (fn: string, kind: string, natives: Native[]) => `    function ${fn}(n as Natives) as Array<Method> {
        return [
${natives.map((native) => `            n.method(:${methodName(kind, native)})`).join(",\n")}
        ] as Array<Method>;
    }`;

export function generated(): Record<string, string> {
  const programs = BUILT_IN.map((id) => compile(readFileSync(join(HERE, "apps", `${id}.js`), "utf8"), id).program);
  return {
    "barrel/source/Table.mc": `import Toybox.Lang;\n\n// ${MADE}\nmodule Tinker {\n${table("oneTable", "one", ONE)}\n\n${table("manyTable", "many", MANY)}\n}\n`,
    "source/BuiltIn.mc": `import Toybox.Lang;\n\n// ${MADE}\nfunction builtInPrograms() as Array<Lang.ResourceId> {\n    return [${programs.map((_, i) => `Rez.JsonData.Program${i}`).join(", ")}] as Array<Lang.ResourceId>;\n}\n`,
    "resources/apps/apps.xml": `<!-- ${MADE} -->\n<resources>\n    <jsonData id="Shelf" filename="shelf.json"/>\n${programs.map((_, i) => `    <jsonData id="Program${i}" filename="program${i}.json"/>`).join("\n")}\n</resources>\n`,
    "resources/apps/shelf.json": `${JSON.stringify(programs.map(({ id, name, color, icon }) => ({ id, name, color, icon })))}\n`,
    ...Object.fromEntries(programs.map((p, i) => [`resources/apps/program${i}.json`, `${JSON.stringify(p)}\n`])),
  };
}

if (import.meta.main) {
  const [script, out] = process.argv.slice(2);
  if (!script) for (const [path, text] of Object.entries(generated())) writeFileSync(join(HERE, path), text);
  else {
    if (!out) throw new Error("usage: bun build.ts [script.js program.json]");
    try {
      const { program, lines } = compile(readFileSync(script, "utf8"), basename(script, ".js"));
      writeFileSync(out, `${JSON.stringify(program)}\n`);
      console.log(`${program.name}: ${lines.length} instructions`);
    } catch (e) {
      if (!(e instanceof ScriptError)) throw e;
      console.error(`${script}:${e.line}: ${e.message}`);
      process.exit(1);
    }
  }
}
