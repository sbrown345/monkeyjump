// Runs the TrueType instructions a font carries, which pull its letters onto the pixel grid.
// The instruction set: https://learn.microsoft.com/typography/opentype/spec/tt_instructions

type F26Dot6 = number;
const PIXEL: F26Dot6 = 64;
const X_TOUCHED = 1, Y_TOUCHED = 2;
const MAX_STEPS = 200_000;

export interface OutlinePoint {
  x: number;
  y: number;
  onCurve: boolean;
  lastPointOfContour: boolean;
}

export interface GlyphPart {
  glyphIndex: number;
  dx: number;
  dy: number;
  xScale: number;
  yScale: number;
  scale01: number;
  scale10: number;
  matchedPoints?: [number, number];
}

export interface GlyphSource {
  points?: OutlinePoint[];
  components?: GlyphPart[];
  instructions?: ArrayLike<number>;
  advanceWidth?: number;
}

export interface FontPrograms {
  unitsPerEm: number;
  fpgm?: ArrayLike<number>;
  prep?: ArrayLike<number>;
  cvt?: ArrayLike<number>;
  twilightPoints: number;
  glyph(index: number): GlyphSource;
}

class Zone {
  readonly design: Float64Array;
  readonly original: Float64Array;
  readonly now: Float64Array;
  readonly touched: Uint8Array;
  readonly onCurve: Uint8Array;
  readonly contourEnds: number[] = [];
  constructor(readonly size: number) {
    this.design = new Float64Array(size * 2);
    this.original = new Float64Array(size * 2);
    this.now = new Float64Array(size * 2);
    this.touched = new Uint8Array(size);
    this.onCurve = new Uint8Array(size);
  }
}

interface Vector {
  x: number;
  y: number;
}
const X_AXIS: Vector = { x: 1, y: 0 }, Y_AXIS: Vector = { x: 0, y: 1 };

const awayFromZero = (v: number) => (v < 0 ? -Math.floor(-v + 0.5) : Math.floor(v + 0.5));
const toF2Dot14 = (v: number) => awayFromZero(v * 0x4000) / 0x4000;

function unit(x: number, y: number): Vector {
  const length = Math.hypot(x, y);
  return length === 0 ? X_AXIS : { x: toF2Dot14(x / length), y: toF2Dot14(y / length) };
}

interface Grid {
  period: number;
  phase: number;
  threshold: number;
}
const TO_GRID: Grid = { period: PIXEL, phase: 0, threshold: PIXEL / 2 };
const TO_HALF_GRID: Grid = { period: PIXEL, phase: PIXEL / 2, threshold: PIXEL / 2 };
const TO_DOUBLE_GRID: Grid = { period: PIXEL / 2, phase: 0, threshold: PIXEL / 4 };
const DOWN_TO_GRID: Grid = { period: PIXEL, phase: 0, threshold: 0 };
const UP_TO_GRID: Grid = { period: PIXEL, phase: 0, threshold: PIXEL - 1 };

function round(v: F26Dot6, how: Grid | null): F26Dot6 {
  if (!how) return v;
  const { period, phase, threshold } = how;
  const size = Math.floor((Math.abs(v) - phase + threshold) / period) * period + phase;
  if (v >= 0) return size < 0 ? phase : size;
  return size < 0 ? -phase : -size;
}

function superRounding(n: number, gridPeriod: number): Grid {
  const period = [gridPeriod / 2, gridPeriod, gridPeriod * 2, gridPeriod][n >> 6]!;
  const phase = (period * ((n >> 4) & 3)) / 4;
  const threshold = (n & 15) === 0 ? period - 1 : (period * ((n & 15) - 4)) / 8;
  return { period: Math.floor(period), phase: Math.floor(phase), threshold: Math.floor(threshold) };
}

const defaults = () => ({
  projection: X_AXIS,
  freedom: X_AXIS,
  dualProjection: X_AXIS,
  rounding: TO_GRID as Grid | null,
  minimumDistance: PIXEL,
  controlCutIn: (17 * PIXEL) / 16,
  singleWidthCutIn: 0,
  singleWidth: 0,
  autoFlip: true,
  deltaBase: 9,
  deltaShift: 3,
  loop: 1,
  rp0: 0,
  rp1: 0,
  rp2: 0,
});
type State = ReturnType<typeof defaults>;

interface Program {
  code: ArrayLike<number>;
  start: number;
}

class Machine {
  private stack: number[] = [];
  private functions = new Map<number, Program>();
  private ownInstructions = new Map<number, Program>();
  private storage: number[] = [];
  private cvt: F26Dot6[];
  private state: State = defaults();
  private afterPrep: State = defaults();
  private glyphZone = new Zone(0);
  private twilight: Zone;
  private zp0 = this.glyphZone;
  private zp1 = this.glyphZone;
  private zp2 = this.glyphZone;
  private isComposite = false;
  private designScale = 1;
  private keepsClearTypeRules = true;
  private smoothedX = false;
  private smoothedY = false;
  private steps = 0;
  private off = false;
  private ignoresPrepState = false;
  private nativeClearType = false;

