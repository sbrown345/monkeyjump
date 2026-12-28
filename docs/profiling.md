# Profiling and performance

Find what a frame costs, keep it from growing, and pick drawing techniques the watch can afford.

## Profiling app code

```sh
mj prof app "wait 2s; press enter" --frames 30 --by line --top 10
mj prof app "frames 30" --by fn --json > before.json
mj prof app "frames 30" --by fn --compare before.json
mj prof app "frames 30" --ratchet perf-baseline.json --write-ratchet
mj prof app "frames 30" --ratchet perf-baseline.json
```

`mj prof` takes the same app flags as `mj run` (`--storage`, `--seed`, `--phone`, `--web`, `--lte`, `--mic`, `--glance`, `--background`, `--build`). With `--frames N`, the script warms up the app and profiling starts when the script finishes. `--measure STEPS` does the same but profiles those steps instead of a count of frames, so `mj prof app 'call view.startMap 3 false' --measure 'until view.mMode == 1 120s'` times a level load without the boot before it. Without `--frames`, the script itself is measured and must draw at least one frame. A relaunch or restore during that script starts a new measurement at launch. With neither a script nor `--frames`, the command measures one frame.

Each row shows modeled watch milliseconds per frame. Bytecode costs use the simulator's opcode weights and include dynamic opcode surcharges. Native costs go to the instruction that called the API. Costs incurred by a simulator callback with no bytecode caller get their own row. Timer and input callbacks count when they run inside the measured interval. The total excludes idle time and screen presentation. `mj perf` also shows exact source-line hotspots for the whole run.

`mj perf app "<steps>" --budget 33.3` checks the frame-time p95 of the last 60 frames against a budget in watch ms (33.3 for 30 fps) and exits 1 if it is over, so an app's own script can gate on it without a baseline file. A crash still exits 2. `--json` adds `budget: { ms, p95, ok }`.

**What-if: `--assume`.** `mj perf app "wait 3s" --assume 'RayView.cast=1ms,Game.step=0'` charges a fixed watch time for each call to a named function, in place of what the call and everything under it really cost, natives included. The function still runs, so its results and side effects are the real ones. Use it before an optimisation push to check that a target can be reached. Set the game logic to 0 and keep the draw calls real. If frames still miss the target, tuning Monkey C won't get there. It also answers what a frame becomes if a function were free, which the profile can't tell you, because frame time isn't a sum. A frame takes the larger of `frameMin` and its work plus `framePresent`, repeating timers drop ticks during long frames and get them back when frames shorten, and input waits for the frame.

Names are the ones `mj prof --by fn` prints (`Class.method`, `Module.fn`), and an unknown name fails with the nearest ones. `--assume` can be given more than once. A recursive call, or a call to another assumed function inside an assumed one, adds nothing, since the outermost call pays once. Inside the function the clock runs as usual, and at its exit it is set to the entry time plus the assumed cost, so an app that reads `System.getTimer()` after the call, for a frame's `dt` or a time budget, sees the assumed time and can do different work from then on. The watchdog still counts the function's bytecodes.

Every output that reports timing says the run is hypothetical. `perf`, `prof` and `perf-suite` print the assumptions, with the calls each one charged (a function that never ran says so), JSON carries `assumed: [{fn, us, calls, nested}]`, and a trace names them in its process name and `metadata`. `prof` shows the fixed cost as a row `assumed Fn` and leaves out the function's own rows and its callees'. Those rows are self time, so a function's row alone underestimates what an assumption removes. Use `--compare` against a profile saved without it to see every row that dropped out. An assumed run can't be checked against `--ratchet` or written to one.

`--by fn` is the default. To see individual source lines, use `--by line` and keep the `.prg.debug.xml` beside your PRG. `--by op` groups by the executed opcode, including any native costs it incurred. `--top N` limits the table to N rows and defaults to 20. CLI JSON includes every row. `--compare` accepts a saved JSON report with the same grouping and device and shows changes in ms per frame, including added and removed keys.

**Repeated reads.** Garmin's compiler never reuses a field it has just read: `mFoo` three times in a function is three lookups. Under its table, `mj prof` lists up to five fields that a function reads again although nothing could have written to them since, with the most that a local could save, from 0.05 ms a frame. `--json` has all of them as `repeatedReads`. It leaves out array items, and reads repeated only from one pass of a loop to the next, which `mj lint` reports as `perf-field-read`. Expect a few percent: in eight scenes from seven games, all avoidable bytecode came to 1 to 6% of a frame in mj. A local takes a stack slot, so check `mj lint --stack-report` in deep code.

