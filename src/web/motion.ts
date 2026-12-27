const GRAVITY_MG = 1000;
const STEEPEST_DEG = 60;
const KEY_DEG = 35;
const EASE_PER_S = 9;
const SENSOR_WAIT_MS = 1500;
const HELD_KEYS: Record<string, Lean> = { a: { pitch: 0, roll: -1 }, d: { pitch: 0, roll: 1 }, w: { pitch: -1, roll: 0 }, s: { pitch: 1, roll: 0 } };

// Degrees from lying face up: pitch lifts the 12 o'clock edge, and roll lowers the 3 o'clock one.
export interface Lean { pitch: number; roll: number }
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

const FLAT: Lean = { pitch: 0, roll: 0 };
export const FLAT_MG: Pose["accel"] = [0, 0, -GRAVITY_MG];
const within = (deg: number, most: number) => Math.max(-most, Math.min(most, deg));

// How the watch lies: where DevTools rests it, plus what the page's control, keys and stick lean it by until let go, or
// as the phone in the visitor's hand.
export class Tilt {
  private phone: Pose | null = null;
  private seen = FLAT;
  private rest = FLAT;
  private drag = FLAT;
  private stick = FLAT;
  private keys = new Set<string>();
  private eased = FLAT;

  constructor(private pose: (pose: Pose) => void) {}

  get now(): Lean { return this.phone ? this.seen : this.whole(); }

  private whole(): Lean { return { pitch: this.rest.pitch + this.eased.pitch, roll: this.rest.roll + this.eased.roll }; }

  layAt({ pitch, roll }: Lean) {
    const turn = (deg: number) => (((deg + 180) % 360) + 360) % 360 - 180;
    this.rest = { pitch: turn(pitch), roll: turn(roll) };
    this.eased = FLAT;
    this.phone = null;
    this.tell();
  }

  dragBy({ pitch, roll }: Lean) { this.drag = { pitch: within(this.drag.pitch + pitch, STEEPEST_DEG), roll: within(this.drag.roll + roll, STEEPEST_DEG) }; }
  letGo() { this.drag = FLAT; }
  lean(x: number, y: number) { this.stick = { pitch: -y * STEEPEST_DEG, roll: x * STEEPEST_DEG }; }

  key(key: string, down: boolean): boolean {
    if (!(key in HELD_KEYS)) return false;
    if (down) this.keys.add(key);
    else this.keys.delete(key);
    return true;
  }

  release() { this.keys.clear(); this.letGo(); }

  step(seconds: number) {
    if (this.phone) return;
    const { eased, drag, stick } = this, near = Math.min(1, seconds * EASE_PER_S);
    const keys = [...this.keys].map((k) => HELD_KEYS[k]!);
    const ease = (axis: keyof Lean) => {
      const want = within(drag[axis] + stick[axis] + keys.reduce((sum, k) => sum + k[axis] * KEY_DEG, 0), STEEPEST_DEG), next = eased[axis] + (want - eased[axis]) * near;
      return Math.abs(want - next) < 0.1 ? want : next;
    };
    const next = { pitch: ease("pitch"), roll: ease("roll") };
    if (next.pitch === eased.pitch && next.roll === eased.roll) return;
    this.eased = next;
    this.tell();
  }

  private tell() {
    const { pitch, roll } = this.whole();
    this.pose({ accel: poseOfPhone(0, pitch, roll, 0).accel });
  }

  // iOS asks the visitor first, and only inside a tap.
  async usePhone(): Promise<boolean> {
    if (typeof DeviceOrientationEvent === "undefined") return false;
    const ask = (DeviceOrientationEvent as unknown as AskFirst).requestPermission;
    if (ask && (await ask.call(DeviceOrientationEvent).catch(() => "denied")) !== "granted") return false;
    return new Promise((done) => {
      const turn = (e: Compass) => {
        if (e.beta === null || e.gamma === null) return;
        this.phone = poseOfPhone(e.alpha ?? 0, e.beta, e.gamma, screen.orientation?.angle ?? 0, e.webkitCompassHeading);
        this.seen = { pitch: e.beta, roll: e.gamma };
        done(true);
        this.pose(this.phone);
      };
      addEventListener("deviceorientation", turn);
      setTimeout(() => { if (!this.phone) { removeEventListener("deviceorientation", turn); done(false); } }, SENSOR_WAIT_MS);
    });
  }
}