  constructor(font: FontPrograms, private readonly ppem: number, private readonly scale: number) {
    this.cvt = Array.from(font.cvt ?? [], (v) => awayFromZero(v * scale));
    this.twilight = new Zone(font.twilightPoints + 4);
    if (font.fpgm) this.start(font.fpgm);
    this.state = defaults();
    if (font.prep) this.start(font.prep);
    this.afterPrep = { ...this.state, projection: X_AXIS, freedom: X_AXIS, dualProjection: X_AXIS, rounding: TO_GRID, loop: 1, rp0: 0, rp1: 0, rp2: 0 };
  }

  hint(zone: Zone, instructions: ArrayLike<number>, isComposite: boolean) {
    if (this.off) return;
    this.state = this.ignoresPrepState ? defaults() : { ...this.afterPrep };
    this.glyphZone = this.zp0 = this.zp1 = this.zp2 = zone;
    this.isComposite = isComposite;
    // A composite's own program measures its hinted parts, not the design.
    this.designScale = isComposite ? 1 : this.scale;
    this.keepsClearTypeRules = !this.nativeClearType;
    this.smoothedX = this.smoothedY = false;
    const cvt = [...this.cvt], storage = [...this.storage];
    this.start(instructions);
    this.cvt = cvt;
    this.storage = storage;
  }

  private start(code: ArrayLike<number>) {
    this.stack = [];
    this.steps = 0;
    this.run({ code, start: 0 });
  }

  private pop(): number {
    const v = this.stack.pop();
    if (v === undefined) throw new Error("a hinting program took from an empty stack");
    return v;
  }

  private popWord = () => (this.pop() << 16) >> 16;

  private zone(n: number): Zone {
    return n === 0 ? this.twilight : this.glyphZone;
  }

  private along(v: Vector, x: number, y: number): F26Dot6 {
    return v === X_AXIS ? x : v === Y_AXIS ? y : awayFromZero(x * v.x + y * v.y);
  }

  private at(z: Zone, p: number): F26Dot6 {
    return this.along(this.state.projection, z.now[p * 2]!, z.now[p * 2 + 1]!);
  }

  private apart(a: Zone, p: number, b: Zone, q: number): F26Dot6 {
    return this.along(this.state.projection, a.now[p * 2]! - b.now[q * 2]!, a.now[p * 2 + 1]! - b.now[q * 2 + 1]!);
  }

  private originallyApart(a: Zone, p: number, b: Zone, q: number): F26Dot6 {
    const v = this.state.dualProjection;
    if (a === this.twilight || b === this.twilight) {
      return this.along(v, a.original[p * 2]! - b.original[q * 2]!, a.original[p * 2 + 1]! - b.original[q * 2 + 1]!);
    }
    return awayFromZero(this.along(v, a.design[p * 2]! - b.design[q * 2]!, a.design[p * 2 + 1]! - b.design[q * 2 + 1]!) * this.designScale);
  }

  // Under ClearType's rules letters never move sideways, nor at all once both ways are smoothed.
  private get isSettled(): boolean {
    return this.keepsClearTypeRules && this.smoothedX && this.smoothedY;
  }

  private shift(z: Zone, p: number, dx: F26Dot6, dy: F26Dot6, touch = true) {
    const { freedom } = this.state;
    if (freedom.x !== 0) {
      if (!this.keepsClearTypeRules) z.now[p * 2]! += dx;
      if (touch) z.touched[p]! |= X_TOUCHED;
    }
    if (freedom.y !== 0) {
      if (!this.isSettled) z.now[p * 2 + 1]! += dy;
      if (touch) z.touched[p]! |= Y_TOUCHED;
    }
  }

  private get freedomAlongProjection(): number {
    const { freedom: f, projection: p } = this.state;
    const dot = f.x * p.x + f.y * p.y;
    return Math.abs(dot) < 1 / 16 ? 1 : dot;
  }

  private move(z: Zone, p: number, distance: F26Dot6) {
    const { freedom } = this.state, dot = this.freedomAlongProjection;
    this.shift(z, p, awayFromZero((distance * freedom.x) / dot), awayFromZero((distance * freedom.y) / dot));
  }

  private eachLooped(act: (p: number) => void) {
    for (let n = this.state.loop; n > 0; n--) act(this.pop());
    this.state.loop = 1;
  }

  private step() {
    if (++this.steps > MAX_STEPS) throw new Error("a hinting program never ended");
  }

