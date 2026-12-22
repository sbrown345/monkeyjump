const BUTTONS: Record<number, string> = { 0: "enter", 7: "enter", 1: "back", 2: "light", 3: "menu", 12: "up", 13: "down", 14: "ArrowLeft", 15: "ArrowRight" };
const DEAD_ZONE = 0.2;
const PUSHED = 0.6;

export interface PadHooks {
  press(pad: number, key: string): void;
  release(pad: number, key: string): void;
  lean?: (x: number, y: number) => void;
}

export class Gamepads {
  private down = new Map<string, { pad: number; key: string }>();
  private leaning = false;

  constructor(private hooks: PadHooks) {}

  get connected() { return this.pads().length > 0; }

  private pads() { return document.hasFocus() ? [...navigator.getGamepads()].filter((p) => p !== null && p.connected) as Gamepad[] : []; }

  poll() {
    const now = new Map<string, { pad: number; key: string }>(), { hooks } = this;
    let x = 0, y = 0;
    for (const [pad, { buttons, axes }] of this.pads().entries()) {
      const hold = (key: string) => now.set(`${pad} ${key}`, { pad, key });
      for (const [i, key] of Object.entries(BUTTONS)) if (buttons[Number(i)]?.pressed) hold(key);
      const [sx = 0, sy = 0] = axes;
      if (hooks.lean) { if (Math.hypot(sx, sy) > Math.max(DEAD_ZONE, Math.hypot(x, y))) [x, y] = [sx, -sy]; }
      else {
        if (Math.abs(sx) > PUSHED) hold(sx < 0 ? "ArrowLeft" : "ArrowRight");
        if (Math.abs(sy) > PUSHED) hold(sy < 0 ? "up" : "down");
      }
    }
    const leaning = x !== 0 || y !== 0;
    if (leaning || this.leaning) hooks.lean?.(x, y);
    this.leaning = leaning;
    const before = this.down;
    this.down = now;
    for (const [id, { pad, key }] of before) if (!now.has(id)) hooks.release(pad, key);
    for (const [id, { pad, key }] of now) if (!before.has(id)) hooks.press(pad, key);
  }
}
