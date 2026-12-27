---
name: verify-monkeyjump
description: Verify changes to the monkeyjump simulator and mj CLI before reporting them done. Drive fixtures and demos, compare output with Garmin, and capture screenshots, recordings, logs and exit codes.
metadata:
  internal: true
---

# Verify monkeyjump

Find the changed feature in the [verification map](features/README.md). Each recipe names the app, the script and the result to check. Run only the steps your change could affect, and stop when they pass. Here `mj` means `bun src/cli.ts` from the repo root.

## Launch

1. In a fresh checkout, run `bun install --frozen-lockfile`. Create the output folders with `mkdir -p out/verify out/visuals`.
2. Run `bun src/cli.ts build fixtures/basic` and check for `built …/Basic.prg`. If the build fails, read the error and use `bun src/cli.ts doctor` to check the SDK and Java.
3. Build each recipe's app with `bun src/cli.ts build <app dir>` and the flags the recipe specifies. By default, commands like `run` use the newest PRG in the app's `bin/`. Rebuild after edits or pass `--build` to compile before the run.

## Doctor

Run `bun src/cli.ts version` and check the commit and folder against this checkout. Then run `bun src/cli.ts run fixtures/basic "wait 1s"`. Look for `DONE` and exit 0. Check again after a failure you didn't expect.

- For live Garmin comparisons, let mj wait for the simulator lock. Never delete `~/.monkeyjump/garmin.lock` or `garmin.lock.sqlite`.
- Only for [watch checks](features/real-watch.md), read [the connection instructions](../../../skills/monkeyjump/watch.md) first. Keep the watch read-only. If it's unavailable, record the command and error and continue with the local checks.

## Drive

Use a fresh CLI process for each run. Keep steps that share app state in one script. Follow [Script steps](../../../docs/scripting.md#script-steps) and [Debugging an app](../../../docs/debugging.md).

Drive the app with `press`, `hold`, `tap`, `swipe`, `menu` and `select`. Reserve `call` and `set` for debugging or configuring a fixture. To prove an app feature, reach it through its controls.

## Evidence

- Keep the exact command, input, output, errors and exit code under `out/verify/`. Compare the relevant fields in `--json` output. For an unavailable check, name the missing prerequisite.
- Save visuals under `out/visuals/` and link them by absolute path in local chat (never commit or paste local absolute paths into public issues or PRs). Use `shot` for a static result. For motion, transitions or input responses, use `record` and inspect a contact sheet or shots before and after the action. A rendering fix gets `<name>-before.png` and `<name>-after.png`.
- Open each image before citing it. A blank frame or unchanged start screen after input needs investigation.
- Check side effects independently. Open exported files. Use `storage` after a save and `relaunch` to check persistence. For a dry run, check which files or external systems actually changed.
- State the app, watch time and frame count with speed claims. Follow "Accuracy claims" in AGENTS.md. If the change could affect timings or `perf` findings, compare the findings before and after. Capture a `--trace` for any slowdown. Treat any new finding as a regression even when the frame floor hides it. See [Profiling](features/profiling.md).

## Isolation

- Run local commands in parallel only when they write to separate paths. Builds of the same app can overwrite its PRG. Give each run its own `--storage`, trace and output files.
- Run live `diff`, `fuzz` and `lab read` one at a time across worktrees. Garmin's simulator runs one app at a time.
- Only one agent can drive the watch at a time.

## Cleanup

After each attempt, remove only scratch files and stop only processes you started for that attempt. Leave the shared warm compiler running. It exits after idle time (`src/build/warm.ts`). Confirm that the logs and visuals you cite still open. Keep them out of Git.

## Helpers

`test/verify-map.test.ts` holds the automated CLI checks. `bun run test` includes it, so don't run it again after the full suite. A failure names the relevant feature file. Update the corresponding test when a covered recipe changes. Run a step it doesn't cover directly, such as visual inspection, a live Garmin comparison or a watch check, when your change affects it.
