# Unit tests

`mj test` builds an app with `--unit-test` and runs every `(:test)` function in a fresh simulator. It gives the same verdicts as Garmin's runner (`monkeydo -t`): PASS, FAIL when the function returns false, and ERROR for a failed assert or a crash.

## Sub-features

- `test-verdicts` gives each function PASS, FAIL or ERROR, as Garmin's runner does.
- `test-detail` shows watch time and up to five trailing log lines for a failing test. An assertion error includes the message and source location. A test that returns false prints `returned false`.
- `test-filter` runs only the functions whose names match `--filter re`.
- `test-exit` exits 1 when any test fails.

## How to get to it (user POV)

- CLI: `mj test [dir] [--filter re] [--jobs N]` (README, "Commands").

## Driving it with mj

Preconditions: the doctor passes. `mj test` does its own build.

- **Known verdicts.** Run `bun src/cli.ts test fixtures/unittests`. The last line starts `FAILED (passed=2, failed=1, errors=4): 7 tests`. A `--filter` that matches nothing prints `PASSED … 0 tests` and exits 0, so check the count. The fixture fails on purpose, and `test/sim.test.ts` pins these verdicts as Garmin's runner gives them.
- **Detail.** In the same output, `testTypesDiffer` shows `assert: ASSERTION FAILED: 1 != 1.000000 at globals.testTypesDiffer (source/UtApp.mc:54)`.
- **Filter.** Run `bun src/cli.ts test fixtures/unittests --filter testPass`. Only `testPass` runs, and it reports PASS.
- **Exit code.** Check `$?` directly, not after a pipe. It is 1 for the unfiltered run and 0 for the filtered one.
- **Proof.** Keep the summary line and the exit code.

## Gotchas

- `fixtures/unittests` is meant to report FAILED. "PASSED" here means the verdicts are wrong.
- A pipe such as `| tail` hides the exit code in most shells. Use `${pipestatus[1]}` in zsh, or skip the pipe.
