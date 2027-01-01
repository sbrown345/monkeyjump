# Tinker

> **Tech demo.** **Purpose:** Prove that a watch can run little apps you write in JavaScript in the page next to it, without building or installing anything. **Goal:** Go from an idea, or an AI's answer, to an app on the watch's desktop in one press, fast enough for turn-based games, notes and lists.

A desktop of little apps. A hundred come with it: games, puzzles, word and card games, clocks, lists, health, sport and tools. Six are on the desktop at first, and **All apps → Get more apps** has the rest, on the watch itself and without a phone.

![The desktop with six apps, and three apps: 2048, golf solitaire and the phase of the moon](../../assets/demos/tinker.webp)

Press **Code** in the web page to browse them, change one or write your own, then **Run on the watch**. It is compiled in the page, sent to the watch as a message from the phone, and stays on the desktop.

> [!WARNING]
> Nobody has run this on a real watch. There is no phone app for it either: the editor in the web page stands in for one, so on a real watch you would get the hundred apps that come with it, but none of your own.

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
| UP, DOWN | Choose an app | Scroll a list, turn the page or choose a button, or `onButton` |
| START, or a tap | Open it | Press what is chosen or tapped, or `onButton` and `onTap` |
| Swipe up or down | Next page | `onSwipe` |
| Hold UP, or **All apps** | Open, get or remove apps | `onMenu` |
| BACK | Leave | `onBack`, or leave the app |

## An app

```js
app({ name: "Water", about: "Counts glasses against a goal", color: "#2ed3c6" });

const day = keepToday({ glasses: 0 });

function draw() {
  color(TEAL);
  gauge(day.glasses / 8);
  card("Water", day.glasses, "of 8 glasses");
  buttons(["-", "+"], (i) => { day.glasses = Math.max(0, day.glasses + (i ? 1 : -1)); });
}
```

That is the whole app. It works by touch or with the keys alone, saves itself, and starts again from 0 the next day.

It is a small JavaScript: closures, lists, objects, spread and `switch`, but no classes, `async` or `try`. **Copy prompt** copies a page that lists all of it. I wrote the hundred apps to find out what small apps keep needing, and made each of those one native call:

| For | Functions |
| --- | --- |
| Whole screens that take taps and keys by themselves | `rows`, `card`, `buttons`, `choices`, `pages`, `screen`, `letters`, `askNumber`, `menu`, `tick`, `ask` |
| Data that saves itself, and waiting | `keep`, `keepToday`, `alarm`, `refresh` |
| Boards and cards | `grid`, `around`, `inRow`, `count`, `playingCard`, `shuffle`, `seed` |
| Pictures of numbers | `gauge`, `bars`, `plot`, `pixels` |
| Days | `today`, `dayOf`, `dateText`, `hours`, `duration` |
| The watch | `activity`, `heart`, `history`, `place`, `compass`, `tilt`, `weather`, `sun`, `light`, `tone`, `vibrate` |

An alarm is kept when you close the app, but the watch can't start Tinker by itself: it goes off when that app is open, or when you next open it.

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

- **Nothing hangs.** Long work stops every 1,800 instructions and goes on 50 ms later, so Garmin's watchdog never ends the app. `draw()` can't be split, so after 2,200 instructions it is stopped with an error. A native function that goes through a long list asks for its share first, and waits for the next turn if too little is left. The most I measured in one callback is about 184,000 bytecodes, and [the watch stopped apps](../../WATCH-PERF.md) somewhere between 195,000 and 260,000.
- **Drawing is slow but bearable.** mj predicts 36 ms a frame for the middle one of the hundred, and 218 ms for the slowest, a card game with 30 cards on the table.
- **Errors have a line.** The watch reports the number of the instruction, and the page finds the line it came from. A broken app closes with a message, and the desktop stays.
- **Small.** The hundred apps are 0.8 to 4.6 KB each, 2.1 KB in the middle, and the PRG is 490 KB. Only the open app is in memory: about 110 KB for all of Tinker.
- **Versions.** A program is made for one list of functions. If an update changes the list, the watch refuses older programs with a message instead of calling the wrong function.

## Test an app before it goes to a watch

A script can say what it should do. `test()` and `always()` stay out of the program a watch gets:

```js
test("Each press of + counts a glass", () => {
  press("+");
  press("+");
  see("2");
});
always("The count never goes below zero", () => my.glasses >= 0);
```

`bun demos/tinker/build.ts check water.js` runs them, then plays the app as [`mj verify`](../../docs/verify.md) does: every order of presses for as long as there is time, then presses at random, with and without sensors. A mistake comes back with the fewest presses that show it. If there is none, it prints what the app does in plain English, written down from what the tests did:

```text
1. Each press of + counts a glass
   Press "+" twice. The screen shows "2".

Always:
- The count never goes below zero

I also tried 37,379 presses, through 1,739 different situations, and nothing broke. There are more than I could try.
```

It also finds a `text()`, `button()`, `bars()` or `plot()` that the round edge cuts off, and a title, row or label too long for its place, on any screen those presses reach. It runs on a pretend watch, so it doesn't see things that overlap: look at the app in `mj` for that.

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

The barrel asks for no permissions. To let scripts read sensors, answer `sense` as [`source/Sense.mc`](source/Sense.mc) does. Otherwise those functions stop the script with a message.

`Tinker.open` shows the script in a view of its own, and Back returns to yours. For a program that came from outside, call `Tinker.problem(program)` first: it returns what is wrong with it, or null.

## What to read

- [`companion/compile.ts`](companion/compile.ts): from JavaScript to packed instructions, with `parse.ts` in front of it.
- [`companion/check.ts`](companion/check.ts): an app's own `test()` and `always()`, and the search for presses that break it. It runs on [`vm.ts`](companion/vm.ts) and [`watch.ts`](companion/watch.ts), the interpreter and the screen parts again in TypeScript, for places with no simulator. [`edges.ts`](companion/edges.ts) knows how wide the watch's letters are.
- [`companion/api.ts`](companion/api.ts): every operation and function. To add one, put it here and in `barrel/source/Natives.mc`, then run `bun demos/tinker/build.ts`. `companion/watch.ts` needs it too.
- [`apps/`](apps): the hundred apps by category. A new file there joins the gallery and the watch's list when you run `build.ts`.
- [`barrel/source/Widgets.mc`](barrel/source/Widgets.mc): lists, cards, buttons and pages. [`Keeper.mc`](barrel/source/Keeper.mc) saves and keeps alarms.
- [`barrel/source/Vm.mc`](barrel/source/Vm.mc): the interpreter loop. [`Player.mc`](barrel/source/Player.mc) gives it events, timers and a screen.
- [`companion/index.ts`](companion/index.ts): the editor. [Put the app's phone app in the page](../../docs/web.md#put-the-apps-phone-app-in-the-page) explains how a page gets one.
- [`source/Desk.mc`](source/Desk.mc) and [`Desktop.mc`](source/Desktop.mc): the messages from the phone, and the desktop.

`test/tinker-check.test.ts` presses the same things in `mj` and on the pretend watch of `check.ts`, and compares the texts on the two screens.

`test/tinker.test.ts` runs programs on the watch and in JavaScript and compares what they print. 26 of them print the same in Garmin's simulator too. `test/tinker-apps.test.ts` presses each of the hundred apps 120 times at random, and checks the rules of the games.
