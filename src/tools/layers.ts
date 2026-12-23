import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { encodePNG } from "../gfx/canvas.ts";
import { type Draw, type Patch, Recorder as DrawRecorder, stamp } from "../web/debug/recorder.ts";
import { render, resolvePath } from "../sim/debug.ts";
import type { Simulator } from "../sim/sim.ts";

export const SPLITS = ["fn", "line", "draw"] as const;
export type Split = (typeof SPLITS)[number];

const INDEX = "layers.json";
const UNFINISHED = /^unfinished-\d+$/;
const OPAQUE_BLACK = 0xff000000;
const MOST_MARGIN = 1000;

export interface LayerImage {
  draws: number;
  cpuMs: number;
  gpuMs: number;
  box: [x: number, y: number, width: number, height: number];
}

export interface LayerIndex {
  device: string;
  width: number;
  height: number;
  margin: number;
  round: boolean;
  fps: number;
  split: Split;
  images: { frame: number; watchMs: number; values: Record<string, number | string> }[];
  layers: { name: string; folder: string; source: string[]; calls: string[]; images: (LayerImage | null)[] }[];
  stacked: { worstChannel: number; pixelsOff: number };
}

interface Layer {
  key: string;
  folder: string;
  source: Set<string>;
  calls: Set<string>;
  images: (LayerImage | null)[];
}

interface Frame {
  n: number;
  atUs: number;
  draws: Draw[];
  px: Uint32Array;
  values: Record<string, number | string>;
}

export function parseMargin(text: string | undefined): number {
  const margin = Number(text ?? 0);
  if (!Number.isInteger(margin) || margin < 0 || margin > MOST_MARGIN) throw new Error(`--margin takes whole pixels, up to ${MOST_MARGIN} (got ${text})`);
  return margin;
}

export function parseSplit(text: string | undefined): Split {
  const split = SPLITS.find((s) => s === (text ?? "fn"));
  if (!split) throw new Error(`--by takes ${SPLITS.join(", ")} with --layers (got ${text})`);
  return split;
}

function claimFolder(dir: string) {
  if (!existsSync(dir)) return void mkdirSync(dir, { recursive: true });
  const index = join(dir, INDEX);
  if (!existsSync(index)) {
    const found = readdirSync(dir), unfinished = found.filter((name) => UNFINISHED.test(name));
    if (unfinished.length < found.length) throw new Error(`--layers: ${dir} has other files in it, so name a new folder`);
    for (const name of unfinished) rmSync(join(dir, name), { recursive: true, force: true });
    return;
  }
  const { layers } = JSON.parse(readFileSync(index, "utf8")) as LayerIndex;
  for (const { folder } of layers) if (/^\d+-[\w.-]+$/.test(folder)) rmSync(join(dir, folder), { recursive: true, force: true });
  rmSync(index);
}

const keyOf: Record<Split, (d: Draw, i: number) => string> = {
  fn: (d) => d.fn || d.call,
  line: (d) => `${d.fn || d.call}.${d.line}`,
  draw: (d, i) => `${String(i).padStart(3, "0")}.${d.fn || d.call}`,
};

const fileName = (image: number) => `${String(image).padStart(5, "0")}.png`;

export class LayerExport {
  private layers: Layer[] = [];
  private images: LayerIndex["images"] = [];
  private stacked = { worstChannel: 0, pixelsOff: 0 };
  private held: Frame | null = null;
  private draws: DrawRecorder;
  private serial = 0;
  private made = 0;
  private blank: Uint8Array;
  private margin: number;
  private wide: number;
  private tall: number;
  private startUs: number | undefined;
  private onFrame: Simulator["onFrame"];

  constructor(private sim: Simulator, private dir: string, private opts: { fps: number; split: Split; margin?: number; values: string[]; fromUs?: number; stopped: () => boolean }) {
    claimFolder(dir);
    this.margin = opts.margin ?? 0;
    this.wide = sim.screen.w + 2 * this.margin;
    this.tall = sim.screen.h + 2 * this.margin;
    this.blank = encodePNG(this.wide, this.tall, new Uint32Array(this.wide * this.tall), true);
    this.startUs = opts.fromUs;
    this.draws = new DrawRecorder(sim, new Map(), () => true, this.margin);
    this.onFrame = sim.onFrame;
    sim.onFrame = (startUs, endUs) => {
      this.onFrame?.(startUs, endUs);
      this.take(startUs);
    };
  }

  private take(atUs: number) {
    if (this.opts.stopped()) return;
    const shot = this.draws.latest;
    if (!shot || this.draws.serial === this.serial) throw new Error("--layers lost track of the app's drawing: leave out the overdraw step");
    this.serial = this.draws.serial;
    this.startUs ??= atUs;
    if (this.held) this.write(this.held, atUs);
    const values: Frame["values"] = {};
    for (const path of this.opts.values) {
      const value = this.read(path);
      if (value !== undefined) values[path] = value;
    }
    this.held = { n: shot.frame, atUs, draws: shot.screen.draws.filter((d) => !d.off && (d.touched || d.past)), px: shot.screen.canvas.px.slice(), values };
  }

  private read(path: string): number | string | undefined {
    try {
      const text = render(this.sim.vm, resolvePath(this.sim, path), 1), number = Number(text);
      return text !== "" && Number.isFinite(number) ? number : text;
    } catch {
      return undefined;
    }
  }

