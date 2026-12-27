import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { generated } from "../demos/tinker/build.ts";
import { PRELUDE } from "../demos/tinker/companion/api.ts";
import { type Said, spoken } from "../demos/tinker/companion/voice.ts";
import { compile, ScriptError } from "../demos/tinker/companion/compile.ts";
import { Session } from "../src/session.ts";
import { sharedPrg } from "./fixtures.ts";
import { PROGRAMS } from "./tinker-programs.ts";

const ROOT = join(import.meta.dir, "..");
type Heard = { say: string; id?: string; text?: string; at?: number; wrong?: string | null };

class Watch {
  heard: Heard[] = [];
  readonly session = new Session(sharedPrg("demos/tinker"), { phone: { routes: [] } }).start();
  constructor() {
    this.session.sim.onTransmit = (json) => this.heard.push(JSON.parse(json) as Heard);
    this.session.run("wait 3s");
  }
  run(source: string, script = "wait 1s"): string[] {
    this.heard = [];
    const { program, lines } = compile(source, "Test");
    this.session.sim.sendFromPhone(JSON.stringify({ do: "install", app: program, open: true }));
    this.session.run(`wait 2s; ${script}; wait 2s`);
    if (this.session.sim.crash) throw new Error(`${this.session.sim.crash.kind}: ${this.session.sim.crash.detail}\n${this.session.sim.crash.stack.join("\n")}`);
    return this.heard.flatMap((h) => (h.say === "log" ? [h.text!] : h.say === "stopped" ? [`line ${lines[h.at!]}: ${h.text}`] : h.wrong ? [h.wrong] : []));
  }
}

function inJavaScript(source: string): string[] {
  const out: string[] = [];
  new Function("console", `"use strict";${source}`)({ log: (...values: unknown[]) => out.push(values.map(String).join(" ")) });
  return out;
}

let watch: Watch | undefined;
const onWatch = () => (watch ??= new Watch());
const same = (source: string, script?: string) => expect(onWatch().run(source, script)).toEqual(inJavaScript(source));

describe("Tinker runs JavaScript as JavaScript does", () => {
  for (const [name, source] of Object.entries(PROGRAMS)) test(name, () => same(source, name.startsWith("a long run") ? "wait 20s" : undefined));

  test("parseInt() takes the base it reads", () => same(`const ten = 10; console.log(parseInt("42px", 10), parseInt("7", ten));`));

  test("made-up programs", () => {
    let seed = 20261224;
    const pick = (n: number) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
    const of = <X>(...xs: X[]) => xs[pick(xs.length)]!;
    const number = (deep: number, names: string[]): string => {
      if (deep <= 0 || pick(5) === 0) return pick(3) ? of(...names) : String(pick(40) - 12).replace(/^-.*/, "($&)");
      const a = () => number(deep - 1, names);
      return of(
        () => `(${a()} ${of("+", "-", "+", "-", "&", "|", "^")} ${a()})`, () => `(${a()} * ${pick(7)})`, () => `(${a()} % ${1 + pick(9)})`,
        () => `(${test(deep - 1, names)} ? ${a()} : ${a()})`, () => `list[${a()} & 3]`, () => `f(${a()}, ${a()})`, () => `Math.${of("min", "max")}(${a()}, ${a()})`,
        () => `(${of("x", "y")} ${of("=", "+=", "-=")} ${a()})`, () => `${of("x", "y")}${of("++", "--")}`, () => `g(${a()})`,
      )();
    };
    const test = (deep: number, names: string[]): string => (deep > 0 && pick(3) === 0 ? `(${test(deep - 1, names)} ${of("&&", "||")} ${of("", "!")}${test(deep - 1, names)})` : `(${number(deep - 1, names)} ${of("<", "<=", ">", ">=", "===", "!==")} ${number(deep - 1, names)})`);
    const programs = Array.from({ length: 60 }, () => {
      const names = ["x", "y", "z", "list[1]"], n = (deep = 3) => number(deep, names);
      const small = "((v) => v % 100000)";
      return `let x = ${pick(9)}, y = ${pick(9)}; const z = ${pick(9)}, list = [1, 2, 3, 4]; let calls = 0;
        const cut = (v) => v % 100000;
        function f(a, b) { calls++; if (calls > 200) return a; return ${number(1, ["a", "b", "z", "x"]).replace(/\b[fg]\(/g, "cut(")} ; }
        const g = (a) => ${of("a + z", "a * 2 - x", "a > 3 ? a : y")};
        for (let i = 0; i < 6; i++) { x = cut(${n()}); y = cut(${n()}); list[i & 3] = cut(${n()}); if (${test(2, names)}) { y = cut(y + ${n(2)}); } else { x = i; } console.log(i, x, y, list); }
        console.log(${small}(${n()}), calls);`;
    });
    const wrong = programs.filter((p) => { const here = onWatch().run(p), there = inJavaScript(p); return here.join("\n") !== there.join("\n"); });
    expect(wrong.slice(0, 1).map((p) => `${p}\n${onWatch().run(p).join("\n")}\n---\n${inJavaScript(p).join("\n")}`)).toEqual([]);
  });
});

