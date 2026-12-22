import type { Canvas } from "../../gfx/canvas.ts";
import type { Simulator } from "../../sim/sim.ts";
import type { Value } from "../../vm/values.ts";
import type { HeldBitmap } from "./bitmaps.ts";
import type { Action } from "../tape.ts";
import type { Overlay } from "./overlay.ts";
import type { Edit, Shot } from "./recorder.ts";
import type { Stepper } from "./stepper.ts";

export interface Tools {
  sim(): Simulator;
  shot(): Shot | null;
  held(): Map<Canvas, HeldBitmap>;
  files: Map<string, string[]>;
  edits: Map<number, Edit>;
  overlay: Overlay;
  stepper: Stepper;
  frozen(): boolean;
  freeze(on: boolean): void;
  redraw(): void;
  act(...action: Action): unknown;
  openSource(file: string, line: number): void;
  openLayers(canvas: Canvas | null): void;
  selected: Value;
}
