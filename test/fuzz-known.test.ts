import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BENCHES } from "../src/lab/benches.ts";
import { benchSources, ROOT } from "../src/probe/gen.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";
import { differsOnlyInNanSign, diffWithGarmin } from "../src/tools/diff.ts";
import { expectedLine } from "../src/tools/fuzzwatch.ts";
import { mustFinish } from "../src/tools/probe.ts";
import { sharedPrg } from "./fixtures.ts";

test("only a NaN's sign, and the padding it takes, counts as Garmin's -nan", () => {
  expect(differsOnlyInNanSign("Double -nan", "Double nan")).toBe(true);
  expect(differsOnlyInNanSign("[    -nan][1]", "[     nan][1]")).toBe(true);
  expect(differsOnlyInNanSign("    -NAN", "     NAN")).toBe(true);
  expect(differsOnlyInNanSign("    -nan", "    +nan")).toBe(true);
  expect(differsOnlyInNanSign("[-nan, 1]", "[nan, 2]")).toBe(false);
  expect(differsOnlyInNanSign("nan", "0")).toBe(false);
  expect(differsOnlyInNanSign("nan", "nan")).toBe(false);
  expect(differsOnlyInNanSign("nan", "-nan")).toBe(false);
});

test("mj diff counts -nan as known, and still reports a line that differs in more", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mj-nan-"));
  try {
    const prg = sharedPrg("fixtures/semantics"), garminFrom = join(dir, "garmin.txt"), o = { device: DEFAULT_DEVICE, secs: 1, garminFrom };
    writeFileSync(garminFrom, "nothing yet");
    const said = (await diffWithGarmin(prg, o)).mj, at = said.indexOf("fmt.nan = nan");
    expect(at).toBeGreaterThan(-1);
    writeFileSync(garminFrom, said.with(at, "fmt.nan = -nan").join("\n"));
    const known = await diffWithGarmin(prg, o);
    expect([known.outcome, known.diffs.length]).toEqual(["identical", 1]);
    expect(known.diffs[0]).toContain("nanSign");
    writeFileSync(garminFrom, said.with(at, "fmt.nan = -nan!").join("\n"));
    expect((await diffWithGarmin(prg, o)).outcome).toBe("differ");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 30_000);

test("the watch stage expects the watch's own line, then mj's where the watch is known to differ, then Garmin's", () => {
  const cal = { skip: [], garmin: { 1: "1 Float -nan", 2: "2 Number -2147483648", 3: "3 Number 7", 4: "4 Number 7" }, ours: { 1: "1 Float nan", 2: "2 Number 0", 3: "3 Number 8", 4: "4 Number 7" }, known: [2] };
  expect([1, 2, 3, 4].map((id) => expectedLine(cal, { 4: "4 Number 9" }, id))).toEqual(["1 Float nan", "2 Number 0", "3 Number 7", "4 Number 9"]);
});

const FUZZ = BENCHES.find((b) => b.id === "fuzz")!;

test("the default watch's fuzz stage is the file mj fuzz watch wrote, checksums included", () => {
  expect(benchSources(FUZZ, DEFAULT_DEVICE)).toEqual([readFileSync(join(ROOT, FUZZ.source), "utf8")]);
});

test("a stage that crashes in the simulator names the crash", () => {
  const crash = { kind: "Symbol Not Found Error", detail: "Could not find symbol 'abs'", stack: ["fwGrid1Call() FuzzWatch.mc:337"], atMs: 0, during: "timer" };
  expect(() => mustFinish({ crash, log: [] }, "#B all done", "the benches")).toThrow("the benches crashed in the simulator: Symbol Not Found Error: Could not find symbol 'abs' (fwGrid1Call() FuzzWatch.mc:337)");
  expect(() => mustFinish({ crash: null, log: [] }, "#B all done", "the benches")).toThrow("the benches did not finish in the simulator");
});
