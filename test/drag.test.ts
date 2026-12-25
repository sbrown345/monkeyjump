import { expect, test } from "bun:test";
import { dragReport, dragRows, fitDrag } from "../src/lab/drag.ts";

const run2 = `#D begin t=783132034
#D h=inputFull l=heavy t=off n=58 ms=39.3 p50=39 p95=42 max=54 work=21.7 ev=2 evps=0.9 evms=0
#D h=inputFull l=heavy t=fast n=22 ms=162.5 p50=165 p95=169 max=174 work=22.3 ev=346 evps=91.1 evms=122
#D h=inputFull l=heavy t=still n=53 ms=42.1 p50=40 p95=55 max=57 work=22.0 ev=18 evps=7.8 evms=3
#D done`;

const row = (l: string, lp: string, t: string, ms: number, evps: number) =>
  `#D h=inputFull l=${l} lp=${lp} t=${t} n=40 ms=${ms} p50=${ms} p95=${ms} max=${ms} work=20.0 ev=1 evps=${evps} evms=0`;

test("a run without loop keys reads as requestUpdate rows and still fits the profile", () => {
  const rows = dragRows(run2);
  expect(rows.map((r) => r.lp)).toEqual(["ru", "ru", "ru"]);
  const fit = fitDrag(rows, 21.7)!;
  expect(fit["drag.event"]!.us).toBe(Math.round(((162.5 - 39.3) / ((91.1 * 162.5) / 1000)) * 1000));
  expect(fit["drag.moveInterval"]!.us).toBe(Math.round(1e6 / 91.1));
});

test("the fit ignores Timer loops and other loads; the verdict reads each dimension", () => {
  const log = [
    row("heavy", "ru", "off", 40, 0), row("heavy", "ru", "wiggle", 150, 90), row("heavy", "ru", "still", 42, 10),
    row("long", "ru", "off", 90, 0), row("long", "ru", "wiggle", 130, 40),
    row("heavy", "t100", "off", 100, 0), row("heavy", "t100", "wiggle", 100, 90), row("heavy", "t100", "still", 100, 10),
  ].join("\n");
  const rows = dragRows(log);
  expect(fitDrag(rows, 21.7)!["drag.event"]!.note).toContain("over 1 rows (heavy frames, requestUpdate loop, wiggle)");
  const report = dragReport(rows, []);
  expect(report).toContain("fewer: a long frame drops or merges events");
  expect(report).toContain("less: a Timer loop's idle time absorbs events");
});

test("a watch whose display hides the heavy frames is fitted from the long ones", () => {
  const rows = dragRows([
    row("heavy", "ru", "off", 38.9, 0), row("heavy", "ru", "fast", 60, 80), row("heavy", "ru", "still", 38.9, 10),
    row("long", "ru", "off", 100, 0), row("long", "ru", "fast", 150, 50), row("long", "ru", "still", 105, 8),
  ].join("\n"));
  const fit = fitDrag(rows, 38.9)!;
  expect(fit["drag.event"]!.us).toBe(Math.round(((150 - 100) / ((50 * 150) / 1000)) * 1000));
  expect(fit["drag.stillInterval"]!.us).toBe(125_000);
});
