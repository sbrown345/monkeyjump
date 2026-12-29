# Measuring the real watch

Connecting, signing and installing work the same for every app, so read [watch.md](../../../skills/monkeyjump/watch.md) first. ["Watch experiments in one place"](../../../docs/accuracy.md#watch-experiments-in-one-place-mj-lab) describes each experiment. This page describes the owner's watch and routine. In a fork, use what fits yours.

## mj's own watch apps

- MJ Risk tests crash the watch on purpose. Push and run them only when the user says a crash is OK.
- mj reads the watch's firmware each time it is plugged in. When it prints `OLD TIMINGS`, the firmware was updated since the profile was measured: tell the user and ask before pushing MJ Probe, MJ Film, MJ Speed and MJ Calls (`mj lab push probe film speed calls`) in that same plug-in. If MJ Speed has no checked build yet, the push spends several minutes making one, so let the user know to keep the watch plugged in.
- After a firmware update, run the same probe build as before the update before changing anything. The checkout that last pushed MJ Probe keeps a copy in `out/probe-pushed/`: install it with `mj device push out/probe-pushed/MJProbe.prg`. Without that copy, push the current build and say that the builds differ. `probe read` compares the log's firmware with the profile's `measuredOn`, keeps the old firmware's profile as `profiles/<device>.firmware-<version>.json`, and lists the loop tests that moved. It never merges runs from different firmware. The fuzz stage shows changed language results by itself. Crash hazards aren't rechecked by themselves: ask before re-running MJ Risk.
- Timings on the watch are noisy (about 5% between runs). Fit from complete probe runs (`probe read` refuses partial ones), and prefer two runs of the same build.

## Ask for one opening

The user's part of a watch test is to open the app once and plug the watch back in when it closes. Build that in before you ask for a run. `test/lab-asks.test.ts` fails an experiment that asks for more without a reason.

- **It starts, runs and closes by itself**, in a minute or two if it can, with the most useful step first. Never ask the user to press, reopen, watch, time or remember anything.
- **Don't crash on purpose if another test answers it.** Keep each step under the known limits, so that a crash is itself the answer. If a crash can't be avoided, put it last.
- **The log alone says how it ended.** Print each step before and after it runs, and a last line before closing. The reader's first line says whether the run finished, crashed (and in which step) or was closed by hand. `howItEnded` in `src/lab/limits.ts` does this.
- **Play every ending in mj first**: finished, crashed halfway, closed early. If you have to ask the user what they saw, the test is at fault.

## Every watch, not only the 9 Pro

Someone with another watch, with Connect IQ 4.0 or newer, should get its profile from one `mj lab push --device ID` and one `mj lab read --device ID`. So a new experiment:

- **Leaves out what the watch lacks, by itself.** Take it from mj, not from a list kept by hand: `buildCallsApp` tries every row in mj's version of the watch, drops the ones that aren't there, and refuses to build an app that doesn't reach its end. Keep the row numbers, so that one reader reads every watch's log.
- **Is offered until that watch has run it.** If it writes to the profile, give it `isMeasured`, which looks at that watch's own profile. `measuredIn` is for a question that one watch answered for good: `mj lab plan` still names it on the others.
- **Keeps its log short.** The fenix 7X keeps 10 KB. Past that, use the dots (below).
- **Has a test on the other measured watches**, with `otherMeasuredWatches` in `test/other-watches.ts`.

## Add an experiment

- Put every new watch experiment in `src/lab/lab.ts`, so one `mj lab push` / `mj lab read` runs the whole batch on any watch (`--device ID`). A probe test is a line in `src/probe/suites.ts`. A whole-app benchmark is an entry in `src/lab/benches.ts`: a View that prints `#B key=value` lines and `#B done`, then calls its `mOnDone`. MJ Probe compiles it in and runs it after its tests, so the whole batch is one app on the watch.
- A Toybox function you add to mj needs a time from the watch: add a row to `TIMED_CALLS` in `src/probe/calls.ts` (MJ Calls), or say in `src/probe/untimed.ts` why it has none. A test fails until you do.
- Batch experiments while the watch is unplugged, then ask the user to run `mj lab plan`'s steps in one go.

## Spend watch minutes, not plug-ins

Plugging the watch in is the slowest part of this project for the user: unplug, run, wait, plug back in, wait for MTP. A 20-minute run that settles five questions beats five 5-minute runs. So:

- **Cover every open gap in each batch.** Before building one, list every row `mj lab read` marks `<-- off` or more than 10% out, and every whole-app gap (Lantern, Mesh, …). Put tests for all of them in the batch, not only the one you are chasing.
- **Test all the explanations at once, never one guess per plug-in.** Sweep the factors that could matter as a grid (width × height, shape × target buffer, font × text length, bitmap size × position), so the run answers whichever explanation is true, and include the follow-up each likely answer would need.
- **Keep the tests that are already settled.** Re-running them costs only watch minutes and gives the second run that fits want. Drop tests only if the run would go past about 20 minutes.
- **One plug-in does two jobs:** pull and save the last log, then install the next batch. Have the next batch built before asking the user to plug in, and never ask them to plug in just to read a log.
- **Big grids run inside the app.** Each loop test in `LOOPS` compiles to its own function (about 0.4 KB), and MJ Probe has to fit in the watch's 782 KB with room left for its tests. So a grid of hundreds of combinations goes in one `ASYNC` test: it walks the combinations one per frame and prints `#A <test> <name> n= ms=` lines (`surfaceGrid` in `src/probe/suites.ts` is the pattern). Wrap operations that may throw in `try`/`catch` and log the error, so an invalid combination costs a log line, not a crash.
- **The log must fit on the watch.** The fenix 9 Pro keeps only the last 128 KB of an app's log (`MJPROBE.TXT` plus one `MJPROBE.BAK`); anything older is overwritten, and a run that prints more loses its start. `mj probe build` runs the whole batch in the simulator and refuses one whose log is over its budget, so print compactly: grid results go through `gridResult` (ten to a `#G` line, decoded by `expandGridLines`), and the fuzz stage prints only the chunks where the watch changed since `lab/fuzzwatch/watch-cases.json` was written.
- **Other watches show their results as dots.** The fenix 7X keeps only about 10 KB of log. On every watch but the 9 Pro, MJ Probe and MJ Speed therefore end by drawing the whole log as coloured dots, page by page. A run short enough for the log, such as `mj lab push speed --from buffers`, skips the dots and closes itself. Ask for a screenshot of each page once it says SCREENSHOT (DOWN turns the page). `mj lab read` then finds them on the watch, joins them and names any page of the last run that is missing or damaged. For screenshots you only have as files, run `bun tools/dots.ts out/device-logs/MJPROBE.TXT SHOT.BMP…` (`MJSPEED.TXT` for MJ Speed) and then `mj lab read … --offline`. The results stay on the watch: opening the app again shows the same page.
- Only tests that need someone at the watch (MJ Input, marked `measuredIn` in `src/lab/benches.ts`) run on request. Everything else runs unattended.
