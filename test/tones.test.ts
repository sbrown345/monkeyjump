import { expect, test } from "bun:test";
import { analyseTones, TONE_COUNT, TONE_END, TONE_FIRST_MS, TONE_MARKER, TONE_SLOT_MS } from "../src/probe/tones.ts";
import { mixSoundtrack, TONE_NOTES, type Note, type SoundEvent } from "../src/sim/sound.ts";

test("the tone page's recording comes back as each tone's notes", () => {
  const startUs = 1_300_000;
  const tone = (atMs: number, notes: Note[]): SoundEvent => ({ atUs: startUs + atMs * 1000, kind: "tone", notes, muted: false });
  const events: SoundEvent[] = [
    tone(0, [TONE_MARKER]),
    ...Array.from({ length: TONE_COUNT }, (_, i) => tone(TONE_FIRST_MS + i * TONE_SLOT_MS + 37, TONE_NOTES[i]!)),
    tone(TONE_FIRST_MS + TONE_COUNT * TONE_SLOT_MS, TONE_END),
  ];
  const rate = 48000;
  const samples = mixSoundtrack(events, 0, startUs + (TONE_FIRST_MS + (TONE_COUNT + 1) * TONE_SLOT_MS) * 1000, () => null, rate);
  let seed = 7;
  for (let i = 0; i < samples.length; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    samples[i]! += ((seed / 0x7fffffff) - 0.5) * 0.01;
  }
  const cap = analyseTones({ rate, samples });
  expect(cap.markerAtMs).toBeCloseTo(startUs / 1000, -1);
  const close = (got: Note[], want: Note[]) => {
    expect(got.length).toBe(want.length);
    got.forEach((n, k) => {
      const w = want[k]!;
      if (w.hz === 0) expect(n.hz).toBe(0);
      else expect(Math.abs(n.hz - w.hz) / w.hz).toBeLessThan(0.03);
      expect(Math.abs(n.ms - w.ms)).toBeLessThanOrEqual(20);
    });
  };
  cap.tones.forEach((notes, i) => close(notes, TONE_NOTES[i]!));
  close(cap.end, TONE_END);
});

test("a silent recording finds no tone run", () => {
  expect(analyseTones({ rate: 48000, samples: new Float32Array(48000 * 5) }).markerAtMs).toBeNull();
});
