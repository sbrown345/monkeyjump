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

export const EVENTS = { draw: 0, onTap: 2, onSwipe: 1, onButton: 1, onBack: 0, onMenu: 0, onClose: 0, onAlarm: 1 } as const;
export type EventName = keyof typeof EVENTS;
export const EVENT_TYPES: Partial<Record<EventName, number>> = { onTap: T.INT, onSwipe: T.TEXT, onButton: T.TEXT, onAlarm: T.TEXT };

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
  // What the compiler calls for a spread, such as Math.max(...list).
  hidden?: true;
  home?: "widgets" | "keeper";
}

const at = (home: NonNullable<Native["home"]>, native: Native): Native => ({ ...native, home });
const { INT, FLOAT, BOOL, TEXT, LIST, NULL, NUM, ANY } = T;
let nextOne = 0, nextMany = 0;
// Takes its only argument in the accumulator.
const one = (name: string, gives: number, help?: string): Native => ({ id: nextOne++, name, least: 1, most: 1, gives, help });
const many = (name: string, least: number, most: number, gives: number, help?: string): Native => ({ id: nextMany++, name, least, most, gives, help });

export const ONE: Native[] = [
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
  one("vibrate", NULL, "vibrate(ms), or vibrate([on, off, on, …])"),
  one("beep", NULL, "beep(kind): 0 key, 1 start, 2 success, 3 failure, 4 alarm"),
  one("console.log", NULL, "console.log(value): shows in the editor's log"),
  one("clearInterval", NULL),
  one("shuffle", LIST, "shuffle(list): mixes the list itself, and returns it"),
  one("copy", ANY, "copy(value): a deep copy of a list or an object"),
  one(".pop", ANY), one(".shift", ANY), one(".reverse", LIST),
  one(".toUpperCase", TEXT), one(".toLowerCase", TEXT), one(".trim", TEXT),
  at("keeper", one("keep", T.OBJECT, "keep({ notes: [], best: 0 }): the app's data, which saves itself. Gives an object with the values from last time, or these at first. Change its fields and lists as you like")),
  at("keeper", one("keepToday", T.OBJECT, "keepToday({ glasses: 0 }): as keep(), but starts again from these values each day")),
  at("widgets", one("pages", INT, "pages(count): splits a screen into pages with dots, and gives the one to draw, from 0. Up, Down and swipes turn them")),
  at("widgets", one("screen", NULL, "screen(draw): shows another screen on top, until Back or back(). Takes a function that draws, or an object { draw, onTap, onSwipe, onButton, onBack }. The app's own onTap and so on rest meanwhile")),
  one("refresh", NULL, "refresh(ms): in draw(), draws again after so long. For clocks and countdowns, with no setInterval()"),
  at("keeper", one("alarmLeft", INT | NULL, "alarmLeft(name): seconds until that alarm, or null when it isn't set")),
  one("duration", TEXT, "duration(seconds): as text, such as \"4:05\" or \"1:02:03\""),
  one("hours", TEXT, "hours(seconds): as hours and minutes, such as \"0:45\" or \"12:30\""),
  one("dateOf", T.OBJECT, "dateOf(day): { day, month, year, weekday } of a day number, with weekday 0 for Sunday"),
  one("dateText", TEXT, "dateText(day): such as \"Thu 24 Dec\""),
  one("range", LIST, "range(n): the list 0, 1, … n - 1"),
  one("sum", NUM, "sum(list)"),
  one("pick", ANY, "pick(list): one of them at random"),
  one("seed", NULL, "seed(n): makes random(), shuffle() and pick() give the same again. seed(today()) is a puzzle of the day"),
  { ...one("Math.most", NUM | NULL), hidden: true }, { ...one("Math.least", NUM | NULL), hidden: true },
  one("light", NULL, "light(true): the backlight on, for a torch"),
];

