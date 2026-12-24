import tally from "../apps/tally.js" with { type: "text" };
import { CONSTANTS, MANY, type Native, ONE, PRELUDE } from "./api.ts";

export interface Screen { name: string; width: number; height: number; round: boolean }

const JAVASCRIPT = /^(?:\.|Math\.|Object\.|Array|String|Number|parseInt|isNaN|typeof|setInterval|setTimeout|clearInterval|console)/;
const own = [...ONE, ...MANY].filter((n) => !JAVASCRIPT.test(n.name)), usual = [...ONE, ...MANY].filter((n) => JAVASCRIPT.test(n.name));
const line = ({ name, help }: Native) => `- ${help ?? `${name}()`}`;
const names = (starts: (name: string) => boolean) => [...new Set([...usual.map((n) => n.name), ...Object.keys(PRELUDE)])].filter(starts).map((n) => n.replace(/^\./, "")).join(", ");
const kind = (from: number, to: number) => Object.keys(CONSTANTS).slice(from, to).join(", ");

// The whole language for a person or an AI that has never seen it. Its lists come from api.ts, so they can't go stale.
export const guide = ({ name, width, height, round }: Screen) => `# Tinker apps

Tinker runs small apps on a Garmin watch. You write one in a small JavaScript, and it is compiled for an interpreter on the watch. One instruction takes about 0.08 ms there, and a loop some 30 times as long as in a native app, so it suits turn-based games, notes, timers, counters and lists, and not action games.

The screen of this watch (${name}) is ${width} × ${height} pixels${round ? " and round, so its corners are cut off: keep things near the middle" : ""}. Use W and H, never fixed numbers, so the app fits other watches. The background is black by default, and dark screens save battery.

## An app is one file

\`\`\`js
app({ name: "Dice", color: "#e4572e", icon: ["########", "#......#", "#.#....#", "#......#", "#....#.#", "#......#", "########"] });

let value = 1;

function draw() {
  text(value, W / 2, H / 2, HUGE);
  text("Tap to roll", W / 2, H * 0.75, SMALL);
}

function onTap(x, y) { value = random(6) + 1; vibrate(50); }
function onButton(name) { if (name === "start") onTap(0, 0); }
\`\`\`

app() is optional. Its icon is up to 16 rows of # and . characters. The code at the top level runs once, when the app opens.

These functions are called for you, if you write them:
- draw(): draws the whole screen, from black. It runs after every other callback, so never call it yourself. Draw only in here, and keep it quick: it is stopped after 4000 instructions, about a third of a second
- onTap(x, y): a tap that hit no button()
- onSwipe(way): "left", "right", "up" or "down"
- onButton(name): "up", "down" or "start". Some watches have only touch and others only buttons, so support both where you can
- onBack(): return true to stay in the app. Without it, Back closes the app
- onMenu(): Up is held
- onClose(): the app is closing

There is no main loop. For a timer or an animation use setInterval(f, ms), at 100 ms or slower.

## Functions of the watch

${own.map(line).join("\n")}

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
- A field can't be called like a method of lists and texts, such as sort or fill
- A list holds 5000 items at most, a text 4000 characters
- Dividing by zero and reading a field of null stop the app with a message and a line number

To be fast: use grid() for boards, list() and menu() for lists, and keep boards as one flat list of numbers. Work things out when something changes, not in draw().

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
