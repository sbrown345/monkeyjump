# Searching for crashes

`mj verify` plays an app by itself, trying input orders until one crashes it or breaks a rule, and prints the shortest script that shows each finding.

## Sub-features

- `verify-crash` finds an input order that crashes the app and shrinks it.
- `verify-invariant` checks the rules in the `--spec` file (`invariants.ts`) after every step.
- `verify-leak` names a circle of objects the app dropped and can never get back, and the `peak` line gives the graphics memory used.
- `verify-advice` reports `frozen`, `trapped` and `warning` without failing the run.
- `verify-exit` exits 1 for a crash, a broken rule or a leak, and 0 otherwise.

## How to get to it (user POV)

- CLI: `mj verify <prg|dir> [--secs 30] [--spec F]` (README, "Look for a crash in every input order").

## Driving it with mj

Preconditions: the doctor passes and `fixtures/verify` is built.

- **Planted bugs.** Run `bun src/cli.ts verify fixtures/verify --spec fixtures/verify/invariants.ts --secs 20`. It exits 1 and prints a `crash`, an `invariant` and a `frozen` finding, each with an `mj run` command.
- **Replay.** Run the `mj run` command under the crash. It exits 2 with the same error.
- **Proof.** Keep the findings, the command and both exit codes.

## Gotchas

- `fixtures/verify` is meant to fail. A clean run there means the search is broken.
- A clean run on another app is a proof only when the search line ends in "no new states are left".
- The time is a budget, so two runs of one seed can stop at different depths. Compare findings, not counts.
