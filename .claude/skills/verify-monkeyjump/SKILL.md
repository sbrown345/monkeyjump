---
name: verify-monkeyjump
description: Prove a monkeyjump change works by driving the simulator the way a user does, through the mj CLI, on the apps in fixtures/ and demos/, and capturing a screenshot, recording, log or exit code as evidence. Also checks whether Garmin's simulator and a plugged-in watch are usable. Use before saying a change to the VM, drawing, input, debugging steps, build, lint, diff or test runner is done.
---

# Verify monkeyjump

monkeyjump has no server to start. Each `mj` command loads a PRG, runs it in watch time and exits, so every check is one command with its own output. README.md documents every command. This skill says which one proves what, and what counts as proof. `features/README.md` is the map: find the feature you changed there, then follow its file.

`mj` here means `bun src/cli.ts`, run from the repo root.

## Launch

1. `bun src/cli.ts build <app dir>` for each app the check drives. `run`, `shot`, `record` and `perf` on a directory load the newest `.prg` in its `bin/` and never build, so a stale PRG tests old code. The first build starts the warm compiler (README, "Commands").

## Doctor

Run these before trusting a result, and again whenever one looks wrong:

- `bun src/cli.ts build fixtures/basic` prints `built …/Basic.prg`. A failure here means the SDK or Java is missing, not that your change broke.
- `bun src/cli.ts run fixtures/basic "wait 1s"` prints a `DONE` line and exits 0. If it doesn't, the VM is broken before your feature is reached.
- A Garmin-side check (`diff`, `fuzz`, `lab read`) needs the lock `mj-garmin-lock` in `os.tmpdir()` (`$TMPDIR` on macOS) to be absent, or to be held by a dead pid. A live holder means another agent is using Garmin's simulator. Wait for it, and never delete the lock.
- The watch, read-only: `bun src/cli.ts device ls` prints `"ok": false, "error": "no MTP device"` when none is plugged in. Then ask the user to plug in, or stop. Never push to the watch from this skill. See [features/real-watch.md](features/real-watch.md).

## Drive

The script grammar is in README.md under "Script steps" and "Debugging an app". Drive input the way a user would, with `press`, `hold`, `tap`, `swipe` and `menu`/`select`. Don't use `call` to set state a user can't reach, because that proves the method and not the feature. `call` is a debugging step, not a proof.

Each feature file names the app, the script and the end state to check.

## Evidence

- When a change affects what the watch shows or how it moves, save a picture to `out/visuals/<name>.png` and link it by absolute path in your report. Use `shot` for a static result, and `record` for anything that changes over time, such as animation, transitions, input responses and frame-rate claims. A rendering fix gets `<name>-before.png` and `<name>-after.png`.
- Open every image yourself before citing it. A blank frame, or a frame that shows the app's start state after input, is a finding, not evidence.
- `out/` is git-ignored. Link visuals, don't commit them.
- For text output, keep the command, its stdout and its exit code. `--json` gives stable output to assert on.
- State the watch time, the frame count and the app with every claim about speed. AGENTS.md's "Accuracy claims" applies. A change to code that runs every frame also carries `perf`'s findings block from before and after, and a `--trace` for any slowdown. A new finding is a regression even when frame ms held, because the frame floor hides work. See [features/profiling.md](features/profiling.md).
- Prove a side effect from a second view of it. A `storage` step after the action shows what was saved, and `relaunch` shows that it survived.

## Isolation

- `run`, `shot`, `record`, `perf`, `lint` and `test` are separate processes with no shared state, so they can run side by side.
- Garmin's simulator runs one app at a time. Run `diff`, `fuzz` and `lab read` one after another, never in parallel.
- There is one watch. Two agents never drive it at once.

## Cleanup

There is nothing to tear down after a CLI run. Leave the warm compiler running: every `mj` process shares it, including other agents' builds, and it exits on its own once it has been idle (`src/build/warm.ts`). Evidence in `out/visuals/` stays, and `out/` is git-ignored, so link it rather than committing it.

## Helpers

`bun test test/verify-map.test.ts` runs every recipe in the feature map that needs no Garmin simulator and no watch, and checks its stated output and exit code (about 10 s). Run it first: a failure names the feature file whose recipe drifted. A change to a recipe changes its row in that test in the same commit. The Garmin diff and real-watch recipes stay manual. Every other step is an existing `mj` command, and a check you keep rerunning belongs in `mj` or `test/`, not in a script here.
