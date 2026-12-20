# Garmin diff

`mj diff` runs one PRG in Garmin's simulator and in monkeyjump, then compares their println output line by line. It checks language and API behaviour, not timing. Garmin's output is the reference except for the cases README.md lists under "Where the watch and Garmin's simulator differ".

## Sub-features

- `diff-identical`: same lines, same count, exit 0.
- `diff-differ`: a line differs, exit 1, with the line number and both sides.
- `diff-known`: a mismatch at a known watch-vs-Garmin case is counted separately and doesn't fail.
- `diff-device`: `--device ID` compares on another watch.

## How to get to it (user POV)

- CLI: `mj diff <prg> [--device ID]` (README, "Commands", which lists the exit codes).
- For a language change: add a line to `fixtures/semantics`, as AGENTS.md says.

## Driving it with mj

Preconditions: the doctor's Garmin lock check passes, and the Connect IQ simulator app is installed with the SDK. The diff opens Garmin's simulator by itself.

- **Language reference.** Run `bun src/cli.ts build fixtures/semantics`, then `bun src/cli.ts diff fixtures/semantics/bin/Sem.prg`. It prints `109 lines compared (garmin 109, mj 109): identical` and exits 0, in about 8 s.
- **Basic fixture.** Run `bun src/cli.ts diff fixtures/basic/bin/Basic.prg`. It prints `26 lines compared (garmin 26, mj 26): identical` and exits 0. Other outcomes: `prefix-match` (one side printed more, exit 3; raise `--secs`, default 8) and `no-garmin-output` (exit 4, after one automatic restart of Garmin's simulator).
- **A new semantics line.** After adding a line to `fixtures/semantics`, rebuild and diff. Exit 0 proves monkeyjump matches Garmin on it. Save Garmin's output to `fixtures/semantics/expected-garmin.txt`, which `test/sim.test.ts` compares against.
- **Proof.** Keep the summary line and the exit code. For a mismatch, keep the `line N` block too.

## Gotchas

- Only one Garmin-side command runs at a time. A second one prints `waiting for Garmin's simulator (in use by pid N)` and blocks.
- Exit 4 (Garmin printed nothing) usually means Garmin's simulator didn't start or the app crashed there. Check that before blaming the VM.
- Line counts in this file move when the fixtures gain lines. A higher count with `identical` is still a pass.
- Fuzzing (`mj fuzz`) runs the same comparison on random programs and takes about 30 s per round. Confirm what it finds with a small program before you change the VM (AGENTS.md, "Tooling").
