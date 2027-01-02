# Making a watch app fast

mj's frame times are predictions built from costs measured on the watch: the fenix 9 Pro, or the fenix 7X ([its own speeds and limits](fenix7x.md)). `mj perf` prints which firmware they were measured on. Before you pick a drawing technique, read WATCH-PERF.md and "Performance notes for app authors" in `docs/profiling.md`, both in the folder `mj version` prints. Many tricks from PCs, consoles and phones are slower here.

## The loop

1. **Split debug and release builds first** ([release-build.md](release-build.md)). Time the release build, or say that you timed the debug one.
2. **Write the target down as a budget.** 30 fps is `p95 ≤ 33.3` ms. `mj perf <app> "<steps>" --budget 33.3` exits 1 when p95 is over.
3. **Measure before changing anything:** `mj perf <app> "<steps>"`. Keep p50, p95 and the findings block.
4. **Find the single biggest cost:** `mj prof <app> "<warm-up steps>" --frames 30 --by fn`, then `--by line` for the slowest source lines. Save one with `--json > out/before.json` and compare later runs with `--compare out/before.json`. Under the table, "Worth a try in the source" lists lines to change and the most each could save. [RayCrawl](https://github.com/sbrown345/monkeyjump/tree/main/demos/raycrawl#the-same-pictures-for-less-work) shows such a loop before and after, with the time each change saved.
5. **Change one thing**, then run the same `mj perf` and `mj prof` again.
6. **If neither the frame time nor the cost you aimed at moved, revert.** It fixed the wrong thing. Under the frame floor, only the cost can move. Profile again rather than stacking another guess on top.
7. Report before and after as p50 and p95 with the `prof` rows that moved, and log the idea in the app's perf ledger (for example `PERF-LEDGER.md`), kept or not.

## The other tools

- **Findings.** `mj perf` and `--trace` list waste: `unchangedFrames`, `redrawnBuffers`, `droppedTicks`, `inputLatency`, `repeatedText`, `watchdogHeadroom`, and for the GPU and pictures `gpuBound`, `gpuStalls`, `smoothedBitmaps`, `uncopiedResources`, `offScreenDraws`. A new finding is a regression even when frame ms held, because the frame floor hides work. Fix it with the watch fact it names. Don't silence it.
- **When something got slower:** `mj run <app> "<steps>" --trace out/x.trace.json` and open it in Perfetto (ui.perfetto.dev). The frames lane says whether work or the frame floor bound each frame, and `out/x.trace.json.frames/` holds the slowest frames as PNGs. Read the trace before guessing at a cause.
- **Before a stretch of optimisation:** `mj perf <app> "<steps>" --assume 'Game.step=0'` makes the named logic free and keeps the drawing real. If frames still miss the target, tuning Monkey C can't reach it, so change the drawing plan first. An assumption replaces everything under the function, draws included, so name functions that don't draw, and split logic out of drawing code first if you must. An assumed run is never a prediction.
- **Overdraw:** the script step `overdraw 5s out/heat.png` lists draw calls that left no pixel in the finished picture, by source line.
- **Timing a load, not frames:** `mj prof <app> "<steps>" --measure "until view.mMode == 1 120s"`.
- **Keeping a gain:** add the scenario to the app's perf suite and run `mj perf-suite <suite.json> --write` (mj's `docs/profiling.md`, "Performance suites"). The suite fails on cost growth and on new `unchangedFrames`, `redrawnBuffers` or `droppedTicks`.
- **Where a number comes from:** `mj profile` lists every cost and marks it measured or `estimate`. Say so when a result rests on an estimate.

## What the fenix 9 Pro rewards

Measured on the fenix 9 Pro 51 mm with firmware 8.26. WATCH-PERF.md has the numbers and the test behind each. The patterns:

- **A draw costs twice: the call, and the GPU's pixels.** A call takes at least 100 µs. The GPU draws behind the app, and what it hasn't finished when `onUpdate` returns is added to the frame: `Gpu.afterUpdate` in `mj perf`. `Gpu.wait` is the app waiting because the GPU is too far behind. If either is large, draw fewer pixels: clip layers hidden by the foreground, and drop full-screen layers. If both are small, draw with fewer calls.
- **Every pixel of the bounding box counts**, transparent ones and the empty inside of an outline too. Crop the margins off a sprite.
- **Wide and short beats tall and narrow.** Shapes cost per row they cover.
- **Fills beat outlines.** Anti-aliasing can be cheaper (big polygons), so time it rather than assume.
- **Buffers are slow to draw into and fast to draw from.** Render something once into a BufferedBitmap, then draw that each frame. Don't draw bitmaps into buffers every frame: a copy costs by its bytes, about 2 ms for 233x233 in 16 bits, 10 full-screen in 32 bits, and 31 full-screen into a paletted buffer. Turning a picture with `drawBitmap2` into a 240x186 buffer takes 2 to 7 ms, most near 90 degrees, and a clip saves most of it. The first change to any buffer in a frame adds about 3.4 ms. Changing a buffer you have already drawn this frame also waits for the GPU.
- **Copy small resources into BufferedBitmaps at load**, and keep them. Each draw of a resource costs about 1 ms, however small, against 0.1-0.3 ms from a buffer, so 50 sprites from resources take a whole frame. Cut sprite sheets into bitmaps of 64x64 or less: a draw costs by the size of the whole source bitmap. Use `:alphaBlending => Graphics.ALPHA_BLENDING_PARTIAL` (16-bit instead of 32-bit default) for crisp sprites to double graphics-pool capacity. A full-screen background can stay a resource: the GPU draws it a little faster than a buffer.
- **A picture drawn into a paletted buffer with `Dc.drawBitmap` needs a palette of its own, and the buffer's palette must hold every colour in it.** Give the resource `<palette disableTransparency="true">` with those colours, `dithering="none"` and no `packingFormat` or `automaticPalette`. A picture without a palette, with a longer list than the buffer's, or with one colour the buffer lacks throws `InvalidPaletteException`, whichever pixels it uses. mj throws it too.
- **Paletted buffer transparency:** never call `clear()` or `fillRectangle()` with `Graphics.COLOR_TRANSPARENT` on a paletted `BufferedBitmap` — the watch maps `-1` (`0xFFFFFFFF`) to `0xFFFFFF` instead of transparent (firmware 7.22, MJ PalTest). Either keep a fresh buffer without clearing (index 0 starts at `palette[0]`), or clear to an opaque index-0 colour (`0x000000`), draw opaque pixels, and swap index 0 to `COLOR_TRANSPARENT` via `setPalette()` (works up to 256 colours with `drawBitmap` and `drawScaledBitmap`). mj models this and warns (`hazard`).
- **Scaling and turning aren't free.** The call stays cheap, but the GPU pays for every pixel on the screen, from a resource or a buffer, about two to three times as much with bilinear filtering, and more the further it is turned. Compare point and bilinear filtering in motion.
- **Repeat with sound enabled.** Opus playback and switching to a different file mid-song can both slow frames. Compare the same route with sound off, with continuous playback and across changes. Include p95, the longest frame and the number of stalls.
- **Text costs per glyph, and measuring it costs too**, about 0.4 ms for 10 characters. Cache static text in a buffer, and measure a string once.
- **Monkey C calls are dear** (a call costs as much as about 30 simple bytecodes), so inline hot paths. A long `switch` costs a method call per case: use an array or dictionary of methods.
- **`println` costs milliseconds.** Keep it behind the debug-only `DIAGNOSTICS` switch.
- **A frame has a floor.** Work below it is free, so frame ms alone can hide waste: read the findings.
- **A moving finger on the screen costs the watch, not the app.** Each drag event takes firmware time whether or not the app handles `onDrag`, and a moving finger sends dozens a second, so a busy game's frames get 2-4x longer while you steer by dragging. **A light scene still slides well:** on the fenix 9 Pro (firmware 7.22, MJ Drag) a frame with about 4 ms of `onUpdate` work ran at 19 to 38 fps under a moving finger, but one with 11 ms fell to 8 to 10. So scrolling one prepared picture is fine, and a busy game isn't. mj shows light frames slower than the watch does. A finger held still costs little. No delegate, loop or native view avoids it. Prefer buttons, taps or a held finger on `Selectable`s for continuous control. What a press sends is in [SKILL.md](SKILL.md#fingers-and-buttons). `mj lint` flags an app that handles `onDrag` (`drag-cost`), and a `drag` step shows the cost in `mj perf` as `drag.event`.

## Video and other timed pictures

Starwake's [opening film](https://github.com/sbrown345/monkeyjump/blob/main/docs/profiling.md#video-clips-from-bitmap-resources) uses a queue of pre-rendered bitmaps. [Film Lab](https://github.com/sbrown345/starwake/tree/main/demos/film-lab#seventh-watch-run) tested the player on the fēnix 9 Pro 51 mm with firmware 7.22.

- **Pace by elapsed time.** Counting pairs of updates gave uneven gaps when a decode took longer than one update. In Film Lab v7 with music, both 23 fps runs showed all 379 pictures and kept at least seven ready. Both 24 fps runs emptied the queue. At 23 fps you have about 43 ms per picture.
- **Measure the first draw.** Starwake uses `automaticPalette="true"`, with 17 full-size pictures at the start, then 233 × 233 pictures drawn at double size. A separate title strip stays sharp. A fixed blue-noise pattern softens colour bands. [JPEG saves space](https://github.com/sbrown345/monkeyjump/blob/main/docs/profiling.md#expected-sizes), but a new 233 × 233 JPEG took 54 ms in [MJ Film's silent test](#loading-bitmaps).
- **Decode ahead behind a cover.** Starwake draws the first 45 pictures and the title strips before it starts the clock. It then loads ahead when time allows, drops old pictures and redraws waiting ones to keep them in the 8 MiB pool. Tune the queue for your images and watch.
- **Load first, then draw on the deadline.** This simplified loop assumes an initial queue and a measured load time. The [full player](https://github.com/sbrown345/starwake/blob/main/demos/starwake/intro/pictures/PursuitFilm.mc) also handles the sharp opening, title strips and a low queue.

```monkeyc
function onUpdate(dc as Graphics.Dc) as Void {
    var now = System.getTimer();
    var due = now < mStart ? 0 : (now - mStart) * FPS / 1000;
    var next = mShown + 1;
    if (due > next) { next = due; }
    for (var i = mShown < 0 ? 0 : mShown; i < next && i < mLoaded; i++) {
        mPictures[i] = null;
    }
    mShown = next;
    if (mShown >= mIds.size()) { dc.clear(); finish(); return; }
    var target = mStart + mShown * 1000 / FPS;
    if (mLoaded < mShown) { mLoaded = mShown; }
    while (mLoaded < mIds.size() && (mLoaded == mShown || target - System.getTimer() > LOAD_MS)) {
        var picture = WatchUi.loadResource(mIds[mLoaded]) as WatchUi.BitmapResource;
        dc.drawBitmap(0, 0, picture);
        mPictures[mLoaded] = picture;
        mLoaded++;
    }
    while (System.getTimer() < target) {}
    dc.drawScaledBitmap(0, 0, dc.getWidth(), dc.getHeight(), mPictures[mShown] as WatchUi.BitmapResource);
    WatchUi.requestUpdate();
}
```

- **Check native playback too.** In [MJ Film](https://github.com/sbrown345/monkeyjump/blob/main/WATCH-PERF.md#monkey-motion), a 16-frame, 466 × 466 Monkey Motion clip encoded at 30 fps played at 17.9 fps in silence and 16.7 fps with music.
- **Don't pile draws into a frame that has time to spare.** The GPU can still be busy after `onUpdate` returns, so the picture comes late.
- **One heavy job a frame.** `Storage.setValue` takes about 20 ms and each new picture 10 or more. Save on one frame and start the next scene on the following one.
- **Start with sound off and show a muted speaker** that turns it on. Call `Attention.backlight(true)` every few seconds, or the screen goes dark during a film. **Put it in a `try`:** an AMOLED watch throws `BacklightOnTooLongException`, "1 min limit exceeded", when a call would keep the light on past a minute. On the fenix 9 Pro that is more than 45 s after the first call, as each call lasts 15 s. **To carry on, call `Attention.backlight(false)` and then `true` when it throws:** the watch accepts that at once, and a new minute starts.

## Loading bitmaps

Measured on the fenix 9 Pro 51 mm with firmware 7.22, MJ Film and MJ Pool. On another watch, measure there first: `mj lab push film pool`, run both, then `mj lab read film pool`. The full results are in mj's WATCH-PERF.md, "Settled by MJ Film and MJ Pool".

A bitmap decodes at its first draw, not in `loadResource`. What that takes depends on the packing, the size and, for the packed formats, the content. A photo-like image, load and first draw with no sound:

| Packing | 233x233 | 466x466 | Pool, per pixel | PRG, per pixel |
| --- | ---: | ---: | ---: | ---: |
| `automaticPalette="true"` (8-bit) | 25 ms | 64 ms | 1 byte | 1 byte |
| `packingFormat="yuv"` | 28 ms | 102 ms | 2 bytes | 0.4 bytes |
| `automaticPalette="false"` (16-bit) | 35 ms | 114 ms | 2 bytes | 2 bytes |
| `packingFormat="jpg"` | 54 ms | 188 ms | not measured | 0.1 bytes |
| `packingFormat="png"` | 131 ms | 420 ms | under 3.2 bytes | 2 bytes |
| `compress="true"` (16-bit) | 212 ms | 730 ms | 1.6 bytes or more | 1 byte |

The PRG column is that one test image. Flat art packs far smaller in the last four rows and decodes faster: a smooth gradient at 466x466 took 97 ms as PNG and 145 with `compress="true"`.

- **The automatic palette loads fastest** from about 233x233 up. It has 256 colours per image, `drawBitmap2` throws on it, and `drawBitmap` and `drawScaledBitmap` work.
- **YUV has no palette limit** and loads next fastest. `drawBitmap2` takes it, so it can scale with bilinear filtering.
- **PNG and `compress="true"` are slow on detailed images**, small ones too, because they also cost per stored byte. On flat art they save room in the PRG, but never in the pool. Starwake's finish shot draws two new sprites of about 120x60 each frame: changing them from PNG to plain 16-bit took it from 59 to 40 ms a frame in mj, and the PRG shrank.
- **Every load has a fixed cost**, about 8-9 ms for the default and palette packings and 3-7 ms for the others. Load a few large resources rather than many small pieces.
- **Set `dithering="none"` on palette frames of a video.** The compiler reduces them to 256 colours with Floyd-Steinberg dithering by default, and that pattern changes from frame to frame. It doesn't dither a 16-bit bitmap (`automaticPalette="false"`).
- **Never use `compress="true"` on an image that doesn't compress.** Noise stored in more bytes than its raw pixels ended the app with "Invalid Value" at the first draw, and `try`/`catch` didn't catch it. mj warns (`hazard`) at load when the stored size reaches the raw size. The warning names the image and both sizes. mj draws compressed images as grey placeholders.

**The graphics pool holds about 8 MB of decoded pixels** (Garmin's simulator gives it 3 MB). Bitmaps you drop stay decoded there and reload in 4-13 ms, until something else needs the room. Bitmaps you hold aren't safe either: past 8 MB the watch evicts them, and the next draw decodes them again. mj does the same and warns (`perf`, "decoded again"). So add up what one scene draws, keep it under 8 MB, and load and draw it once behind a title or loading screen. A `BufferedBitmap` that doesn't fit throws `Graphics.OutOfGraphicsMemoryException`, which you can catch.

**Never fill the pool with locked buffers and then draw a bitmap that isn't decoded yet.** It restarted the watch itself, not only the app (firmware 7.22, once, with 85% of the pool in buffers held with `.get()`). Nothing catches that. mj warns (`hazard`) from 85% on. Drop buffers first, or hold their `BufferedBitmapReference` without `.get()`.

### App memory

- **Leave more than 40 KB free.** A build of Tern that took 724 of its 764 KB in mj ran out of memory in its first level on the fenix 9 Pro (firmware 8.26). The watch's own count wasn't logged, so how much more it needs isn't known. Other apps matched mj closely.
- **Mark code for one level, a menu or loading `(:extendedCode)`.** It doesn't count as app memory. Leave out code that runs every frame.

### Graphics memory that never comes back

Tilewind 3D played fine, then opened to a black screen on the watch: out of graphics memory. An app that makes more than about 2 MB of buffers needs all of this:

- **Break every circle before you drop it.** Monkey C counts references, so a `World` and a `Shop` that point at each other are never freed, nor is any buffer they hold. The next load then runs out. Give the owner a `close()` that sets those fields to null, or let the child hold its parent with `weak()`. A view that keeps its delegate, or `method(:tick)` of itself in a field, leaks the same way when it is popped. mj warns (`leak`) and names the circle.
- **Load it twice in one run.** A leak shows at the second load. `mj verify` leaves, covers and reopens the app by itself and names the leak. To check your own level change, script leaving the level and entering it again, and end with `expect no warning /still refer to each other/`.
- **Free big buffers in `onStop`, and a second or two after `onHide`.** The watch never calls `onStop` on an app that another one covers. Start a one-shot timer in `onHide`, stop it in `onShow`, and rebuild what is missing there.
- **Keep the pool's peak under about 75%.** `mj perf` prints it, and the lines whose buffers fill it. mj warns (`hazard`) from 85%.
- **Catch `Graphics.OutOfGraphicsMemoryException` around loading, in key and touch handlers as well as `onUpdate`**, free what you have, show a message and try again half a second later. Uncaught, it ends the app. **A `catch` doesn't stop a draw that finds no room to decode a file's bitmap.** So call `get()` on what `loadResource` gives, hold that, then make the buffer and draw it: `get()` throws what you can catch, and `getWidth()` alone isn't enough, because the new buffer can push the bitmap out again. `mj verify --full-pool` looks for callbacks that miss it. In Garmin's simulator an almost full pool can also fail a bitmap's decode after `onUpdate` returns, where nothing catches it. So make and drop buffers as big as the whole load before you start it, and wait if that throws.
- **Garmin's simulator has a 3 MB pool.** To check a bigger app there, build a cut-down copy with its own app id and PRG name.

## When a build takes minutes

**Across checkouts**, mj keeps your pictures, sounds and JSON, and what Garmin's compiler packed them into, in `~/.monkeyjump/resources-v3`. Every checkout under your home folder uses it, and debug and release builds share it. After an edit only the changed files are packed again. A fresh output folder starts from the packed files of the closest version, if over half the files are the same. Each build still compiles your code and signs its own PRG. With 2,207 packed files and a 4 GB Java heap, Tern took 73 s and 4.6 GB of memory from nothing, 17 s and 2.3 GB in a new checkout, and 16 s for a release build after that (one run each, on the busy computer below).

Sharing needs at least 16 PNGs in plain folders inside the project: `resources/`, or the ones a line such as `base.resourcePath = resources;pilot/resources` lists. Paths with `..` or `$(...)`, single files, links and watch-specific folders keep the compiler's usual cache in `bin/`. For an app with 16 PNGs or more, `note [resource-cache]` then says which line or folder is the reason.

**Keep text that changes often in a folder of its own.** A listed folder whose XML has only strings is read from your project, so editing it makes no new entry in the shared cache.

Set `MJ_RESOURCE_CACHE=0` to turn sharing off, or set it to a private parent folder without spaces to move the cache. For a completely fresh build, also use a new output folder. You can delete `resources-v3` between builds. When it passes 512 MiB, mj deletes the oldest entries that no build used in the last hour.

Builds under the same home directory share one slot per 8 GiB of RAM, rounded to the nearest integer with a minimum of one and a maximum of four. A batch can take longer to finish. Even `--cold` waits for a slot. When the computer has memory to spare, `MJ_COMPILERS=8 mj build .` lets that build start while up to seven others run. A lower number only holds back the builds that have it set. An app with thousands of pictures takes up to 16 GB to pack from nothing and about 2 GB after that. If Garmin's compiler runs out of memory while it packs them, mj keeps the ones it packed and tries once more, which is enough for all 2,207 of Tern's with a 4 GB Java heap, the default on a 16 GB Mac. If that fails too, give it more with `JAVA_TOOL_OPTIONS=-Xmx8g mj build .`. Builds into the same output folder take turns, because two of Garmin's compilers there damage the packed resources and still report success. Give concurrent builds separate output folders.

The time goes into Garmin's compiler. Two things cause it, and only the second comes back on every build. Times are for SDK 9.3.0 on one busy 32-core computer, with 4 compiler threads and one run each:

| App | First build | Again, `bin/` kept | What costs |
| --- | ---: | ---: | --- |
| WristQuake (2,702 pictures) | 27 s | 4 s (1.3 s warm) | Pictures |
| Atelier Astra (679 pictures, big tables) | 59 s | 30 s | Both |
| Vitrine, before its seven huge `draw` functions were split | 47 s | 44 s | Big functions |

- **Keep `bin/`.** The compiler stores each packed picture in `gen/` beside the PRG and reuses it. After a build that was stopped partway, mj packs them again. Without a shared cache hit, deleting `bin/`, building to a new `--out` folder, a new clone or worktree, or touching the files packs them all again, and takes 4 to 6 GB of memory for these apps.
- **Split big functions.** The time grows with about the square of the branches in one function. The total amount of code hardly matters.

| 4,000 `if`s, or numbers in array literals | Build |
| --- | ---: |
| 4,000 `if`s in 1 function | 33 s to over 50 s |
| 4,000 `if`s in 8 functions | 6 s |
| 4,000 `if`s in 80 functions | 3 s |
| 8,000 plain statements in 1 function | 6 s |
| 80,000 numbers in 1 array literal | over 60 s |
| 80,000 numbers in 80 array literals | 9 s |

`mj build` prints `warning [slow-build]` after 10 s if the app holds such functions or arrays, and names them. To split a long run of `if`s, move each group into a function of its own and call those in order. For a lookup, let the first function pick a part by range.

**Splitting costs a little frame time**, so use the largest parts that build fast enough in code that runs every frame. Vitrine's `draw` functions, split two ways and built side by side, drew the same pictures for all seven models:

| Vitrine | First build | Its axe, bytecode a frame in mj |
| --- | ---: | ---: |
| Whole functions | 54 s | 21.4 ms |
| 32 `if`s a part | 20 s | 21.8 ms |
| 8 `if`s a part | 16 s | 23.1 ms |

Those parts take 22 arguments each. Each call also uses stack, so check `mj lint --stack-report` in deep code.

**These don't make builds faster:** `-O` levels (a release build comes out the same from `-O 2` up), turning type checks off, leaving out types, more or fewer source files, or dropping `(:extendedCode)`.

**Many builds at once** cost more than one slow one. Checkouts on the same SDK and mj version share one warm compiler, about 0.6 GB when idle and up to 6 GB, which stays for 15 minutes after its last build. It takes one build at a time, and a build that has waited 10 s runs in a compiler of its own.

**Storing a table as data is another way out, but a trade.** Split the functions first. The same 192 tables of 720 numbers, built side by side on one computer:

| Where the numbers are | Build | App memory | On the watch |
| --- | ---: | --- | --- |
| Branching `(:extendedCode)` functions | 60 s | None | Nothing to load, but a lookup in a table the app has not just used can take milliseconds |
| `jsonData` resources, one per table | 14 s | The tables you hold, and about twice a table's size while it loads | `loadResource` at each change of table, which holds up that frame: 6.6 ms for these |

**A load takes about 4.4 ms, plus 3 ms for every 1,000 numbers**, on the fenix 9 Pro (firmware 8.26). mj charges that, so compare the frames where a table changes. Count the loads as well as their size. Atelier Astra first loaded 2,124 numbers at each of the 16 views of a camera turn, and its turning frames went from 27 to 43 ms on the watch. It now keeps a whole turn for a few nearby spots in one table, which makes two loads a turn and frames of 30.5 ms.

**Big `(:extendedCode)` tables are slow to read on the watch, and mj doesn't show it.** Atelier Astra's old functions made three lookups in a frame, in tables of 708 numbers that changed with every view. They took about 8 ms, and mj predicts about 0.5. Its turning frames averaged 37.6 ms with them.

- **Choose JSON** when one table can last many frames and there is memory to spare.
- **Keep `(:extendedCode)`** when memory is tight, or when lookups jump between tables so often that JSON would load one every frame or two. A slow build only costs you time, but an app that runs out of memory crashes.
- **Keep small tables as code.** They build quickly.
- **Don't drop `(:extendedCode)` to speed up the build.** All that code then counts against app memory, and the compiler refuses a big app.
- **Returning an array literal from an extended function isn't a way out either.** It builds quickly, but the compiler stores the numbers in the data section, which counts against app memory from launch.

To switch: cut the tables by what the app needs over the next second, not by how the data was made, so one load lasts many frames. Set the old table to `[]` before you load the next. Generate both forms from the same numbers and compare every value. Then compare `memory` and p95 in `mj perf` before and after, and check the change of table on the watch. [Atelier Astra](https://github.com/sbrown345/monkeyjump/tree/main/demos/atelier-astra#tables-as-data) did this.