**Worth a try.** Under that, `mj prof` lists up to eight things to change in the source, from 0.2 ms a frame: field reads, allocations, conversions, dictionary writes, string joins and conditions repeated inside a loop, and small functions whose calls cost more than a little. The loop rows are the `perf-*` warnings of `mj lint`, priced by how often each line ran in the measured frames. A row says the most a change could save, and a line can also be under repeated reads, so don't add them up. mj doesn't know whether the change is safe: check that the app still draws the same. `--json` has every row as `possibleSavings`. [RayCrawl](../demos/raycrawl/README.md#the-same-pictures-for-less-work) shows one loop before and after.

**What-if: `--boost`.** `mj perf app "wait 3s" --boost 'cpu=4,mem=4M,pool=8M'` runs the app on a watch that doesn't exist: the fenix 9 Pro with every compute and drawing cost (opcodes, native calls, `Dc.*`, bitmaps, resource loads) divided by `cpu`, app memory set by `mem`, the graphics pool by `pool`, and the watchdog raised to `watchdog` bytecodes per callback (by default the device's × `cpu`). The panel push and frame floor (`framePresent`, `frameMin`), storage, audio, sensors and the radio keep their measured times. Every command takes it, and so does the `MJ_BOOST` environment variable, which perf-suite workers inherit. It is for apps that ask what a bigger watch would need, such as WristQuake: the run warns that the device is hypothetical, `perf` says so in its heading, and `mj profile` shows the boosted table.

### Function times from the watch

```sh
mj build app --profile --out App.prg     # then run it on the watch
mj device logs App                       # copies App.PRF
mj prof App.prg "frames 300" --watch App.PRF
```

`--watch` adds a table of what each function took on the watch, per frame, beside mj's time for the same function, and one of the built-in functions. Use the PRG that made the file and a script that draws the same screens. The table averages every whole `onUpdate` in the file, loading screens included, and mj's column averages the script's frames, so the two compare well only when both show the same thing. mj learns a built-in function's name from the calls it makes itself. One that the script never called shows as its address.

What the fenix 9 Pro (firmware 8.26) did with one game, Tern, on 28 December 2026:

- **It stopped recording at 5 MB**, 297,355 calls and returns, 17.2 s of profile. The app ran on.
- **Recording slowed the app**, by 53 to 58 µs for each call and each return. Its clock leaves nearly all of that out, but about 5 µs a record stays in, so functions that make many small calls look dearer than they are.
- **Its clock also leaves out waits**, such as for the GPU. Judge a frame's length by the app's own log, from after the recording stopped.

### Performance suites

`mj perf-suite suite.json` runs every scenario of a suite at once, each in its own simulator on a worker thread (`--jobs N`, all CPU cores by default), and checks each against its own baseline, `<baselines>/<name>.json`. It exits 1 if any function in any scenario grows past the ratchet limits below, a `watchMs` scenario's watch time grows by more than `watchTolerancePct` (5% by default), a scenario's count of `unchangedFrames`, `redrawnBuffers` or `droppedTicks` [findings](debugging.md) grows past its baseline's, a scenario fails, or a baseline is missing. `--write` writes the baselines, `--only REGEX` picks scenarios, `--json` prints the whole result.

```json
{
  "prg": "bin/App.prg",
  "baselines": "perf",
  "scenarios": [
    { "name": "walk", "script": "press enter; wait 2s", "frames": 6 },
    { "name": "load-level-3", "script": "", "measure": "call view.startMap 3 false; until view.mMode == 1 120s", "watchMs": true }
  ]
}
```

The `code ms` and `was` columns compare average time in app code per frame. The `p95 ms` column covers the full frame, including presentation and any wait for the frame floor. It excludes idle time between updates. New suite baselines also check this percentile against the same percentage and absolute tolerances as functions. Older baselines keep their existing checks until you rewrite them.

