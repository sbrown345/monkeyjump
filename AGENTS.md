# Notes for agents working on monkeyjump

monkeyjump is a headless fenix 9 Pro simulator for Connect IQ apps. README.md explains the parts; this file is how to work here.

## Tooling

- Use Bun, not Node: `bun src/cli.ts …`, `bun run test`, `bunx tsc --noEmit -p .`.
- Run `bunx tsc --noEmit -p .` and `bun run test` before saying a change is done. tsconfig is strict plus `noUncheckedIndexedAccess`, `noUnusedLocals` and friends, over `src`, `test` and `tools`. tsc can't forbid an explicit `any`, so `test/types.test.ts` ratchets their count (`test/any-baseline.json`): use `unknown` and narrow it, or a real type. The tests build fixtures with the installed Connect IQ SDK, about 5 s each from cold, so `bun run test` passes `--timeout 30000` (Bun 1.4 applies `setDefaultTimeout` from a preload to the first test file only).
- To check language behaviour against Garmin's simulator, add a line to `fixtures/semantics` and run `bun src/cli.ts diff fixtures/semantics/bin/Sem.prg`. Garmin's output is the reference; save it to `expected-garmin.txt`.
- To hunt for language differences, run `bun src/cli.ts fuzz` (random cases against Garmin's simulator; findings in `out/fuzz/<seed>/findings.json`). Confirm a finding with a small program in Garmin's simulator before changing the VM, then add a line for it to `fixtures/semantics`. After changing the VM, rerun `bun src/cli.ts fuzz watch` so the watch's fuzz stage carries Garmin's checksums.
- Garmin's simulator runs one app at a time: don't run `mj fuzz`, `mj diff` or `mj lab read` side by side (they wait on one lock, `mj-garmin-lock` in `os.tmpdir()`, shared by every worktree).
- Include only changes needed for the task, and keep credentials and local artifacts out of Git.
- Stay clean-room: never decompile, disassemble or inspect vendor JARs or binaries; work only from public docs, compiled test outputs and black-box simulator or watch runs.

## Landing work

This section is for `sbrown345/monkeyjump` itself. Check `git remote get-url origin` first. In a fork, follow the fork owner's workflow and [CONTRIBUTING.md](CONTRIBUTING.md) instead: update with `git merge upstream/main`, and don't push to upstream. "The real watch" and "Experiments that need the watch" also describe the owner's watch and routine.

In the owner's repo, everything is developed here and lands on `main`.

- Commit completed, verified work, then land it: `git fetch origin && git rebase origin/main`, rerun tsc and the tests if the rebase brought in changes, then `git push origin HEAD:main`. If the push is rejected because `main` moved, fetch, rebase and push again. Never force-push `main`.
- Worktree branches (`t3/…`) are scratch: don't push them or open a pull request unless asked, because a branch left on origin gets forgotten instead of merged.
- Everything pushed here is public: no local paths, usernames, credentials, Garmin's files or game data.

## Before landing a big change

A change is big if it adds or changes a command, a step, a default, a file format, setup, or the page `mj web` makes, or if it touches many files. Answer these before you land it, and report what you ran and what you didn't:

1. **Can a newcomer still use it?** Clone the commit into an empty folder with an empty `HOME`, then run the README commands the change touches exactly as written. Your own checkout hides missing builds, caches and links.
2. **Can people still make it their own?** Run `mj new <dir> --from <demo>`, change something, build it, and export it with `mj web`. For a change to the tool, ask whether someone could find where to add to it from CONTRIBUTING.md alone.
3. **Does it work for someone else?** Look for anything that assumes the owner's watch, computer, paths, accounts or private repos. Try a second device. Open links without being signed in.
4. **What do existing apps and forks lose?** Try an app, `web.json` or saved report made before the change. Say what breaks and how to update it.
5. **Does it fail clearly?** Do the step wrong once: no build, wrong name, missing SDK. The error has to say what to do next, and nothing may fall back silently.
6. **Does it leak anything?** Look inside release builds and exported pages for source, symbol names, local paths and keys.
7. **Do all the places that describe it agree?** Help, README, `skills/monkeyjump/`, CONTRIBUTING.md and the verification map.
8. **Does the full suite pass in that fresh clone?** Run it in one process. Some failures only appear in another file order.

For a change to how people start, share or extend mj, give question 1 or 2 to a fresh agent that has only the clone and the docs. Ask it for every place it got stuck, then reproduce its main findings yourself.

## Comments

A comment has to carry something the code can't: a fact forced from outside (Garmin's VM, compiler or PRG format, Garmin's simulator, a measurement on the watch, an OS or file-format limit), or why our own code does something a reader would otherwise "fix". Everything else goes:

- What the code already says: delete it. Section banners count.
- Units, ranges and meanings: put them in the name or the type (`xEnd`, a branded type), not a trailing comment.
- A Garmin language fact: pin it with a line in `fixtures/semantics` rather than prose.
- A workaround: fix it, or file an issue and delete the excuse.
- A timing or ratio: name the profile key, don't copy its number.
- Docs for the CLI, scripts or tools: README.md, not a file header.

`test/comments.test.ts` is a ratchet over `test/comment-baseline.json`: a file may not gain comments without raising its baseline in the same change, and a file that loses some must lower it (`bun tools/comments.ts --write-baseline`). `/delete-comment` runs a sweep. Comments in `src/probe/gen.ts`'s templates and in the bench sources (`src/lab/benches.ts`) change the probe's build id, so sweep those only together with a probe rebuild.

## Other devices

The simulator runs one measured watch, the fenix 9 Pro (`DEFAULT_DEVICE` in `src/sim/profile.ts`), but it has to keep working for others. Any SDK device id loads with `--device ID`.

- Read device facts from `Profile`: screen size and centre, round or not, touch, colour depth (`channelBits`), display type, fonts, memory, limits. Never write `466`, `233` or `RGB565` into simulator code.
- Name the default device only through `DEFAULT_DEVICE`, and the watch whose costs others borrow through `MEASURED_DEVICE`. A test fails if an SDK device id appears as a string anywhere in `src/`, `tools/` or `test/` outside `profile.ts`.
- Measured numbers belong in `profiles/<device>.json`, written by `mj lab read` / `mj probe read` from that watch. A device without one borrows the fenix 9 Pro's costs, and the sim warns (`[device]`) and labels `perf` with `costsFrom`. Don't present those timings as predictions for that watch.
- A behaviour measured on the fenix 9 Pro (input timings, lifecycle, hazards) stays in code with a comment that names the watch and the profile key it comes from, not the number (numbers in comments go stale when the probe refits). Move it into the profile once a second watch measures something different.
- When a device needs something mj can't do yet, add it to `Profile.gaps` and fail with a clear error. Don't fall back quietly.
- A change to screen, colour, fonts or input runs the "devices" tests in `test/sim.test.ts` (fenix 8 43mm, an AMOLED watch at another size, and fenix 7X, a 64-colour MIP watch). Check language behaviour on another device with `mj diff <prg> --device ID`.
- The generated watch apps (MJ Probe, MJ FuzzWatch, the benches) lay out for 466x466. Port them when a second watch gets measured.

## Working on an app

The demos, the fixtures, the watch experiments in `lab/` and the generated watch apps are Connect IQ apps like any other. When you build, debug, speed up, secure or push one, follow `skills/monkeyjump/`: SKILL.md, then the file it names for the task (`release-build.md` before optimising or pushing, `watch-security.md` before an app handles anything private, `watch.md` before any `device` command). Read its `mj` as `bun src/cli.ts` here. The skill is also what agents in app repos read, so change a rule for apps there, not here. `test/skill.test.ts` checks that every command, flag and link it names exists.

## Show your work visually

Prove a change with `/verify-monkeyjump` (`.claude/skills/verify-monkeyjump/`) before calling it done. Its feature map gives the app, the script and the end state for each part of `mj`. Its Evidence section says when to take a screenshot, a recording, or a before-and-after pair, and how to link them in your report.

## The real watch

The rules for every app, from connecting to signing to what an install means, are in `skills/monkeyjump/watch.md`. For mj's own watch apps:

- MJ Risk tests crash the watch on purpose. Push and run them only when the user says a crash is OK.
- mj reads the watch's firmware each time it is plugged in. When it prints `OLD TIMINGS`, the firmware was updated since the profile was measured: tell the user, and put MJ Probe, MJ Film and MJ Speed on the watch in that same plug-in (`mj lab push probe film speed`), even if nobody mentioned an update.
- After a firmware update, run the same probe build as before the update before changing anything. `probe read` compares the log's firmware with the profile's `measuredOn`, keeps the old firmware's profile as `profiles/<device>.firmware-<version>.json`, and lists the loop tests that moved. It never merges runs from different firmware. The fuzz stage shows changed language results by itself. Crash hazards aren't rechecked by themselves: ask before re-running MJ Risk.
- Timings on the watch are noisy (about 5% between runs). Fit from complete probe runs (`probe read` refuses partial ones), and prefer two runs of the same build.

## Experiments that need the watch

- Put every new watch experiment in `src/lab/lab.ts`, so one `mj lab push` / `mj lab read` runs the whole batch on any watch (`--device ID`). A probe test is a line in `src/probe/suites.ts`. A whole-app benchmark is an entry in `src/lab/benches.ts`: a View that prints `#B key=value` lines and `#B done`, then calls its `mOnDone`. MJ Probe compiles it in and runs it after its tests, so the whole batch is one app on the watch.
- Batch experiments while the watch is unplugged, then ask the user to run `mj lab plan`'s steps in one go.

### Spend watch minutes, not plug-ins

Plugging the watch in is the slowest part of this project for the user: unplug, run, wait, plug back in, wait for MTP. A 20-minute run that settles five questions beats five 5-minute runs. So:

- **Cover every open gap in each batch.** Before building one, list every row `mj lab read` marks `<-- off` or more than 10% out, and every whole-app gap (Lantern, Mesh, …). Put tests for all of them in the batch, not only the one you are chasing.
- **Test all the explanations at once, never one guess per plug-in.** Sweep the factors that could matter as a grid (width × height, shape × target buffer, font × text length, bitmap size × position), so the run answers whichever explanation is true, and include the follow-up each likely answer would need.
- **Keep the tests that are already settled.** Re-running them costs only watch minutes and gives the second run that fits want. Drop tests only if the run would go past about 20 minutes.
- **One plug-in does two jobs:** pull and save the last log, then install the next batch. Have the next batch built before asking the user to plug in, and never ask them to plug in just to read a log.
- **Big grids run inside the app.** Each loop test in `LOOPS` compiles to its own function (about 0.4 KB), and MJ Probe has to fit in the watch's 782 KB with room left for its tests. So a grid of hundreds of combinations goes in one `ASYNC` test: it walks the combinations one per frame and prints `#A <test> <name> n= ms=` lines (`surfaceGrid` in `src/probe/suites.ts` is the pattern). Wrap operations that may throw in `try`/`catch` and log the error, so an invalid combination costs a log line, not a crash.
- **The log must fit on the watch.** The watch keeps only the last 128 KB of an app's log (`MJPROBE.TXT` plus one `MJPROBE.BAK`); anything older is overwritten, and a run that prints more loses its start (build 2c6d17639f lost every loop test this way). `mj probe build` runs the whole batch in the simulator and refuses one whose log is over its budget, so print compactly: grid results go through `gridResult` (ten to a `#G` line, decoded by `expandGridLines`), and the fuzz stage prints only the chunks where the watch changed since `lab/fuzzwatch/watch-cases.json` was written.
- Only tests that need someone at the watch (MJ Input, marked `measuredIn` in `src/lab/benches.ts`) run on request. Everything else runs unattended.

## Drawing performance

`WATCH-PERF.md` is the measured performance profile of the fenix 9 Pro (where time goes, and which old assumptions it turns upside down) and the list of techniques under test. Read it before suggesting a drawing technique, and update it when a probe run settles one. Every figure there and in README.md says which firmware it is from, and a newer result replaces the old figure instead of joining it. After a refit, `test/timing-docs.test.ts` fails until both name the new firmware and build: check their figures against the profile before you change those lines. The loop for speeding up an app and the profiling tools are in `skills/monkeyjump/perf.md`. If a finding is wrong for this watch, fix the detector in `src/sim/findings.ts` with a test.

## Accuracy claims

- State accuracy against the watch with numbers ("27.0 against 27.5 ms"), name the watch's firmware, and say what the comparison was: a probe loop, Sprite Lab's benchmark, an app's own timing.
- A cost marked `estimate` in `bun src/cli.ts profile` isn't measured. Say so when it matters, and add a probe test rather than guessing.
