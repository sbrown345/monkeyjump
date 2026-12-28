import type { Session } from "../session.ts";
import type { Simulator } from "../sim/sim.ts";
import { isFn, isStr, MChar, MClass, MDict, MDouble, MFloat, MLong, MMethod, MModule, MObj, MStaticSelf, MResourceId, MSym } from "../vm/values.ts";

// Two runs with the same key are explored once. Watch time, timer phase, the random seed and pixels
// stay out of it: with them in, an app with a clock would never reach the same state twice.
export function stateKey(session: Session): string {
  return new Bun.CryptoHasher("sha1").update([session, ...session.peers].map((s) => `${describe(s.sim)} ${watchState(s)}`).join("\n")).digest("hex");
}

function describe(sim: Simulator): string {
  const out: string[] = [];
  const seen = new Map<object, number>();
  const visit = (v: unknown): void => {
    if (v === null || typeof v !== "object") {
      out.push(typeof v === "function" ? "fn" : `${typeof v}:${String(v)}`);
      return;
    }
    if (isStr(v)) return void out.push(`s:${JSON.stringify(String(v))}`);
    if (v instanceof MFloat || v instanceof MDouble || v instanceof MLong) return void out.push(`${v.constructor.name}:${v.v}`);
    if (v instanceof MChar) return void out.push(`c:${v.c}`);
    if (v instanceof MSym) return void out.push(`y:${v.id}`);
    if (v instanceof MResourceId) return void out.push(`r:${v.id}`);
    if (v instanceof MClass || v instanceof MModule) return void out.push(v.path);
    if (v instanceof MStaticSelf) return void out.push(v.cls.path);
    if (isFn(v)) return void out.push(`${v.owner?.name}.${v.name}`);
    const before = seen.get(v);
    if (before !== undefined) return void out.push(`#${before}`);
    seen.set(v, seen.size);
    if (v instanceof Uint8Array) return void out.push(`b:${v.join()}`);
    if (Array.isArray(v)) list("[", v);
    else if (v instanceof MDict) list("{", v.entries().flat());
    else if (v instanceof MMethod) list("m", [v.fn, v.self]);
    else if (v instanceof MObj) list(v.cls.path, [...[...v.f].flat(), v.nat]);
    else if (v instanceof Map) list("map", [...v].flat());
    else if (v instanceof Set) list("set", [...v]);
    else if (Object.getPrototypeOf(v) === Object.prototype) list("obj", Object.entries(v).flat());
    else out.push(v.constructor.name);
  };
  const list = (tag: string, items: unknown[]) => {
    out.push(tag);
    for (const x of items) visit(x);
    out.push(")");
  };
  const { vm } = sim;
  for (const owner of [...vm.moduleByOffset.values(), ...vm.classByOffset.values()]) {
    for (const [k, v] of owner instanceof MClass ? owner.variables() : owner.members) if (!isFn(v)) list(`${owner.path}.${vm.symName(k)}`, [v]);
  }
  visit([sim.exited, sim.sleeping, sim.touchEnabled, sim.shown, sim.app, sim.views, sim.storage, sim.sensor.listener?.cb, sim.audio.playing?.id, sim.audio.handler]);
  visit(sim.timers.map((t) => [t.cb, t.periodUs, t.repeat]));
  visit(sim.events.map((e) => e.label));
  return out.join(" ");
}

// What a script step or the app sets on the watch outside the app's own data. What moves without either stays out:
// the date (only the last one a step set counts), the activity's totals, and the readings a recorded activity plays.
function watchState({ sim, clockSetTo }: Session): string {
  const { watch, sensor, activity, sys } = sim;
  const played = activity.samples?.length ? { speed: 0, heartRate: 0, altitude: 0, location: 0, gps: 0 } : {};
  const notification = sys.notifications.findLast((n) => n.open);
  return JSON.stringify([
    { ...watch, ...played }, [...watch.complications], clockSetTo,
    sensor.moves.at(-1)?.accel, sensor.heading, sensor.gyro.at(-1)?.xyz, sensor.mag.at(-1)?.xyz, sensor.replay, sensor.enabled,
    activity.state, activity.state !== "running" && activity.timerMs > 0, sim.audio.paused?.id, sim.phone !== null, sim.lte?.state,
    notification && [notification.actions, notification.data], sys.messages, sys.pendingData, sys.temporal && "everyS" in sys.temporal ? sys.temporal : !!sys.temporal,
  ], (_, v: unknown) => (typeof v === "bigint" ? String(v) : v));
}

const NAN_SEARCH_OBJECTS = 20_000;

export function nanPath(sim: Simulator): string | undefined {
  const { vm } = sim;
  const seen = new Set<object>();
  const queue: [path: string, value: unknown][] = [["app", sim.app], ...sim.views.flatMap((v): [string, unknown][] => [["view", v.view], ["delegate", v.delegate]])];
  for (const m of vm.moduleByOffset.values()) for (const [k, v] of m.members) if (!isFn(v)) queue.push([`${m.name || "$"}.${vm.symName(k)}`, v]);
  for (let i = 0; i < queue.length && seen.size < NAN_SEARCH_OBJECTS; i++) {
    const [path, v] = queue[i]!;
    if (v instanceof MFloat || v instanceof MDouble) {
      if (!Number.isFinite(v.v)) return `${path} is ${v.v}`;
      continue;
    }
    if (typeof v !== "object" || v === null || seen.has(v)) continue;
    seen.add(v);
    if (Array.isArray(v)) {
      for (const [j, x] of v.entries()) if (typeof x === "object") queue.push([`${path}[${j}]`, x]);
    } else if (v instanceof MObj) for (const [k, x] of v.f) queue.push([`${path}.${vm.symName(k)}`, x]);
    else if (v instanceof MDict) for (const [k, x] of v.entries()) queue.push([`${path}[${String(k)}]`, x]);
  }
  return undefined;
}
