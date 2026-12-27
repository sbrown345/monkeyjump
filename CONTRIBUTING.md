# Contributing

monkeyjump is a personal project. Issues and pull requests are welcome, but don't expect a review, a reply or a fix. Feel free to fork it and take it your own way.

## Rules

- **Clean room.** Never decompile, disassemble or inspect Garmin's JARs or binaries. Work only from public docs, compiled test output and black-box runs in Garmin's simulator or on a watch. A pull request that relies on anything else can't be merged.
- **Garmin's simulator is the reference** for language behaviour. Pin a difference with a line in `fixtures/semantics`, as the [development guide](.claude/skills/develop-monkeyjump/SKILL.md) describes.
- **No Garmin files in the repo.** No SDK files, device files or fonts, and no game data from other apps.
- **Measured numbers come from a watch.** Say which watch and firmware a timing is from.

[AGENTS.md](AGENTS.md) has the rules for every change, and the [development guide](.claude/skills/develop-monkeyjump/SKILL.md) says what to read for each kind of task. Both are written for coding agents, but they work for people too. AGENTS.md's "Landing work" steps are for this repo, not for a fork.

## Checks

Run `bunx tsc --noEmit -p .` and `bun run test` before you push. For a change to Markdown only, [AGENTS.md](AGENTS.md#checks) has a shorter check. The tests need the Connect IQ SDK, because they build apps with it. CI has no SDK, so it runs the type check and only the tests that need no SDK. A green CI run doesn't mean the full suite passed.

A computer that has the SDK can run the full suite on every commit that lands on `main`: `bun tools/watch-main.ts install` sets up two systemd timers on Linux. One tests each new commit. The other verifies every demo and fuzzes against Garmin's simulator at 03:00, and reports only what is new. `status` shows the last results and `uninstall` removes the timers. They work in their own clone, `~/.monkeyjump/main`, and never run a pull request.

## Turn a clone into a fork

If you cloned this repo directly, you can commit but not push. Fork it on GitHub, then point your clone at the fork:

```sh
git remote rename origin upstream
git remote add origin https://github.com/YOU/monkeyjump.git
git push -u origin HEAD
```

To offer a change back, open a pull request from your fork.

## Keep a fork up to date

If your clone has no `upstream` remote yet, add it first. Then fetch and merge:

```sh
git remote add upstream https://github.com/sbrown345/monkeyjump.git
git fetch upstream
git merge upstream/main
bun install
```

Merge rather than rebase, so you can push your fork's `main` without forcing it. Put new code in new files where you can: `docs/commands.md`, `src/cli.ts` and `test/comment-baseline.json` change often upstream. If the comment counts disagree after a merge, run `bun tools/comments.ts --write-baseline`.

To change only an app, you don't need a fork. `mj new <dir> --from <demo>` makes a copy outside this repo.

## Add a script step or a command

There is no plugin system, so both are edits to core files.

- **A script step** is a `case` in `src/session.ts`. If it changes the simulation, add its name to `JOURNALED` there, or checkpoints and replays skip it. If it writes files too, journal it as a plain `wait`, as `overdraw` does, or a restored checkpoint writes the files again.
- **A command** is a `case` in `src/cli.ts`. Put its code in its own file and import it there. Add new flags to `BOOLEAN_FLAGS` or `VALUE_FLAGS`.
- For both, update the command path or `script` topic in `src/cli-help.ts` and [Script steps](docs/scripting.md#script-steps) or [Commands](docs/commands.md). Run `bun tools/cli-docs.ts` to regenerate the [CLI reference](docs/cli-reference.md) and [skill index](skills/monkeyjump/commands.md). Add a test that runs it on a fixture. If agents should use it, add it to `skills/monkeyjump/` too.

## Use another watch by default

`--device ID` picks a watch for one command, and an app's manifest picks it for that app. To change the default everywhere, edit `DEFAULT_DEVICE` in `src/sim/profile.ts`. Leave `MEASURED_DEVICE` alone: it names the watch whose timings the others borrow. Some tests expect the original default and will fail.

## Layout

```
src/cli.ts     commands and flags    src/cli-help.ts   help topics
src/session.ts script steps
src/app        mj new, mj doctor, an app's manifest and watch
src/prg        PRG reader, debug-xml symbols, disassembler
src/vm         values and the bytecode interpreter
src/api        what the SDK declares, and which APIs mj stubs
src/build      runs monkeyc and keeps it warm, signing key
src/toybox     Lang, System/Math/Timer/Time/Sensor/Audio, Graphics, WatchUi/Application
src/gfx        canvas, PNG, rasteriser, TTF text
src/sim        simulator (clock, events, input, frames), device profile, resources
src/web        serve.ts and bridge.ts serve local tabs, live.ts and live-tab.ts drive them
               play-page.ts plays a recording (src/tools/play.ts prepares it, demo.ts records a script)
               the page mj web exports, its DevTools (debug/), and stand-ins for Node's modules in it
src/lint       static checks          src/device   MTP          src/tools   diff, probe CLI
src/probe      probe suites, app generator, fit
src/lab        mj lab: experiments on a real watch
src/types      types for packages without their own
skills/monkeyjump  the agent skill for working on an app with mj
fixtures/      small test apps, such as basic (language self-test), hazards (every watch trap in one app), leaks (what frees memory)
lab, probe*    apps that measure a real watch
profiles       what each watch was measured to do
demos          example apps            docs         the reference pages       test         the test suite
tools          scripts, such as mtp.py (libmtp front end) and simspeed.ts
```

## Speeding up the simulator

`bun tools/simspeed.ts` runs fixed workloads: MJ Probe's first 120 s (`--probe-seconds N`), its look pages, and the demos and fixtures with a few button presses. Add more devices with `--devices a,b`, and pick workloads by name with `--only TEXT`. For each workload it prints the time spent simulating and a digest of every screen, clock and log line. `--write FILE` saves the digests and times. `--check FILE` compares against a saved file and exits 1 on any changed output, so a speed-up must keep every pixel the same. Wall times on a busy machine vary up to 3× between runs. Compare old and new code by alternating runs, not by one pair.