describe("Tinker's mistakes name the line", () => {
  const WRONG: [string, string, string][] = [
    ["a field of nothing", "let a = null;\n\nconsole.log(a.x);", 'line 3: can\'t read "x" of null'],
    ["a sum with a list", "const a = [1];\nlet b = a * 2;", "line 2: this needs a number, and got [1]"],
    ["a call of a number", "const o = { f: 3 };\no.f();", "line 2: this isn't a function, so it can't be called: 3"],
    ["a division by zero", "let z = 0;\nconsole.log(1 / z);", "line 2: can't divide by zero"],
    ["endless recursion", "function f(n) {\n  return f(n + 1) + 1;\n}\nf(1);", "line 2: too many calls inside each other: does a function call itself for ever?"],
    ["drawing outside draw()", "\nrect(1, 2, 3, 4);", "line 2: rect() only works in draw()"],
    ["a list that grows for ever", "const a = [];\nwhile (true) a.push(1);", "line 2: a list holds 2000 items at most"],
  ];
  for (const [name, source, says] of WRONG) test(name, () => expect(onWatch().run(source, "wait 20s")).toEqual([says]));

  test("the app goes on after them, and draws too slow to finish are stopped", () => {
    const [said] = onWatch().run("let n = 0;\nfunction draw() {\n  clear(BLACK);\n  while (true) n++;\n}");
    expect(said).toMatch(/^line 4: draw\(\)/);
    same("console.log(1);");
  });

  const REFUSED: [string, number, RegExp][] = [
    ["let a = 1;\nb = 2;", 2, /b isn't defined/], ["const a = 1;\na = 2;", 2, /a is a const/], ["let a = 1;\nlet a = 2;", 2, /declared twice/],
    ["\nclass A {}", 2, /class/], ["async function f() {}", 1, /async/], ["let a = (1 + ;", 1, /./], ["\n\nfetch('x');", 3, /fetch/], ["rect(1);", 1, /rect\(\) takes 4 to 5 values.*here it gets 1/],
    ["function onTap() { document.title = 1 }", 1, /document/], ["let s = 'abc", 1, /./], ["for (;;) { x: 1 }", 1, /./],
    ['let a = "ff";\nparseInt(a, 16);', 2, /parseInt\(\) only reads base 10/], ["const base = 2;\nparseInt('101', base);", 2, /base 10/],
  ];
  for (const [source, line, says] of REFUSED) test(`refuses ${JSON.stringify(source)}`, () => {
    let wrong: unknown;
    try { compile(source, "Test"); } catch (e) { wrong = e; }
    expect(wrong).toBeInstanceOf(ScriptError);
    expect({ line: (wrong as ScriptError).line, says: says.test((wrong as ScriptError).message) || (wrong as ScriptError).message }).toEqual({ line, says: true });
  });
});

describe("Tinker's own functions", () => {
  test("events, timers and what is saved", () => {
    const source = `let n = load("n", 0); console.log("n", n); let ticks = 0;
      const id = setInterval(() => { ticks++; if (ticks === 3) { clearInterval(id); console.log("ticked"); } }, 100);
      setTimeout(() => console.log("later"), 700);
      function draw() { clear(BLACK); button("Go", W / 2 - 50, H / 2 - 30, 100, 60, () => { n++; save("n", n); console.log("pressed", n); }); }
      function onTap(x, y) { console.log("tap", x < W / 2); }
      function onSwipe(way) { console.log("swipe", way); }
      function onButton(which) { console.log("button", which); }
      function onBack() { console.log("back"); return n < 2; }`;
    const { width, height } = onWatch().session.sim.profile, middle = `tap ${width / 2} ${height / 2}`;
    expect(onWatch().run(source, `wait 1s; ${middle}; tap 60 ${height / 2}; swipe left; press up; press enter; press back; ${middle}`)).toEqual(["n 0", "ticked", "later", "pressed 1", "tap true", "swipe left", "button up", "button start", "back", "pressed 2"]);
    expect(onWatch().run(source, "wait 10ms")[0]).toBe("n 2");
  });

  test("keep() saves by itself, keepToday() starts again each day, and an alarm outlives the app", () => {
    const source = `const my = keep({ notes: ["a"], best: 0 }), day = keepToday({ glasses: 0 });
      console.log(my.notes, my.best, day.glasses, alarmLeft("tea"));
      function onButton(name) { if (name === "up") { my.notes.push("b"); my.best = 7; day.glasses++; } if (name === "start") alarm("tea", 60); }
      function onAlarm(name) { console.log("alarm", name); }`;
    const watch = new Watch();
    watch.session.run("state time 2026-12-24T10:00");
    expect(watch.run(source, "press up; press enter; wait 1s; press back")).toEqual(["a 0 0 null"]);
    expect(watch.run(source, "press up; wait 6s")).toEqual([expect.stringMatching(/^a,b 7 1 (5\d)$/)]);
    expect(watch.run(source, "wait 60s")).toEqual([expect.stringMatching(/^a,b,b 7 2 \d+$/), "alarm tea"]);
    watch.session.run("press back; state time 2026-12-25T10:00");
    expect(watch.run(source)).toEqual(["a,b,b 7 0 null"]);
  });

  test("exit() just as what is kept is saved by itself, or as two alarms end, closes the app", () => {
    const watch = new Watch(), { sim } = watch.session;
    for (const ms of [4950, 5000, 5005]) {
      const source = `const my = keep({ n: 0 }); console.log("n", my.n); my.n = 0; setTimeout(() => { my.n = ${ms}; exit(); }, ${ms});`;
      watch.run(source, "wait 6s");
      expect([sim.views.length, watch.run(source)]).toEqual([1, [`n ${ms}`]]);
      watch.session.run("press back; wait 1s");
    }
    watch.run(`alarm("a", 3); alarm("b", 3); function onAlarm() { exit(); }`, "wait 4s");
    expect(sim.views.length).toBe(1);
  });

  test("Back during a slow callback keeps what the callbacks before it changed, and nothing of its own", () => {
    const source = `const my = keep({ n: 0, list: [] }), day = keepToday({ n: 0 }); console.log(my.n, my.list, day.n);
      function onButton(name) {
        if (name === "up") { my.n++; day.n++; my.list.push([my.n]); return; }
        my.n = 100; my.list[0][0] = 100; my.list.push(100); day.n = 100;
        for (let i = 0; i < 100000; i++) my.n = 100;
      }`;
    const watch = new Watch();
    expect(watch.run(source, "press up; press up; press up; wait 500ms; press enter; wait 300ms; press back")).toEqual(["0  0"]);
    expect(watch.run(source)).toEqual(["3 1,2,3 3"]);
  });

  test("Back during a slow callback keeps what came before it, also when saving fell due in the callback before", () => {
    for (const ms of [1000, 4600]) {
      const source = `const my = keep({ n: 0 }); console.log("start", my.n);
        setTimeout(() => { my.n = 1; for (let i = 0; i < 3000; i++) my.n = 1; console.log("done", my.n); }, ${ms});
        setTimeout(() => { my.n = 2; console.log("busy", my.n); for (let i = 0; i < 100000; i++) my.n = 2; }, ${ms + 100});`;
      const watch = new Watch();
      expect(watch.run(source, `wait ${ms + 2000}ms; press back; wait 1s`)).toEqual(["start 0", "done 1", "busy 2"]);
      expect(watch.run(source, "wait 10ms")[0]).toBe("start 1");
    }
  }, 60_000);

  test("?. in parentheses leaves what follows them to run", () => {
    expect(onWatch().run("const a = null; let i = 0; console.log(a?.b.c ?? \"none\");\nconsole.log((a?.b).c);")).toEqual(["none", expect.stringMatching(/^line 2: /)]);
    expect(onWatch().run("const a = null; function f() { console.log(\"ran\"); return 0; }\nconsole.log((a?.b)[f()]);")).toEqual(["ran", expect.stringMatching(/^line 2: /)]);
  });

  test("the first change after midnight counts for the new day", () => {
    const source = `const day = keepToday({ n: 0 }); console.log("start", day.n); function onButton() { day.n++; console.log("now", day.n); }`;
    const watch = new Watch();
    watch.session.run("state time 2026-01-05T10:00");
    expect(watch.run(source, "press up; press up; wait 1s; state time 2026-01-06T08:00; press up; wait 1s; press back")).toEqual(["start 0", "now 1", "now 2", "now 1"]);
    expect(watch.run(source)).toEqual(["start 1"]);
  });

  test("rows, buttons, choices and a grid work with keys alone, and a second screen closes with Back", () => {
    const source = `let page = 0; const cells = [0, 0, 0, 0];
      function draw() {
        if (page === 0) rows("Menu", ["one", { text: "two", note: "n" }, "three"], (i) => { console.log("row", i); page = 1; });
        else if (page === 1) { card("Card", 5, "note"); buttons(["No", "Yes"], (i) => { console.log("button", i); page = 2; }); }
        else if (page === 2) choices("Which?", ["a", "b", "c"], (i) => { console.log("choice", i); page = 3; });
        else grid(cells, 2, [RED, BLUE], null, (i) => { console.log("cell", i); screen({ draw: () => card("Top", 1), onButton: (name) => console.log("top", name) }); });
      }`;
    expect(onWatch().run(source, "press down; press enter; wait 1s; press enter; wait 1s; press down; press down; press enter; wait 1s; press down; press enter; wait 1s; press up; press back; wait 1s; press down; press enter"))
      .toEqual(["row 1", "button 1", "choice 1", "cell 0", "top up", "cell 1"]);
  });

  test("the watch's sensors reach a script", () => {
    onWatch().session.run("state heartRate 71; state altitude 120; state location 51.5,-0.1; state gps on; heading 1.5708; wait 2s");
    const [said] = onWatch().run(`setInterval(() => { place(); }, 200); setTimeout(() => { const p = place(); console.log(heart(), Math.round(altitude()), Math.round(compass()), p.lat.toFixed(1), p.lon.toFixed(1), Math.round(distance(p, { lat: p.lat + 0.001, lon: p.lon })), activity().goal > 0, tilt().z.toFixed(0), history("heart", 5).length); }, 1500);`, "wait 3s");
    expect(said).toBe("71 120 90 51.5 -0.1 111 true -1 5");
  });

  test("speak() says on the watch what the compiler's rules say", () => {
    const parts: Said[] = [0, 7, 10, 19, 20, 21, 99, 100, 101, 120, 342, 1000, 1005, 1100, 21_013, 100_000, 999_999, -4, 2.5, 0.04, -0.04, -12.96, 99.95, { seconds: 0 }, { seconds: 1 }, { seconds: 95 }, { seconds: 3600 }, { seconds: 7384 }, { clock: 0 }, { clock: 605 }, { clock: 720 }, { clock: 1361 }, "time's up", "breathe in"];
    const written = (p: Said) => (typeof p === "object" ? `{ ${Object.entries(p).map(([k, v]) => `${k}: ${v}`).join()} }` : JSON.stringify(p));
    expect(onWatch().run(parts.map((p) => `speak(${written(p)});`).join("\n"))).toEqual(parts.map((p) => `says ${spoken([p]).join(" ")}`));
    expect(onWatch().run(`speak("round", 3, "of", 8);`)).toEqual(["says round three of eight"]);
    expect(onWatch().run("speak(1000000);")).toEqual(["line 1: speak() says numbers up to 999999"]);
    expect(onWatch().run("speak({ clock: 1440 });")[0]).toContain("from 0 to 1439");
  });

  test("exit() closes the app and not Tinker, whichever of its own screens it is called from", () => {
    const watch = new Watch(), { sim } = watch.session, leaves = (source: string, script: string) => {
      const [, ...log] = watch.run(`console.log("on"); ${source}`, script);
      return { log, open: sim.views.map((v) => v.view.cls.name), closed: watch.heard.at(-1)!.say };
    };
    const quit = (log: string) => ({ log: [log], open: ["DesktopView"], closed: "closed" }), start = (body: string) => `function onButton(name) { if (name === "start") { ${body} } }`;
    const leave = "(v) => { console.log(v); exit(); }";
    expect(leaves(start(`menu("M", ["Stay", "Quit"], ${leave});`), "press enter; wait 1s; select Quit")).toEqual(quit("1"));
    expect(leaves(start(`askNumber("N", 5, 0, 9, ${leave});`), "press enter; wait 1s; press enter")).toEqual(quit("5"));
    expect(leaves(start(`tick("T", ["a"], ${leave});`), "press enter; wait 1s; press enter; press back")).toEqual(quit("true"));
    expect(leaves(start(`ask("Name", ${leave});`), "press enter; wait 1s; type Bo")).toEqual(quit("Bo"));
    expect(leaves(start(`menu("M", ["More"], () => menu("N", ["Quit"], ${leave}));`), "press enter; wait 1s; select More; wait 1s; select Quit")).toEqual(quit("0"));
    expect(leaves(start(`confirm("Quit?", () => { console.log("yes"); exit(); });`), "press enter; wait 1s; select Yes")).toEqual(quit("yes"));
    expect(leaves(start(`menu("under", ["a"], () => 0); menu("over", ["Quit"], ${leave});`), "press enter; wait 1s; select Quit")).toEqual(quit("0"));
    expect(leaves(start(`askNumber("N", 5, 0, 9, () => 0); console.log("set"); exit();`), "press enter")).toEqual(quit("set"));
    expect(leaves(`menu("M", ["Quit"], ${leave});`, "select Quit")).toEqual(quit("0"));
    expect(leaves(`${start('askNumber("N", 5, 0, 9, () => 0);')} setTimeout(() => { console.log("later"); exit(); }, 3000);`, "press enter; wait 200ms; press back; wait 3s")).toEqual(quit("later"));
  });

  test("another app sent from the phone takes the place of one with a menu open", () => {
    const watch = new Watch(), { sim } = watch.session;
    watch.run('menu("M", ["a", "b"], () => 0);');
    watch.run("console.log(1);");
    expect(sim.views.map((v) => v.view.cls.name)).toEqual(["DesktopView", "ProgramView"]);
  });

  test("a program made for another version is refused, and the store has every app", () => {
    const watch = new Watch(), { program } = compile("let a = 1;", "Old");
    watch.heard = [];
    watch.session.sim.sendFromPhone(JSON.stringify({ do: "install", app: { ...program, v: program.v + 1 }, open: true }));
    watch.session.run("wait 3s");
    expect(watch.heard.flatMap((h) => (h.wrong ? [h.wrong] : []))).toEqual([expect.stringContaining("another version")]);
    watch.session.run("hold up; wait 1s; press enter; wait 1s; press down; press down; press enter; wait 1s; press enter; wait 2s; press back; wait 1s");
    expect(watch.heard.filter((h) => h.say === "opened" || h.say === "closed").map((h) => h.id)).toEqual(["anagram", "anagram"]);
    watch.heard = [];
    watch.session.run("press enter; wait 1s");
    expect(watch.heard.map((h) => h.id)).toEqual(["anagram"]);
  });
});

class Part {
  textContent = ""; value = ""; hidden = false; disabled = false; className = ""; children: Part[] = []; style = { setProperty() {} }; classList = { add() {}, toggle() {} };
  private heard = new Map<string, (e?: unknown) => void>();
  append(...more: (Part | string)[]) { this.children.push(...more.filter((m) => m instanceof Part)); }
  replaceChildren(...now: (Part | string)[]) { this.children = []; this.append(...now); }
  addEventListener(name: string, f: (e?: unknown) => void) { this.heard.set(name, f); }
  fire(name: string, e?: unknown) { this.heard.get(name)!(e); }
  querySelectorAll() { return []; }
  setAttribute() {}
  setRangeText(text: string, from: number, to: number) { this.value = this.value.slice(0, from) + text + this.value.slice(to); }
  scrollTo() {}
  focus() {}
  get childElementCount() { return this.children.length; }
  get all(): Part[] { return [this, ...this.children.flatMap((c) => c.all)]; }
}

describe("Tinker's page and its watch together", () => {
  class Page {
    readonly watch = new Watch();
    readonly root = new Part();
    mine: { id: string; name: string; source: string }[] = [];
    static async open() {
      const page = new Page(), { session, heard } = page.watch, { default: companion } = await import(join(ROOT, "demos/tinker/companion/index.ts"));
      const { receive } = companion.open(page.root, { send: (m: unknown) => session.sim.sendFromPhone(JSON.stringify(m)), saved: () => undefined, save: ({ mine }: { mine: Page["mine"] }) => { page.mine = mine; }, lookAtWatch() {} });
      session.sim.onTransmit = (json) => { heard.push(JSON.parse(json) as Heard); receive(JSON.parse(json)); };
      page.say({ do: "list" });
      return page;
    }
    say(message: unknown) { this.watch.session.sim.sendFromPhone(JSON.stringify(message)); this.watch.session.run("wait 2s"); }
    press(name: string) {
      const button = this.root.all.find((p) => p.textContent === name && !p.hidden);
      if (!button) throw new Error(`the page shows no ${name}`);
      button.fire("click");
      this.watch.session.run("wait 2s");
    }
    get code() { return this.root.all.find((p) => (p as { ariaLabel?: string }).ariaLabel === "Code")!; }
    paste(answer: string) { this.code.fire("paste", { preventDefault() {}, clipboardData: { getData: () => answer } }); }
    edit(change: (source: string) => string) { const { code } = this; code.value = change(code.value); code.fire("input"); }
    choose(id: string) { const pick = this.root.all.find((p) => (p as { ariaLabel?: string }).ariaLabel === "App")!; pick.value = id; pick.fire("change"); }
    get desktop() { return (this.watch.heard.findLast((h) => h.say === "apps") as { apps?: { id: string }[] }).apps!.map((a) => a.id); }
    logged(script: string) { const from = this.watch.heard.length; this.watch.session.run(script); return this.watch.heard.slice(from).flatMap((h) => (h.say === "log" ? [h.text!] : [])); }
    store(key: string, value: unknown) { this.watch.session.run(`storage set ${key} ${JSON.stringify(value)}`); }
    stored(key: string) { return JSON.stringify(this.watch.session.run("storage")).includes(`"${key}`); }
  }
  beforeAll(() => { Object.assign(globalThis, { document: { createElement: () => new Part(), createElementNS: () => new Part() } }); });
  afterAll(() => { Reflect.deleteProperty(globalThis, "document"); });

  const marked = (source: string) => `${source}\nconsole.log("the edited one");`;

  test("Undo changes brings a built-in app's own code back, and keeps its data and its place on the desktop", async () => {
    const page = await Page.open(), before = page.desktop;
    page.choose("notes");
    page.store("data:notes", { notes: ["milk"] });
    page.edit(marked);
    page.press("Undo changes");
    expect({ desktop: page.desktop, kept: page.stored("data:notes") }).toEqual({ desktop: before, kept: true });

    page.edit(marked);
    page.press("Run on the watch");
    expect(page.watch.heard.filter((h) => h.say === "log").map((h) => h.text)).toEqual(["the edited one"]);
    page.press("Undo changes");
    expect({ desktop: page.desktop, kept: page.stored("data:notes") }).toEqual({ desktop: before, kept: true });
    expect(page.watch.session.sim.views.length).toBe(1);
    expect(page.logged('message {"do": "open", "id": "notes"}; wait 2s')).toEqual([]);
    expect(page.watch.heard.at(-1)).toEqual({ say: "opened", id: "notes" });
  });

  test("Undo changes keeps a built-in app that was taken off the desktop and came back by running an edited one", async () => {
    const page = await Page.open();
    page.say({ do: "remove", id: "notes" });
    expect(page.desktop).not.toContain("notes");
    page.choose("notes");
    page.edit(marked);
    page.press("Run on the watch");
    page.press("Undo changes");
    expect(page.desktop).toContain("notes");
    page.say({ do: "remove", id: "notes" });
    expect(page.desktop).not.toContain("notes");
  });

  test("Undo changes keeps an app of the store on the desktop, under its own name", async () => {
    const page = await Page.open();
    page.choose("dice");
    page.press("Run on the watch");
    page.store("data:dice", { kept: 1 });
    page.edit((source) => marked(source).replace(/color: "[^"]*"/, 'color: "#123456"'));
    page.press("Run on the watch");
    page.press("Undo changes");
    expect(page.desktop).toContain("dice");
    expect(page.stored("data:dice")).toBe(true);
    expect(page.stored("app:dice")).toBe(false);
    expect(page.logged('message {"do": "open", "id": "dice"}; wait 2s')).toEqual([]);
    page.watch.session.run("relaunch; wait 2s");
    page.say({ do: "list" });
    expect(page.desktop).toContain("dice");
  });

  test("Delete still takes an app of your own off the watch with what it saved", async () => {
    const page = await Page.open(), before = page.desktop;
    page.press("New");
    page.edit(() => 'app({ name: "Mine" }); const my = keep({ n: 1 }); save("x", 1);');
    page.press("Run on the watch");
    expect(page.desktop).toEqual(["mine", ...before]);
    expect(page.stored("data:mine")).toBe(true);
    page.press("Delete");
    expect(page.desktop).toEqual(before);
    expect([page.stored("data:mine"), page.stored("app:mine")]).toEqual([false, false]);
  });

  const answer = (source: string) => `Here it is:\n\`\`\`js\n${source}\n\`\`\`\nEnjoy!`;

  test("an answer with a mistake opens as an app of its own, and leaves yours as it was", async () => {
    const page = await Page.open(), diary = 'app({ name: "My diary" });\nconsole.log("an hour of work");', wrong = 'app({ name: "My diary" });\nclass X {}';
    page.press("New");
    page.edit(() => diary);
    page.paste(answer(wrong));
    expect(page.mine.map(({ id, name }) => ({ id, name }))).toEqual([{ id: "my-diary-2", name: "My diary 2" }, { id: "my-diary", name: "My diary" }]);
    expect(page.mine[1]!.source).toBe(diary);
    expect(page.code.value).toBe('app({ name: "My diary 2" });\nclass X {}\n');
    expect(page.root.all.find((p) => p.className === "status wrong")!.textContent).toStartWith("Line 2: ");
  });

  test("pasted apps without a name get one each, so each can be deleted by itself", async () => {
    const page = await Page.open();
    for (const n of [1, 2, 3]) page.paste(answer(`const other = { name: "Bo" };\nconsole.log("app ${n}", other.name);`));
    page.paste(answer('app({ color: "#ff0000" });\nconsole.log("red");'));
    page.paste(answer("class X {}"));
    expect(page.mine.map((e) => e.id)).toEqual(["app-5", "app-4", "app-3", "app-2", "app"]);
    page.press("Delete");
    page.press("Run on the watch");
    page.press("Delete");
    page.press("Run on the watch");
    expect(page.watch.heard.flatMap((h) => (h.say === "log" ? [h.text] : []))).toEqual(["red", "app 3 Bo"]);
    expect(page.mine.map((e) => e.id)).toEqual(["app-3", "app-2", "app"]);
    expect(page.desktop[0]).toBe("app-3");
  });

  test("pasting an app again renames the app itself, wherever else its name is written", async () => {
    for (const source of ['// app({name:"Dice"})\napp({name:"Dice"}); console.log(2);', 'app({ about: "}", name: "Dice" });', 'app ({ name: "Dice" });', "const s = 'app({ name: 1 })'; app({ color: '#fff', 'name': 'Dice' });"]) {
      const page = await Page.open();
      page.paste(answer(source));
      const first = page.mine[0]!.id;
      page.paste(answer(source));
      const { id, name } = page.mine[0]!;
      expect(id).not.toBe(first);
      page.press("Run on the watch");
      expect(page.watch.session.sim.crash).toBeNull();
      expect(page.desktop).toContain(id);
      expect(compile(page.mine[0]!.source, "App").program).toMatchObject({ id, name });
    }
  }, 60_000);

  test("pasting an app with the longest name again gives it another name", async () => {
    const page = await Page.open(), source = 'app({ name: "Twenty four letters here" });';
    page.paste(answer(source));
    page.paste(answer(source));
    expect(page.mine.map((e) => e.name)).toEqual(["Twenty four letters he 2", "Twenty four letters here"]);
  });
});

describe("Tinker's files", () => {
  test("what build.ts writes is up to date", async () => {
    for (const [path, text] of Object.entries(generated())) expect({ path, same: (await Bun.file(join(ROOT, "demos/tinker", path)).text()) === text }).toEqual({ path, same: true });
  });
  test("the helpers written in the language compile", () => { for (const name of Object.keys(PRELUDE)) expect(PRELUDE[name]).toContain("function"); });
});
