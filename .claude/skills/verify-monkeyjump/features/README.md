# monkeyjump verification map

Each file proves one thing a user of `mj` relies on. Read [../SKILL.md](../SKILL.md) first. It covers the doctor checks, the evidence rules and isolation.

## Baseline

- Run from the repo root. `mj` means `bun src/cli.ts`.
- Build every app a recipe drives before running it.
- The apps:
  - `fixtures/basic` is a language self-test that prints one line per check and `DONE`, and logs `KEY n` on a press.
  - `fixtures/hazards` has the general watch traps lint knows. Use `fixtures/perflint` for stack and loop rules, `fixtures/sound` for Audio firmware and `fixtures/weblint` for web rules.
  - `fixtures/semantics` is the language reference checked against Garmin.
  - `fixtures/verify` has a crash, a broken rule and a freeze planted a few inputs deep.
  - `fixtures/pooldraw` draws a picture that has no room to decode, another way at each launch.
  - `fixtures/fullpool` crashes in a key press when graphics memory is full.
  - `fixtures/contracts` calls the drawing API with edge values, and `expected-garmin.txt` holds Garmin's answers.
  - `fixtures/unittests` holds `(:test)` functions with known verdicts.
  - `fixtures/findings` shows each perf finding on demand through `set view.…` knobs.
  - `fixtures/processes` is one app as app, background service and glance, with a storage `mode` for each scenario.
  - `fixtures/motion` runs one `WatchUi.animate` curve per ball when you press start, and its other methods show how an animation ends or stops the app.
  - `demos/raycrawl` is a raycaster that runs a bench until you press a button.
- A recipe's expected output is what the code does today. If it changes, either the change meant to do that (say so and update the file) or it's a regression.

## Conventions

- Each recipe pairs a user action with the command and what to observe.
- A recipe that can't run reports the command and the missing precondition, such as no SDK, no Garmin simulator or no watch. Don't report it as passed through another path.
- These results use the default watch. When testing another device, build and run for the same `--device ID`. Check its profile before comparing dimensions, input or timing. For screen, colour, font or input changes, also run the "devices" tests in `test/sim.test.ts` ([develop-monkeyjump](../../develop-monkeyjump/SKILL.md), "Other devices").

## Feature file shape

An H1 title and one paragraph, then four H2 sections in this order: `Sub-features`, `How to get to it (user POV)`, `Driving it with mj`, `Gotchas`.

## Features

- [Run and capture](./run-and-capture.md): creating a watch face, running an app headless, input, screenshots, recordings, web export, perf and JSON output.
- [Profiling](./profiling.md): perf findings, --trace flame charts and frames, prof, perf-suite and --assume.
- [Debugging steps](./debugging.md): timeline, watch, inspect, call, break and checkpoint/restore.
- [Garmin diff](./garmin-diff.md): `mj diff` against Garmin's simulator or a saved transcript.
- [Unit tests](./unit-tests.md): `mj test` and its verdicts, which match Garmin's.
- [Searching for crashes](./verify.md): `mj verify`, its findings and the rules in `invariants.ts`.
- [Lint](./lint.md): API availability and static checks for problems that only show up on the watch.
- [Background service, glance and notifications](./processes.md): the app's other two processes, plus the `expect` and `sheet` steps.
- [Real watch](./real-watch.md): read-only checks of a plugged-in watch.
