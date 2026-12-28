import { expect, test } from "bun:test";
import { fitCosts, parseProbeLog } from "../src/probe/fit.ts";
import { costOf } from "../src/sim/profile.ts";

const sample = (pixels: number, first: string, format = "jpg") =>
  `#A frameBank format=${format} pixels=${pixels} load=1,1,2,1,1 first=${first} repeat=1,1,1,1,2 gaps=22,22,22,22,22,22,22,22,22`;

const quarter = sample(10000, "3,4,4,3,23");
const half = sample(40000, "11,11,10,11,11");
const full = sample(160000, "36,36,35,36,159");

function jpegCost(rows: string[], end = "#I done") {
  const log = parseProbeLog(["#I start build abc", ...rows, end].join("\n"));
  return fitCosts(log, new Map(), { screen: { width: 400, height: 400 } }).costs["Resource.decodeJpeg"];
}

test("fresh JPEG cost subtracts the warm draw and ignores music, controls and a single stall", () => {
  const c = jpegCost([quarter, half, sample(160000, "99,99,99,99,99", "plain"), full, sample(160000, "47,47,47,47,47", "music")]);
  expect(c?.source).toBe("watch");
  expect(c?.curve).toEqual([[10000, 3000], [40000, 10000], [160000, 35000]]);
  expect(costOf(c!, { pixels: 100000 })).toBe(22500);
});

test("missing, corrupt and mixed-sized frame samples cannot calibrate JPEG decoding", () => {
  expect(jpegCost([])).toBeUndefined();
  expect(jpegCost([quarter, half])).toBeUndefined();
  expect(jpegCost([quarter, half, full], "")).toBeUndefined();
  expect(jpegCost([quarter, half, half, full])).toBeUndefined();
  for (const first of ["36,36,,36,36", "36,36,-1,36,36", "36,36,36", "36,36,z,36,36"]) {
    expect(jpegCost([quarter, half, sample(160000, first)])).toBeUndefined();
  }
  expect(jpegCost([quarter, half, full.replace("160000", "90000")])).toBeUndefined();
  expect(jpegCost([quarter, half, full.replace("repeat=1", "repeat=")])).toBeUndefined();
});
