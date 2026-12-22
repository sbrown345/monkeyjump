import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Canvas } from "../src/gfx/canvas.ts";
import { Session } from "../src/session.ts";
import { bitmapOf } from "../src/toybox/graphics.ts";
import { MFloat, MObj, type Value } from "../src/vm/values.ts";

const root = join(import.meta.dir, "..");
const out = join(root, "out/graphics/frames");
const only = process.argv.slice(2);

class Clip {
  private frames: Uint32Array[] = [];
  private times: number[] = [];
  readonly notes: number[][] = [];
  private size: [number, number] = [0, 0];
  constructor(private name: string) {}
  add(canvas: Canvas, clock = 0) {
    this.size = [canvas.w, canvas.h];
    this.frames.push(canvas.px.slice());
    this.times.push(clock);
  }
  save() {
    const [w, h] = this.size;
    const all = new Uint32Array(w * h * this.frames.length);
    this.frames.forEach((f, i) => all.set(f, i * w * h));
    writeFileSync(join(out, this.name + ".argb"), all);
    writeFileSync(join(out, this.name + ".json"), JSON.stringify({ w, h, times: this.times, notes: this.notes }));
  }
}

function scalar(value: Value | undefined) {
  if (typeof value === "number") return value;
  if (value instanceof MFloat) return value.v;
  throw new Error("expected a number, got " + String(value));
}

class App {
  readonly session: Session;
  readonly view: MObj;
  constructor(prg: string, private cls: string, ready: string) {
    this.session = new Session(join(root, "demos", prg));
    this.session.start();
    this.session.run(ready);
    this.view = this.session.sim.views.at(-1)!.view as MObj;
  }
  private id(name: string) {
    const { vm } = this.session.sim;
    const hidden = vm.idOf(`<globals/${this.cls}/<>${name}>`);
    return vm.member(this.view, hidden) === undefined ? vm.idOf(name) : hidden;
  }
  get(name: string): Value {
    const value = this.session.sim.vm.member(this.view, this.id(name));
    if (value === undefined) throw new Error(`${this.cls} has no field ${name}`);
    return value;
  }
  set(name: string, value: Value) {
    this.session.sim.vm.setMember(this.view, this.id(name), value);
  }
  number(name: string) {
    return scalar(this.get(name));
  }
  float(name: string, value: number) {
    this.set(name, new MFloat(value));
  }
  list(name: string): Value[] {
    const v = this.get(name);
    if (!Array.isArray(v)) throw new Error(`${name} isn't an array`);
    return v;
  }
  step() {
    this.session.run("frames 1");
    return this.session.sim.screenshot();
  }
  record(clip: Clip, frames: number, before: (i: number) => void = () => {}) {
    for (let i = 0; i < frames; i++) {
      before(i);
      clip.add(this.step(), this.session.sim.clock);
    }
  }
}

function paint(bitmap: Value, colour: (argb: number) => number) {
  const { canvas } = bitmapOf(bitmap);
  for (let i = 0; i < canvas.px.length; i++) canvas.px[i] = colour(canvas.px[i]!) >>> 0;
  canvas.version++;
}

function blankEveryDraw(bitmap: Value) {
  const nat = bitmapOf(bitmap);
  const { w, h } = nat.canvas;
  Object.defineProperty(nat, "canvas", { get: () => new Canvas(w, h, true) });
}

const STEPS = 48;
const turn = (i: number, n = STEPS) => (i / n) * 2 * Math.PI;

function sunflower() {
  const variants: Record<string, string[]> = { raised: [], torch: ["shade", "shine"], shade: ["shine", "spot"], shine: ["shade", "spot"], lit: ["spot"] };
  for (const [name, off] of Object.entries(variants)) {
    const app = new App("sunflower/bin/release/Impasto.prg", "Painting", "until view.ready == true 5s; tap 76 115; frames 60");
    if (name === "raised") {
      const flat = new Clip("sunflower-flat");
      flat.add(bitmapOf(app.get("base")).canvas);
      flat.save();
    }
    off.forEach((field) => blankEveryDraw(app.get(field)));
    const clip = new Clip("sunflower-" + name);
    app.record(clip, STEPS, (i) => {
      app.set("until", 0);
      app.float("angle", turn(i) - 2.4);
    });
    clip.save();
  }
  const numbers = new App("sunflower/bin/release/Impasto.prg", "Painting", "until view.ready == true 5s; tap 76 115; frames 60");
  const shading = new Clip("sunflower-palette"), glints = new Clip("sunflower-glints");
  for (let i = 0; i < STEPS; i++) {
    numbers.set("until", 0);
    numbers.float("angle", turn(i) - 2.4);
    numbers.step();
    shading.add(bitmapOf(numbers.get("shade")).canvas);
    glints.add(bitmapOf(numbers.get("shine")).canvas);
    shading.notes.push(numbers.list("diffuse").map(scalar));
  }
  shading.save();
  glints.save();
}

