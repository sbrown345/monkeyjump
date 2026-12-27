export interface PacedFrame {
  // Its place among the frames of the run that set the times, or null once those ran out.
  recorded: number | null;
  // From here a queued page change runs, until the frame itself starts.
  beginUs: number;
  startUs: number;
  endUs: number;
  // Where the clock went on from, which is another run's time when this one is held to it.
  clockAfterUs: number;
  callbacksSinceLastFrame: string[];
}

// Notes when each frame begins, starts and ends. Given another run's frames, it also holds this run's frames to those
// times, so code of another speed plays the same game. Until each time comes, the app's clock can't pass it, or an app
// with more work to do would see time go backwards. A page keeps its frame times in the recording, in whole µs to take
// less room, so it runs on whole µs too: a replay then holds to exactly what happened.
export class FramePacer {
  readonly frames: PacedFrame[] = [];
  private at = 0;
  private phase: "between" | "changing page" | "drawing" = "between";
  private beganUs = 0;
  private callbacks: string[] = [];

  // The run that set the times drew nothing between its last frame and stoppedUs, so neither does this one.
  constructor(private times: readonly PacedFrame[] | null, private stoppedUs = 0, private readonly wholeUs = false) {}

  // From here the run goes at its own speed.
  letGo() {
    this.times = null;
    this.stoppedUs = 0;
  }

  ran(callback: string) {
    this.callbacks.push(callback);
  }

  private whole(us: number) { return this.wholeUs ? Math.ceil(us) : us; }

  nextBeginUs(clockUs: number): number | undefined {
    return this.heldBeginUs(clockUs) ?? (this.wholeUs ? Math.ceil(clockUs) : undefined);
  }

  private heldBeginUs(clockUs: number): number | undefined {
    if (!this.times) return undefined;
    while (this.at < this.times.length && this.times[this.at]!.beginUs < clockUs) this.at++;
    return this.times[this.at]?.beginUs ?? (clockUs < this.stoppedUs ? this.whole(this.stoppedUs) : undefined);
  }

  seenByApp(sinceUs: number, us: number): number {
    const held = this.times?.[this.at];
    const limitUs = this.phase === "between" ? this.heldBeginUs(sinceUs) : this.phase === "drawing" ? held?.clockAfterUs : held?.startUs;
    return limitUs === undefined ? us : Math.min(us, limitUs);
  }

  // A frame's own work isn't cut short, because it is the cost to report.
  afterWork(sinceUs: number, us: number): number {
    return this.phase === "drawing" ? us : this.seenByApp(sinceUs, us);
  }

  begin(clockUs: number): number {
    this.phase = "changing page";
    return (this.beganUs = this.whole(clockUs));
  }

  start(clockUs: number): number {
    this.phase = "drawing";
    return this.times?.[this.at]?.startUs ?? this.whole(clockUs);
  }

  drew(startUs: number, endUs: number): number {
    const held = this.times?.[this.at], clockAfterUs = held?.clockAfterUs ?? this.whole(endUs);
    this.frames.push({ recorded: !this.times || held ? this.at : null, beginUs: this.beganUs, startUs, endUs, clockAfterUs, callbacksSinceLastFrame: this.callbacks });
    this.at++;
    this.phase = "between";
    this.callbacks = [];
    return clockAfterUs;
  }
}

export interface HeldTimes { times: PacedFrame[]; stoppedUs: number }

export function packFrames(frames: PacedFrame[]): number[] {
  const out: number[] = [];
  let fromUs = 0;
  for (const { beginUs, startUs, clockAfterUs } of frames) {
    out.push(beginUs - fromUs, startUs - beginUs, clockAfterUs - startUs);
    fromUs = clockAfterUs;
  }
  return out;
}

export function unpackFrames(packed: number[], firstPlace: number): PacedFrame[] {
  const out: PacedFrame[] = [];
  let atUs = 0;
  for (let i = 0; i < packed.length; i += 3) {
    const beginUs = atUs + packed[i]!, startUs = beginUs + packed[i + 1]!;
    atUs = startUs + packed[i + 2]!;
    out.push({ recorded: firstPlace + i / 3, beginUs, startUs, endUs: atUs, clockAfterUs: atUs, callbacksSinceLastFrame: [] });
  }
  return out;
}
