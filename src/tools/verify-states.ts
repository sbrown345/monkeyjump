import { Session } from "../session.ts";
import { FullPool } from "../sim/pool.ts";
import { savesFieldsOf, type Snapshot, Snapshots } from "../sim/snapshot.ts";
import type { Simulator } from "../sim/sim.ts";
import { type Path, Run, type Target } from "./verify-run.ts";

savesFieldsOf(Run, ["target", "covered"]);
savesFieldsOf(Session, []);
savesFieldsOf(FullPool, []);

const MOST_BYTES = 256 * 1024 * 1024;
const LIVE_LAUNCH_BYTES = 4 * 1024 * 1024;

interface Held { run: Run; launch: Simulator; snapshot: Snapshot }

const STEP_END = "\0";
const keyOf = ({ save, steps }: Path) => [save, ...steps, ""].join(STEP_END);
const isLaunch = (key: string) => key.indexOf(STEP_END) === key.length - 1;

export class States {
  private readonly snapshots = new Snapshots(false);
  private readonly leastRecentFirst = new Map<string, Held>();
  readonly unsaved = new Map<string, number>();
  replayed = 0;

  constructor(private readonly target: Target, private readonly covered: Uint8Array, private readonly mostBytes = MOST_BYTES) {}

  get bytes() { return this.snapshots.bytes + new Set([...this.leastRecentFirst.values()].map((h) => h.launch)).size * LIVE_LAUNCH_BYTES; }
  get size() { return this.leastRecentFirst.size; }

  // The run is only good until the next call, which can turn it into another state in place.
  at(path: Path): Run {
    const from = this.nearest(keyOf(path));
    let run: Run;
    if (from) {
      this.snapshots.restore(from.snapshot);
      run = from.run;
      run.forgetCodeRanInOtherStates();
    } else {
      run = new Run(this.target, path.save, this.covered);
      this.hold(run);
    }
    this.replayed += path.steps.length - run.steps.length;
    return run.replay(path.steps.slice(run.steps.length));
  }

  hold(run: Run) {
    const key = keyOf(run);
    if (run.over || this.leastRecentFirst.has(key)) return;
    try {
      this.leastRecentFirst.set(key, { run, launch: run.session.sim, snapshot: this.snapshots.take([run]) });
    } catch (e) {
      const why = (e as Error).message;
      this.unsaved.set(why, (this.unsaved.get(why) ?? 0) + 1);
    }
    while (this.bytes > this.mostBytes && this.size > 1) this.drop();
  }

  private nearest(key: string): Held | undefined {
    let best = "";
    for (const held of this.leastRecentFirst.keys()) if (held.length > best.length && key.startsWith(held)) best = held;
    const held = this.leastRecentFirst.get(best);
    if (held) {
      this.leastRecentFirst.delete(best);
      this.leastRecentFirst.set(best, held);
    }
    return held;
  }

  private drop() {
    const keys = [...this.leastRecentFirst.keys()].slice(0, -1);
    const key = keys.find((k) => !isLaunch(k)) ?? keys[0]!;
    this.snapshots.drop(this.leastRecentFirst.get(key)!.snapshot);
    this.leastRecentFirst.delete(key);
  }
}