export const MANY: Native[] = [
  many("text", 3, 5, NULL, "text(value, x, y, size = MEDIUM, align = CENTER): one line of text, centred vertically on y. LEFT starts at x, RIGHT ends at x. HUGE is for digits"),
  many("paragraph", 5, 6, NULL, "paragraph(value, x, y, w, h, size = SMALL): text wrapped and centred in a box"),
  many("rect", 4, 5, NULL, "rect(x, y, w, h, radius = 0): filled, from its top left corner"),
  many("box", 4, 6, NULL, "box(x, y, w, h, radius = 0, thickness = 2): an outline"),
  many("circle", 3, 3, NULL, "circle(x, y, r): filled"),
  many("ring", 3, 4, NULL, "ring(x, y, r, thickness = 2)"),
  many("arc", 5, 6, NULL, "arc(x, y, r, from, to, thickness = 8): part of a ring, clockwise, in degrees from 12 o'clock"),
  many("line", 4, 5, NULL, "line(x1, y1, x2, y2, thickness = 2)"),
  many("button", 6, 7, NULL, "button(label, x, y, w, h, onPress, size = SMALL): a filled button that calls onPress() when tapped. Call it in draw()"),
  many("grid", 3, 5, NULL, "grid(cells, columns, colors, labels, onCell): draws a flat list of numbers as a board in the middle of the screen. A cell v is filled with colors[v], and labels[v] is written on it (without labels, a cell holding text shows that text). A cell can also be [v, label], with a label of its own. Far faster than drawing cells yourself"),
  many("cellAt", 2, 2, INT, "cellAt(x, y): the index of the last grid()'s cell there, or -1"),
  many("list", 2, 3, NULL, "list(items, selected, title): a scrolling list of texts with one marked"),
  many("menu", 3, 3, NULL, "menu(title, items, onPick): the watch's own menu. Calls onPick(index, text). An item is a text, or { text, note }: note is a small second line, such as what a setting is at now"),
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
  many(".split", 2, 2, LIST), many(".substring", 2, 3, TEXT), many(".charAt", 2, 2, TEXT), many(".startsWith", 2, 2, BOOL), many(".padStart", 2, 3, TEXT), many(".repeat", 2, 2, TEXT), many(".replace", 3, 3, TEXT), many(".toFixed", 1, 2, TEXT), many(".localeCompare", 2, 2, INT), { ...many("Text.order", 2, 2, INT), hidden: true },
  at("widgets", many("rows", 2, 3, NULL, "rows(title, items, onPick): a whole screen with a list that scrolls and takes taps and buttons by itself. Calls onPick(index). An item is a text, or { text, note, done, color }: note is a small second line, and done (true or false) shows a tick circle")),
  at("widgets", many("card", 2, 3, NULL, "card(title, value, note): a title in the colour, one big value and a small note. In the middle of the screen when nothing but gauge() is with it, and else near the top, with room below for buttons()")),
  at("widgets", many("buttons", 2, 2, NULL, "buttons(labels, onPress): 1 to 3 buttons in a row near the bottom. Calls onPress(index). Start presses the last one, so put the main one there")),
  at("widgets", many("choices", 3, 3, NULL, "choices(question, options, onPick): a whole screen with a question and 1 to 4 answers. Calls onPick(index)")),
  { ...many(".pushAll", 2, 2, INT), hidden: true },
  at("widgets", many("letters", 1, 3, NULL, "letters(onLetter, colors, typing): a keyboard of a to z on the lower half of the screen, with DEL and OK. Calls onLetter(letter), with \"<\" for DEL and \">\" for OK. colors such as { a: GREEN } marks keys, and typing false leaves out DEL and OK")),
  at("widgets", many("back", 0, 0, NULL, "back(): closes the top screen(), or the app when there is none")),
  at("widgets", many("gauge", 1, 2, NULL, "gauge(part, thickness): a ring at the edge of the screen, filled from 0 to 1")),
  at("widgets", many("bars", 5, 6, NULL, "bars(values, x, y, w, h, most): a bar chart from 0. null leaves a gap")),
  at("widgets", many("plot", 5, 6, NULL, "plot(values, x, y, w, h, thickness = 4): a line chart from the lowest to the highest")),
  at("widgets", many("pixels", 4, 5, NULL, "pixels(rows, x, y, size, colors): pixel art around x, y. rows are texts, . is empty, size is one pixel's, and colors such as { a: RED } gives the letters theirs")),
  at("widgets", many("playingCard", 4, 4, NULL, "playingCard(card, x, y, h): a card around x, y. 0 to 51: card % 13 is the rank from ace to king. null shows its back")),
  at("keeper", many("alarm", 2, 2, NULL, "alarm(name, seconds): buzzes after that time and calls onAlarm(name). It outlives the app: if it ends while the app is closed, onAlarm comes when it is next opened. 0 seconds stops it")),
  many("askNumber", 5, 6, NULL, "askNumber(title, start, least, most, onNumber, step = 1): a screen to choose a number. Calls onNumber(number)"),
  many("count", 2, 2, INT, "count(list, value): how many items are that value"),
  many("clamp", 3, 3, NUM, "clamp(v, least, most)"),
  many("around", 3, 4, LIST, "around(i, columns, count, corners = false): the cells next to cell i of a board"),
  many("inRow", 4, 4, LIST | NULL, "inRow(cells, columns, v, n): n cells of value v in a straight line, or null"),
  many("seconds", 0, 0, INT, "seconds(): the time in seconds, for measuring across days and after the app was closed"),
  many("today", 0, 0, INT, "today(): the number of this day. Tomorrow's is one more"),
  many("dayOf", 3, 3, INT, "dayOf(year, month, day): the number of a date"),
  many("tone", 2, 2, NULL, "tone(hz, ms): a note"),
  many("activity", 0, 0, T.OBJECT, "activity(): { steps, goal, calories, floors, distance, week } of today, distance in metres, week the steps of the days before"),
  many("tilt", 0, 0, T.OBJECT | NULL, "tilt(): { x, y, z } in g. x is towards the right and y towards the top of the screen, and flat on a table is z = -1"),
  many("compass", 0, 0, FLOAT | NULL, "compass(): the way the top of the watch points, in degrees from north"),
  many("place", 0, 0, T.OBJECT | NULL, "place(): { lat, lon } from GPS, or null while it looks. The first call turns GPS on"),
  many("distance", 2, 2, FLOAT, "distance(a, b): metres between two places"),
  many("bearing", 2, 2, FLOAT, "bearing(a, b): the way from a to b, in degrees from north"),
  many("altitude", 0, 0, FLOAT | NULL, "altitude(): metres"),
  many("pressure", 0, 0, FLOAT | NULL, "pressure(): hPa"),
  many("weather", 0, 0, T.OBJECT | NULL, "weather(): { temp, feels, low, high, rain, wind, humidity, temps, rains }, or null. °C, km/h and %. temps and rains are the coming hours"),
  many("sun", 0, 0, T.OBJECT | NULL, "sun(): { rise, set } in minutes after midnight, or null"),
  many("history", 1, 2, LIST, "history(kind, count = 60): what the watch recorded, oldest first. \"heart\", \"stress\", \"body battery\", \"altitude\", \"pressure\" or \"temperature\""),
  many("tick", 3, 3, NULL, "tick(title, items, onDone): the watch's own list with tick boxes, to choose several. An item is a text, or { text, note, done }: done is whether it starts ticked. Back closes it and calls onDone(list), with true or false for each item"),
  many("speak", 1, 8, NULL, "speak(...parts): says words aloud, such as speak(\"round\", 3, \"of\", 8). A part is one of the texts in the list below, a number, { seconds: 95 } for \"one minute thirty five seconds\", or { clock: 605 }, minutes after midnight, for \"ten oh five\". Or one sentence of your own, written out in the call and alone in it: speak(\"The tea is ready.\"). Those are recorded in a natural voice when the app is saved, so a sentence can't be put together while the app runs. A new speak() cuts off the last one, so say it all in one call. The voice is off until the owner taps the speaker at the top. The watch remembers that for this app, but each time the app opens it says nothing until the owner presses something, so show the same thing on the screen"),
];

