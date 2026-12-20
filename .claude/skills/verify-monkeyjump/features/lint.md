# Lint

`mj lint` reads a PRG and flags code that works in Garmin's simulator but fails or stalls on the watch. It covers APIs missing at the target API level, timers faster than the watch allows, slow sensor reads, large textured fills and saved state that can crash every launch. It also checks resolved stack paths and recurring work in loops.

## Sub-features

- `lint-hazards` reports each rule as `error`, `warn` or `info`, with the source line. Plain lint exits 0 even with `error` findings.
- `lint-api-level` reports, under `--ciq X`, each API newer than X.
- `lint-firmware` notes the firmware a module needs on the target watch.

## How to get to it (user POV)

- CLI: `mj lint <prg|dir> [--ciq X]` (README, "Commands").

## Driving it with mj

Build `fixtures/hazards` and `fixtures/basic`. Build `fixtures/perflint --release` to check release symbols and source lines.

- **Every hazard.** Run `bun src/cli.ts lint fixtures/hazards`. Check for `warn timer-period` at `HazardApp.mc:26`, `warn slow-sensor-read` at `:36`, and `info` for `persisted-state`, `timer` and `texture-fill` at `:31`. The exit code is 0.
- **Older API level.** Run `bun src/cli.ts lint fixtures/hazards --ciq 3.0.0`. The output adds `warn api-level` for `createBufferedBitmap` and `BitmapTexture` (both need 4.0.0), and an `info firmware` line for the Audio module.
- **Basic app.** Run `bun src/cli.ts lint fixtures/basic`. It prints `timer` and `persisted-state` info. The diagnostic loop in `selfTest` has compilation-level performance warnings.
- **Stack and loops.** Run `bun src/cli.ts lint fixtures/perflint --stack-report`. Check the 252-slot error, the 244-slot warning, the recursion cycle, and findings for all seven loop patterns. Run `bun src/cli.ts run fixtures/perflint "wait 1s"` and check that its stack overflow also reports 252 slots.
- **Baseline.** Run lint on `fixtures/perflint` with `--perf-baseline out/verify/perf-lint.json --write-perf-baseline`, then again with just `--perf-baseline out/verify/perf-lint.json`. Both exit 0. Lower a function's `weightedUs` in a copy of the baseline and check that lint exits 1 with `perf-baseline`.
- **Proof.** Save the output (`> out/verify/lint.txt`) and quote the rule lines your change added or removed.

## Gotchas

- Plain lint exits 0 for findings. Baseline regressions exit 1.
- `api-level` can't see `has` guards, so a guarded call still shows up. That's expected, not a bug.
- Keep a compiled trap for each rule in the lint fixtures.
