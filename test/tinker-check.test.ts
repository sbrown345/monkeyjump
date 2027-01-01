import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { APPS } from "../demos/tinker/build.ts";
import { compile } from "../demos/tinker/companion/compile.ts";
import { check, mistakes, promises, passed } from "../demos/tinker/companion/check.ts";
import { sizeOf } from "../demos/tinker/companion/edges.ts";
import { type Do, Watch } from "../demos/tinker/companion/watch.ts";
import { Stop } from "../demos/tinker/companion/vm.ts";
import { Session } from "../src/session.ts";
import { fontMetricsFor } from "../src/toybox/graphics.ts";
import { PerfTrace } from "../src/sim/perf-trace.ts";
import { sharedPrg } from "./fixtures.ts";
import { PROGRAMS } from "./tinker-programs.ts";

const FOLDER = join(import.meta.dir, "../demos/tinker/apps");
const PRESSES = 25, SEED = 1;
const random = (seed: number) => (n: number) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };

// The pretend watch keeps what mj cuts off, and draws no marks for a line break.
const plain = (t: string) => t.replace(/\s+/g, " ").trim();
const covers = (whole: string[], parts: string[]) => parts.find((p) => !whole.some((w) => w === p || (p.endsWith("…") && w.startsWith(p.slice(0, -1).trim())) || w.endsWith("…") && p.startsWith(w.slice(0, -1).trim())));