// For test() and always(), which run in companion/check.ts and never reach a watch. So they aren't part of LANGUAGE.
export const TESTING: Native[] = ([
  ["test", 2, 2, NULL, "test(name, f): one thing the app should do. It starts with the app freshly opened and nothing saved. The name says in plain words what the owner should see happen"],
  ["always", 2, 2, NULL, "always(name, f): a rule that has to hold after every press. f returns whether it does"],
  ["press", 1, 1, NULL, "press(what): presses the button, row, answer, menu item or key with that text, or the cell of a grid() with that number"],
  ["type", 1, 1, NULL, "type(value): answers ask() with a text, or askNumber() with a number"],
  ["key", 1, 1, NULL, "key(name): \"up\", \"down\", \"start\", \"back\" or \"menu\""],
  ["tap", 2, 2, NULL, "tap(x, y)"],
  ["swipe", 1, 1, NULL, "swipe(way): \"left\", \"right\", \"up\" or \"down\""],
  ["wait", 1, 1, NULL, "wait(seconds): time goes by, with its timers and alarms"],
  ["reopen", 0, 1, NULL, "reopen(seconds = 0): closes the app, and opens it again after so long, with what it saved"],
  ["pretend", 1, 1, NULL, "pretend({ heart: 120, steps: 9000, random: [2, 0], time: \"2026-12-25 08:00\" }): what the watch says from now on. Also battery, activity, tilt, compass, place, altitude, pressure, weather, sun and history. random is what the next random() calls give"],
  ["hear", 1, 8, NULL, "hear(...parts): what speak() said last, with the same parts as speak(). The voice counts as on in a test"],
  ["see", 1, 1, NULL, "see(text): the text is on the screen, or further down its list"],
  ["notSee", 1, 1, NULL, "notSee(text): it isn't"],
  ["expect", 3, 3, NULL, "expect(what, value, wanted): two values are the same. what names the value in plain words, such as \"the best score\""],
] as [string, number, number, number, string][]).map(([name, least, most, gives, help], i) => ({ id: 200 + i, name, least, most, gives, help }));

// A program holds the places of these, so one that was compiled for other lists can't run.
export const LANGUAGE = [...OPS, "", ...ONE.map((n) => n.name), "", ...MANY.map((n) => n.name)].join(" ").split("").reduce((sum, c) => (Math.imul(sum, 31) + c.charCodeAt(0)) & 0x7fffffff, 1);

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
