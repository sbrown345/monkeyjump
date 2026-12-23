// bun run test [bun test arguments]: builds the shared apps, then runs the test files in parallel.
import { mkdirSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { ensureDevKey } from "../src/build/keys.ts";
import { isBuilt, SHARED_APPS } from "./fixtures.ts";

const ROOT = join(import.meta.dir, "..");
const CORES = availableParallelism();
// Past 16 the files slow each other down: 68 s with 16 and 79 s with 32, on 32 cores.
const TEST_WORKERS = Math.min(16, CORES);
// Each build is a JVM that uses several cores.
const BUILDERS = Math.min(8, Math.ceil(CORES / 2));

ensureDevKey();
const stale = SHARED_APPS.filter((app) => !isBuilt(app));
await Promise.all(Array.from({ length: BUILDERS }, async () => {
  for (let app = stale.shift(); app; app = stale.shift()) {
    const build = Bun.spawn([process.execPath, join(import.meta.dir, "fixtures.ts"), app], { stdout: "inherit", stderr: "inherit" });
    if ((await build.exited) !== 0) process.exit(1);
  }
}));

// Only to stop a hung test: a build that takes 3 s alone can take 30 s on a busy machine.
const TEST_TIMEOUT_MS = 120_000;
const cache = join(ROOT, ".cache");
mkdirSync(cache, { recursive: true });
const tests = Bun.spawn([process.execPath, "test", `--timeout=${TEST_TIMEOUT_MS}`, `--parallel=${TEST_WORKERS}`, `--timings=${join(cache, "test-timings.json")}`, "--update-timings", ...process.argv.slice(2)], { cwd: ROOT, stdio: ["inherit", "inherit", "inherit"] });
process.exit(await tests.exited);
