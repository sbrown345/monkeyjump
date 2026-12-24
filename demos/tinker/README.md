# Tinker

> **Tech demo.** **Purpose:** Prove that a watch can run little apps you write in JavaScript in the page next to it, without building or installing anything. **Goal:** Go from an idea, or an AI's answer, to an app on the watch's desktop in one press, fast enough for turn-based games, notes and lists.

A desktop of apps with a menu to open, move and remove them. Six come with it: Notes, Tic-tac, 2048, Timer, Tally and Lights. Press **Code** in the web page to change one or write your own, then **Run on the watch**. It is compiled in the page, sent to the watch as a message from the phone, and stays on the desktop.

> [!WARNING]
> Nobody has run this on a real watch. There is no phone app for it either: the editor in the web page stands in for one, so on a real watch you would only get the six apps that come with it.

## Run it

```sh
mj web demos/tinker out/tinker.html --build --release
```

Open the page and press **Code**. To have an AI write an app, say what you want and press **Copy prompt**: it copies the whole language and your wish. Paste it into any chat, and paste the answer back into the editor. An agent in the browser can do it by itself through [WebMCP](../../docs/web.md): `tinker_guide` explains the language and `run_app` runs a script and answers with its errors.

From the command line, send the watch what the page would:

```sh
bun demos/tinker/build.ts dice.js dice.json
mj build demos/tinker
echo '{"routes":[]}' > phone.json
mj shot demos/tinker out/2048.png 'wait 1s; message {"do":"open","id":"2048"}; wait 3s' --phone phone.json
```

To install `dice.json`, put it in a message of its own: `{"do":"install","app":<dice.json>,"open":true}`.

| Control | On the desktop | In an app |
| --- | --- | --- |
| UP, DOWN | Choose an app | `onButton`, or scroll a list |
| START, or a tap | Open it | `onButton`, `onTap` or the button that was tapped |
| Swipe up or down | Next page | `onSwipe` |
| Hold UP | Menu of all apps | `onMenu` |
| BACK | Leave | `onBack`, or leave the app |

## An app

```js
app({ name: "Dice", color: "#e4572e" });

let value = 1;

function draw() {
  text(value, W / 2, H / 2, HUGE);
  text("Tap to roll", W / 2, H * 0.75, SMALL);
}

function onTap(x, y) { value = random(6) + 1; vibrate(50); }
```

It is a small JavaScript: closures, lists, objects, spread and `switch`, but no classes, `async` or `try`. **Copy prompt** copies a page that lists all of it. What most small apps need runs as one native call: `grid()` draws a whole board, `list()` and `menu()` scroll, `button()` draws and catches its taps, `ask()` types text, and `save()` keeps values.

## How it runs

A watch can't load Monkey C that arrives later, so a script needs an interpreter. I timed six ways to store the same loop (300 turns of `s = s + i % 7`). mj predicts these times for the fēnix 9 Pro 51 mm, firmware 8.26:

| Format | Time |
| --- | --- |
| Stack machine, as most small interpreters use | 319 ms |
| Tree of objects | 201 ms |
| Three addresses, one number each | 127 ms |
| Three addresses packed in one number | 102 ms |
| **Accumulator, packed in one number** | **98 ms** |
| Native Monkey C | 3 ms |

On the watch, finding out what to do costs far more than doing it, so the best format is the one with the fewest instructions. Each is one 32-bit number: an operation, and one or two places. The compiler works out which variables are always numbers and joins common pairs, such as "compare and jump" or "add 1 and loop". That comes to about 0.08 ms an instruction in Tinker, and a loop takes about 30 times as long as in Monkey C.

- **Nothing hangs.** Long work stops every 1,800 instructions and goes on 50 ms later, so Garmin's watchdog never ends the app. `draw()` can't be split, so after 4,000 instructions it is stopped with an error.
- **Errors have a line.** The watch reports the number of the instruction, and the page finds the line it came from. A broken app closes with a message, and the desktop stays.
- **Small.** The apps that come with it are 1.4 to 2.6 KB each.

## Put scripts in your own app

The interpreter is a Monkey C barrel, [`barrel/`](barrel), so a game can have levels, rules or mods as scripts.

1. Copy `barrel/` into your app, and add `base.barrelPath = barrel/monkey.jungle` to its `monkey.jungle` and `<iq:barrels><iq:depends name="Tinker" version="0.1.0"/></iq:barrels>` to its manifest.
2. Compile the script with `bun demos/tinker/build.ts mod.js resources/mod.json`, and list it as a `jsonData` resource.
3. Open it. `Host` is what your app gives the script. A script reaches `call` with `host("double", 21)`:

```monkeyc
class GameHost extends Tinker.Host {
    // The script's saved values go under this key in Application.Storage.
    function initialize() { Host.initialize("mod"); }
    function call(name as String, values as Array) as Object? {
        return "double".equals(name) ? (values[0] as Number) * 2 : null;
    }
}

Tinker.open(WatchUi.loadResource(Rez.JsonData.Mod) as Dictionary, new GameHost());
```

`Tinker.open` shows the script in a view of its own, and Back returns to yours. For a program that came from outside, call `Tinker.problem(program)` first: it returns what is wrong with it, or null.

## What to read

- [`companion/compile.ts`](companion/compile.ts): from JavaScript to packed instructions, with `parse.ts` in front of it.
- [`companion/api.ts`](companion/api.ts): every operation and function. To add one, put it here and in `barrel/source/Natives.mc`, then run `bun demos/tinker/build.ts`.
- [`barrel/source/Vm.mc`](barrel/source/Vm.mc): the interpreter loop. [`Player.mc`](barrel/source/Player.mc) gives it events, timers and a screen.
- [`companion/index.ts`](companion/index.ts): the editor. [Put the app's phone app in the page](../../docs/web.md#put-the-apps-phone-app-in-the-page) explains how a page gets one.
- [`source/Desk.mc`](source/Desk.mc) and [`Desktop.mc`](source/Desktop.mc): the messages from the phone, and the desktop.

`test/tinker.test.ts` runs programs on the watch and in JavaScript and compares what they print. 23 of them printed the same 115 lines in Garmin's simulator too.