  private skipFrom(code: ArrayLike<number>, ip: number): number {
    const op = code[ip]!;
    if (op === 0x40) return ip + 2 + code[ip + 1]!;
    if (op === 0x41) return ip + 2 + 2 * code[ip + 1]!;
    if (op >= 0xb0 && op <= 0xb7) return ip + 2 + (op - 0xb0);
    if (op >= 0xb8 && op <= 0xbf) return ip + 1 + 2 * (op - 0xb8 + 1);
    return ip + 1;
  }

  private pastBranch(code: ArrayLike<number>, ip: number, stopsAtElse: boolean): number {
    for (let depth = 1; ip < code.length;) {
      const op = code[ip]!;
      ip = this.skipFrom(code, ip);
      if (op === 0x58) depth++;
      else if (op === 0x59 && --depth === 0) return ip;
      else if (op === 0x1b && depth === 1 && stopsAtElse) return ip;
    }
    return ip;
  }

  private define(into: Map<number, Program>, code: ArrayLike<number>, ip: number): number {
    into.set(this.pop(), { code, start: ip });
    while (ip < code.length) {
      const op = code[ip]!;
      ip = this.skipFrom(code, ip);
      if (op === 0x2d) break;
    }
    return ip;
  }

  private call(program: Program | undefined, depth: number, times = 1) {
    if (!program) throw new Error("a hinting program called a function it never defined");
    if (depth > 64) throw new Error("a hinting program called itself too deeply");
    for (; times > 0; times--) this.run(program, depth + 1);
  }

  private lineVector(z1: Zone, p1: number, z2: Zone, p2: number, points: "now" | "original", turned: boolean): Vector {
    const a = z1[points], b = z2[points];
    const x = a[p1 * 2]! - b[p2 * 2]!, y = a[p1 * 2 + 1]! - b[p2 * 2 + 1]!;
    if (x === 0 && y === 0) return X_AXIS;
    return turned ? unit(-y, x) : unit(x, y);
  }

