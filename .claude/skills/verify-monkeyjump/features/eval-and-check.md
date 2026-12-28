# Eval and check

`mj eval` runs a few lines of Monkey C without an app and prints the answer. `mj check` builds, lints, launches and tests an app in one go.

## Sub-features

- `eval-value` prints the last expression, or what `return` gives, and the watch time of the snippet's own lines.
- `eval-lines` gives compile errors, warnings and crashes the snippet's own line numbers.
- `eval-draw` lets the snippet draw on `dc`, and `--out` saves it.
- `eval-exit` exits 0, 1 for a compile error, 2 for a crash and 4 for an API mj lacks.
- `check-steps` prints a line for each of build, lint, run and tests. `--full` adds release, verify and perf.
- `check-exit` exits 1 when a step fails. Warnings don't fail it.

## How to get to it (user POV)

- CLI: `mj eval '<Monkey C>'` and `mj check [dir] [--full]` ([Commands](../../../../docs/commands.md)).

## Driving it with mj

Preconditions: the doctor passes. Both build for themselves.

- **Value.** Run `bun src/cli.ts eval 'var a = [3, 1, 2]; a.sort(null); a'`. It prints `= [1, 2, 3]` and a time.
- **Lines.** Run `bun src/cli.ts eval $'var a = 1;\ndc.drawTxt(a, 2);'`. The error says `snippet:2` and its hint names `Graphics.Dc.drawText`. `$?` is 1.
- **Drawing.** Run `bun src/cli.ts eval 'dc.setColor(0xFF0000, 0); dc.fillCircle(100, 200, 50);' --out out/circle.png` and look at the picture.
- **Another watch.** Add `--device fenix7x`. The time names that watch.
- **Passing app.** Run `bun src/cli.ts check demos/tictactoe`. The steps say `ok`, tests say `none`, and the last line starts `PASSED`.
- **Failing app.** Run `bun src/cli.ts check fixtures/unittests`. Its tests fail on purpose: `2 of 7 passed`, and `$?` is 1.
- **Everything.** Run `bun src/cli.ts check --full` in an app from `mj new`. It adds `release`, `verify` and `perf`, and takes about half a minute.

## Gotchas

- `mj eval` runs the snippet in the first `onUpdate`, half a second long. Timers need `--for`.
- `mj check` presses nothing. A crash behind a button needs `--full` or a script.
