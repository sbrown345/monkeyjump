# Tests, lint and Garmin's simulator

- **Unit tests:** `mj test <app dir> [--filter re]` builds a unit-test PRG and runs every `(:test)` function, each in a fresh simulator, in parallel. Verdicts match Garmin's runner. Exit 1 on any failure.
- **Script tests:** a script with `expect` steps exits 1 when one fails. `expect view.mScore == 3` checks a value, `expect /regex/` a log line, `expect no warning /regex/` the absence of one.
- **Lint before pushing:** `mj lint <app dir> [--ciq 5.2.0]` flags APIs missing on older firmware and calls that stalled or hung the real watch. `--stack-report` checks call depth against the watch's stack.
- **Frame code.** `slow-sensor-read` flags `Sensor.getInfo` anywhere. `slow-frame-call` follows resolved calls from `onUpdate` to device settings and storage reads or writes. Look up the reported cost key in `mj profile`.
- **Release logs.** Run `mj lint <release.prg>` with the matching `.prg.debug.xml` beside it. Follow each `release-println` path and [guard the call](release-build.md).
- **Is an API there?** `mj has Graphics.Dc.drawBitmap2` says whether it is in the SDK, on the target watch, and in mj.
- **Garmin's simulator as a reference:** `mj diff <app.prg>` runs the same PRG in Garmin's simulator and compares the println output (exit 0 identical, 1 a line differs). It checks behaviour, not timing. It needs Garmin's simulator, which runs one app at a time, so never run two `diff`s at once.
- **Other watches:** mj builds for the app manifest's watch (the fenix 9 Pro if listed, else the first one) and prints which, and runs a PRG on the watch it was built for. `--device ID` picks another installed watch; on a run it warns when that isn't the PRG's watch. Timings on a watch without its own measured profile borrow the fenix 9 Pro's costs, and mj says so: quote them as faster or slower, never as predictions for that watch. Watches with bitmap system fonts (fenix 7 and older, Venu 3) can't draw text in mj yet.
