# Garmin diff

`mj diff` runs one PRG in Garmin's simulator and in monkeyjump, then compares their println output line by line. It checks language and API behaviour, not timing. Garmin's output is the reference except for the cases listed under ["Where the watch and Garmin's simulator differ"](../../../../docs/accuracy.md#where-the-watch-and-garmins-simulator-differ).

## Sub-features

- `diff-identical` reports equal line counts and no unexpected differences. Check `diffs` for known differences.
- `diff-differ`: an unexpected line differs, exit 1, with the line number and both sides.
- `diff-known`: a mismatch at a known watch-vs-Garmin case is counted separately and doesn't fail.
- `diff-device`: `--device ID` compares on another watch.

## How to get to it (user POV)

- CLI: `mj diff <prg> [--device ID]` ([Commands](../../../../docs/commands.md), which lists the exit codes).
- For a language change: add a line to `fixtures/semantics`, as [develop-monkeyjump](../../develop-monkeyjump/SKILL.md) says.

## Driving it with mj

For a live comparison, install the Connect IQ simulator with the SDK. mj opens it and waits for exclusive access. The saved transcript check runs offline.

- **Language reference.** Run `bun src/cli.ts build fixtures/semantics`, then `bun src/cli.ts diff fixtures/semantics/bin/Sem.prg --json`. For an exact match, check exit 0, `outcome` equal to `identical`, equal nonzero line counts in `summary` and an empty `diffs` array.
- **Basic fixture.** Run `bun src/cli.ts diff fixtures/basic/bin/Basic.prg`. Check for matching counts, `identical` and exit 0. Other outcomes: `prefix-match` (one side printed more, exit 3; raise `--secs`, default 8) and `no-garmin-output` (exit 4, after one automatic restart of Garmin's simulator).
- **A new semantics line.** After adding a line to `fixtures/semantics`, rebuild and diff. Check that the new line appears in `garmin` and has no entry in `diffs`. Known differences can still produce `identical` and exit 0. Save Garmin's output to `fixtures/semantics/expected-garmin.txt`, which `test/sim.test.ts` compares against.
- **Proof.** Keep the summary line and the exit code. For a mismatch, keep the `line N` block too.

## Gotchas

- Only one Garmin-side command runs at a time. A second one prints `waiting for Garmin's simulator (in use by pid N)` and blocks.
- Exit 4 (Garmin printed nothing) usually means Garmin's simulator didn't start or the app crashed there. Check that before blaming the VM.
- Use `--garmin-from fixtures/semantics/expected-garmin.txt` to replay the saved reference for Sem.prg. Only a live run can establish Garmin's output for a changed fixture.
- Fuzzing (`mj fuzz`) runs the same comparison on random programs and takes about 30 s per round. Confirm what it finds with a small program before you change the VM ([develop-monkeyjump](../../develop-monkeyjump/SKILL.md), "Language behaviour").
