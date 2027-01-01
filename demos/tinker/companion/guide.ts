import tally from "../apps/lists/tally.js" with { type: "text" };
import { CONSTANTS, MANY, type Native, ONE, PRELUDE, TESTING } from "./api.ts";
import { WORDS } from "./voice.ts";
import { NEW_APP } from "./new-app.ts";

export interface Screen { name: string; width: number; height: number; round: boolean }

const JAVASCRIPT = /^(?:\.|Math\.|Object\.|Array|String|Number|parseInt|isNaN|typeof|setInterval|setTimeout|clearInterval|console)/;
const all = [...ONE, ...MANY].filter((n) => !n.hidden);
const own = all.filter((n) => !JAVASCRIPT.test(n.name) && !n.home), from = (home: Native["home"]) => all.filter((n) => n.home === home), usual = all.filter((n) => JAVASCRIPT.test(n.name));
const line = ({ name, help }: Native) => `- ${help ?? `${name}()`}`;
const names = (starts: (name: string) => boolean) => [...new Set([...usual.map((n) => n.name), ...Object.keys(PRELUDE)])].filter(starts).map((n) => n.replace(/^\./, "")).join(", ");
const kind = (from: number, to: number) => Object.keys(CONSTANTS).slice(from, to).join(", ");

// The whole language for a person or an AI that has never seen it. Its lists come from api.ts, so they can't go stale.
export const guide = ({ name, width, height, round }: Screen) => `# Tinker apps

Tinker runs small apps on a Garmin watch. You write one in a small JavaScript, and it is compiled for an interpreter on the watch. One instruction takes about 0.08 ms there, and a loop some 30 times as long as in a native app, so it suits turn-based games, notes, timers, counters and lists, and not action games. The parts that draw whole lists, cards and boards are native and fast, so build from those.

The screen of this watch (${name}) is ${width} × ${height} pixels${round ? " and round, so its corners are cut off: keep things near the middle" : ""}. Use W and H, never fixed numbers, so the app fits other watches. The background is black by default, and dark screens save battery.

## An app is one file

\`\`\`js
${NEW_APP.trim()}
\`\`\`

app() is optional, and its values must be written out. about says in a few words what the app is for. The icon is up to 16 rows of # and . characters. The code at the top level runs once, when the app opens.

These functions are called for you, if you write them:
- draw(): draws the whole screen, from black. It runs after every other callback, so never call it yourself. Draw only in here, and keep it quick: it is stopped after 2200 instructions, about a fifth of a second
- onTap(x, y): a tap that no part took
- onSwipe(way): "left", "right", "up" or "down"
- onButton(name): "up", "down" or "start", when no rows() or pages() took it. Without it, Up and Down choose among the buttons and cells on the screen and Start presses the chosen one, so write it only when buttons do something else, as in a game
- onBack(): return true to stay in the app. Without it, Back closes the app
- onMenu(): Up is held
- onAlarm(name): an alarm() ended
- onClose(): the app is closing

There is no main loop. For a clock or a countdown call refresh(ms) in draw(), and for other timers use setInterval(f, ms), at 100 ms or slower.

## Ready-made parts

Call these in draw(), each time it runs, but screen() and back() from a callback. They draw in the colour of color(), and take their own taps and buttons: Up and Down move through rows() and pages(), and Start presses. So an app made of them needs no onTap or onButton, and works on a watch without a touch screen. A text too long for its place gets smaller letters or a second line, and then ends in "…", so keep titles, rows and labels short.

${from("widgets").map(line).join("\n")}

## Keeping data and waiting

Call keep() and keepToday() once each, at the top level.

${from("keeper").map(line).join("\n")}

## Functions of the watch

${own.map(line).join("\n")}

The texts speak() knows, besides numbers: ${Object.entries(WORDS).filter(([k]) => k !== "numbers").map(([, words]) => words.map((w) => `"${w}"`).join(", ")).join(", ")}.

Colours: "#rrggbb" or ${kind(0, 12)}. Text sizes: ${kind(12, 17)}. Alignment: ${kind(17, 20)}.

## The JavaScript it knows

let, const, functions with default values, arrow functions and closures, if, for, for of, for in, while, do, switch, ? :, &&, ||, ??, ?., template texts, spread in lists, taking apart lists and objects, ++, +=, **, bit operators, comments.

- Lists and texts: ${names((n) => n.startsWith("."))}
- Math: ${names((n) => n.startsWith("Math.")).replaceAll("Math.", "")}, PI
- Also: ${names((n) => !n.startsWith(".") && !n.startsWith("Math."))}

What is different:
- == and === are the same. undefined is null
- No classes, new, this, async, try, regular expressions, Date, JSON, Map, Set or modules. For state use variables, lists and objects
- Whole numbers have 32 bits, and other numbers about 7 digits
- / gives a fraction unless it comes out even. Use Math.floor() for a place in a list
- parseInt() only reads base 10
- A field can't be called like a method of lists and texts, such as sort or fill
- A list holds 2000 items at most, a text 4000 characters, and keep() 1500 values
- Dividing by zero and reading a field of null stop the app with a message and a line number

To be fast: use grid() for boards, rows() and menu() for lists, and keep boards as one flat list of numbers. Work things out when something changes, not in draw().

## Say what it should do, and test it

Put tests at the end of the script. They run before the app goes to a watch, on a pretend one, and take no room on the real one.

\`\`\`js
test("Each press of + counts a glass", () => {
  press("+");
  press("+");
  see("2");
});
test("The count starts again the next day", () => {
  press("+");
  reopen(24 * 3600);
  see("0");
});
always("The count never goes below zero", () => my.count >= 0);
\`\`\`

${TESTING.map(line).join("\n")}

- The names and the presses are shown to the owner in plain English instead of the code, and the owner says whether that is what they meant. So write each name as something they would see happen, in their words, with no names from the code
- Write one test for each thing they asked for, and one for what could go wrong: an empty list, a cancelled question, the next day. Write an always() for what may never happen
- Work through press() and see(), as the owner would. Setting the app's variables in a test hides whether anyone can get there
- Every test starts from an app that was never used, at 10:00 on Monday 5 January 2026. random() gives the same numbers each time, and pretend({ random: [2, 0] }) chooses them
- wait() stands still while a menu or a question is open
- These functions only work inside the tests, so write helpers inside them too, and don't use their names for your own functions
- After the tests, the app is also played in every order of presses there is time for, then at random, with and without sensors. A mistake comes back with the presses that lead to it, written as a test

## A complete example

\`\`\`js
${tally.trim()}
\`\`\`
`;

export const askAnAi = (wish: string, screen: Screen, source?: string) => `${guide(screen)}
## Your task

${source === undefined ? "Write a Tinker app" : "Change the Tinker app below"}: ${wish.trim() || "(describe what you want here)"}

Answer with the complete app in one \`\`\`js block and nothing after it. Use only what is described above.
${source === undefined ? "" : `\n\`\`\`js\n${source.trim()}\n\`\`\`\n`}`;
