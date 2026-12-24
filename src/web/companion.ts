import { realpathSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, extname, relative, sep } from "node:path";
import type { Companion } from "./settings.ts";

const LOADERS = { ".ts": "ts", ".js": "js", ".json": "json", ".css": "text", ".txt": "text", ".md": "text" } as const;
// Bun runs a file imported with { type: "macro" } while it bundles, and exporting somebody's app mustn't run their code here.
const AS_TEXT = 'with { type: "text" }';
const TEXT_IMPORT = new RegExp(`from\\s*["\']([^"\'\\n]+)["\'] ${AS_TEXT}`, "g");
const IMPORT_ATTRIBUTES = /\b(?:with|assert)(?:\s|\/\*[\s\S]*?\*\/|\/\/.*)*\{/;

export async function companionScript({ entry, home }: Companion): Promise<string> {
  const wrong: string[] = [], asText = new Set<string>();
  const built = await Bun.build({
    entrypoints: [entry],
    target: "browser",
    format: "esm",
    minify: true,
    throw: false,
    plugins: [{
      name: "files of the app",
      setup(build) {
        build.onResolve({ filter: /.*/ }, ({ path, importer }) => {
          if (!importer) return { path: entry };
          const refuse = (why: string): never => { wrong.push(`${relative(home, importer)} imports ${path}, ${why}`); throw new Error(wrong.at(-1)); };
          if (!/^\.\.?\//.test(path)) refuse("which isn't a file of the app: the page can hold only those");
          let file = "";
          try { file = realpathSync(Bun.resolveSync(path, dirname(importer))); } catch { refuse("and there is no such file"); }
          return file.startsWith(home + sep) ? { path: file } : refuse("which is outside the app's folder");
        });
        build.onLoad({ filter: /.*/ }, async ({ path }) => {
          const loader = asText.has(path) ? "text" : LOADERS[extname(path) as keyof typeof LOADERS], contents = await readFile(path, "utf8");
          const refuse = (why: string): never => { wrong.push(`${relative(home, path)} ${why}`); throw new Error(wrong.at(-1)); };
          if (!loader) refuse(`can't go in the page: it takes ${Object.keys(LOADERS).join(", ")} files`);
          if ((loader === "ts" || loader === "js") && IMPORT_ATTRIBUTES.test(contents.replaceAll(AS_TEXT, ""))) refuse(`has "with {" or "assert {" in it, which an import could use to run code during the export. Only ${AS_TEXT} is allowed`);
          // Bun doesn't pass the import's type on to a plugin.
          for (const [, file] of contents.matchAll(TEXT_IMPORT)) try { asText.add(realpathSync(Bun.resolveSync(file!, dirname(path)))); } catch { /* onResolve says so */ }
          return { contents, loader };
        });
      },
    }],
  });
  if (!built.success) throw new Error(`the companion didn't build: ${wrong[0] ?? built.logs.join("\n")}`);
  return built.outputs[0]!.text();
}