// Presses the same things in mj and on the pretend watch, and says where the texts on the two screens part.
export function parting(file: string, seed: number): string | null {
  const source = readFileSync(join(FOLDER, `${file}.js`), "utf8"), { program } = compile(source, file), next = random(seed);
  const perfTrace = new PerfTrace(), session = new Session(sharedPrg("demos/tinker"), { logFile: false, phone: { routes: [] }, randomSeed: SEED, perfTrace }).start(), { sim } = session, { width, height } = sim.profile;
  sim.onTransmit = () => {};
  // A clock would differ by the moments the two take, so its digits don't count.
  const clocked = /\b(now|seconds|clock|time|refresh|setInterval|steps)\(/.test(source), digits = (t: string) => (clocked ? t.replace(/\d+/g, "0") : t);
  session.run("state time 2026-01-05T10:00; wait 500ms");
  sim.sendFromPhone(JSON.stringify({ do: "install", app: program, open: true }));
  session.run("wait 3s");
  const watch = new Watch(program, { screen: { width, height, round: true } }), did: string[] = [];
  watch.state.random = SEED;
  watch.exploring = true;
  watch.open();
  watch.act({ do: "wait", seconds: 2 });
  const both = (what: Do, step: string) => { did.push(step); const was = sim.now(), ours = watch.state.ms; session.run(`${step}; wait 2700ms`); watch.act(what); watch.act({ do: "wait", seconds: Math.max(0, (sim.now() - was) / 1e6 - (watch.state.ms - ours) / 1000) }); };
  let lookedAgain = false;
  for (let i = 0; i <= PRESSES; i++) {
    const { state } = watch, dialog = state.dialogs.at(-1);
    if (sim.crash) return `${file}: ${sim.crash.detail} after ${did.join("; ")}`;
    if (state.closed) return null;
    if (dialog) {
      if (dialog.kind === "menu") { const pick = dialog.items[next(dialog.items.length)]!; both({ do: "press", what: pick }, `select ${pick}`); }
      else if (dialog.kind === "number") both({ do: "key", name: "start" }, "press enter");
      else if (dialog.kind === "confirm") both({ do: "key", name: "back" }, "press back");
      else both({ do: "type", value: "7" }, "type 7");
      continue;
    }
    const last = perfTrace.frames.at(-1)!.n, theirs = perfTrace.texts.filter((t) => t.frame === last && t.run === perfTrace.run).map((t) => digits(plain(t.text))).filter(Boolean);
    const { frame, toast } = state, letters = frame.areas.some((a) => a.label === "q"), keys = letters ? frame.areas.map((a) => a.label) : [];
    const ours = [...frame.texts, ...keys, ...(toast ? [toast.words] : [])].map((t) => digits(plain(t))).filter(Boolean);
    const extra = covers(ours, theirs), missing = covers(theirs, ours.filter((t) => t !== digits(plain(toast?.words ?? ""))));
    // An app with a clock may be changing its words just as the two are compared.
    if ((extra !== undefined || missing !== undefined) && clocked && !lookedAgain) {
      lookedAgain = true;
      session.run("wait 300ms");
      watch.act({ do: "wait", seconds: 0.3 });
      i--;
      continue;
    }
    lookedAgain = false;
    if (extra !== undefined || missing !== undefined) return `${file}: mj shows ${JSON.stringify(theirs)}, and the pretend watch ${JSON.stringify(ours)}, after ${did.join("; ")}`;
    const places: { x: number; y: number }[] = frame.areas.map((a) => ({ x: Math.round((a.x + a.right) / 2), y: Math.round((a.y + a.bottom) / 2) })), { board } = frame;
    if (board) for (let c = 0; c < board.count; c++) places.push({ x: Math.round(board.left + (c % board.columns + 0.5) * board.size), y: Math.round(board.top + (Math.floor(c / board.columns) + 0.5) * board.size) });
    const kind = next(10);
    if (places.length && kind < 7) { const at = places[next(places.length)]!; both({ do: "tap", ...at }, `tap ${at.x} ${at.y}`); }
    else { const [name, key] = ([["up", "up"], ["down", "down"], ["start", "enter"]] as const)[next(3)]!; both({ do: "key", name }, `press ${key}`); }
  }
  return null;
}

// These show what a sensor says, and the two watches are in different places.
const SENSING = /\b(heart|battery|activity|tilt|compass|place|altitude|pressure|weather|sun|history)\(/;

describe("the pretend watch shows what mj shows", () => {
  for (const { category, ids } of APPS) test(category, () => { expect(ids.filter((id) => !SENSING.test(readFileSync(join(FOLDER, category, `${id}.js`), "utf8"))).map((id, i) => { try { return parting(`${category}/${id}`, i + 1); } catch (e) { if (e instanceof Stop) return `${id}: ${e.message}`; throw e; } }).filter(Boolean)).toEqual([]); });
});

// What test/tinker.test.ts runs on the watch itself, against the same JavaScript.
const logs = (source: string, seconds = 0): string[] => { const watch = new Watch(compile(source).program); watch.open(); if (seconds) watch.act({ do: "wait", seconds }); return watch.state.logs; };
function inJavaScript(source: string): string[] {
  const out: string[] = [];
  new Function("console", `"use strict";${source}`)({ log: (...values: unknown[]) => out.push(values.map(String).join(" ")) });
  return out;
}

describe("the pretend watch runs JavaScript as JavaScript does", () => {
  for (const [name, source] of Object.entries(PROGRAMS)) test(name, () => expect(logs(source)).toEqual(inJavaScript(source)));

  test("the order of an object's keys is the watch's", () => {
    const source = `const o = {}; for (const w of ["pear", "fig", "apple", "kiwi", "plum", "lime", "date", "nut"]) o[w] = 1; console.log(Object.keys(o));`;
    const heard: string[] = [], session = new Session(sharedPrg("demos/tinker"), { logFile: false, phone: { routes: [] } }).start();
    session.sim.onTransmit = (json) => { const m = JSON.parse(json) as { say: string; text: string }; if (m.say === "log") heard.push(m.text); };
    session.run("wait 3s");
    session.sim.sendFromPhone(JSON.stringify({ do: "install", app: compile(source).program, open: true }));
    session.run("wait 3s");
    expect(heard).toEqual(logs(source));
  });
});

test("the pretend watch starts the day before a timer that ends after midnight", () =>
  expect(logs(`const day = keepToday({ n: 0 }); day.n = 5; console.log(day.n); setTimeout(() => { day.n++; console.log(day.n); }, 15 * 3600000);`, 16 * 3600)).toEqual(["5", "1"]));

const COUNTER = `app({ name: "Water", about: "Counts glasses" });
const my = keepToday({ glasses: 0 });
function draw() {
  card("Water", my.glasses, my.glasses >= 8 ? "Done!" : "of 8");
  buttons(["-", "+"], (i) => { my.glasses = Math.max(0, my.glasses + (i ? 1 : -1)); });
}
`;
const TESTS = `test("Each press of + counts a glass", () => {
  press("+"); press("+");
  see("2");
  expect("the number of glasses", my.glasses, 2);
});
test("The count starts again the next day, and not before", () => {
  press("+");
  reopen();
  see("1");
  reopen(24 * 3600);
  see("0");
});
always("The count never goes below zero", () => my.glasses >= 0);
`;

describe("checking an app", () => {
  test("its tests, its rules, and what they promise in plain English", () => {
    const report = check(COUNTER + TESTS);
    expect(mistakes(report)).toBe("");
    expect(passed(report)).toBe(true);
    expect(promises(report)).toStartWith(`1. Each press of + counts a glass
   Press "+" twice. The screen shows "2", and the number of glasses is 2.
2. The count starts again the next day, and not before
   Press "+", then close the app and open it again. The screen shows "1". Close the app and open it 1 day later. The screen shows "0".

Always:
- The count never goes below zero
`);
  });

  test("a watch gets the program without them", () => {
    const { v: _v, ...bare } = compile(COUNTER).program, { v: _w, ...stripped } = compile(COUNTER + TESTS).program;
    expect(stripped).toEqual(bare);
    expect(compile(COUNTER + TESTS, "", true).program.code.length).toBeGreaterThan(bare.code.length);
  });

  test("a test that fails says where, and what the screen shows", () => {
    const [first] = check(COUNTER.replace("i ? 1", "i ? 2") + TESTS).tests;
    expect(first!.wrong).toEqual({ line: 9, text: '"2" isn\'t on the screen. It shows "Water", "4", "of 8", "-", "+"' });
  });

  test("a broken rule is found with the fewest presses, though no test tries them", () => {
    const { findings } = check(COUNTER.replace("Math.max(0, my.glasses + (i ? 1 : -1))", "my.glasses + (i ? 1 : -1)") + TESTS);
    expect(findings).toEqual([expect.objectContaining({ kind: "rule", code: 'press("-");', text: "this rule is broken: The count never goes below zero", steps: 'Press "-".' })]);
  });

  const WRONG: [string, string, Record<string, unknown>][] = [
    ["a crash three presses deep", `const names = ["a", "b"]; let at = 0; function draw() { card("Name", names[at].length); buttons(["Next"], () => { at++; }); }`, { code: 'press("Next"); press("Next");', line: 1 }],
    ["a watch with no heart rate", `function draw() { const h = heart(); card("Heart", h + 0, ""); buttons(["Go"], () => {}); }`, { steps: "With no heart rate, GPS, weather or sensors on the watch, open the app." }],
    ["an answer left empty", `let name = "x"; function draw() { card("Name", name[0].toUpperCase()); buttons(["Name"], () => ask("", (t) => { name = t.split("").map((c) => c.length / t.indexOf(c)).join(); })); }`, { code: expect.stringContaining('type("Test");') }],
    ["a draw() that grows too slow", `const a = []; function draw() { let t = 0; for (const x of a) t += x; text(t, 200, 200); button("More", 100, 300, 200, 60, () => { for (let i = 0; i < 300; i++) a.push(1); }); }`, { text: expect.stringContaining("draw() takes too long") }],
    ["a function that never ends", `function draw() { buttons(["Go"], () => { while (true) {} }); }`, { text: "this never ends", code: 'press("Go");' }],
    ["too many timers", `function draw() { buttons(["Go"], () => { setInterval(() => {}, 60000); }); }`, { text: "too many timers: 20 at most" }],
  ];
  for (const [name, source, found] of WRONG) test(`finds ${name}`, () => expect(check(source).findings[0]).toMatchObject(found));

  test("finds what the round edge cuts off, and lets the middle be", () => {
    const at = (y: number, words = "Neck, left and right") => check(`function draw() { text(${JSON.stringify(words)}, W / 2, H * ${y}, MEDIUM); }`).findings;
    expect(at(0.12)).toEqual([expect.objectContaining({ kind: "cut", line: 1, text: expect.stringMatching(/^the round edge of the watch cuts off "Neck, left and right" by \d+ pixels$/) })]);
    expect(at(0.12, "Neck")).toEqual([]);
    expect(at(0.5)).toEqual([]);
    expect(mistakes(check(`let n = 1; function draw() { button("Next", 10, 10 * n, 100, 60, () => { n = 0; }); }`))).toContain('cuts off the button "Next"');
  });

  test("finds a text that ends in … on the watch, wherever it is", () => {
    const PARTS: [string, (words: string) => string, string?][] = [
      ["a card's title", (w) => `card(${w}, 2027)`], ["a card's value", (w) => `card("A", ${w})`], ["a card's note", (w) => `card("A", 1, ${w})`],
      ["the title of a card with buttons", (w) => `card(${w}, 2027); buttons(["A"], () => {})`], ["the value of a card with buttons", (w) => `card("A", ${w}); buttons(["A"], () => {})`], ["the note of a card with buttons", (w) => `card("A", 1, ${w}); buttons(["A"], () => {})`],
      ["a list's title", (w) => `rows(${w}, ["A"])`], ["a row", (w) => `rows("A", [${w}])`], ["a row with a tick", (w) => `rows("A", [{ text: ${w}, done: true }])`], ["a row's note", (w) => `rows("A", [{ text: "A", note: ${w} }])`],
      ["an item of list()", (w) => `list([${w}], 0, "A")`], ["the title of list()", (w) => `list(["A"], 0, ${w})`], ["a paragraph", (w) => `paragraph(${w}, W * 0.2, H * 0.3, W * 0.6, H * 0.3, MEDIUM)`],
      ["a button", (w) => `buttons([${w}, "B"], () => {})`], ["a question", (w) => `choices(${w}, ["A", "B"], () => {})`], ["the last of four answers", (w) => `choices("A", ["Something long", "B", "C", ${w}], () => {})`],
      ["a toast", (w) => `buttons(["Go"], () => toast(${w}))`, "press enter"], ["the title of askNumber()", (w) => `buttons(["Go"], () => askNumber(${w}, 1, 0, 9, () => {}))`, "press enter"],
    ];
    const LONG = "Happy New Year to all of you who still wear a watch and read what is on it until the very last word of a text that goes on and on and on, far past the end of anything a round screen has room for, as some people do";
    for (const [part, draw, press] of PARTS) {
      const seen = new Set<boolean>();
      for (const length of [5, 14, 30, 61, 124, LONG.length]) {
        const source = `function draw() { ${draw(JSON.stringify(LONG.slice(0, length)))}; }`, perfTrace = new PerfTrace();
        const session = new Session(sharedPrg("demos/tinker"), { logFile: false, phone: { routes: [] }, perfTrace }).start();
        session.sim.onTransmit = () => {};
        session.run("wait 500ms");
        session.sim.sendFromPhone(JSON.stringify({ do: "install", app: compile(source).program, open: true }));
        session.run(`wait 2s${press ? `; ${press}; wait 500ms` : ""}`);
        const last = perfTrace.frames.at(-1)!.n, cut = perfTrace.texts.some((t) => t.frame === last && t.run === perfTrace.run && t.text.endsWith("…"));
        seen.add(cut);
        expect({ part, length, short: check(source, { effort: 2000 }).findings.some((f) => f.kind === "short") }).toEqual({ part, length, short: cut });
      }
      expect({ part, seen: seen.size }).toEqual({ part, seen: 2 });
    }
  });

  test("a greeting of the size that was cut short fits whole", () => {
    expect(check(`function draw() { card("Happy New Year", 2027, "1 January 2027"); }`).findings).toEqual([]);
    expect(mistakes(check(`function draw() { buttons(["Forget about it", "No"], () => {}); }`))).toContain('a button has no room for "Forget about it", and ends it in "…". Say it in fewer words');
  });

  test("knows how wide the watch's own letters are", () => {
    const { sim } = new Session(sharedPrg("demos/tinker"), { logFile: false, phone: { routes: [] } }).start(), fonts = [0, 1, 2, 4, 7];
    for (const words of ["Neck, left and right", "Won! 12 : 07", "12:34", "WAVY quiz (50%)"]) fonts.forEach((font, size) => {
      const theirs = fontMetricsFor(sim, size === 4 && !/^[\d:.-]*$/.test(words) ? 4 : font).width(words);
      expect(Math.abs(sizeOf(words, size, sim.profile).w - theirs)).toBeLessThan(theirs * 0.03 + 2);
    });
  });

  test("what the last version saved can break the next one", () => {
    const before = `const my = keep({ list: [] }); function draw() { card("List", my.list.length); buttons(["Add"], () => my.list.push("milk")); }`;
    const after = `const my = keep({ list: [] }); function draw() { card("List", my.list.length ? my.list[0].price - 0 : "none"); buttons(["Add"], () => my.list.push({ price: 2 })); }`;
    expect(check(after).findings).toEqual([]);
    expect(check(after, { before }).findings[0]).toMatchObject({ steps: "Open the app with what its last version saved." });
  });

  test("says when every order of presses was tried, and when not", () => {
    expect(promises(check(`let on = false; function draw() { buttons([on ? "Off" : "On"], () => { on = !on; }); }`))).toContain("every order of the buttons");
    expect(promises(check(`let n = 0; function draw() { card("N", n); buttons(["+"], () => { n++; }); }`))).toContain("more than I could try");
    expect(promises(check(`function draw() { buttons(["Go"], () => { const x = [1][5]; card(x, x.y); }); }`))).toMatch(/Known problems:\n- Press "Go"\. The app stops: /);
  });

  test("a test that sets the app's values itself says so, and one that checks nothing fails", () => {
    const [sets, nothing] = check(`${COUNTER}test("Eight is enough", () => { my.glasses = 8; see("Done!"); });\ntest("Nothing", () => { press("+"); });`).tests;
    expect(sets).toEqual({ name: "Eight is enough", steps: `The test changes the app's values by itself. The screen shows "Done!".` });
    expect(nothing!.wrong!.text).toContain("checks nothing");
  });

  test("a menu shows notes, and tick() gives back what is ticked, on the pretend watch and in mj", () => {
    const source = `app({ name: "Packing", about: "What to take" });
let bag = [false, true, false], said = "";
function draw() { text(said, W / 2, H / 2); }
function onButton(b) {
  if (b === "up") menu("Trip", [{ text: "Where", note: "Lisbon" }, "When"], (i, words) => { said = i + words; });
  else tick("Take", ["Tent", { text: "Lamp", note: "charged", done: bag[1] }, "Rope"], (ticked) => { bag = ticked; said = ticked.join(" "); });
}
test("Ticks are kept", () => { key("down"); see("charged"); press("Rope"); press("Lamp"); key("back"); see("false false true"); });
test("A note is a second line", () => { key("up"); see("Lisbon"); press("Where"); see("0Where"); });`;
    const { program } = compile(source, "packing"), result = check(source);
    expect(mistakes(result)).toBe("");
    const perfTrace = new PerfTrace(), session = new Session(sharedPrg("demos/tinker"), { logFile: false, phone: { routes: [] }, randomSeed: SEED, perfTrace }).start(), { sim } = session;
    sim.onTransmit = () => {};
    sim.sendFromPhone(JSON.stringify({ do: "install", app: program, open: true }));
    session.run("wait 3s; press down; wait 300ms");
    expect(sim.menuState()!.items.map((i) => i.label)).toEqual(["Tent", "Lamp", "Rope"]);
    session.run("select Rope; select Lamp; press back; wait 500ms");
    expect(sim.menuState()).toBeNull();
    expect(perfTrace.texts.at(-1)!.text).toBe("false false true");
    session.run("press up; wait 300ms; select Where; wait 500ms");
    expect(sim.crash).toBeNull();
    expect(perfTrace.texts.at(-1)!.text).toBe("0Where");
  });

  test("time, menus, questions, chance and alarms can be tested", () => {
    const report = check(`let said = "", n = 0;
function onAlarm(name) { said = name + " rang"; }
function draw() { card(said || "Nothing", n); buttons(["Ask", "Dice", "Alarm"], (i) => {
  if (i === 0) menu("What?", ["Name", "Number"], (k) => (k ? askNumber("How many", 5, 1, 9, (v) => { n = v; }) : ask("", (t) => confirm("Sure?", () => { said = t; }))));
  if (i === 1) n = random(6) + 1;
  if (i === 2) alarm("tea", 300); }); }
test("a", () => { press("Ask"); see("Number"); press("Name"); type("Ada"); see("Sure?"); press("Yes"); see("Ada"); });
test("b", () => { press("Ask"); press("Number"); type(7); see("7"); });
test("c", () => { pretend({ random: [2] }); press("Dice"); see("3"); });
test("d", () => { press("Alarm"); wait(299); notSee("tea rang"); wait(1); see("tea rang"); });
test("e", () => { press("Alarm"); reopen(600); see("tea rang"); });`);
    expect(mistakes(report)).toBe("");
    expect(report.tests.map((t) => t.steps)[3]).toBe('Press "Alarm", then wait 299 seconds. The screen doesn\'t show "tea rang". Wait 1 second. The screen shows "tea rang".');
  });

  test("what draw() changes isn't told as the test's doing", () => {
    const report = check(`let shown = 0; function draw() { shown = second(); card("Clock", shown); refresh(1000); } function second() { return Math.floor(now() / 1000) % 7; } test("a", () => { wait(3); see("Clock"); });`);
    expect(report.tests[0]!.steps).toBe("Wait 3 seconds. The screen shows \"Clock\".");
  });

  test("what an app says can be tested, and a word the voice lacks is refused", () => {
    const report = check(`let n = 0;
function draw() { card("Round", n); buttons(["Next"], () => { n += 1; speak("round", n, "of", 8); }); }
test("It says the round", () => { press("Next"); press("Next"); hear("round", 2, "of", 8); });
test("It says another", () => { press("Next"); hear("round", 2); });`);
    expect(report.tests[0]!.steps).toBe('Press "Next" twice. It says "round two of eight".');
    expect(mistakes(report)).toContain('the app should have said "round two", and last said "round one of eight"');
    expect(() => compile(`speak("abracadabra");`)).toThrow(`speak() doesn't know "abracadabra"`);
    expect(mistakes(check(`const words = ["go", "abracadabra"]; function draw() { buttons(["A"], () => speak(words[1])); } test("a", () => { press("A"); see("A"); });`))).toContain("abracadabra");
    expect(compile(`speak("go");`).program.speaks).toBe(true);
    expect(compile(`speak("go");`).program).not.toHaveProperty("sentences");
  });

  test("speak() takes a sentence written out in it, which the program lists to be recorded", () => {
    const app = `function draw() { buttons(["Tea", "Twice"], (i) => { if (i) speak("Bingo!"); else speak("The tea is ready."); }); }`;
    const said = `${app} test("Tea", () => { press("Tea"); hear("The tea is ready."); });`;
    expect(compile(app).program.sentences).toEqual(["Bingo!", "The tea is ready."]);
    expect(mistakes(check(said))).toBe("");
    expect(() => compile(`speak("The tea is ready", 3);`)).toThrow("has to be the only part of speak()");
    expect(() => compile(`speak("${"tea ".repeat(30)}");`)).toThrow("100 characters");
    expect(mistakes(check(`let a = "The tea"; function draw() { buttons(["A"], () => speak(a + " is ready.")); } test("a", () => { press("A"); see("A"); });`))).toContain("write the whole sentence out");
    expect(compile(`beep(1);`).program).not.toHaveProperty("speaks");
  });

  test("words that belong to tests are refused elsewhere, and an app may have its own test()", () => {
    expect(() => compile(`function draw() { press("a"); }`)).toThrow("press() only works inside test()");
    expect(() => compile(`function draw() { test("a", () => {}); }`)).toThrow("top level");
    expect(() => compile(`function wait() {}\ntest("a", () => { wait(); });`)).toThrow("name this something else");
    expect(check(`function test(a) { return a; } test(1); function draw() { text(test(2), 9, 9); }`).tests).toEqual([]);
  });

  test("none of the hundred apps breaks", () => {
    const broken = APPS.flatMap(({ category, ids }) => ids.map((id) => ({ id, wrong: mistakes(check(readFileSync(join(FOLDER, category, `${id}.js`), "utf8"), { effort: 600_000 })) }))).filter((a) => a.wrong);
    expect(broken).toEqual([]);
  });
});
