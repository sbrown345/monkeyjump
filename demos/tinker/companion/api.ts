export const T = { INT: 1, FLOAT: 2, BOOL: 4, TEXT: 8, LIST: 16, OBJECT: 32, FN: 64, NULL: 128, NUM: 3, ANY: 255 } as const;

// The order puts the instructions programs run most in the shallow half of the interpreter's branches.
export const OPS = [
  "LOAD", "STORE", "INT", "JUMP", "LOOP", "GET", "ADDN", "ADD",
  "JLT", "JGE", "JLE", "JGT", "JEQI", "JNEI", "INC", "ADDTO",
  "JLTI", "JGEI", "JLEI", "JGTI", "SUBN", "MULN", "ADDI", "SUB",
  "JF", "JT", "JFB", "JTB", "JEQ", "JNE", "CHECK", "CHECKS",
  "CALL", "RET", "ONE", "MANY", "CALLV", "SET", "GETI", "MODI",
  "DIV", "MOD", "FIELD", "LIST", "OBJECT", "NEG", "TOINT", "CELL",
  "GETC", "SETC", "CLOSE", "AND", "OR", "XOR", "SHL", "SHR",
] as const;
export type Op = (typeof OPS)[number];

export const EVENTS = { draw: 0, onTap: 2, onSwipe: 1, onButton: 1, onBack: 0, onMenu: 0, onClose: 0 } as const;
export type EventName = keyof typeof EVENTS;
export const EVENT_TYPES: Partial<Record<EventName, number>> = { onTap: T.INT, onSwipe: T.TEXT, onButton: T.TEXT };

export const CONSTANTS: Record<string, number> = {
  BLACK: 0x000000, WHITE: 0xffffff, GRAY: 0x8a8f98, DARK: 0x23262d, RED: 0xff5a5f, ORANGE: 0xff9f43, YELLOW: 0xffd93d, GREEN: 0x4cd97b, TEAL: 0x2ed3c6, BLUE: 0x4d9fff, PURPLE: 0xa78bfa, PINK: 0xff7ac6,
  TINY: 0, SMALL: 1, MEDIUM: 2, LARGE: 3, HUGE: 4,
  CENTER: 1, LEFT: 2, RIGHT: 0,
  Infinity: 0x7fffffff,
  "Math.PI": Math.PI,
};

export interface Native {
  id: number;
  name: string;
  least: number;
  most: number;
  gives: number;
  help?: string;
}

const { INT, FLOAT, BOOL, TEXT, LIST, NULL, NUM, ANY } = T;
let nextOne = 0, nextMany = 0;
// Takes its only argument in the accumulator.
const one = (name: string, gives: number, help?: string): Native => ({ id: nextOne++, name, least: 1, most: 1, gives, help });
const many = (name: string, least: number, most: number, gives: number, help?: string): Native => ({ id: nextMany++, name, least, most, gives, help });

export const ONE = [
  one(".length", INT),
  one("Math.floor", INT), one("Math.ceil", INT), one("Math.round", INT), one("Math.trunc", INT),
  one("Math.abs", NUM), one("Math.sqrt", FLOAT), one("Math.sin", FLOAT), one("Math.cos", FLOAT),
  one("random", INT, "random(n): a whole number from 0 to n - 1"),
  one("color", NULL, "color(c): the colour for what is drawn next"),
  one("clear", NULL, "clear(c): fills the screen, for a background that isn't black"),
  one("String", TEXT), one("Number", NUM | NULL), one("parseInt", INT | NULL), one("isNaN", BOOL), one("typeof", TEXT), one("Array.isArray", BOOL),
  one("Array", LIST),
  one("Object.keys", LIST), one("Object.values", LIST),
  one("toast", NULL, "toast(text): a short message at the bottom of the screen"),
  one("vibrate", NULL, "vibrate(ms)"),
  one("beep", NULL, "beep(kind): 0 key, 1 start, 2 success, 3 failure, 4 alarm"),
  one("console.log", NULL, "console.log(value): shows in the editor's log"),
  one("clearInterval", NULL),
  one("shuffle", LIST, "shuffle(list): mixes the list itself, and returns it"),
  one("copy", ANY, "copy(value): a deep copy of a list or an object"),
  one(".pop", ANY), one(".shift", ANY), one(".reverse", LIST),
  one(".toUpperCase", TEXT), one(".toLowerCase", TEXT), one(".trim", TEXT),
];

