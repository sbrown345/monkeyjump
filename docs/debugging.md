# Debugging an app

These steps work in `mj run` scripts. Steps are separated by `;` or newlines; a `;` inside a "quoted" argument stays part of its step. If a step fails, the run stops there but still shows what the steps before it returned.

```
timeline on [mem]       timeline off            timeline dump out/t.jsonl
watch view.mScore       unwatch view.mScore     inspect view [depth]
call view.reset 3       checkpoint a [a.json]   restore a | a.json
set view.mScore 10      set view.mSeen[*] 1     until view.mMode == 1 [60s]
break View.mc:42 [if i > 3]                     unbreak View.mc:42 | all
until break [10s]
```

**Setting values.** `set PATH VALUE` writes a field, an array element or a dictionary entry, and `PATH[*]` fills every element of an array or ByteArray. It runs no app code, so a setter's side effects don't happen: use `call` for those. `until PATH OP VALUE` runs the app until the value compares true, or for the timeout (10 s by default), and returns how much watch time passed. Both go in a checkpoint's journal.

**Paths.** `inspect`, `call`, `watch` and breakpoint conditions name values the same way. A path starts at `app`, `view` (the top view), `delegate`, `$` (globals), `storage` (what the app saved) or a global name such as a module, then adds `.field` and `[index]`: `view.mScore`, `$.gTrace`, `app.mState[2]`, `Util.counter`. Values print as Monkey C-ish text, such as `BasicView{frames=4, lastKey="none", timer=Timer{…}, keys=0}`. Objects show one level of fields unless you give a depth.

**Timeline.** `timeline on` records each callback (label, watch µs, bytecodes), each frame, view pushes, pops and shows, log lines and crashes, all in watch time. `mem` adds the app's memory after each callback, which costs a heap walk each time. A watched path adds an entry each time its value changes, checked after every callback. `mj run --timeline t.jsonl` records the whole run from launch and writes it as JSON lines. Recording is off by default. With it off, 120 s of RayCrawl simulated in a median 4.25 s against 4.30 s before these steps existed (6 runs each, alternated). Recording never changes watch time.

**Frame flame chart.** Run `mj run <prg> '<script>' --trace out/turn.trace.json` and open the JSON in Perfetto or a Chrome trace viewer. The chart uses simulated watch time. Use `--trace-from 3s` to leave out loading.

- **Every frame** is on the Frames lane, split into work (`onUpdate`), present (the base push and any buffered bitmap work after the callback) and floor wait (what is left of `frameMin`). Each frame says whether its work or the frame floor bound it, whether its pixels changed from the frame before, and what asked for it: a `requestUpdate` call and its source line, a view being shown, or a menu.
- **Every callback** is on the Callbacks lane with its bytecode count. A repeating timer that fell due during a long frame and lost ticks gets a "dropped" mark there.
- **Input** gets a span on the Input lane from the press to its delivery, since input waits for the frame. A flow arrow runs from the press to the callback that got it and on to the first frame whose pixels changed. Another runs from each `requestUpdate` to the frame it led to.
- **The slowest 24 frames** (`--trace-frames 8` keeps eight) also carry nested Monkey C calls, native calls and draw calls. Their frame span has draw counts and the full cost breakdown. Draws show whether they target the screen or a buffer, pixels written and clip bounds, and bitmap strips also record their source slice, transform and destination. A native or draw span covers the whole call and lists the cost keys it was priced with. Its category is `measured` when all of them were measured on the watch, `estimate` otherwise. These frames also become screenshot events, the kind Chrome DevTools shows as a filmstrip, and full-size PNGs in `out/turn.trace.json.frames/<frame>.png`, which the command lists.

Every frame's timing, the callbacks, the input and the marks are in the file whatever `--trace-frames` says, because they cost little. Nested spans and screenshots are what grow with the frame count, so a large `--trace-frames` keeps them for every frame.

**Findings.** `--trace`, the `perf` step and `mj perf` list the waste they find over every frame: since launch for `perf`, in the trace for `--trace`. Only kinds that fired are listed, each with a count, its cost, where it happens and a fix:

| Finding | Fires when | Fix |
| --- | --- | --- |
| `unchangedFrames` | a frame drew the same pixels as the one before (not the second draw of a view being shown, which the watch does itself), grouped by what asked for it | the screen keeps nothing, so ask for fewer frames |
| `droppedTicks` | a repeating timer fell due during a long frame and lost ticks | ticks don't queue: keep frames shorter than the period, or count time with `System.getTimer()` |
| `inputLatency` | an input waited longer than one frame floor (`frameMin`) to be delivered; gives p50 and max from press to delivery and to the first changed frame | keep `onUpdate` under `frameMin` minus `framePresent` |
| `redrawnBuffers` | a BufferedBitmap was drawn into and came out with the pixels it had | drawing into a buffer is the expensive path: build it once |
| `repeatedText` | the same `drawText` (text, font, place and colours) ran unchanged for 10 or more frames in a row, counted in work-bound frames only | draw it into a buffer once and `drawBitmap` that, priced from the profile's `Dc.drawText` against `Dc.drawBitmap` and `Dc.bitmapSource` |
| `watchdogHeadroom` | a callback ran half or more of the watchdog's bytecodes, the share `mj test` flags | split the work across callbacks |

