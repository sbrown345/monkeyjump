import { expect, test } from "bun:test";
import { Session } from "../src/session.ts";
import { MEASURED_DEVICE } from "../src/sim/profile.ts";
import { sharedPrg } from "./fixtures.ts";

const LEFT = 105, RED = 0, GREEN = 8, BLUE = 14;
const EVERY_STEP = Array.from({ length: 32 }, (_, i) => i);

/** What the fenix 9 Pro (firmware 8.26) showed of You Hid It Well's test card, screenshot 2027-01-02-09-00-59, in steps of 8. */
const WATCH_TIMES = {
  red: [0, 0, 1, 1, 2, 3, 3, 4, 5, 5, 6, 6, 7, 8, 8, 9, 10, 10, 11, 11, 12, 13, 13, 14, 15, 15, 16, 16, 17, 18, 18, 19],
  green: [0, 0, 1, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15],
  blue: [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 5, 5, 5, 6, 6, 6, 7, 7, 7, 8, 8, 9, 9, 9, 10, 10, 10, 11],
};
/** The watch's green 1 at step 2 is 0 in mj, the one step of 96 its rule doesn't give. */
const MJ_TIMES = { ...WATCH_TIMES, green: WATCH_TIMES.green.with(2, 0) };

test("an opaque PNG and a buffer with one bit of alpha keep 5 bits a channel, and multiply works on those", () => {
  const s = new Session(sharedPrg("fixtures/fivebits"), { deviceId: MEASURED_DEVICE, logFile: false }).start();
  s.run("wait 200ms");
  const shown = s.sim.screen.quantised(s.sim.profile.channelBits);
  const steps = (y: number, shift: number, bits: number) => EVERY_STEP.map((step) => {
    const levels = new Set(Array.from({ length: 8 }, (_, i) => ((shown.get(LEFT + step * 8 + i, y) >>> shift) & 255) >>> (8 - bits)));
    expect(levels.size).toBe(1);
    return [...levels][0]!;
  });
  expect(steps(88 + GREEN, 8, 6)).toEqual(EVERY_STEP.map((step) => step * 2));
  expect(steps(136 + GREEN, 8, 5)).toEqual(EVERY_STEP);
  expect({ red: steps(160 + RED, 16, 5), green: steps(160 + GREEN, 8, 5), blue: steps(160 + BLUE, 0, 5) }).toEqual(MJ_TIMES);
});
