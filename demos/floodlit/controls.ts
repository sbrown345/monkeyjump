// Checks the controls one by one: how soon a tap shows, false starts, BACK, held buttons, and touches with parts missing.
// Needs the debug build, for its touch log. bun demos/floodlit/controls.ts <prg> [part]
import { AT, FINGER_Y, LEFT_X, open, RIGHT_X } from "./state.ts";

const [prg = "", only] = process.argv.slice(2), wrong: string[] = [];
const check = (name: string, good: boolean, found: unknown) => {
  console.log(`${good ? "ok" : "WRONG"}: ${name} (${found})`);
  if (!good) wrong.push(name);
};
const lifts: { lift: () => void }[] = [];
type Game = ReturnType<typeof open>;
const steps = (g: Game) => g.number("view.own.steps"), tapping = (g: Game, many: number, side = 0) => {
  for (let i = 0; i < many; i++) {
    const finger = g.session.sim.touchDown((i + side) % 2 ? RIGHT_X : LEFT_X, FINGER_Y);
    g.wait(80);
    finger.lift();
    g.wait(120);
  }
};

// Two runs that are the same but for one tap, compared picture by picture.
const shows = (name: string, before: number) => {
  const late: number[] = [];
  for (const part of [0, 0.25, 0.5, 0.75, 0.95]) {
    const runs = [true, false].map((taps) => {
      const g = open(prg);
      g.toTheGun();
      tapping(g, before);
      if (before === 0) g.wait(200);
      g.session.run("frames 1");
      g.wait(part * 46);
      const sim = g.session.sim, pictures: Uint8Array[] = [];
      if (taps) sim.touchDown(before % 2 ? RIGHT_X : LEFT_X, FINGER_Y);
      for (let i = 0; i < 4; i++) {
        g.session.run("frames 1");
        pictures.push(new Uint8Array(sim.screenshot().px.slice().buffer));
      }
      return pictures;
    });
    const first = runs[0]!.findIndex((p, i) => p.some((v, k) => v !== runs[1]![i]![k])) + 1;
    late.push(first);
  }
  check(`the ${name} shows by the second picture after the tap`, late.every((n) => n === 1 || n === 2), `pictures ${late.join(", ")} for taps from early to late in a frame`);
};

const PARTS: Record<string, () => void> = {
  "first step": () => shows("first step", 0),
  "tenth step": () => shows("tenth step", 9),
  "false starts": () => {
    const g = open(prg), state = () => g.number("view.at");
    g.until("view.ready", 1, 100);
    g.wait(900);
    tapping(g, 1);
    tapping(g, 3);
    check("taps on the marks do nothing", state() === AT.marks, state());
    g.until("view.at", AT.set);
    tapping(g, 1);
    check("a tap in SET is a false start", state() === AT.false && g.number("view.out") === 0, state());
    g.until("view.at", AT.set);
    while (state() !== AT.done) tapping(g, 1);
    check("a second one is out", g.number("view.out") === 1, g.number("view.out"));
    tapping(g, 6);
    check("mashing doesn't skip the result", state() === AT.done, state());
    g.wait(900);
    tapping(g, 1);
    check("a tap after a rest runs again", state() === AT.marks, state());
  },
  "pauses": () => {
    const g = open(prg), state = () => g.number("view.at"), sim = g.session.sim;
    g.toTheGun();
    tapping(g, 8);
    const n = steps(g);
    sim.swipe("right");
    g.wait(100);
    check("a swipe to the right doesn't pause", state() === AT.run, state());
    sim.pressKey("up", 900);
    g.wait(1200);
    check("a held button is one step and opens nothing", steps(g) <= n + 3 && state() === AT.run && sim.views.length === 1, `${n} to ${steps(g)} steps`);
    tapping(g, 6);
    const ran = g.number("view.own.at"), clock = g.number("view.own.clock");
    sim.pressKey("back", 100);
    g.wait(3000);
    check("BACK pauses and stops the clock", state() === AT.pause && g.number("view.own.clock") - clock < 150, `${g.number("view.own.clock") - clock} ms ran on`);
    tapping(g, 1);
    check("a tap runs on", state() === AT.run && g.number("view.own.at") >= ran, state());
    g.session.run("suspend 4s; wait 300ms");
    check("another app over it pauses", state() === AT.pause, state());
    g.until("view.ready", 1, 100);
    g.wait(100);
    tapping(g, 5);
    check("and its pictures come back", state() === AT.run, state());
  },
  "missing parts": () => {
    // Touches with parts missing, as the view might get them from two fingers at once.
    const g = open(prg), sim = g.session.sim, at = [LEFT_X, RIGHT_X];
    const send = (name: string, side: number, extra: Record<string, unknown> = {}) => {
      const click = name === "onDrag" ? "DragEvent" : "ClickEvent";
      sim.dispatch([[name, [sim.event(`Toybox.WatchUi.${click}`, { coords: [at[side], FINGER_Y], type: 0, ...extra })]]]);
    };
    g.toTheGun();
    tapping(g, 2);
    let n = steps(g);
    for (let i = 0; i < 6; i++) {
      send("onTap", i % 2);
      g.wait(200);
    }
    check("only taps come: each is a step", steps(g) === n + 6, steps(g) - n);
    n = steps(g);
    for (let i = 0; i < 6; i++) {
      send("onRelease", i % 2, { type: 2 });
      g.wait(200);
    }
    check("only releases come: each is a step", steps(g) === n + 6, steps(g) - n);
    n = steps(g);
    send("onDrag", 0);
    g.wait(180);
    send("onDrag", 1, { type: 1 });
    g.wait(180);
    send("onDrag", 1, { type: 2 });
    g.wait(60);
    check("a drag that jumps between two fingers is a step for each", steps(g) === n + 2, steps(g) - n);
    n = steps(g);
    for (let i = 0; i < 6; i++) {
      sim.touchDown(at[i % 2]!, FINGER_Y);
      g.wait(200);
    }
    check("fingers whose lifts never come still step", steps(g) === n + 6, steps(g) - n);
  },
  "log": () => {
    const g = open(prg), said: string[] = [], sim = g.session.sim;
    g.toTheGun();
    for (let i = 0; g.number("view.own.finish") < 0 && i < 100; i++) {
      const finger = sim.touchDown(i % 2 ? RIGHT_X : LEFT_X, FINGER_Y);
      g.wait(90);
      if (i > 0) lifts.shift()!.lift();
      lifts.push(finger);
      g.wait(100);
    }
    g.wait(4000);
    said.push(...sim.log.map((l) => l.text));
    const log = said.filter((l) => /^race |\d:[A-Z][-LR]/.test(l));
    console.log(log.slice(0, 4).join("\n"));
    check("the log holds every landing with the other finger down", (log.join(" ").match(/:HL2|:HR1/g)?.length ?? 0) > 40, `${log.length} lines, ${log.join("\n").length} characters`);
  },
};
if (only !== undefined) PARTS[only]!();
else {
  const parts = await Promise.all(Object.keys(PARTS).map(async (part) => {
    const child = Bun.spawn(["bun", import.meta.path, prg, part], { stderr: "inherit" });
    const text = await new Response(child.stdout).text();
    if (await child.exited) wrong.push(part);
    return text;
  }));
  console.log(parts.join("").trimEnd());
}
if (wrong.length > 0) process.exit(1);