export const MANY = [
  many("text", 3, 5, NULL, "text(value, x, y, size = MEDIUM, align = CENTER): one line of text, centred vertically on y. LEFT starts at x, RIGHT ends at x. HUGE is for digits"),
  many("paragraph", 5, 6, NULL, "paragraph(value, x, y, w, h, size = SMALL): text wrapped and centred in a box"),
  many("rect", 4, 5, NULL, "rect(x, y, w, h, radius = 0): filled, from its top left corner"),
  many("box", 4, 6, NULL, "box(x, y, w, h, radius = 0, thickness = 2): an outline"),
  many("circle", 3, 3, NULL, "circle(x, y, r): filled"),
  many("ring", 3, 4, NULL, "ring(x, y, r, thickness = 2)"),
  many("arc", 5, 6, NULL, "arc(x, y, r, from, to, thickness = 8): part of a ring, clockwise, in degrees from 12 o'clock"),
  many("line", 4, 5, NULL, "line(x1, y1, x2, y2, thickness = 2)"),
  many("button", 6, 7, NULL, "button(label, x, y, w, h, onPress, size = SMALL): a filled button that calls onPress() when tapped. Call it in draw()"),
  many("grid", 3, 4, NULL, "grid(cells, columns, colors, labels): draws a flat list of numbers as a board in the middle of the screen. A cell v is filled with colors[v], and labels[v] is written on it (without labels, a cell holding text shows that text). Far faster than drawing cells yourself"),
  many("cellAt", 2, 2, INT, "cellAt(x, y): the index of the last grid()'s cell there, or -1"),
  many("list", 2, 3, NULL, "list(items, selected, title): a scrolling list of texts with one marked"),
  many("menu", 3, 3, NULL, "menu(title, items, onPick): the watch's own menu. Calls onPick(index, text)"),
  many("ask", 2, 2, NULL, "ask(start, onText): the watch's keyboard, with start already typed. Calls onText(text)"),
  many("confirm", 2, 2, NULL, "confirm(question, onYes): Yes or No. Calls onYes() for Yes"),
  many("save", 2, 2, NULL, "save(key, value): keeps a number, text, list or object for the next time. Takes 20 ms, so call it when something changed, not in draw()"),
  many("load", 1, 2, ANY, "load(key, otherwise): what save() kept"),
  many("exit", 0, 0, NULL, "exit(): closes the app when the function that calls it ends"),
  many("clock", 0, 0, TEXT, "clock(): the time of day as text, such as \"10:09\""),
  many("time", 0, 0, T.OBJECT, "time(): { hour, minute, second, day, month, year, weekday } with weekday 0 for Sunday"),
  many("now", 0, 0, INT, "now(): milliseconds since the watch started, for measuring time"),
  many("steps", 0, 0, INT | NULL, "steps(): today's steps"),
  many("heart", 0, 0, INT | NULL, "heart(): heart rate, or null"),
  many("battery", 0, 0, INT, "battery(): percent"),
  many("host", 1, 8, ANY, "host(name, ...values): calls something the app around the program offers"),
  many("setInterval", 2, 2, INT), many("setTimeout", 2, 2, INT),
  many("Math.random", 0, 0, FLOAT), many("Math.min", 2, 8, NUM), many("Math.max", 2, 8, NUM), many("Math.pow", 2, 2, NUM), many("Math.atan2", 2, 2, FLOAT),
  many(".push", 2, 9, INT), many(".unshift", 2, 2, INT), many(".indexOf", 2, 2, INT), many(".includes", 2, 2, BOOL), many(".slice", 1, 3, LIST | TEXT), many(".splice", 2, 9, LIST),
  many(".join", 1, 2, TEXT), many(".concat", 2, 2, LIST), many(".fill", 2, 2, LIST), many(".sort", 1, 1, LIST),
  many(".split", 2, 2, LIST), many(".substring", 2, 3, TEXT), many(".charAt", 2, 2, TEXT), many(".startsWith", 2, 2, BOOL), many(".padStart", 2, 3, TEXT), many(".repeat", 2, 2, TEXT), many(".replace", 3, 3, TEXT), many(".toFixed", 1, 2, TEXT),
];


// Written in the language itself, so a slow callback can be paused half-way. A program gets only the ones it uses.
export const PRELUDE: Record<string, string> = {
  ".map": "function map(a, f) { const o = []; for (let i = 0; i < a.length; i++) { o.push(f(a[i], i)); } return o; }",
  ".filter": "function filter(a, f) { const o = []; for (let i = 0; i < a.length; i++) { const v = a[i]; if (f(v, i)) { o.push(v); } } return o; }",
  ".forEach": "function forEach(a, f) { for (let i = 0; i < a.length; i++) { f(a[i], i); } }",
  ".find": "function find(a, f) { for (let i = 0; i < a.length; i++) { const v = a[i]; if (f(v, i)) { return v; } } return null; }",
  ".findIndex": "function findIndex(a, f) { for (let i = 0; i < a.length; i++) { if (f(a[i], i)) { return i; } } return -1; }",
  ".some": "function some(a, f) { for (let i = 0; i < a.length; i++) { if (f(a[i], i)) { return true; } } return false; }",
  ".every": "function every(a, f) { for (let i = 0; i < a.length; i++) { if (!f(a[i], i)) { return false; } } return true; }",
  ".reduce": "function reduce(a, f, v) { let i = 0; if (v === null) { v = a[0]; i = 1; } for (; i < a.length; i++) { v = f(v, a[i], i); } return v; }",
  ".sort": "function sort(a, f) { for (let i = 1; i < a.length; i++) { const v = a[i]; let j = i - 1; while (j >= 0 && f(a[j], v) > 0) { a[j + 1] = a[j]; j--; } a[j + 1] = v; } return a; }",
  "Array.from": "function from(o, f) { if (Array.isArray(o)) { const c = []; for (let i = 0; i < o.length; i++) { c.push(f ? f(o[i], i) : o[i]); } return c; } const n = o.length, c = []; for (let i = 0; i < n; i++) { c.push(f ? f(null, i) : null); } return c; }",
};