Recording them is off unless one of these asks for it, and it never changes watch time. With it on, 120 s of RayCrawl simulated in a median 11.86 s against 11.94 s off (6 runs each, alternated).

**Call.** `call Util.bump 2` runs a method as a callback of its own. The watch time is charged and a crash is caught as for any callback. Arguments are literals: `3`, `1.5` (a Float), `2.5d`, `7l`, `"text"`, `true`, `null`, `:sym`, `[1, 2]`. Nothing redraws until time passes, so follow it with `wait 100ms` before a `shot`.

**Checkpoints.** The simulator is deterministic, so a checkpoint is the storage at launch plus the steps run since launch or the last `relaunch`. `restore` relaunches with that storage and the run's `--ciq` and log-file settings, replays the steps, then reports the watch time and the step count. The log, the screen and the clock come out identical. The journal keeps only the steps that change the run, so `shot`, `inspect` and the other read-only steps don't replay. After `restore` the timeline starts over and records the replay, so it shows the restored run and breakpoint hits count from launch; watches and breakpoints stay set. A checkpoint file works in any session of the same app. `restore` refuses a file holding any step a journal doesn't record, so a checkpoint from someone else can't write files. It also records the options a replay depends on (`--wall-clock`, `--phone`/`--lte`/`--web` routes, `--mic`, `--assume`, `--boost`), and `restore` refuses one made with different ones rather than replaying under the wrong conditions; start the session with the same options. Attach one to a bug report, and `mj run app "restore bug.json"` brings back the state it describes.

**Breakpoints.** A breakpoint is a log-point. It records and moves on, without pausing the app. Each time the first instruction of the line runs, the call stack and the frame's locals go on the timeline, with `self` one level deep. Local names come from `<app>.prg.debug.xml`; a slot it doesn't name shows as `slot3`. A condition is a path, an operator (`==`, `!=`, `<`, `<=`, `>`, `>=`) and a literal, and can use the frame's locals: `break View.mc:42 if i > 3`. `until break` runs to the next hit. A line the compiler folded into another has no code of its own, and `break` names the lines near it that do. Hits past 200 per breakpoint are counted but not recorded. With no breakpoints set, the bytecode loop pays one null check per instruction.

```sh
mj run fixtures/basic "break BasicApp.mc:144; relaunch 100ms; break"
# [    89.1 ms] break source/BasicApp.mc:144 #1 in BasicApp.selfTest: self=BasicApp{} a=7 b=3 ... i=0 ...
```

## Take a recording apart: `mj record --layers`

```sh
mj record demos/firebridge out/boss.mp4 "wait 9s; press enter; wait 5s" --from 9s --layers out/boss --build
```

The video comes out as usual. `out/boss` gets a folder for each function that draws, numbered from the back of the picture to the front. Each holds a see-through PNG for every picture of the video, so Blender, After Effects, Kdenlive or FFmpeg can load it as an image sequence. Stack the folders in order over black and you have the recording again. mj checks that as it writes, and says how many pixels differ and by how much.

- **Finer layers.** `--by line` gives each line of code that draws its own layer. `--by draw` gives one to each draw call, which suits a single frame: a call keeps its number, not its object, from frame to frame.
- **A function can have two layers.** When it draws, lets another function draw and then draws again, the second part becomes `Shots.draw 2`. Otherwise the stack would be in the wrong order.
- **Past the screen's edge.** A layer stops at the edge of the screen, so a sprite leaving it is cut in half. `--margin 100` makes every picture 100 px bigger on each side and keeps what the app drew there too. Parts the app never draws, such as a sky filled only as far as the edge, still end there.
- **What moved.** `--values view.mCamX,view.mCamY` writes those fields down for every picture, so a 3D camera can follow the game's.
- **`layers.json`** has the frame rate and, for each layer and picture, the number of draws, their milliseconds in the app and on the GPU, and the box they cover. It also names the source lines. Boxes count from the screen's top left corner, so one that starts in a `--margin` is negative.

A few things don't come apart. A glow or a shadow is worked out from how it changed the picture under it, so it is right in its place and only close to right over something else. An app that paints its scene into a buffer and copies that to the screen has one layer. `--layers` needs `.mp4`, and doesn't work with `--peer`, `--trace`, the `overdraw` step or steps that open the app again.