function camera() {
  const open = () => {
    const app = new App("astra-camera/bin/release/AstraCamera.prg", "Cathedral", "until view.ready == true 10s; frames 2");
    return { app, art: app.list("art") };
  };
  const place = (app: App, x: number, h: number, d: number) => {
    for (const [k, v] of [["x", x], ["tx", x], ["h", h], ["th", h], ["d", d], ["td", d]] as const) app.float(k, v);
  };
  const orbit = (app: App, i: number) => place(app, 3 * Math.sin(turn(i)), 4.1 + 0.95 * Math.sin(turn(i) + 0.9), 11.5);

  const tour = open().app;
  const clip = new Clip("camera-orbit");
  tour.record(clip, STEPS, (i) => orbit(tour, i));
  clip.save();

  const slide = new Clip("camera-slide");
  tour.record(slide, STEPS, (i) => {
    const x = 3 * Math.sin(turn(i));
    slide.notes.push([x]);
    place(tour, x, 4.1, 11.5);
  });
  slide.save();

  const isFloor = (i: number) => i === 1 || i >= 13 && i < 38;
  const strips = open();
  strips.art.forEach((b, i) => {
    if (!isFloor(i)) return;
    const band = i === 1 ? 0 : i - 12;
    paint(b, (c) => {
      const mix = (at: number, tint: number) => Math.round(((c >>> at) & 255) * 0.55 + tint * 0.45) << at;
      return (c & 0xff000000) | (band % 2 ? mix(16, 255) | mix(8, 170) | mix(0, 40) : mix(16, 40) | mix(8, 150) | mix(0, 255));
    });
  });
  const tinted = new Clip("camera-strips");
  strips.app.set("showHero", false);
  strips.app.record(tinted, STEPS, (i) => orbit(strips.app, i));
  tinted.save();

  const stretch = open();
  stretch.app.set("showHero", false);
  for (const [side, index] of [["left", 2], ["right", 3]] as const) {
    const gate = new Clip("camera-gate-" + side);
    gate.add(bitmapOf(stretch.art[index]!).canvas);
    gate.save();
  }
  const moving = new Clip("camera-stretch");
  stretch.app.record(moving, STEPS, (i) => {
    const at: [number, number, number] = [3 * Math.sin(turn(i)), 4.1 + 0.95 * Math.sin(turn(i) + 0.9), 11.5];
    moving.notes.push(at);
    place(stretch.app, ...at);
  });
  moving.save();

  const groups: Record<string, number[]> = { floor: Array.from({ length: 38 }, (_, i) => i).filter(isFloor), far: [4, 5], gates: [2, 3], middle: [6, 7, 8], near: [9] };
  const back = new Clip("camera-layer-back");
  const alone = open();
  alone.app.set("showHero", false);
  alone.art.forEach((b, i) => { if (i > 0 && i !== 10 && i !== 11) blankEveryDraw(b); });
  alone.app.record(back, 1, () => place(alone.app, 0, 4.1, 11.5));
  back.save();
  for (const [name, keep] of Object.entries({ ...groups, hero: [] as number[] })) {
    for (const [shade, value] of [["black", 0xff000000], ["white", 0xffffffff]] as const) {
      const { app, art } = open();
      art.forEach((b, i) => {
        if (i === 0) paint(b, () => value);
        else if (i < 38 && i !== 10 && i !== 11 && !keep.includes(i)) blankEveryDraw(b);
      });
      app.set("showHero", name === "hero");
      const layer = new Clip(`camera-layer-${name}-${shade}`);
      app.record(layer, 1, () => place(app, 0, 4.1, 11.5));
      layer.save();
    }
  }
}