  private run({ code, start }: Program, depth = 0) {
    const s = this.stack;
    for (let ip = start; ip < code.length && !(depth === 0 && this.off);) {
      this.step();
      const op = code[ip]!, g = this.state;
      const next = this.skipFrom(code, ip);
      if (op === 0x40 || (op >= 0xb0 && op <= 0xb7)) {
        for (let i = op === 0x40 ? ip + 2 : ip + 1; i < next; i++) s.push(code[i]!);
        ip = next;
        continue;
      }
      if (op === 0x41 || (op >= 0xb8 && op <= 0xbf)) {
        for (let i = op === 0x41 ? ip + 2 : ip + 1; i < next; i += 2) s.push(((code[i]! << 24) >> 16) | code[i + 1]!);
        ip = next;
        continue;
      }
      ip = next;
      if (op >= 0xe0) this.moveByControl(op);
      else if (op >= 0xc0) this.moveByDistance(op);
      else switch (op) {
        case 0x00: case 0x01: g.projection = g.freedom = g.dualProjection = op ? X_AXIS : Y_AXIS; break;
        case 0x02: case 0x03: g.projection = g.dualProjection = op & 1 ? X_AXIS : Y_AXIS; break;
        case 0x04: case 0x05: g.freedom = op & 1 ? X_AXIS : Y_AXIS; break;
        case 0x06: case 0x07: case 0x08: case 0x09: {
          const p2 = this.pop(), p1 = this.pop();
          const v = this.lineVector(this.zp1, p1, this.zp2, p2, "now", !!(op & 1));
          if (op < 0x08) g.projection = g.dualProjection = v;
          else g.freedom = v;
          break;
        }
        case 0x0a: case 0x0b: {
          const y = this.popWord(), x = this.popWord(), v = unit(x, y);
          if (op === 0x0a) g.projection = g.dualProjection = v;
          else g.freedom = v;
          break;
        }
        case 0x0c: s.push(g.projection.x * 0x4000, g.projection.y * 0x4000); break;
        case 0x0d: s.push(g.freedom.x * 0x4000, g.freedom.y * 0x4000); break;
        case 0x0e: g.freedom = g.projection; break;
        case 0x0f: this.moveToCrossing(); break;
        case 0x10: g.rp0 = this.pop(); break;
        case 0x11: g.rp1 = this.pop(); break;
        case 0x12: g.rp2 = this.pop(); break;
        case 0x13: this.zp0 = this.zone(this.pop()); break;
        case 0x14: this.zp1 = this.zone(this.pop()); break;
        case 0x15: this.zp2 = this.zone(this.pop()); break;
        case 0x16: this.zp0 = this.zp1 = this.zp2 = this.zone(this.pop()); break;
        case 0x17: g.loop = this.pop(); break;
        case 0x18: g.rounding = TO_GRID; break;
        case 0x19: g.rounding = TO_HALF_GRID; break;
        case 0x1a: g.minimumDistance = this.pop(); break;
        case 0x1b: ip = this.pastBranch(code, ip, false); break;
        case 0x1c: ip += this.pop() - 1; break;
        case 0x1d: g.controlCutIn = this.pop(); break;
        case 0x1e: g.singleWidthCutIn = this.pop(); break;
        case 0x1f: g.singleWidth = awayFromZero(this.pop() * this.scale); break;
        case 0x20: s.push(s.at(-1)!); break;
        case 0x21: this.pop(); break;
        case 0x22: s.length = 0; break;
        case 0x23: { const b = this.pop(), a = this.pop(); s.push(b, a); break; }
        case 0x24: s.push(s.length); break;
        case 0x25: { const k = this.pop(); s.push(s.at(-k)!); break; }
        case 0x26: { const k = this.pop(); s.push(s.splice(s.length - k, 1)[0]!); break; }
        case 0x27: {
          const a = this.pop(), b = this.pop(), half = this.apart(this.zp0, b, this.zp1, a) / 2;
          this.move(this.zp1, a, Math.trunc(half));
          this.move(this.zp0, b, -Math.trunc(half));
          break;
        }
        case 0x29: {
          const p = this.pop();
          if (g.freedom.x !== 0) this.zp0.touched[p]! &= ~X_TOUCHED;
          if (g.freedom.y !== 0) this.zp0.touched[p]! &= ~Y_TOUCHED;
          break;
        }
        case 0x2a: { const f = this.pop(), times = this.pop(); this.call(this.functions.get(f), depth, times); break; }
        case 0x2b: this.call(this.functions.get(this.pop()), depth); break;
        case 0x2c: ip = this.define(this.functions, code, ip); break;
        case 0x2d: return;
        case 0x2e: case 0x2f: {
          const p = this.pop(), at = this.at(this.zp0, p);
          this.move(this.zp0, p, op & 1 ? round(at, g.rounding) - at : 0);
          g.rp0 = g.rp1 = p;
          break;
        }
        case 0x30: case 0x31: this.smooth(op & 1); break;
        case 0x32: case 0x33: {
          const by = this.referenceShift(op & 1);
          this.eachLooped((p) => this.shift(this.zp2, p, by.x, by.y));
          break;
        }
        case 0x34: case 0x35: {
          const by = this.referenceShift(op & 1), contour = this.pop(), z = this.zp2;
          const from = contour === 0 ? 0 : z.contourEnds[contour - 1]! + 1;
          for (let p = from; p <= (z.contourEnds[contour] ?? -1); p++) if (!by.isAt(z, p)) this.shift(z, p, by.x, by.y);
          break;
        }
        case 0x36: case 0x37: {
          const by = this.referenceShift(op & 1), z = this.zone(this.pop());
          const count = z === this.twilight ? z.size : (z.contourEnds.at(-1) ?? -1) + 1;
          for (let p = 0; p < count; p++) if (!by.isAt(z, p)) this.shift(z, p, by.x, by.y, false);
          break;
        }
        case 0x38: this.shiftPixels(); break;
        case 0x39: this.interpolate(); break;
        case 0x3a: case 0x3b: {
          const distance = this.pop(), p = this.pop();
          if (this.zp1 === this.twilight) this.placeLike(this.zp0, g.rp0, this.zp1, p, distance);
          this.move(this.zp1, p, distance - this.apart(this.zp1, p, this.zp0, g.rp0));
          g.rp1 = g.rp0;
          g.rp2 = p;
          if (op & 1) g.rp0 = p;
          break;
        }
        case 0x3c: this.eachLooped((p) => this.move(this.zp1, p, -this.apart(this.zp1, p, this.zp0, g.rp0))); break;
        case 0x3d: g.rounding = TO_DOUBLE_GRID; break;
        case 0x3e: case 0x3f: {
          const c = this.pop(), p = this.pop(), z = this.zp0;
          let distance = this.cvt[c] ?? 0;
          if (z === this.twilight) {
            z.original[p * 2] = z.now[p * 2] = awayFromZero(distance * g.freedom.x);
            z.original[p * 2 + 1] = z.now[p * 2 + 1] = awayFromZero(distance * g.freedom.y);
          }
          const at = this.at(z, p);
          if (op & 1) distance = round(Math.abs(distance - at) > g.controlCutIn ? at : distance, g.rounding);
          this.move(z, p, distance - at);
          g.rp0 = g.rp1 = p;
          break;
        }
        case 0x42: { const v = this.pop(); this.storage[this.pop()] = v; break; }
        case 0x43: s.push(this.storage[this.pop()] ?? 0); break;
        case 0x44: { const v = this.pop(); this.cvt[this.pop()] = v; break; }
        case 0x45: s.push(this.cvt[this.pop()] ?? 0); break;
        case 0x46: s.push(this.at(this.zp2, this.pop())); break;
        case 0x47: {
          const p = this.pop();
          s.push(this.along(g.dualProjection, this.zp2.original[p * 2]!, this.zp2.original[p * 2 + 1]!));
          break;
        }
        case 0x48: {
          const to = this.pop(), p = this.pop(), z = this.zp2;
          this.move(z, p, to - this.at(z, p));
          if (z === this.twilight) z.original.set(z.now.subarray(p * 2, p * 2 + 2), p * 2);
          break;
        }
        case 0x49: case 0x4a: {
          const p = this.pop(), q = this.pop();
          s.push(op & 1 ? this.apart(this.zp0, q, this.zp1, p) : this.originallyApart(this.zp0, q, this.zp1, p));
          break;
        }
        case 0x4b: s.push(this.ppem); break;
        case 0x4c: s.push(this.ppem * PIXEL); break;
        case 0x4d: g.autoFlip = true; break;
        case 0x4e: g.autoFlip = false; break;
        case 0x4f: break;
        case 0x50: { const b = this.pop(); s.push(+(this.pop() < b)); break; }
        case 0x51: { const b = this.pop(); s.push(+(this.pop() <= b)); break; }
        case 0x52: { const b = this.pop(); s.push(+(this.pop() > b)); break; }
        case 0x53: { const b = this.pop(); s.push(+(this.pop() >= b)); break; }
        case 0x54: { const b = this.pop(); s.push(+(this.pop() === b)); break; }
        case 0x55: { const b = this.pop(); s.push(+(this.pop() !== b)); break; }
        case 0x56: s.push(+((round(this.pop(), g.rounding) & 127) === 64)); break;
        case 0x57: s.push(+((round(this.pop(), g.rounding) & 127) === 0)); break;
        case 0x58: if (!this.pop()) ip = this.pastBranch(code, ip, true); break;
        case 0x59: break;
        case 0x5a: { const b = this.pop(), a = this.pop(); s.push(+(!!a && !!b)); break; }
        case 0x5b: { const b = this.pop(), a = this.pop(); s.push(+(!!a || !!b)); break; }
        case 0x5c: s.push(+!this.pop()); break;
        case 0x5d: this.movePointsAt(0); break;
        case 0x71: this.movePointsAt(16); break;
        case 0x72: this.movePointsAt(32); break;
        case 0x5e: g.deltaBase = this.pop(); break;
        case 0x5f: g.deltaShift = this.pop(); break;
        case 0x60: { const b = this.pop(); s.push((this.pop() + b) | 0); break; }
        case 0x61: { const b = this.pop(); s.push((this.pop() - b) | 0); break; }
        case 0x62: { const b = this.pop(), a = this.pop(); if (!b) throw new Error("a hinting program divided by zero"); s.push(Math.trunc((a * PIXEL) / b)); break; }
        case 0x63: { const b = this.pop(); s.push(awayFromZero((this.pop() * b) / PIXEL)); break; }
        case 0x64: s.push(Math.abs(this.pop())); break;
        case 0x65: s.push(-this.pop()); break;
        case 0x66: s.push(Math.floor(this.pop() / PIXEL) * PIXEL); break;
        case 0x67: s.push(Math.ceil(this.pop() / PIXEL) * PIXEL); break;
        case 0x68: case 0x69: case 0x6a: case 0x6b: s.push(round(this.pop(), g.rounding)); break;
        case 0x6c: case 0x6d: case 0x6e: case 0x6f: break;
        case 0x70: { const v = this.pop(); this.cvt[this.pop()] = awayFromZero(v * this.scale); break; }
        case 0x73: this.moveControlsAt(0); break;
        case 0x74: this.moveControlsAt(16); break;
        case 0x75: this.moveControlsAt(32); break;
        case 0x76: g.rounding = superRounding(this.pop(), PIXEL); break;
        case 0x77: g.rounding = superRounding(this.pop(), PIXEL * Math.SQRT1_2); break;
        case 0x78: { const v = this.pop(), by = this.pop(); if (v) ip += by - 1; break; }
        case 0x79: { const v = this.pop(), by = this.pop(); if (!v) ip += by - 1; break; }
        case 0x7a: g.rounding = null; break;
        case 0x7c: g.rounding = UP_TO_GRID; break;
        case 0x7d: g.rounding = DOWN_TO_GRID; break;
        case 0x7e: case 0x7f: this.pop(); break;
        case 0x80: this.eachLooped((p) => { if (!this.isSettled) this.glyphZone.onCurve[p]! ^= 1; }); break;
        case 0x81: case 0x82: {
          const last = this.pop(), first = this.pop();
          if (!this.isSettled) this.glyphZone.onCurve.fill(op & 1, first, last + 1);
          break;
        }
        case 0x85: case 0x8d: this.pop(); break;
        case 0x86: case 0x87: {
          const p2 = this.pop(), p1 = this.pop(), turned = !!(op & 1);
          g.dualProjection = this.lineVector(this.zp1, p1, this.zp2, p2, "original", turned);
          g.projection = this.lineVector(this.zp1, p1, this.zp2, p2, "now", turned);
          break;
        }
        case 0x88: s.push(this.aboutEngine(this.pop())); break;
        case 0x89: ip = this.define(this.ownInstructions, code, ip); break;
        case 0x8a: { const c = this.pop(), b = this.pop(), a = this.pop(); s.push(b, c, a); break; }
        case 0x8b: { const b = this.pop(); s.push(Math.max(this.pop(), b)); break; }
        case 0x8c: { const b = this.pop(); s.push(Math.min(this.pop(), b)); break; }
        case 0x8e: this.control(this.pop(), this.pop()); break;
        default: this.call(this.ownInstructions.get(op), depth);
      }
    }
  }

