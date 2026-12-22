import { expect, test } from "bun:test";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { burstResults, writeBurstAudio } from "../src/probe/burst.ts";

const start = (sounds: string, from = 0) => `#R audioBurst clips=6 cells=38 cellMs=40000${sounds} from=${from}`;

test("surviving generated sounds doesn't clear a crash with supplied ones", () => {
  const { generated, supplied } = burstResults([
    start(" sounds=supplied"), "#R audioBurst cell 0 begin a", "#R audioBurst cell 0 ok plays=1", "#R audioBurst cell 1 begin b",
    "#R audioBurst CRASHED (limit reached)", "#R audioBurst reached 1 (saved before the crash)",
    start(" sounds=generated"), "#R audioBurst cell 0 begin a", "#R audioBurst cell 0 ok plays=1", "#R audioBurst survived",
  ]);
  expect(supplied).toMatchObject({ cellsOk: 1, survived: false });
  expect(supplied!.crashedIn).toHaveLength(1);
  expect(generated).toMatchObject({ cellsOk: 1, crashedIn: [], survived: true });
});

test("a log from before sounds were recorded says so", () => {
  expect(Object.keys(burstResults([start(""), "#R audioBurst cell 0 begin a"]))).toEqual(["not logged"]);
});

test("no audio folder generates sounds, and an incomplete one fails before writing", () => {
  const project = mkdtempSync(join(tmpdir(), "mj-burst-")), empty = mkdtempSync(join(tmpdir(), "mj-clips-"));
  expect(() => writeBurstAudio(project, empty)).toThrow("music.wav or silence.wav or ds*.wav clips");
  expect(() => writeBurstAudio(project, join(empty, "nowhere"))).toThrow("unset MJ_RISK_AUDIO_DIR");
  expect(existsSync(join(project, "resources"))).toBe(false);
  expect(writeBurstAudio(project, "")).toEqual({ clips: 6, sounds: "generated" });
});
