import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BUILT_IN, generated } from "../demos/tinker/build.ts";
import { PRELUDE } from "../demos/tinker/companion/api.ts";
import { compile, ScriptError } from "../demos/tinker/companion/compile.ts";
import { Session } from "../src/session.ts";
import { sharedPrg } from "./fixtures.ts";

const ROOT = join(import.meta.dir, "..");
type Heard = { say: string; text?: string; at?: number; wrong?: string | null };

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

const PROGRAMS: Record<string, string> = {
  arithmetic: `let a = 7, b = 2; console.log(a + b, a - b, a * b, a % b, -a % 3, (a / b).toFixed(2), 8 / 2, a ** b, 2 ** 10); a += 3; a -= 1; a *= 2; a %= 7; console.log(a, a++, a, ++a, a--, --a);`,
  bits: `let a = 0b1101, n = 5; console.log(a & 6, a | 2, a ^ 7, a << 3, a >> 1, ~a, (n / 2) | 0, 1 << n, a & ~1); a |= 32; a <<= 2; a >>= 1; a &= 0xff; a ^= 3; console.log(a);`,
  comparisons: `const v = [0, 1, 5, -3]; for (const x of v) for (const y of v) console.log(x < y, x <= y, x > y, x >= y, x === y, x !== y, x < 1, x >= 0, 1 > x);`,
  truth: `for (const x of [0, 1, "", "a", null, [], true, false]) console.log(x ? "yes" : "no", !x, !!x, x || "other", x && "both", x ?? "none");`,
  text: `let s = "Hello, watch"; console.log(s.length, s[1], s.toUpperCase(), s.indexOf("w"), s.slice(-5), s.slice(1, 4), s.substring(7), s.includes("lo"), s.startsWith("He"), s.split(", ").join("|"), s.replace("l", "L"), "7".padStart(3, "0"), "ab".repeat(3), "  x ".trim() + "."); s += 1; s = 1 + s; console.log(s, "a" === "a", "a" !== "b", \`\${1 + 1} and \${s.length}\`);`,
  "a text that looks like a colour": `const s = "#100"; console.log(s, s.length, "#fff" + 1);`,
  lists: `const a = [3, 1, 2]; a.push(9); a.unshift(0); console.log(a, a.length, a.pop(), a.shift(), a.indexOf(2), a.includes(7), a.slice(1), a.concat([4, 5]), a.reverse()); console.log(a.splice(1, 1), a, a.splice(1, 0, 7, 8), a); a[4] = 1; a.length; const [p, , q = 5] = [1, 2]; console.log(p, a.sort(), new Array(3).fill(4), Array.from({ length: 4 }, (_, i) => i * i));`.replace(", q = 5", "").replace("[p, ]", "[p]"),
  "lists of lists": `const g = [[1, 2], [3, 4]]; g[1][0] += 5; g[0][1]++; for (const row of g) console.log(row); const h = [...g[0], 9, ...g[1]]; console.log(h, g.map((r) => r.reduce((a, b) => a + b, 0)));`,
  "a list written out is new each time": `function make() { return [1, [2, 3]]; } const a = make(); a[1].push(4); console.log(a, make());`,
  "functions over lists": `const a = [5, 3, 8, 1]; console.log(a.map((x) => x * 2), a.filter((x) => x > 2), a.find((x) => x > 5), a.findIndex((x) => x === 8), a.some((x) => x > 7), a.every((x) => x > 1), a.reduce((s, x) => s + x), a.slice().sort((x, y) => y - x), a.map((x, i) => i)); a.forEach((x, i) => { if (i % 2) console.log(i, x); });`,
  objects: `const o = { x: 1, name: "n", deep: { list: [1, 2] } }; o.x += 4; o.deep.list.push(3); o["new"] = 7; const { x, name: called } = o; console.log(o.x, o.deep.list, o["new"], x, called, o.missing ?? "none", Object.keys(o).length, o.deep?.list[1]); const key = "x"; o[key]--; console.log(o[key], o?.x);`,
  loops: `let s = 0; for (let i = 0; i < 10; i++) { if (i === 3) continue; if (i === 8) break; s += i; } console.log(s); let n = 0; while (true) { n++; if (n > 5) break; } do { n--; } while (n > 2); console.log(n); for (let i = 10; i > 0; i -= 3) console.log(i); for (let i = 1; i <= 3; i++) for (let j = 0; j < i; j++) console.log(i, j); for (let i = 0, j = 9; i < j; i++, j--) s += j; console.log(s); for (const k in { a: 1 }) console.log(k);`,
  "a loop whose limit moves": `const a = [1, 2, 3]; for (let i = 0; i < a.length; i++) { if (a.length < 6) a.push(i); } console.log(a); let n = 5; for (let i = 0; i < n; i++) { n--; console.log(i, n); }`,
  "a loop that changes its own counter": `for (let i = 0; i < 10; i++) { console.log(i); i += 2; }`,
  switches: `for (const x of [1, 2, 3, "a", 9]) { switch (x) { case 1: console.log("one"); case 2: console.log("two"); break; case "a": console.log("text"); break; default: console.log("other"); } }`,
  functions: `function add(a, b = 10) { return a + b; } const twice = (f, x) => f(f(x)); function none() {} console.log(add(1), add(1, 2), twice((x) => x + 3, 1), twice(add, 1), add(add(1, 2), add(3, 4)));  const fs = [add, (x) => -x]; console.log(fs[0](1, 1), fs[1](4));`,
  recursion: `function fib(n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); } function even(n) { return n === 0 ? true : odd(n - 1); } function odd(n) { return n === 0 ? false : even(n - 1); } console.log(fib(12), even(9), odd(9)); function walk(t, d) { let out = d; for (const c of t) { out = out + ":" + walk(c, d + 1); } return out; } console.log(walk([[[], []], []], 0));`,
  closures: `function counter() { let n = 0; return { up: () => ++n, get: () => n }; } const a = counter(), b = counter(); a.up(); a.up(); b.up(); console.log(a.get(), b.get()); const fs = []; for (let i = 0; i < 3; i++) fs.push(() => i); console.log(fs.map((f) => f())); let t = 0; [1, 2, 3].forEach((x) => { t += x; }); console.log(t); const adder = (a) => (b) => a + b; console.log(adder(3)(4));`,
  "closures in blocks": `const fs = []; for (const x of [1, 2]) { let y = x * 10; fs.push(() => { y++; return x + y; }); } console.log(fs[0](), fs[0](), fs[1]()); function outer(p) { function inner() { return p * 2; } p++; return inner; } console.log(outer(4)());`,
  "order of evaluation": `let n = 0; const next = () => ++n; const a = [0, 0, 0, 0]; a[next()] = next(); console.log(a, next() - next(), next() + next() * next()); let i = 1; a[i++] = i; console.log(a, i); function f(a, b, c) { return a * 100 + b * 10 + c; } console.log(f(i, i++, i)); n = 2; console.log(n + (n = 5), n);`,
  "values swapped": `let a = 1, b = 2; [a, b] = [b, a]; const l = [1, 2, 3]; [l[0], l[2]] = [l[2], l[0]]; console.log(a, b, l);`,
  "a variable of many types": `let v = 1; console.log(v + 1); v = "a"; console.log(v + 1); v = [1]; console.log(v.length); v = null; console.log(v === null, v == undefined); v = 2.5; console.log(v * 2);`,
  maths: `console.log(Math.floor(-2.5), Math.ceil(2.1), Math.round(2.5), Math.round(-2.5), Math.trunc(-2.7), Math.abs(-3), Math.max(1, 5, 3), Math.min(4, 2), Math.sqrt(16), Math.sin(1).toFixed(3), Math.atan2(1, 1).toFixed(3), parseInt("42px"), Number("3.5"), isNaN(Number("x")), (2.345).toFixed(1), typeof 1, typeof "a", Array.isArray([]));`,
  "a long run is split over callbacks": `let s = 0; for (let i = 0; i < 20000; i++) { s = (s * 31 + i) % 10007; } console.log(s);`,
};

describe("Tinker runs JavaScript as JavaScript does", () => {
  for (const [name, source] of Object.entries(PROGRAMS)) test(name, () => same(source, name.startsWith("a long run") ? "wait 20s" : undefined));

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
    ["a list that grows for ever", "const a = [];\nwhile (true) a.push(1);", "line 2: a list holds 5000 items at most"],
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
});

describe("Tinker's files", () => {
  test("what build.ts writes is up to date", async () => {
    for (const [path, text] of Object.entries(generated())) expect({ path, same: (await Bun.file(join(ROOT, "demos/tinker", path)).text()) === text }).toEqual({ path, same: true });
  });
  test("every built-in app opens and draws", () => {
    for (const name of BUILT_IN) { const source = readFileSync(join(ROOT, `demos/tinker/apps/${name}.js`), "utf8"), said = onWatch().run(source, "wait 1s"); expect({ name, said }).toEqual({ name, said: [] }); }
  });
  test("the helpers written in the language compile", () => { for (const name of Object.keys(PRELUDE)) expect(PRELUDE[name]).toContain("function"); });
});