  private control(which: number, value: number) {
    if (which === 1) this.off = value !== 0;
    else if (which === 2) this.ignoresPrepState = value !== 0;
    else if (which === 3) {
      this.nativeClearType = value === 4;
      this.keepsClearTypeRules = !this.nativeClearType;
    }
  }

  // The engine Windows and FreeType report since ClearType: version 40, smoothing across and down.
  private aboutEngine(asked: number): number {
    let answer = asked & 1 ? 40 : 0;
    for (const [question, bit] of [[6, 13], [10, 17], [11, 18], [12, 19]] as const) if (asked & (1 << question)) answer |= 1 << bit;
    return answer;
  }

  private placeLike(from: Zone, rp: number, z: Zone, p: number, distance: F26Dot6) {
    const { freedom } = this.state;
    z.original[p * 2] = z.now[p * 2] = from.original[rp * 2]! + awayFromZero(distance * freedom.x);
    z.original[p * 2 + 1] = z.now[p * 2 + 1] = from.original[rp * 2 + 1]! + awayFromZero(distance * freedom.y);
  }

  private moveByDistance(op: number) {
    const g = this.state, p = this.pop(), from = this.originallyApart(this.zp1, p, this.zp0, g.rp0);
    const original = Math.abs(Math.abs(from) - g.singleWidth) < g.singleWidthCutIn ? (from < 0 ? -g.singleWidth : g.singleWidth) : from;
    let distance = op & 4 ? round(original, g.rounding) : original;
    if (op & 8) distance = this.atLeast(distance, original);
    this.move(this.zp1, p, distance - this.apart(this.zp1, p, this.zp0, g.rp0));
    g.rp1 = g.rp0;
    g.rp2 = p;
    if (op & 16) g.rp0 = p;
  }