Paths are relative to the suite file. A scenario takes `frames` or `measure` as `mj prof` does, or neither to measure its whole script. A scenario with `"assume": {"Game.step": "0"}` runs the [what-if](#profiling-app-code) and reports its result with status `assumed`, without checking a baseline. `--write` refuses a suite that would write one from it. Each result lists the findings over the measured frames, and `--write` keeps them in the baseline. A baseline written before findings existed isn't checked for them until `--write` runs again. `device`, `watchdog`, `tolerancePct`, `toleranceMs`, `newThresholdMs` and `watchTolerancePct` are optional at the top.

`--write-ratchet` creates or updates the file named by `--ratchet`. Commit that file and run the same workload in CI without `--write-ratchet`. The check uses every function regardless of the displayed grouping. It exits 1 if an existing function grows by more than the larger of 5% and 0.2 ms per frame, or a new function costs more than 0.2 ms per frame. Set those limits with `--tolerance-pct`, `--tolerance-ms` and `--new-threshold-ms`. Use the same device, cost profile and script when checking a baseline.

### Stack and loop checks

`mj build --release` and `mj lint <release.prg>` report `release-println` with the source line and a path to each reachable `System.println`. The build's JSON lists these under `findings`. The check starts at app entry points and follows resolved calls and registered methods. It skips unused loggers and calls compiled out by the [debug switch](../skills/monkeyjump/release-build.md). Dynamic dispatch can hide a path.

`mj lint` also reports `slow-frame-call` when `onUpdate` calls `System.getDeviceSettings`, `Application.Storage.getValue` or `Application.Storage.setValue` directly or through a resolved helper. The warning names the cost in `mj profile`. A callback registered during a frame can run later, so the frame check stops at registration. The separate `slow-sensor-read` rule flags `Sensor.getInfo` anywhere.

`mj lint` walks the compiled call graph from lifecycle callbacks, named methods bound as callbacks, and functions with no resolved callers. It warns at 90% of the selected device's measured stack budget and reports an error at 100%. Each path lists the slot count of every frame, including the receiver, arguments, local variables, and frame overhead. Use `--stack-report` to include paths below the threshold. Recursion reports the cycle and potential for unbounded stack use. Unknown call sites are counted separately. A reported depth covers the resolved frames. Use the matching `.prg.debug.xml` beside a release PRG for names and source lines.

Loop findings cover field reads with no resolved writes in the loop, object method lookups, calls in loop guards, allocations, numeric conversions, string concatenation, and dictionary writes. Each finding counts bytecode sites and estimates their cost if they all execute once per iteration, using the selected profile. Branch frequency and trip counts are unknown. Native methods without a profile cost contribute dispatch cost only. A suggested hoist needs a stable value across any unresolved calls. When a device borrows another watch's costs, the finding names that watch.

```sh
mj lint app.prg --perf-baseline perf-lint.json --write-perf-baseline
mj lint app.prg --perf-baseline perf-lint.json
```

Commit the generated baseline with the app. Keep the device and compiler settings the same for both commands. The check exits 1 if any function adds findings, adds flagged bytecode sites, or increases its estimated cost weighted by loop depth. An operation two loops deep contributes twice its per-iteration estimate to the baseline. Removed findings and lower estimates pass. Run the write command again to capture improvements. With `--write-perf-baseline` alone, the file is `perf-lint.json` in the current directory. Plain lint reports findings and exits 0.

## Performance notes for app authors

**Split debug and release builds first.** Put logs and stats behind a `DIAGNOSTICS` constant that is true under `(:debug)` and false under `(:release)`, and build the release with `--release`. `skills/monkeyjump/release-build.md` has the steps and checks.

**Drawing bitmaps fast.** Times are from the fenix 9 Pro on firmware 8.26 (MJ Probe build 979894c390, December 2026). A call's time is what the app waits. The [GPU](../WATCH-PERF.md#the-gpu-draws-behind-the-app) then pays for every pixel behind it, and that shows up after `onUpdate`.

- **Copy small resources into BufferedBitmaps at load.** Drawing a resource costs 0.7 ms in the probe and about 1 ms in MJ Speed's scenes. A small BufferedBitmap costs about 0.1 ms. The first draw of a resource also decodes it (35 ms for a 16-bit 233×233), so do the copy at load, not mid-game.
- **Small sources reduce callback time.** The full source counts even for an off-screen draw or a small slice. A 16×16 slice of a 256×256 buffer takes about 290 µs. The same sprite in a 16×16 buffer takes about 110. The cost steps up between 64×64 and 96×96.
- **Visible layers also affect the next update.** In the [watch racing test](../WATCH-PERF.md#bitmap-presentation-and-music), the average wait after drawing was 21.5 ms at full quality, 17.4 ms with point sampling and 11.6 ms when clipped to 192×192. Compare full-frame p95 and the longest frames with your usual sound settings. MJ charges each layer its GPU time, with filtering and rotation.
- **Call `.get()` once.** Drawing the `BufferedBitmapReference` that `createBufferedBitmap` returns costs about 690 µs more than drawing its BufferedBitmap.
- **Rendering at half resolution saves drawing into the buffer, not showing it.** The call that scales a 233×233 buffer to the full screen costs about 0.4 ms, and the GPU about 2.6 ms more, or 4.6 with bilinear filtering.
- **Don't redraw buffers every frame.** The first change to a buffer in a frame costs about 3.4 ms, and each draw into one costs by its size: copying a full-screen 16-bit buffer takes 5 ms, or 31 ms between two 256-colour palettes, and turning a map into a 240×186 buffer takes 2 to 7 ms ([measured](../WATCH-PERF.md#drawing-into-buffers)). A fill into one larger than 64×64 adds 200, or 600 with a colour set. Draw sprites straight onto the screen.
- **Skip `dc.clear()` under a full-screen background.** The call is cheap, but the GPU needs about 2.4 ms for it.
- **Reuse the AffineTransform:** a new one costs about 31 µs. In the call, tint costs about 31 µs, blending 26 and bilinear 5. Bilinear costs the GPU much more.
- **Cull off-screen sprites yourself.** The call for a bitmap drawn entirely off screen still costs most of a full one (233×233: 244 against 307 µs).
- **Small polygons all cost about the same.** A 4-gon costs 400 to 550 µs up to about 7,000 px. Merging small faces saves more than shrinking them. Into a BufferedBitmap add about 250.
- **Textured polygons are expensive** (a 4-gon of 28,800 px: 1.9 ms textured, 1.2 plain). Alpha fills cost nothing extra.
- **Hold on to loaded bitmaps.** Loading one again gives a new bitmap whose first draw costs 4 to 13 ms even while the watch still has its pixels, and a full decode when it doesn't.
- **A `Method` takes about 120 bytes of heap**, so keep a few and don't make one per object. A BufferedBitmap with its reference takes about 590 besides its pixels.
- **Work below the frame floor is free.** Frames are at least 21.7 ms apart. With one full-screen clear, the push and the GPU take about 7.4 ms, which leaves about 14 for `onUpdate`.
- **`drawBitmap` and `drawBitmap2` cost the same** for an unscaled bitmap. A transform adds about 34 µs to the call.
- **Palettes: cheap to cycle, awkward to draw.** `setPalette` costs by the number of colours, not the size of the picture: 130 µs for 64 and 454 for 256 (MJ Palettes, firmware 8.26). Drawing a paletted buffer costs 30 to 80 µs more. But `drawBitmap2` refuses a paletted BufferedBitmap even with no options (InvalidValueException, on the watch and in Garmin's simulator), and `drawScaledBitmap` of one costs 2.6 times as much (233×233 to full screen: 0.93 ms against 0.36). Textures from paletted buffers work. The pixels keep their numbers while several of them share a colour or are see-through, and the next palette tells them apart again (Garmin's simulator, SDK 9.3.0; not yet tried on the watch).

From the probe and the compiler's output:

- **`switch` costs a method call per case.** The compiler turns each `case` into `k.equals(i)`. On the watch, reaching the 20th of 20 cases takes 174 µs, against 85 µs for an if/else chain and 63–65 µs for a dictionary or array of methods. The 1st case takes 35 µs, so a short switch is fine.
- **`drawText` is per glyph:** about 390 µs plus 180 per character and 70 per space. Static text drawn into a BufferedBitmap once and blitted costs about 260 µs instead of 2 ms for 10 characters.
- **Enums and `const`s are free in an optimised build and lookups in an unoptimised one.** With today's default optimisation, `MY_ENUM`, `Graphics.COLOR_RED` and `Module.CONST` become literal numbers. With `-O 0` each one is a `find` or `findfield` lookup, about 9–11 µs on the watch. A global `var` is always looked up. The probe's `scope.*` tests time a local, an instance field, a bare global, `$.global`, a module variable and a class static against each other.
- **`drawBitmap2` refuses paletted resources**, and the compiler palettes bitmaps by default. Set `automaticPalette="false"`.
- **`println` costs about 6 ms with a log file and about 2 ms without** (the second on firmware 6.74). Take debug prints out of hot paths.

### Duat: a whole game on the raycaster

`demos/duat` is a first-person tomb crawler built the way RayCrawl draws, but with a full level: doors, keyed seals, sliding secret walls, three kinds of demon with their own attacks, pickups, a HUD, and title, pause, death and stats screens. All art is drawn in code at load. Controls are taps only (UP walk/stop, START and BACK turn, DOWN strike, hold UP to pause), because holding DOWN opens the watch's own shortcut.

- `bun tools/duat-level.ts [map.png]` checks `demos/duat/source/Level.mc`: row widths, a solid border, door walls, that the exit is reachable without secrets, that every secret has room to slide, and that every item and demon can be reached. It prints the level's counts and can draw the map.
- `bun tools/duat-play.ts [prg] [outDir]` plays the level on Pharaoh, the default difficulty, through button presses only, reading state with `inspect`. It fights, collects health and ammo before the two big rooms, opens the secret vault, fetches both keys and walks into the exit, saving screenshots and `log.txt` to `out/visuals/duat-play`. `DUAT_DIFF_PRESSES=2` picks the easiest difficulty. `DUAT_RECORD=1` writes an animated PNG, and `DUAT_TRACE=100-150` saves a frame every 3 s in that window. It exits 0 only on a win.

## Video clips from bitmap resources

**For smooth full-screen motion, start with palette images.** At 23 fps each picture has about 43 ms. In [MJ Film's silent test](../skills/monkeyjump/perf.md#loading-bitmaps) on the 51 mm fēnix 9 Pro with firmware 7.22, loading and drawing a new 233 × 233 photo-like image took 25 ms with `automaticPalette="true"` and 54 ms with `packingFormat="jpg"`. A 466 × 466 palette image took 64 ms.

[Starwake's opening film](../assets/starwake.mp4) starts with 17 full-size pictures, then doubles 233 × 233 pictures with `Dc.drawScaledBitmap`. The player draws the first 45 pictures behind a cover to pay the decode cost before playback. It loads ahead as the film plays and draws the title separately at full resolution. See the [playback loop](../skills/monkeyjump/perf.md#video-and-other-timed-pictures) and [Film Lab's watch runs](https://github.com/sbrown345/starwake/tree/main/demos/film-lab#seventh-watch-run).

**For a longer clip in a small package, try JPEG.** The [size comparisons below](#expected-sizes) use smaller pictures at 10 fps. Time a busy scene on the watch before picking the rate. Keep the aspect ratio, fill any margins with black and use elapsed time to skip ahead after a late redraw. You can play a separate mono Opus track with `Audio.Output.play`.

Monkeyjump decodes Garmin-packed JPEGs, including full-screen resources and optional alpha masks. To capture a 20-second clip with FFmpeg, run `mj record Clip.prg clip.mp4 "wait 20s" --frames 1200 --fps 60`. The frame limit counts app redraws. The MP4 rate controls how often the recording samples those redraws. Raising it preserves fast updates and leaves slow frames on screen for their original duration.

Use `mj profile` to check the source of `Resource.decodeJpeg`. On the 51 mm fēnix 9 Pro, MJ Film measured first draws in six packings at five sizes, and the profile prices each by its pixels and stored bytes ([what a first draw costs](../WATCH-PERF.md#what-a-first-draw-costs)). Check the actual cadence and audio sync on the watch.

### Expected sizes

These builds use Connect IQ SDK 9.3.0 for the fenix 9 Pro. Each sample contains 200 frames at 232 × 168 and 10 fps. The PRGs include the player and a 32 kbps mono Opus soundtrack. The Monkey Motion column measures the video-only `.mm` file, encoded at compression 5 and quality 3.

| 20-second sample | JPEG PRG | PNG PRG | Monkey Motion video |
| --- | ---: | ---: | ---: |
| *The Hitch-Hiker*, 10:30, grayscale | 0.98 MB | 5.88 MB | 2.26 MB |
| *Popeye the Sailor Meets Sindbad the Sailor*, 5:00, colour | 1.72 MB | 17.73 MB | 6.05 MB |

The Popeye excerpt has textured backgrounds and moving detail. It used more space than the grayscale film excerpt in all three formats. A flat-colour cartoon with a still background may be much smaller. Measure a quiet shot and a busy one at your target size before sizing a whole clip. [Film source](https://www.loc.gov/item/2023602025/) · [Cartoon source](https://www.loc.gov/item/2023602008/)

A two-minute section of *The Hitch-Hiker* starting at 10:30 built to 7.66 MB with JPEG and Opus. At that rate, a 24 MB budget holds about six minutes. At the sampled Popeye rate, it holds about four and a half minutes. The 24 MB budget is a planning figure based on sideload tests. The available space depends on the apps already on the watch. [Watch storage measurements](../WATCH-PERF.md#open-questions)

### Other ways to draw the picture

- Use PNG for crisp text, flat colours, or pixels you need to preserve exactly. Measure the size on your art first.
- Use Garmin's Monkey Motion encoder to package a clip as an `AnimationLayer` on a supported device. Repeated backgrounds and small changes between frames can help it compress. Monkeyjump currently supports the bitmap-frame player described above. Use Garmin's simulator or the watch to play a native animation layer; in mj, `WatchUi has :AnimationLayer` answers false, so the app's fallback runs. [Monkey Motion reference](https://developer.garmin.com/connect-iq/reference-guides/monkey-motion-reference/)
- If you control the cartoon's art, keep the background and moving characters as separate bitmaps. Draw or move them in Monkey C. This lets the app reuse the art across scenes and store only the motion and pose changes.
