const GRAVITY_MG = 1000;
const STEEPEST = Math.PI / 4;
const EASE_PER_S = 9;
const KEY_TILT = 0.7;
const SENSOR_WAIT_MS = 1500;
const HELD_KEYS: Record<string, [x: number, y: number]> = { a: [-1, 0], d: [1, 0], w: [0, 1], s: [0, -1] };

export interface Pose { accel: [number, number, number]; heading?: number }

interface AskFirst { requestPermission?(): Promise<"granted" | "denied"> }
type Compass = DeviceOrientationEvent & { webkitCompassHeading?: number };

const milliG = (x: number, y: number, z: number): Pose["accel"] => [Math.round(x * GRAVITY_MG), Math.round(y * GRAVITY_MG), Math.round(z * GRAVITY_MG)];

// mj's axes: +x at 3 o'clock, +y at 12, and -1000 on z lying face up. Which way a real watch signs x and y isn't measured.
export function poseOfPhone(alpha: number, beta: number, gamma: number, turned: number, compass?: number): Pose {
  const [b, g, t] = [beta, gamma, turned].map((deg) => (deg * Math.PI) / 180) as [number, number, number];
  const x = Math.cos(b) * Math.sin(g), y = -Math.sin(b);
  return {
    accel: milliG(x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t), -Math.cos(b) * Math.cos(g)),
    heading: (((compass ?? 360 - alpha) + turned) % 360) * (Math.PI / 180),
  };
}

export function poseOfPad(x: number, y: number): Pose {
  const gx = Math.sin(x * STEEPEST), gy = Math.sin(y * STEEPEST);
  return { accel: milliG(gx, gy, -Math.sqrt(Math.max(0, 1 - gx * gx - gy * gy))) };
}

// Tilts the watch: with the phone's own motion sensor, or a pad that springs back flat.
export class Tilt {
  live = false;
  private at = { x: 0, y: 0 };
  private pad = { x: 0, y: 0 };
  private stick = { x: 0, y: 0 };
  private keys = new Set<string>();
  private flat = true;
  private knob: HTMLElement;

  constructor(private root: HTMLElement, private pose: (pose: Pose) => void) {
    this.knob = root.querySelector("i")!;
    root.addEventListener("pointerdown", (e) => { root.setPointerCapture(e.pointerId); this.drag(e); });
    root.addEventListener("pointermove", (e) => { if (root.hasPointerCapture(e.pointerId)) this.drag(e); });
    for (const type of ["pointerup", "pointercancel"]) root.addEventListener(type, () => { this.pad = { x: 0, y: 0 }; });
  }

  private drag(e: PointerEvent) {
    const { left, top, width, height } = this.root.getBoundingClientRect();
    const x = ((e.clientX - left) / width) * 2 - 1, y = 1 - ((e.clientY - top) / height) * 2, far = Math.max(1, Math.hypot(x, y));
    this.pad = { x: x / far, y: y / far };
  }

  key(key: string, down: boolean): boolean {
    if (!(key in HELD_KEYS)) return false;
    if (down) this.keys.add(key);
    else this.keys.delete(key);
    return true;
  }

  release() { this.keys.clear(); this.pad = { x: 0, y: 0 }; }

  lean(x: number, y: number) { this.stick = { x, y }; }

  step(seconds: number) {
    if (this.live) return;
    const want = { x: this.pad.x + this.stick.x, y: this.pad.y + this.stick.y }, near = Math.min(1, seconds * EASE_PER_S), { at } = this;
    for (const key of this.keys) { want.x += HELD_KEYS[key]![0] * KEY_TILT; want.y += HELD_KEYS[key]![1] * KEY_TILT; }
    const far = Math.max(1, Math.hypot(want.x, want.y));
    at.x += (want.x / far - at.x) * near;
    at.y += (want.y / far - at.y) * near;
    const flat = !want.x && !want.y && Math.hypot(at.x, at.y) < 0.01;
    if (flat && this.flat) return;
    if (flat) at.x = at.y = 0;
    this.flat = flat;
    this.knob.style.translate = `${at.x * 100}% ${-at.y * 100}%`;
    this.pose(poseOfPad(at.x, at.y));
  }

  // iOS asks the visitor first, and only inside a tap.
  async usePhone(): Promise<boolean> {
    if (typeof DeviceOrientationEvent === "undefined") return false;
    const ask = (DeviceOrientationEvent as unknown as AskFirst).requestPermission;
    if (ask && (await ask.call(DeviceOrientationEvent).catch(() => "denied")) !== "granted") return false;
    return new Promise((done) => {
      const turn = (e: Compass) => {
        if (e.beta === null || e.gamma === null) return;
        this.live = true;
        done(true);
        this.pose(poseOfPhone(e.alpha ?? 0, e.beta, e.gamma, screen.orientation?.angle ?? 0, e.webkitCompassHeading));
      };
      addEventListener("deviceorientation", turn);
      setTimeout(() => { if (!this.live) { removeEventListener("deviceorientation", turn); done(false); } }, SENSOR_WAIT_MS);
    });
  }
}