  private atLeast(distance: F26Dot6, original: F26Dot6): F26Dot6 {
    const least = this.state.minimumDistance;
    return original >= 0 ? Math.max(distance, least) : Math.min(distance, -least);
  }

  private moveByControl(op: number) {
    const g = this.state, c = this.pop(), p = this.pop(), z = this.zp1;
    let control = c === -1 ? 0 : this.cvt[c] ?? 0;
    if (Math.abs(Math.abs(control) - g.singleWidth) < g.singleWidthCutIn) control = control < 0 ? -g.singleWidth : g.singleWidth;
    if (z === this.twilight) this.placeLike(this.zp0, g.rp0, z, p, control);
    const original = this.along(
      g.dualProjection,
      z.original[p * 2]! - this.zp0.original[g.rp0 * 2]!,
      z.original[p * 2 + 1]! - this.zp0.original[g.rp0 * 2 + 1]!,
    );
    if (g.autoFlip && original * control < 0) control = -control;
    let distance = control;
    if (op & 4) {
      if (this.zp0 === z && Math.abs(control - original) > g.controlCutIn) distance = original;
      distance = round(distance, g.rounding);
    }
    if (op & 8) distance = this.atLeast(distance, original);
    this.move(z, p, distance - this.apart(z, p, this.zp0, g.rp0));
    g.rp1 = g.rp0;
    if (op & 16) g.rp0 = p;
    g.rp2 = p;
  }

  private referenceShift(usesRp1: number) {
    const { freedom, rp1, rp2 } = this.state;
    const zone = usesRp1 ? this.zp0 : this.zp1, point = usesRp1 ? rp1 : rp2;
    const moved = this.along(
      this.state.projection,
      zone.now[point * 2]! - zone.original[point * 2]!,
      zone.now[point * 2 + 1]! - zone.original[point * 2 + 1]!,
    );
    const dot = this.freedomAlongProjection;
    return {
      x: awayFromZero((moved * freedom.x) / dot),
      y: awayFromZero((moved * freedom.y) / dot),
      isAt: (z: Zone, p: number) => z === zone && p === point,
    };
  }

