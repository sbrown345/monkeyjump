import { afterAll, beforeAll, expect, test } from "bun:test";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCold } from "../src/build/build.ts";
import type { RepeatedRead } from "../src/lint/repeats.ts";
import type { Saving } from "../src/lint/savings.ts";
import { Session } from "../src/session.ts";
import { captureProfile } from "../src/tools/prof.ts";

const temp = mkdtempSync(join(tmpdir(), "mj-repeats-"));
const SOURCE = `
import Toybox.Application;
import Toybox.Lang;
import Toybox.WatchUi;

module Shared { var speed as Number = 3; }

class PerfLintApp extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new RepeatView()]; }
}

class RepeatView extends WatchUi.View {
    var same as Number = 1; var stored as Number = 1; var byCall as Number = 1;
    var byCallback as Number = 1; var merged as Number = 1; var cached as Number = 1; var total as Number = 0;
    function initialize() { View.initialize(); }
    function bump() as Void { byCall += 1; }
    function harmless() as Number { return 5; }
    function onUpdate(dc) {
        total = readsAgain(dc) + readsOnce(dc, method(:changed)) + loops();
        WatchUi.requestUpdate();
    }
    function tiny(n as Number) as Number { return n + 1; }
    function loops() as Number {
        var sum = 0;
        for (var i = 0; i < 20; i++) { sum += tiny(cached); }
        if (sum < 0) { for (var i = 0; i < 20; i++) { sum += merged; } }
        return sum;
    }
    function changed() as Void { byCallback += 1; }
    function readsAgain(dc) as Number {
        var a = same * 2;
        dc.clear();
        a += harmless();
        a += same + Shared.speed;
        if (a > 0) { a += same; }
        return a + Shared.speed;
    }
    function readsOnce(dc, callback as Method) as Number {
        var a = stored;
        stored = a + 1;
        a += stored + byCall;
        bump();
        a += byCall + byCallback;
        callback.invoke();
        a += byCallback;
        if (a % 2 == 0) { a += merged; }
        a += merged;
        var kept = cached;
        return a + kept + kept;
    }
}
`;
let repeats: RepeatedRead[], savings: Saving[];

beforeAll(() => {
  const app = join(temp, "app"), prg = join(temp, "Repeats.prg");
  cpSync(join(import.meta.dir, "../fixtures/perflint"), app, { recursive: true });
  writeFileSync(join(app, "source/PerfLintApp.mc"), SOURCE);
  const built = buildCold(app, { out: prg });
  if (!built.ok) throw new Error(built.raw);
  const report = captureProfile(new Session(prg).start(), { script: "wait 1s", frames: 1 });
  repeats = report.repeatedReads();
  savings = report.possibleSavings();
}, 120_000);

afterAll(() => rmSync(temp, { recursive: true, force: true }));

const lineOf = (text: string) => SOURCE.split("\n").findIndex((line) => line.includes(text)) + 1;

test("a field read again with nothing written in between is reported with its lines and cost", () => {
  const same = repeats.find((r) => r.name === "same")!;
  expect(same).toMatchObject({ function: "RepeatView.readsAgain", file: "source/PerfLintApp.mc", lines: [lineOf("same + Shared"), lineOf("a += same; }")] });
  expect(same.msPerFrame).toBeGreaterThan(0);
  expect(repeats.map((r) => r.name)).toContain("Shared.speed");
});

test("a read isn't reported after a store, a call that writes the field, a callback, or on one branch only", () => {
  expect(repeats.filter((r) => r.function === "RepeatView.readsOnce")).toEqual([]);
});

test("a field read in a loop and a small function's calls are priced by how often they ran, dearest first", () => {
  const read = savings.find((s) => s.kind === "field-read" && s.name === "cached")!;
  expect(read).toMatchObject({ function: "RepeatView.loops", file: "source/PerfLintApp.mc", lines: [lineOf("tiny(cached)")] });
  const once = repeats.find((r) => r.name === "Shared.speed")!.msPerFrame;
  expect(read.msPerFrame).toBeGreaterThan(5 * once);
  const calls = savings.find((s) => s.kind === "small-function" && s.function === "RepeatView.tiny")!;
  expect(calls.msPerFrame).toBeGreaterThan(read.msPerFrame);
  expect(savings.map((s) => s.msPerFrame)).toEqual(savings.map((s) => s.msPerFrame).sort((a, b) => b - a));
});

test("a loop that didn't run isn't suggested", () => {
  expect(savings.filter((s) => s.name === "merged")).toEqual([]);
});
