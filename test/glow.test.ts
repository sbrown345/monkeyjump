import { beforeAll, describe, expect, test } from "bun:test";
import { buildCold } from "../src/build/build.ts";
import { analyseGlow, GLOW_DIR, GLOW_PRG, glowReport, parseGlowLog, type Film, type GlowRun } from "../src/lab/glow.ts";
import { Session } from "../src/session.ts";
import { DEFAULT_DEVICE } from "../src/sim/profile.ts";

const FPS = 10;
const SHRINK = 3;
const MARGIN = 20;
const LEAD_IN_FRAMES = 13;
const WHITE_IN_CAMERA = 220;

type Camera = (panelLight: number, litShare: number, frame: number) => number;

function filmOffCentre(device: string, camera: Camera): { film: Film; run: GlowRun } {
  const s = new Session(GLOW_PRG, { deviceId: device }).start();
  s.run("wait 500ms");
  const frames: Uint8Array[] = [];
  let width = 0, height = 0;
  const shoot = () => {
    const shot = s.sim.screenshot();
    width = Math.floor(shot.w / SHRINK) + MARGIN;
    height = Math.floor(shot.h / SHRINK) + MARGIN;
    const light = new Float64Array(width * height);
    for (let y = 0; y < height - MARGIN; y++) for (let x = 0; x < width - MARGIN; x++) {
      const c = shot.px[y * SHRINK * shot.w + x * SHRINK]!;
      const linear = (v: number) => (v / 255) ** 2.2;
      light[(y + MARGIN) * width + x] = 0.299 * linear((c >> 16) & 255) + 0.587 * linear((c >> 8) & 255) + 0.114 * linear(c & 255);
    }
    const litShare = light.reduce((a, b) => a + b, 0) / ((width - MARGIN) * (height - MARGIN));
    frames.push(Uint8Array.from(light, (l) => Math.min(255, WHITE_IN_CAMERA * camera(l, litShare, frames.length) ** 0.5)));
  };
  for (let i = 0; i < LEAD_IN_FRAMES; i++) shoot();
  s.run("press enter");
  while (!s.sim.log.some((l) => l.text.startsWith("#G done")) && frames.length < 600) {
    s.sim.runFor(1000 / FPS);
    shoot();
  }
  for (let i = 0; i < 10; i++) shoot();
  expect(s.sim.crash).toBeNull();
  return { film: { width, height, fps: FPS, lumaFrames: frames }, run: parseGlowLog(s.sim.log.map((l) => l.text).join("\n"))! };
}

const lightAt = (r: ReturnType<typeof analyseGlow>, step: string) => r.readings.find((x) => x.step === step)!.lightPercent;

beforeAll(() => {
  const r = buildCold(GLOW_DIR, { out: GLOW_PRG });
  if (!r.ok) throw new Error(r.raw);
}, 120_000);

describe("MJ Glow", () => {
  test("a steady panel reads the same however much is lit, and the film run stays under the watch's one-minute limit", () => {
    const { film, run } = filmOffCentre(DEFAULT_DEVICE, (l) => l);
    const r = analyseGlow(film, run);
    for (const x of r.readings) expect(x.lightPercent).toBeGreaterThan(97);
    expect(r.driftPercent).toBeLessThan(1);
    expect(glowReport(r)).toContain("No boost");
    expect(run.steps.at(-1)!.atMs + run.stepMs).toBeLessThan(50_000);
  });

  test("a panel that dims with the lit area reads back the dimming it was given", () => {
    const { film, run } = filmOffCentre(DEFAULT_DEVICE, (l, lit) => l * (1 - 0.5 * lit));
    const r = analyseGlow(film, run);
    expect(Math.abs(lightAt(r, "white100") - 64)).toBeLessThan(6);
    expect(lightAt(r, "white10")).toBeGreaterThan(lightAt(r, "white50"));
    expect(lightAt(r, "white50")).toBeGreaterThan(lightAt(r, "white100"));
    expect(glowReport(r)).toContain("Small shapes are brighter");
  });

  test("an overexposed film is refused, a drifting one is flagged, and a film without the run isn't read", () => {
    const bright = filmOffCentre(DEFAULT_DEVICE, (l) => l * 2);
    expect(() => analyseGlow(bright.film, bright.run)).toThrow("overexposed");
    const drifting = filmOffCentre(DEFAULT_DEVICE, (l, _lit, frame) => l * (1 - frame / 1500));
    expect(glowReport(analyseGlow(drifting.film, drifting.run))).toContain("NOT RELIABLE");
    const short = { ...drifting.film, lumaFrames: drifting.film.lumaFrames.slice(0, 200) };
    expect(() => analyseGlow(short, drifting.run)).toThrow("whole MJ Glow run");
  });
});
