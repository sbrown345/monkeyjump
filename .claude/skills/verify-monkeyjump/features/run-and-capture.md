# Run and capture

`mj run`, `shot`, `record` and `perf` load an app, play a script of input and waits in watch time, and print its log. They also save the screen, the animation or the frame costs. This is how a user sees what their app does on the watch.

## Sub-features

- `new` creates an app directory. `--build` compiles it before running the script.
- `run-log` prints the app's println lines with watch-time stamps, then a summary line.
- `run-input` changes app state through `press`, `hold`, `tap`, `swipe` and `menu`/`select`.
- `shot` saves the screen as a PNG.
- `record` saves every frame as an animated PNG, timed in watch time.
- `perf` prints frame times and the cost of each API, and marks each cost measured or estimate. Its findings, `--trace`, `prof` and `perf-suite` are in [profiling.md](./profiling.md).
- `web` exports the app as one HTML page that plays it in a browser.
- `json` prints the same run as JSON for assertions.

## How to get to it (user POV)

- CLI: `mj new <dir>`, `mj new <dir> --from <demo>` (a copy with its own app IDs that builds outside the repo, `test/new-app.test.ts`), `mj run|shot|record|perf|prof|web <prg|dir> …` ([Commands](../../../../docs/commands.md) and [Script steps](../../../../docs/scripting.md#script-steps)).
- A `shot path` or `perf` step inside any script.

## Driving it with mj

Preconditions: `bun src/cli.ts build fixtures/basic` and `bun src/cli.ts build demos/raycrawl` succeed.

- **Command help.** Run `bun src/cli.ts help` and follow the four starter commands in an empty folder. Compare `mj help record` with `mj record --help`. A typo such as `mj buidl --json` exits 1 and suggests `mj help build`.
- **Long logs.** Compare `mj run fixtures/basic "relaunch; relaunch" --trace out/verify/basic.json` with the same command plus `--full`. Check that the short version counts omitted entries and paths and that the final `DONE` remains visible.
- **New watch face.** With `out/verify/dial` unused, run `bun src/cli.ts new out/verify/dial --name DialTest --type watchface`. Check for `manifest.xml` and `monkey.jungle`. Run `bun src/cli.ts run out/verify/dial --build --state 'time=2026-12-20T10:09' "wait 2m; sleep; wait 1m; wake"`. Look for `awake 10:11`, `sleep 10:12` and `awake 10:12` in order. To check burn-in, replace `wait 1m` with `burnin 4m`. Inspect the step's `ok` field. The CLI can exit 0 even if the face fails the check.
- **Log and input.** Run `bun src/cli.ts run fixtures/basic "wait 1s; press enter; wait 500ms"`. The log ends `DONE`, then `KEY 4` at about 1331 ms. The summary reads `1881 ms watch time, 17 frames` and the exit code is 0.
- **Screen before input.** Run `bun src/cli.ts shot demos/raycrawl out/visuals/raycrawl-start.png "wait 500ms"`. The image shows a round screen with a brick corridor, `4 px columns timing` at the top and `Test 1 of 4` at the bottom.
- **Screen after input.** Run `bun src/cli.ts shot demos/raycrawl out/visuals/raycrawl-after.png "wait 1s; press enter; wait 1s; press down; wait 1s"`. The view has turned and moved, and the bottom label reads `MENU: demo` because input stops the bench.
- **Recording.** Run `bun src/cli.ts record demos/raycrawl out/visuals/raycrawl-walk.png "wait 1s; press enter; wait 1s; press down; wait 1s"`. It prints `recorded 40 frames (3.5 s watch time)`. The first 14 distinct frames are about 85 ms apart. The turned view lasts 1.25 s and the moved view lasts 1.07 s.
- **Recording in layers.** Run `bun src/cli.ts record demos/raycrawl out/visuals/walk.mp4 "wait 2s" --layers out/visuals/walk --margin 40`. It says how many pixels differ when the layers are stacked. Each picture is 80 px wider and taller than the screen, and `layers.json` says `"margin":40`. `test/layers.test.ts` compares the inside with an export that has no margin.
- **State after input.** Add `inspect view` to the RayCrawl script above. `mDemo=false` and `mBenchDone=true` confirm the press reached the delegate.
- **Perf.** Run `bun src/cli.ts run fixtures/basic "wait 1s; perf"`. It shows frame ms p50 21.7, and each cost line ends `measured` or `estimate`, with the share of the frame that rests on estimates.
- **Browser checks.** Launch the browser with `--mute-audio`. Headless hides the window, not the sound.
- **Web page.** Run `bun src/cli.ts web demos/raycrawl out/visuals/raycrawl.html "wait 1s" --url https://example.com/raycrawl.html`. It writes the page and `raycrawl.png`, the link preview, and says it draws `Bionic_Medium.ttf` with Roboto. Open the page in a browser: Enter turns the view, the slider and Mute change the volume (use an app with sound, such as `fixtures/sound`), Expand (`E`) and Full screen (`F`) enlarge the screen without a button covering it, at desktop and phone sizes, 1:1, 2× and 3× (`O`) keep a picture of alternating one-pixel lines sharp at 100%, 125% and 150% display scaling, and the page says so when even 1:1 doesn't fit, and the console shows no error. `test/web-export.test.ts` compares the page's simulator with mj, but only a browser proves the page itself.
- **DevTools: timeline and breakpoints.** Export Firebridge with `--debug`, play a level, and open **Performance**. **The slowest** lists frame 1 and the frame where the level starts, about 280 ms, most of it in `onKey`. **Go back to this frame** ends with `Inside frame N` naming the same frame. In **Sources**, click a line number, type a condition under **Breakpoints**, and pin a value under **Watch**. `test/devtools.test.ts` checks that watching changes no state or timing.
- **Several watches.** Run `bun src/cli.ts web demos/firebridge out/visuals/two.html --device fenix9pro51mm,fenix843mm --try`. The menu above the watch switches between a 466 and a 416 pixel screen.
- **DevTools: memory.** Export `fixtures/leaks` with `--debug`, let it play for 8 seconds and open **Memory**. App memory is over half `leaked`, with a line for each circle, above the pictures and buffers. Click `leaked`, then `Node` under the types: each lists its objects, and they open. The bytes by holder add up to the total (`test/devtools.test.ts`).
- **DevTools: storage, compass, service.** Export `fixtures/watchdata` with `--debug`. **Storage** lists `opened`, the three settings and `before24` under their own API names, and changing `units` prints `settings mi 10`. In **Sensors**, turning the compass to E moves the dot to the left edge within a second. Export `fixtures/processes` the same way: **Application**, **Run it now** adds a `Background.exit` line and a notification, and **Later** prints `message 2 later 2`. `test/watchdata.test.ts` checks the same without a browser.
- **Glance and restart on a page.** Export `demos/steps` with `--state steps=6420`. **Glance** shows 6,420, moving Steps under **Simulate** changes it at once, and the round arrow restarts it. On `fixtures/processes`, whose service saves a count, the arrow offers **Erase and start over**.
- **DevTools: checks.** Export `demos/station` with `--debug` and open **Checks**. **Check the sleeping face** passes on luminance with nothing in red, because the sleeping dial changes size and rests alternate rows each minute. `bun src/cli.ts run demos/station "wait 1s; sleep; burnin 10m"` reports the same luminance to a tenth, and `"rule":"luminance"`. `fixtures/hazards` lists 2 lint errors, and a click on `HazardApp.mc:132` opens that line.
- **DevTools: an app's own tabs.** Export `demos/duat` with `--debug` and open **Map**. It says there is nothing to show until a game starts. Then the blue dot moves as you walk, and doors shrink as they open. Scroll zooms about the pointer, a drag moves the map, and **Fit** brings it all back. Firebridge's **Wide view** shows the boss before it reaches the screen. `demos/curios` reads constants that the compiler removes: **The trick** shows 48 strides and no error, and after `bin/mir` is renamed and the app exported without `--build` it says the build has no `.mir` files. `bun tools/tabshot.ts demos/duat "wait 1000; shot title"` plays a built app in a muted browser, screenshots the watch beside each of its own tabs, and exits 1 if a tab shows an error.
- **The page on a phone.** Export Firebridge and open it in a browser's phone emulation (390 × 664, 844 × 390 and 320 × 455, with touch). Every size shows the whole watch and every button, and **⋮** opens a menu that a tap outside closes. Hold Jump and Fire together: both light up. Export with `--debug` and tap the DevTools button: a sheet covers the lower half, its handle fills the screen and brings the watch back, and turning the phone moves it to the side. In **Storage**, one tap on a value edits it.
- **Report a problem.** Export a page without `--debug`, play, press the flag, write something and save. The app stands still while the dialog is open. `bun src/cli.ts replay <report.zip> "shot out/before.png" --draws` ends on the frame it stopped at and says the screen matched at every check. Try it with the second watch on, and after a crash.
- **Report and replay in DevTools.** Export the page with `--debug`, play and press the flag: the watch stops and **Recorder** opens. Press **Save a report**. `bun src/cli.ts replay <report.zip> "shot out/before.png" --draws` ends on the frame the page stopped at, says the screen matched the page at every check, and lists the frame's draws. Click an earlier picture in **Recorder** and the watch goes back to it at once, however long you played. `test/checkpoints.test.ts` compares that state with the one playing gave. `test/replay.test.ts` replays recordings made without a browser.
- **JSON.** Run `bun src/cli.ts run fixtures/basic --json "wait 1s; press enter; wait 300ms"`. `status.crashed` is null, `status.views` is `["BasicView"]` and `log[]` holds `{ms, text}` entries.
- **Proof.** Open each PNG yourself, and keep the command and the summary line with it. An image viewer shows an APNG's first frame only, so check a later moment with a `shot` that ends at the same point in the script, as the two shots above do.

## Gotchas

- By default a directory runs the newest PRG in its `bin/`. A `warning [stale]` means mj still ran the old build. Rebuild or pass `--build`.
- RayCrawl's own label reads `timing` in these short runs. Use `perf` for frame times, not the label.
- `record` captures every drawn frame up to `--frames N` (default 600), so identical frames count against the cap. The APNG merges identical neighbours when written. It also writes `.mp4` and takes `--audio` and `--from`.
- A step that fails, such as `select` with no menu open, prints `mj: step … failed` and exits 1.
- Without a script, `run` and `shot` add 1 s of watch time (`--for`).
- For repeat runs, fix the PRG, device, starting state and inputs. Compare simulated results. The host's `simulated in` time varies.
- An app crash prints Garmin's `Error:`/`Details:`/`Stack:` block and exits 2. An unimplemented API reports `Not Implemented in mj` and exits 4. A crash in a recipe that expects none is a failure, even if the shot looks right.