  private ticks(us: number) { return Math.round((us - this.startUs!) * this.opts.fps); }

  private write(frame: Frame, untilUs: number) {
    const until = this.ticks(untilUs), { w, h } = this.sim.screen, { margin, wide, tall } = this;
    let last = this.made;
    while (last * 1_000_000 < until) last++;
    if (last === this.made) return;
    const parts = this.split(frame.draws), stack = new Uint32Array(w * h).fill(OPAQUE_BLACK);
    const written = new Map<Layer, { png: Uint8Array; about: LayerImage }>();
    for (const { layer, draws } of parts) {
      const px = new Uint32Array(wide * tall), patches = draws.flatMap((d): Patch[] => [...(d.touched ? [d] : []), ...(d.past ? [d.past] : [])]);
      for (const { x, y, ...patch } of patches) stamp(px, wide, { ...patch, x: x + margin, y: y + margin });
      for (const d of draws) {
        stamp(stack, w, d);
        if (d.file) layer.source.add(`${basename(d.file)}:${d.line}`);
        layer.calls.add(d.call);
      }
      const x = Math.min(...patches.map((p) => p.x)), y = Math.min(...patches.map((p) => p.y));
      written.set(layer, {
        png: encodePNG(wide, tall, px, true),
        about: {
          draws: draws.length,
          cpuMs: draws.reduce((sum, d) => sum + d.cpuUs, 0) / 1000,
          gpuMs: draws.reduce((sum, d) => sum + d.gpuUs, 0) / 1000,
          box: [x, y, Math.max(...patches.map((p) => p.x + p.w)) - x, Math.max(...patches.map((p) => p.y + p.h)) - y],
        },
      });
    }
    this.compare(stack, frame.px);
    for (let i = this.made; i < last; i++) {
      this.images.push({ frame: frame.n, watchMs: frame.atUs / 1000, values: frame.values });
      for (const layer of this.layers) {
        const now = written.get(layer);
        layer.images.push(now?.about ?? null);
        writeFileSync(join(this.dir, layer.folder, fileName(i)), now?.png ?? this.blank);
      }
    }
    this.made = last;
  }

  private compare(stack: Uint32Array, px: Uint32Array) {
    let off = 0;
    for (let i = 0; i < px.length; i++) {
      const a = stack[i]!, b = px[i]!;
      const gap = Math.max(Math.abs((a >>> 16 & 255) - (b >>> 16 & 255)), Math.abs((a >>> 8 & 255) - (b >>> 8 & 255)), Math.abs((a & 255) - (b & 255)));
      if (!gap) continue;
      off++;
      if (gap > this.stacked.worstChannel) this.stacked.worstChannel = gap;
    }
    if (off > this.stacked.pixelsOff) this.stacked.pixelsOff = off;
  }

  // A function that draws, waits for another and draws again gets two layers, so that stacking them keeps the order.
  private split(draws: Draw[]) {
    const runs: { key: string; draws: Draw[] }[] = [];
    draws.forEach((d, i) => {
      const key = keyOf[this.opts.split](d, i), run = runs.at(-1);
      if (run?.key === key) run.draws.push(d);
      else runs.push({ key, draws: [d] });
    });
    let after = 0;
    return runs.map((run) => {
      let at = this.layers.findIndex((l, i) => i >= after && l.key === run.key);
      if (at < 0) {
        at = after;
        this.layers.splice(at, 0, this.addLayer(run.key));
      }
      after = at + 1;
      return { layer: this.layers[at]!, draws: run.draws };
    });
  }

  private addLayer(key: string): Layer {
    const folder = `unfinished-${this.layers.length}`;
    mkdirSync(join(this.dir, folder), { recursive: true });
    for (let i = 0; i < this.made; i++) writeFileSync(join(this.dir, folder, fileName(i)), this.blank);
    return { key, folder, source: new Set(), calls: new Set(), images: new Array<null>(this.made).fill(null) };
  }

  finish(sim: Simulator, endUs: number): LayerIndex {
    if (sim !== this.sim) throw new Error("--layers follows one launch: leave out steps that open the app again");
    this.draws.detach();
    this.sim.onFrame = this.onFrame;
    if (this.held) this.write(this.held, endUs);
    if (!this.images.length) throw new Error("--layers: the app drew nothing in the time recorded");
    const unread = this.opts.values.filter((path) => !this.images.some((image) => path in image.values));
    if (unread.length) throw new Error(`--values: nothing in the recording is called ${unread.join(" or ")} (mj run … "inspect view 2" lists what there is)`);
    const { profile } = this.sim, seen = new Map<string, number>();
    const layers = this.layers.map((layer, i) => {
      const count = (seen.get(layer.key) ?? 0) + 1;
      seen.set(layer.key, count);
      const name = count > 1 ? `${layer.key} ${count}` : layer.key;
      const folder = `${String(i + 1).padStart(2, "0")}-${name.replace(/[^\w.]+/g, "-")}`;
      renameSync(join(this.dir, layer.folder), join(this.dir, folder));
      return { name, folder, source: [...layer.source], calls: [...layer.calls], images: layer.images };
    });
    const index: LayerIndex = { device: profile.id, width: this.sim.screen.w, height: this.sim.screen.h, margin: this.margin, round: profile.round, fps: this.opts.fps, split: this.opts.split, images: this.images, layers, stacked: this.stacked };
    writeFileSync(join(this.dir, INDEX), JSON.stringify(index));
    return index;
  }
}