  private takesDeltas(z: Zone, p: number): boolean {
    if (!this.keepsClearTypeRules) return true;
    return !this.isSettled && ((this.isComposite && this.state.freedom.y !== 0) || !!(z.touched[p]! & Y_TOUCHED));
  }

  private shiftPixels() {
    const by = this.pop(), { freedom } = this.state;
    const dx = awayFromZero(by * freedom.x), dy = awayFromZero(by * freedom.y);
    const z = this.zp2, inTwilight = [this.zp0, this.zp1, z].includes(this.twilight);
    this.eachLooped((p) => {
      if (inTwilight || this.takesDeltas(z, p)) this.shift(z, p, dx, dy);
    });
  }

  private deltaAt(argument: number, sizesOn: number): F26Dot6 {
    const { deltaBase, deltaShift } = this.state;
    if ((argument >> 4) + deltaBase + sizesOn !== this.ppem) return 0;
    const step = (argument & 15) - 8;
    return (step >= 0 ? step + 1 : step) * (1 << (6 - deltaShift));
  }

  private movePointsAt(sizesOn: number) {
    for (let n = this.pop(); n > 0; n--) {
      const p = this.pop(), by = this.deltaAt(this.pop(), sizesOn);
      if (by && this.takesDeltas(this.zp0, p)) this.move(this.zp0, p, by);
    }
  }

  private moveControlsAt(sizesOn: number) {
    for (let n = this.pop(); n > 0; n--) {
      const c = this.pop(), by = this.deltaAt(this.pop(), sizesOn);
      if (by) this.cvt[c] = (this.cvt[c] ?? 0) + by;
    }
  }

  private interpolate() {
    const g = this.state, { rp1, rp2 } = g;
    const inTwilight = [this.zp0, this.zp1, this.zp2].includes(this.twilight);
    const from = (z: Zone, p: number): F26Dot6 => {
      const points = inTwilight ? "original" : "design", a = z[points], b = this.zp0[points];
      return this.along(g.dualProjection, a[p * 2]! - b[rp1 * 2]!, a[p * 2 + 1]! - b[rp1 * 2 + 1]!);
    };
    const oldSpan = from(this.zp1, rp2), span = this.apart(this.zp1, rp2, this.zp0, rp1);
    this.eachLooped((p) => {
      const old = from(this.zp2, p), now = this.apart(this.zp2, p, this.zp0, rp1);
      const to = old === 0 ? 0 : oldSpan !== 0 ? awayFromZero((old * span) / oldSpan) : inTwilight ? old : awayFromZero(old * this.designScale);
      this.move(this.zp2, p, to - now);
    });
  }

  private moveToCrossing() {
    const b1 = this.pop(), b0 = this.pop(), a1 = this.pop(), a0 = this.pop(), p = this.pop();
    const A = this.zp1.now, B = this.zp0.now, z = this.zp2;
    const ax = A[a0 * 2]!, ay = A[a0 * 2 + 1]!, bx = B[b0 * 2]!, by = B[b0 * 2 + 1]!;
    const dax = A[a1 * 2]! - ax, day = A[a1 * 2 + 1]! - ay, dbx = B[b1 * 2]! - bx, dby = B[b1 * 2 + 1]! - by;
    const cross = dax * -dby + day * dbx, dot = dax * dbx + day * dby;
    z.touched[p]! |= X_TOUCHED | Y_TOUCHED;
    if (19 * Math.abs(cross) > Math.abs(dot)) {
      const t = ((bx - ax) * -dby + (by - ay) * dbx) / cross;
      z.now[p * 2] = ax + awayFromZero(t * dax);
      z.now[p * 2 + 1] = ay + awayFromZero(t * day);
    } else {
      z.now[p * 2] = Math.trunc((ax + A[a1 * 2]! + bx + B[b1 * 2]!) / 4);
      z.now[p * 2 + 1] = Math.trunc((ay + A[a1 * 2 + 1]! + by + B[b1 * 2 + 1]!) / 4);
    }
  }

