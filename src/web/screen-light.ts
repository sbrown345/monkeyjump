const AFTER_LAST_TOUCH_MS = 10 * 60_000;

// Keeps a phone from dimming and locking in a game that is played by tilting or by watching.
export class ScreenLight {
  private lock: WakeLockSentinel | null = null;
  private asking = false;
  private until = 0;

  extend() { this.until = performance.now() + AFTER_LAST_TOUCH_MS; }

  update(playing: boolean) {
    const on = playing && !document.hidden && performance.now() < this.until;
    if (on === !!this.lock || this.asking) return;
    if (on) return void this.ask();
    void this.lock!.release();
    this.lock = null;
  }

  private async ask() {
    this.asking = true;
    try {
      const lock = await navigator.wakeLock.request("screen");
      lock.addEventListener("release", () => { if (this.lock === lock) this.lock = null; });
      this.lock = lock;
    } catch {
      this.until = 0;
    }
    this.asking = false;
  }
}
