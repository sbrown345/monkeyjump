---
name: develop-monkeyjump
description: How to change monkeyjump itself, the simulator and the mj CLI. Use when adding a command or script step, changing the VM or language behaviour, supporting another watch, changing drawing costs or perf findings, measuring the real watch (mj lab, mj probe), and before landing a big change.
metadata:
  internal: true
---

# Develop monkeyjump

AGENTS.md has the rules for every session. This skill has the rest. Read only the rows that apply to your task.

| Task | Read |
| --- | --- |
| Find where something lives | [CONTRIBUTING.md, "Layout"](../../../CONTRIBUTING.md#layout). The README's "Documentation" table lists the pages in `docs/`. |
| Add a script step or a command | [CONTRIBUTING.md](../../../CONTRIBUTING.md), "Add a script step or a command" |
| Change the VM or language behaviour | "Language behaviour" below, then [garmin-diff.md](../verify-monkeyjump/features/garmin-diff.md) |
| Change screen, colour, fonts, input or timings, or support another watch | "Other devices" below |
| Change a drawing cost, a perf finding or a drawing technique | "Drawing performance" below |
| Write down something you learned about the watch, the SDK or the compiler | "Record a finding once" below |
| Fix something mj allows, draws or times differently from the watch | [When the watch and mj differ](../../../skills/monkeyjump/watch.md#when-the-watch-and-mj-differ), then "Language behaviour" below |
| Measure the real watch, or react to `OLD TIMINGS` | [watch-experiments.md](watch-experiments.md) |
| Work on a demo, a fixture or a generated watch app | [the app skill](../../../skills/monkeyjump/SKILL.md). Read its `mj` as `bun src/cli.ts`. App agents read it too, so put rules for apps there. |
| Prove a change works | [verify-monkeyjump](../verify-monkeyjump/SKILL.md) |
| Clean up comments | [delete-comment](../delete-comment/SKILL.md) |
| Land a new or changed command, step, default, file format, setup or web page | [big-changes.md](big-changes.md) |

## Checks

- tsconfig is strict plus `noUncheckedIndexedAccess`, `noUnusedLocals` and friends, over `src`, `test` and `tools`.
- `test/types.test.ts` counts each explicit `any` against `test/any-baseline.json`. Use `unknown` and narrow it, or a real type.
- Use `bun run test` for the full suite, and `bun run test <file>` for one file. `bun run test` ([test/run.ts](../../../test/run.ts)) runs up to 16 test files at once, so a test must not write to a path another file uses. Get a fixture or demo that several files run from `sharedPrg()` in [test/fixtures.ts](../../../test/fixtures.ts), and write everything else to a temporary folder. Don't give a test its own time limit. Every checkout shares four compiler slots or fewer, so a build can wait minutes for its turn, and that wait counts. `bun run test` sets one limit for hung tests ([test/hung.ts](../../../test/hung.ts)). Plain `bun test <file>` stops each test after 5 s.
- `test/comments.test.ts` counts comments against `test/comment-baseline.json`. A file that gains one raises its baseline in the same change, and a file that loses one lowers it: `bun tools/comments.ts --write-baseline`.
- Comments in `src/probe/gen.ts`'s templates and in `src/lab/benches.ts` change the probe's build id. Change them only together with a probe rebuild.

## Record a finding once

`mj docs` finds a finding by the API it names, so it needs no second list. Put it in the strongest place that fits, and only there:

1. **mj does it.** Fix the simulator, or put the measured number in the profile.
2. **mj warns about it:** a lint rule, a run warning, or a hint on a compiler error (`src/api/hints.ts`).
3. **A bullet** in the page for its subject, when it needs judgment: `skills/monkeyjump/` for what app authors should do, `WATCH-PERF.md` for what the watch measured, `docs/accuracy.md` for how mj compares. Lead with the finding in bold, write the API as `Class.member` in backticks, and name the firmware. Replace an older bullet instead of adding beside it.

Then run `bun src/cli.ts docs Class.member` and check that it comes up. If it is below older or weaker ones, fix its wording first and the ranking in `src/api/notes.ts` second.

## Language behaviour

- Garmin's simulator is the reference. Add a line to `fixtures/semantics`, build it, run `bun src/cli.ts diff fixtures/semantics/bin/Sem.prg`, and save Garmin's output (the `garmin` lines that `--json` prints) to its `expected-garmin.txt`.
- For a Toybox function, add its call to a group in `fixtures/api-calls/calls.json` with an empty `garmin`, then run `bun tools/api-calls.ts --garmin <group>` to fill it in. Where mj has to differ, add its answer as `mj` and the reason as `why`.
- `bun src/cli.ts fuzz` hunts for differences with random programs and writes `out/fuzz/<seed>/findings.json`. Confirm a finding with a small program in Garmin's simulator before you change the VM, then add a line for it to `fixtures/semantics`.
- After changing the VM, rerun `bun src/cli.ts fuzz watch`, so the watch's fuzz stage carries Garmin's checksums.
- Garmin's simulator runs one app at a time. Don't run `mj fuzz`, `mj diff` or `mj lab read` side by side. They wait on one lock, `~/.monkeyjump/garmin.lock`, that every worktree shares.

## Other devices

[profiles/README.md](../../../profiles/README.md) lists the measured watches, but any SDK device id loads with `--device ID` and has to keep working.

- Name the default device only through `DEFAULT_DEVICE`, and the watch whose costs others borrow through `MEASURED_DEVICE`. A test fails if a device id appears as a string in `src/`, `tools/` or `test/` outside `profile.ts`.
- Measured numbers belong in `profiles/<device>.json`, written by `mj lab read` or `mj probe read` from that watch ([what the fields mean](../../../profiles/README.md)). A device without one borrows `MEASURED_DEVICE`'s costs. The sim warns (`[device]`) and labels `perf` with `costsFrom`. Don't present those timings as predictions for that watch.
- A behaviour measured on the fenix 9 Pro (input timings, lifecycle, hazards) stays in code, with a comment that names the watch and the profile key. Don't copy the number, because a refit changes it. Move it into the profile once another watch measures something different.
- A change to screen, colour, fonts or input runs the "devices" tests in `test/sim.test.ts`. Check language behaviour on another device with `mj diff <prg> --device ID`.
- To compare text drawing with Garmin's simulator, run `bun tools/fontdiff.ts --device ID`. It draws `fixtures/fontsheet` in both and writes to `out/fontdiff/<device>/`. For turned and curved text, `bun tools/fontdiff.ts fixtures/turnedtext --pages 12 --ink fixtures/turnedtext/garmin-ink.json` also saves the numbers `test/turned-text.test.ts` checks against. Its `watch-ink.json` came from screenshots of `mj lab push turned`. macOS only: it saves the screen through the simulator's own menu, so the terminal needs Accessibility access.
- MJ Probe scales its layout to the watch, but its test shapes and MJ FuzzWatch's text are placed for 466x466. Check them on the watch's own screen size before you measure one.

## Drawing performance

- [WATCH-PERF.md](../../../WATCH-PERF.md) is what the fenix 9 Pro measured, and the techniques under test. Read it before suggesting a drawing technique, and update it when a probe run settles one.
- Every figure there, in README.md and in `docs/` names its firmware. A newer result replaces the old figure.
- After a refit, run `bun tools/docs.ts` to rewrite the measured tables. `test/timing-docs.test.ts` then fails until the hand-written pages name the new firmware and build. Check their figures against the profile before you change those lines.
- [perf.md](../../../skills/monkeyjump/perf.md) has the loop for speeding up an app. If a finding is wrong for this watch, fix the detector in `src/sim/findings.ts` with a test.
