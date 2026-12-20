import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { buildAsync } from "../../src/build/build.ts";

const builds = {
  debug: { release: false, out: "bin/Mirage2Debug.prg", jungle: "monkey.jungle" },
  release: { release: true, out: "bin/release/Mirage2.prg", jungle: "release.jungle" },
};

const mode = process.argv[2] ?? "both";
if (mode !== "debug" && mode !== "release" && mode !== "both") {
  throw new Error("usage: bun demos/mirage2/build.ts [debug|release|both]");
}

const root = import.meta.dir;
for (const build of mode === "both" ? [builds.debug, builds.release] : [builds[mode]]) {
  const out = join(root, build.out);
  mkdirSync(dirname(out), { recursive: true });
  const result = await buildAsync(root, { release: build.release, out, jungle: join(root, build.jungle) });
  if (!result.ok) {
    console.error(result.raw);
    process.exit(1);
  }
  console.log(`built ${out}`);
}