  private smooth(isX: number) {
    if (this.isSettled) return;
    if (isX) this.smoothedX = true;
    else this.smoothedY = true;
    const z = this.glyphZone, k = isX ? 0 : 1, mask = isX ? X_TOUCHED : Y_TOUCHED;
    const { now, original, design } = z;
    let first = 0;
    for (const last of z.contourEnds) {
      const touched: number[] = [];
      for (let p = first; p <= last; p++) if (z.touched[p]! & mask) touched.push(p);
      if (touched.length === 1) {
        const at = touched[0]! * 2 + k, by = now[at]! - original[at]!;
        for (let p = first; p <= last; p++) if (p !== touched[0]) now[p * 2 + k]! += by;
      }
      for (let i = 0; touched.length > 1 && i < touched.length; i++) {
        const from = touched[i]!, to = touched[(i + 1) % touched.length]!;
        const isFromLower = design[from * 2 + k]! <= design[to * 2 + k]!;
        const low = (isFromLower ? from : to) * 2 + k, high = (isFromLower ? to : from) * 2 + k;
        const span = design[high]! - design[low]!;
        for (let p = from === last ? first : from + 1; p !== to; p = p === last ? first : p + 1) {
          const at = p * 2 + k, was = original[at]!;
          if (was <= original[low]!) now[at] = was + now[low]! - original[low]!;
          else if (was >= original[high]!) now[at] = was + now[high]! - original[high]!;
          else now[at] = now[low]! + awayFromZero(((design[at]! - design[low]!) * (now[high]! - now[low]!)) / span);
        }
      }
      first = last + 1;
    }
  }
}

export class Hinter {
  private readonly scale: number;
  private readonly machine: Machine;
  constructor(private readonly font: FontPrograms, ppem: number) {
    this.scale = (ppem * PIXEL) / font.unitsPerEm;
    this.machine = new Machine(font, ppem, this.scale);
  }

  // In pixels, up the page.
  points(glyph: GlyphSource): OutlinePoint[] {
    const z = this.outline(glyph, 0), ends = new Set(z.contourEnds);
    return Array.from({ length: z.size - PHANTOM_POINTS }, (_, p) => ({
      x: z.now[p * 2]! / PIXEL,
      y: z.now[p * 2 + 1]! / PIXEL,
      onCurve: !!z.onCurve[p],
      lastPointOfContour: ends.has(p),
    }));
  }

  private outline(glyph: GlyphSource, depth: number): Zone {
    if (depth > 8) throw new Error("a letter is made of itself");
    const parts = glyph.components?.length ? this.partsOf(glyph.components, depth) : null;
    const points = parts ? [] : glyph.points ?? [];
    const count = parts ? parts.reduce((n, part) => n + part.size - PHANTOM_POINTS, 0) : points.length;
    const z = new Zone(count + PHANTOM_POINTS);
    points.forEach((p, i) => {
      z.design.set([p.x, p.y], i * 2);
      z.onCurve[i] = +p.onCurve;
      if (p.lastPointOfContour) z.contourEnds.push(i);
    });
    z.design[(count + 1) * 2] = glyph.advanceWidth ?? 0;
    z.now.set(z.design.map((v) => awayFromZero(v * this.scale)));
    let at = 0;
    for (const part of parts ?? []) {
      const used = part.size - PHANTOM_POINTS;
      z.now.set(part.now.subarray(0, used * 2), at * 2);
      z.onCurve.set(part.onCurve.subarray(0, used), at);
      z.contourEnds.push(...part.contourEnds.map((end) => end + at));
      at += used;
    }
    if (parts) z.design.set(z.now);
    z.original.set(z.now);
    if (glyph.instructions?.length) {
      const width = (count + 1) * 2;
      z.now[width] = round(z.now[width]!, TO_GRID);
      this.machine.hint(z, glyph.instructions, !!parts);
    }
    return z;
  }

  private partsOf(components: GlyphPart[], depth: number): Zone[] {
    const parts: Zone[] = [];
    for (const c of components) {
      const z = this.outline(this.font.glyph(c.glyphIndex), depth + 1), { now } = z, used = z.size - PHANTOM_POINTS;
      if (c.xScale !== 1 || c.yScale !== 1 || c.scale01 || c.scale10) {
        for (let i = 0; i < used * 2; i += 2) {
          const x = now[i]!, y = now[i + 1]!;
          now[i] = awayFromZero(x * c.xScale + y * c.scale10);
          now[i + 1] = awayFromZero(x * c.scale01 + y * c.yScale);
        }
      }
      let dx = awayFromZero(c.dx * this.scale), dy = round(awayFromZero(c.dy * this.scale), TO_GRID);
      if (c.matchedPoints) {
        let [to, from] = c.matchedPoints, on = 0;
        while (to >= parts[on]!.size - PHANTOM_POINTS) to -= parts[on++]!.size - PHANTOM_POINTS;
        dx = parts[on]!.now[to * 2]! - now[from * 2]!;
        dy = parts[on]!.now[to * 2 + 1]! - now[from * 2 + 1]!;
      }
      for (let i = 0; i < used * 2; i += 2) {
        now[i]! += dx;
        now[i + 1]! += dy;
      }
      parts.push(z);
    }
    return parts;
  }
}

const PHANTOM_POINTS = 4;
