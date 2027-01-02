# Profiling

`perf`, `--trace`, `prof`, `perf-suite` and `--assume` show where an app spends watch time and catch waste the frame floor hides. A user relies on them to find what to speed up and to stop a slowdown from landing.

## Sub-features

- `findings` lists waste found over every frame: `unchangedFrames`, `droppedTicks`, `inputLatency`, `redrawnBuffers`, `repeatedText`, `watchdogHeadroom`, `gpuBound`, `gpuStalls`, `smoothedBitmaps`, `uncopiedResources`, `offScreenDraws`. Use `perf` or `--trace` to see which kinds fired. The standalone `prof --json` command reports costs without findings.
- `trace` writes a Perfetto or Chrome trace:
  - every frame, split into work, present and floor wait
  - callbacks, input, dropped ticks, and arrows from each cause to its frame
  - nested calls and draw calls for the slowest frames
  - a filmstrip, with full-size PNGs in `<trace>.frames/`
- `prof` gives exact costs by function, line or opcode, and checks them against a saved baseline. Under the table it lists fields a function reads again with nothing written in between. Then it lists loop work and small functions worth changing, with the most each could save. `test/prof-repeats.test.ts` covers both.
- `perf-suite` runs scenarios in parallel. It fails on cost or frame p95 regressions, on watch-time growth for scenarios with `"watchMs": true`, on a failed scenario or missing baseline, and on new `unchangedFrames`, `redrawnBuffers` or `droppedTicks`.
- `overdraw 5s [heat.png]` is a script step that reports draw calls with no pixel left in the finished picture, by source line. `test/overdraw.test.ts` covers it.
- `assume` charges a fixed watch time for a named function, so a run shows the best frame time the rest of the app allows. Its output is marked hypothetical. `prof` refuses any `--ratchet` with it, `perf-suite --write` refuses a suite with an assumed scenario, and without `--write` such a scenario gets status `assumed` and isn't checked.

## How to get to it (user POV)

- CLI:
  - `mj perf <app> "<script>"`
  - `mj run <app> "<script>" --trace out.json`
  - `mj prof …`
  - `mj perf-suite suite.json`
  - `--assume 'Fn=1ms'` on `run`, `perf`, `prof` and suite scenarios
- A `perf` step inside any script.

## Driving it with mj

Preconditions: build `fixtures/findings`, `fixtures/basic` and `demos/raycrawl`. `fixtures/findings` sets which waste to show through `set view.…` knobs. Its test, `test/findings.test.ts`, lists each kind with a script that triggers it and one that doesn't.

- **No findings.** Run `bun src/cli.ts run fixtures/basic "wait 1s; perf"`. It prints `findings: none over 10 frames since launch`.
- **Identical frames.** Run `bun src/cli.ts run fixtures/findings "wait 1s; perf"`. It prints `unchangedFrames 19, 21.7 ms each` at `requestUpdate at source/Findings.mc:32`.
- **Buffers redrawn to the same pixels.** Run `bun src/cli.ts run fixtures/findings "set view.animate true; set view.buffer 1; wait 1s; perf"`. It prints `redrawnBuffers 19` at `source/Findings.mc:80`.
- **Long frames.** Run `bun src/cli.ts run fixtures/findings "set view.spin 10000; wait 500ms; press enter; wait 500ms; perf"`. It prints `unchangedFrames 14`, `droppedTicks 8` and `inputLatency 1`.
- **A real app.**
  - Run `bun src/cli.ts run demos/raycrawl "wait 1s; press enter; wait 1s; press down; wait 1s" --trace out/visuals/raycrawl-trace.json`.
  - The summary reads `40 frames timed, the slowest 24 with call and draw spans`, with 40 frames bound by work.
  - It lists `unchangedFrames 24` at `RayCrawl.mc:344`, `inputLatency 2`, and `repeatedText` for `"4 px columns timing"`.
  - Open `out/visuals/raycrawl-trace.json.frames/10.png`. It shows the brick corridor with `Test 1 of 4`.
  - Check the JSON with `bun -e`: it parses, and its `traceEvents` include `X`, `s`/`t`/`f` flows, `i` instants and `O` screenshots.
- **What-if.**
  - Run `bun src/cli.ts perf demos/raycrawl "wait 3s"`. Frame ms p50 is about 87, and every frame is bound by work.
  - Add `--assume 'RayView.onUpdate=0'`. Frame ms p50 is 21.7, the floor, and the cost table has an `assumed RayView.onUpdate … assumed` row.
  - `prof … --assume … --ratchet out/x.json` (with or without `--write-ratchet`) errors with `--assume makes a hypothetical run`.
  - `--assume 'RayView.nope=0'` errors and lists the nearest names, such as `RayView.move`.
- **Profiler and ratchet.**
  - Run `bun src/cli.ts prof fixtures/basic --frames 1 --by line --json` twice. Both runs give identical JSON, with a native charge on the `dc.clear()` line.
  - Run `bun src/cli.ts prof fixtures/basic --frames 1 --ratchet out/verify/perf-baseline.json --write-ratchet`. Repeat without `--write-ratchet` and check for exit 0.
  - Replace `--frames 1` with `"press enter; frames 1"`. Expect exit 1 and a new `BasicDelegate.onKey` cost. Keeping `--frames` would put the keypress before measurement.
- **Suite.**
  - Write `out/suite-check/suite.json` as follows:
    `{"prg": "../../fixtures/findings/bin/Findings.prg", "baselines": "perf", "scenarios": [{"name": "animated", "script": "set view.animate true; wait 1s"}, {"name": "idle", "script": "wait 1s"}]}`
    The top-level `prg` is required.
  - Run `perf-suite --write`, then run it again. It exits 0 with `all scenarios within their baselines`.
  - Change `animated`'s script to `"wait 1s"` and run it again. It exits 1 with `unchangedFrames 19 findings (was 0, limit 0)`.
- **Proof.** Open each PNG yourself. Keep each command, its findings block and its exit code. State the watch time and frame count with any speed claim.

## Gotchas

- `perf` findings cover every frame since launch, but its frame ms covers only the last 60 frames. Say which window you quote.
- Frames at the floor hide work. A change that adds work under the floor leaves frame ms the same, so read the findings and `prof`, not only fps.
- The trace keeps spans and screenshots only for the slowest `--trace-frames` frames. Timing, input and marks cover every frame.
- An assumed run is a bound, not a prediction. Never quote it as watch time.
- An assumption replaces the function's whole subtree, including the draws it makes. To keep the draw calls real, assume logic-only functions. RayCrawl casts rays inside `onUpdate`, so it has no logic-only function to assume.
- An app that steps by `System.getTimer()` moves differently when frames get faster, so an assumed run isn't the same walk. WristDoom is one such app.
- Whether DevTools shows the PNG screenshots as a filmstrip hasn't been checked. Perfetto shows the lanes and flows. The PNGs in `<trace>.frames/` are the reliable way to look at frames.
- Changing a detector or a watch fact means updating `src/sim/findings.ts` and its test. Don't edit a recipe's expected count to make it pass.
