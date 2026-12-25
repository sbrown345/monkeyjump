import { Session } from "../../src/session.ts";
import { resolvePath } from "../../src/sim/debug.ts";
import { valueToJson } from "../../src/sim/sim.ts";

export const DEGREES = 180 / Math.PI;
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const RUNWAY = { x: 1290, y: 1395, way: 62 / DEGREES, half: 280 };
const LANDING = [[-1150, 90], [-800, 62], [-330, 12], [200, 0]] as const;

// Starts the app and flies it with fingers and buttons, reading numbers in it by paths such as "view.flight.speed".
export function open(prg: string) {
  const session = new Session(prg);
  session.start();
  const sim = session.sim;
  const number = (path: string) => {
    const v = valueToJson(resolvePath(sim, path));
    return Number(v !== null && typeof v === "object" ? Object.values(v)[0] : v);
  };
  let held = "", finger: ReturnType<typeof sim.touchDown> | undefined;
  // Rests a finger on a part of the screen: -1, 0 or 1 to the right, and up.
  const hold = (right: number, up: number) => {
    const spot = right || up ? `${right},${up}` : "";
    if (spot === held) return;
    finger?.lift();
    finger = spot ? sim.touchDown(233 + right * 130, 233 - up * 130) : undefined;
    held = spot;
  };
  const flight = () => {
    const f = (name: string) => number(`view.flight.${name}`);
    return { x: f("x"), y: f("y"), h: f("h"), speed: f("speed"), heading: f("heading"), climb: f("climb"), bank: f("bank"), above: f("above"), power: f("power"), state: f("state") };
  };
  while (number("view.ready") === 0) session.run("wait 500ms");
  return { session, sim, number, hold, flight, wait: (ms: number) => session.run(`wait ${ms}ms`) };
}

export type Game = ReturnType<typeof open>;

// A pilot who looks where the next gate is, leans on that part of the screen, and lands after the last one.
export function pilot(game: Game) {
  const { number, hold, flight, session } = game;
  let leg = 0, set = false;
  return () => {
    const f = flight(), next = number("view.course.next"), gates = 10;
    if (f.state !== 1) { hold(0, 0); return f; }
    let tx: number, ty: number, th: number;
    if (next < gates) {
      const [gx, gy, gh, way] = [0, 1, 2, 3].map((k) => number(`view.course.gates[${next}][${k}]`)) as [number, number, number, number];
      const far = Math.hypot(gx - f.x, gy - f.y), short = Math.min(Math.max(far - 90, 0), 320) * 0.6;
      [tx, ty, th] = [gx - short * Math.sin(way), gy - short * Math.cos(way), gh];
    } else {
      const point = (k: number): [number, number, number] => [RUNWAY.x + (LANDING[k]![0]) * Math.sin(RUNWAY.way), RUNWAY.y + LANDING[k]![0] * Math.cos(RUNWAY.way), LANDING[k]![1]];
      const along = (f.x - RUNWAY.x) * Math.sin(RUNWAY.way) + (f.y - RUNWAY.y) * Math.cos(RUNWAY.way);
      if (leg === 0 && Math.hypot(point(0)[0] - f.x, point(0)[1] - f.y) < 160) leg = 1;
      while (leg > 0 && leg < LANDING.length - 1 && along > LANDING[leg]![0] - 60) leg++;
      [tx, ty, th] = point(leg);
      if (leg >= 1 && !set) { session.run("press enter"); set = true; }
      if (set) {
        const want = leg === LANDING.length - 1 ? 1 : f.speed < 29 ? 2 : f.speed > 33 ? 1 : f.power;
        if (f.power !== want) session.run(`press ${f.power < want ? "up" : "down"}`);
      }
      if (leg === LANDING.length - 1) {
        const across = (f.x - RUNWAY.x) * Math.cos(RUNWAY.way) - (f.y - RUNWAY.y) * Math.sin(RUNWAY.way);
        const off = wrap(RUNWAY.way - across * 0.012 - f.heading);
        const sink = -f.speed * Math.sin(f.climb);
        hold(Math.abs(off) > 0.07 ? Math.sign(off) : 0, f.above < 12 && sink > 1.6 ? 1 : 0);
        return f;
      }
    }
    const far = Math.hypot(tx - f.x, ty - f.y), off = wrap(Math.atan2(tx - f.x, ty - f.y) - f.heading) - f.bank * 0.12;
    const climb = Math.max(-0.42, Math.min(f.speed < 32 ? 0.1 : 0.42, Math.atan2(th - f.h, Math.max(far, 40)))) - f.climb;
    if (next < gates) {
      const want = climb + f.climb > 0.12 ? 5 : 3;
      if (f.power !== want) session.run(`press ${f.power < want ? "up" : "down"}`);
    }
    hold(Math.abs(off) > 0.07 ? Math.sign(off) : 0, Math.abs(climb) > 0.05 ? Math.sign(climb) : 0);
    return f;
  };
}
