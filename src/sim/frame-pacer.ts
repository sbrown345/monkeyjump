export interface PacedFrame {
  // Its place among the frames of the run that set the times, or null once those ran out.
  recorded: number | null;
  // From here a queued page change runs, until the frame itself starts.
  beginUs: number;
  startUs: number;
  endUs: number;
  callbacksSinceLastFrame: string[];
}

// Notes when each frame begins, starts and ends. Given another run's frames, it also holds this run's frames to those
// times, so code of another speed plays the same game. Until each time comes, the app's clock can't pass it, or an app
// with more work to do would see time go backwards.
export class FramePacer {
  readonly frames: PacedFrame[] = [];
  private at = 0;
  private phase: "between" | "changing page" | "drawing" = "between";
  private beganUs = 0;
  private callbacks: string[] = [];

  // The run that set the times drew nothing between its last frame and stoppedUs, so neither does this one.
  constructor(private readonly times: readonly PacedFrame[] | null, private readonly stoppedUs = 0) {}

  ran(callback: string) {
    this.callbacks.push(callback);
  }

  nextBeginUs(clockUs: number): number | undefined {
    if (!this.times) return undefined;
    while (this.at < this.times.length && this.times[this.at]!.beginUs < clockUs) this.at++;
    return this.times[this.at]?.beginUs ?? (clockUs < this.stoppedUs ? this.stoppedUs : undefined);
  }

  seenByApp(sinceUs: number, us: number): number {
    const held = this.times?.[this.at];
    const limitUs = this.phase === "between" ? this.nextBeginUs(sinceUs) : this.phase === "drawing" ? held?.endUs : held?.startUs;
    return limitUs === undefined ? us : Math.min(us, limitUs);
  }

  // A frame's own work isn't cut short, because it is the cost to report.
  afterWork(sinceUs: number, us: number): number {
    return this.phase === "drawing" ? us : this.seenByApp(sinceUs, us);
  }

  begin(clockUs: number) {
    this.phase = "changing page";
    this.beganUs = clockUs;
  }

  start(clockUs: number): number {
    this.phase = "drawing";
    return this.times?.[this.at]?.startUs ?? clockUs;
  }

  drew(startUs: number, endUs: number): number {
    const held = this.times?.[this.at];
    this.frames.push({ recorded: !this.times || held ? this.at : null, beginUs: this.beganUs, startUs, endUs, callbacksSinceLastFrame: this.callbacks });
    this.at++;
    this.phase = "between";
    this.callbacks = [];
    return held?.endUs ?? endUs;
  }
}