function lab() {
  const app = new App("atelier-lab/bin/release/AtelierLab.prg", "Studies", "frames 110");
  const layers = app.list("layers");
  layers.forEach((b, i) => {
    const plane = new Clip("lab-plane" + i);
    plane.add(bitmapOf(b).canvas);
    plane.save();
  });
  const sway = new Clip("lab-sway");
  app.record(sway, STEPS, (i) => app.float("shift", Math.sin(turn(i))));
  sway.save();
  app.session.run("press enter; until view.rows == 80 8s; tap 5 240; frames 40");
  const relief = new Clip("lab-relief");
  relief.add(bitmapOf(app.get("relief")).canvas);
  relief.notes.push(app.list("ink").map(scalar));
  relief.save();
  const plain = new App("atelier-lab/bin/release/AtelierLab.prg", "Studies", "frames 110; press enter; until view.rows == 80 8s; tap 5 240; frames 40");
  plain.list("tags").forEach(blankEveryDraw);
  const whole = new Clip("lab-whole");
  for (let i = 0; i < 90; i++) {
    whole.add(plain.step(), plain.session.sim.clock);
    whole.notes.push(plain.list("ink").map(scalar));
  }
  whole.save();
  app.session.run("press up; tap 5 240; frames 40");
  for (const [name, press] of [["lab-paint", ""], ["lab-strokes", "tap 330 70; frames 40"]] as const) {
    if (press) app.session.run(press);
    const clip = new Clip(name);
    app.record(clip, 90);
    clip.save();
  }
}

const NEXT_WORLD = "press down; frames 56; ", NEXT_STOP = "swipe up; frames 56; ";

function astra() {
  const open = (steps: string) => new App("atelier-astra/bin/release/AtelierAstra.prg", "Gallery", "frames 65" + (steps && "; " + steps.replace(/; $/, "")));
  const pair = (name: string, steps: string, frames: number, off: (app: App) => void) => {
    for (const side of ["on", "off"] as const) {
      const app = open(steps);
      if (side === "off") off(app);
      const clip = new Clip(`astra-${name}-${side}`);
      app.record(clip, frames);
      clip.save();
    }
  };
  pair("sun", NEXT_WORLD + NEXT_STOP + NEXT_STOP, 230, (a) => { blankEveryDraw(a.get("shadowBuf")); blankEveryDraw(a.get("shafts")); });
  pair("shadow", "tap 110 290; ", 60, (a) => blankEveryDraw(a.list("textures")[3]!));

  const walk = open(NEXT_STOP + "tap 310 270; ");
  const masked = new Clip("astra-mask-on"), sprite = new Clip("astra-mask-sprite");
  const { vm } = walk.session.sim;
  const standing: number[] = [];
  for (let i = 0; i < 100; i++) {
    masked.add(walk.step(), walk.session.sim.clock);
    sprite.add(bitmapOf(walk.get("charBuf")).canvas, walk.session.sim.clock);
    const [sin, cos, distance, eyeZ, down, ahead, focal] = walk.list("cam").map(scalar) as [number, number, number, number, number, number, number];
    const walker = walk.get("walker") as MObj;
    const [x, y] = ["x", "y"].map((axis) => scalar(vm.member(walker, vm.idOf(axis)))) as [number, number];
    const depth = distance - x * sin + y * cos, dz = eyeZ - 0.84;
    const scale = focal / (depth * ahead + dz * down);
    const size = Math.trunc(2.1 * scale + 0.5);
    const corner = (centre: number) => Math.trunc(233.5 + centre * scale) - Math.trunc(size / 2);
    masked.notes.push([corner(x * cos + y * sin), corner(dz * ahead - depth * down), size]);
    standing.push(scalar(vm.member(walker, vm.idOf("cell"))));
  }
  const key = walk.number("world") * 64 + walk.number("angle");
  standing.forEach((cell, i) => {
    const { output } = walk.session.run(`call visibility ${key} ${cell}`)[0]!;
    masked.notes[i]!.push(Number((output as { result: string }).result));
  });
  masked.save();
  sprite.save();

  const clips: [string, string, number, (app: App) => number[]][] = [
    ["water", NEXT_WORLD + NEXT_WORLD + NEXT_STOP, 60, () => []],
    ["rain", "press enter; frames 20; ", 150, (a) => [a.number("previous")]],
    ["seal", NEXT_STOP + NEXT_STOP + "press up; frames 40; ", 60, () => []],
    ["seal-off", NEXT_STOP + NEXT_STOP + "frames 40; ", 60, () => []],
    ["orbit", "tap 360 330; frames 4; swipe up; ", 90, (a) => [a.number("angle"), a.number("target"), a.number("row"), a.number("rayRow")]],
  ];
  for (const [name, steps, frames, note] of clips) {
    const clip = new Clip("astra-" + name);
    const app = open(steps);
    for (let i = 0; i < frames; i++) {
      clip.add(app.step(), app.session.sim.clock);
      clip.notes.push(note(app));
    }
    clip.save();
  }
}

if (!only.length) rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const [name, capture] of Object.entries({ sunflower, camera, lab, astra })) {
  if (only.length && !only.includes(name)) continue;
  console.log("capturing " + name);
  capture();
}
