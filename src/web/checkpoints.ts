import { type Snapshot, Snapshots } from "../sim/snapshot.ts";
import type { Entry, Moment } from "./tape.ts";

const EVERY_US = 1_000_000;
const MOST = 1000;
const MOST_BYTES = 128 * 1024 * 1024;

export interface Checkpoint<Extra> extends Moment { run: object; tape: Entry[]; snapshot: Snapshot; extra: Extra }

function startsWith(tape: Entry[], from: Entry[], length: number): boolean {
  if (tape === from) return length <= tape.length;
  if (length > tape.length) return false;
  for (let i = 0; i < length; i++) {
    const a = tape[i]!, b = from[i]!;
    if (a !== b && (a.length !== b.length || a.some((v, k) => !Object.is(v, b[k])))) return false;
  }
  return true;
}

// Whole states of the watches along a recording, so going back plays only what came after the nearest one. They stay
// evenly spread as a run gets longer, and never take more than MOST_BYTES.
export class Checkpoints<Extra> {
  readonly all: Checkpoint<Extra>[] = [];
  // After each checkpoint, this many times what it cost goes by before the next.
  restPerCost = 40;
  private snapshots = new Snapshots();
  private restUntil = 0;

  get bytes() { return this.snapshots.bytes; }

  // `run` is what counts the clock: a new launch or a glance starts it again.
  take(run: object, at: Moment, tape: Entry[], roots: object[], extra: Extra) {
    const now = performance.now();
    if (now < this.restUntil || this.all.some((c) => c.run === run && Math.abs(c.clockUs - at.clockUs) < EVERY_US)) return;
    const next = this.all.findIndex((c) => c.run === run && c.clockUs > at.clockUs);
    this.all.splice(next < 0 ? this.all.length : next, 0, { ...at, run, tape, snapshot: this.snapshots.take(roots), extra });
    this.restUntil = performance.now() + this.restPerCost * (performance.now() - now);
    while (this.all.length > MOST || (this.bytes > MOST_BYTES && this.all.length > 1)) this.drop(this.all[this.leastMissed()]!);
  }

  // The last one that `tape` went through and that `early` accepts.
  nearest(tape: Entry[], early: (at: Moment) => boolean): Checkpoint<Extra> | undefined {
    return this.all.filter((c) => c.entries <= tape.length && early(c)).sort((a, b) => b.entries - a.entries)
      .find((c) => startsWith(tape, c.tape, c.entries));
  }

  restore({ snapshot }: Checkpoint<Extra>) { this.snapshots.restore(snapshot); }

  // Keeps those one of `tapes` went through, and files them under it.
  keepOnly(tapes: Entry[][]) {
    for (const c of this.all.slice()) {
      if (tapes.includes(c.tape) && c.entries <= c.tape.length) continue;
      const tape = tapes.find((t) => startsWith(t, c.tape, c.entries));
      if (tape) c.tape = tape;
      else this.drop(c);
    }
  }

  forget() { for (const c of this.all.slice()) this.drop(c); }

  private drop(c: Checkpoint<Extra>) {
    this.all.splice(this.all.indexOf(c), 1);
    this.snapshots.drop(c.snapshot);
  }

  private leastMissed(): number {
    let least = 0, gap = Infinity;
    for (let i = 0; i < this.all.length - 1; i++) {
      const [before, c, after] = [this.all[i - 1], this.all[i]!, this.all[i + 1]!];
      const from = before?.run === c.run ? before.clockUs : 0, to = after.run === c.run ? after.clockUs : c.clockUs + EVERY_US;
      if (to - from < gap) { gap = to - from; least = i; }
    }
    return least;
  }
}
