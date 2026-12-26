# Searching for crashes

`mj verify` plays an app by itself, trying input orders until one crashes it or breaks a rule, and prints the shortest script that shows each finding.

## Sub-features

- `verify-crash` finds an input order that crashes the app and shrinks it.
- `verify-invariant` checks the rules in the `--spec` file (`invariants.ts`) after every step.
- `verify-leak` names a circle of objects the app dropped and can never get back, and the `peak` line gives the graphics memory used.
- `verify-full-pool` leaves no room for one BufferedBitmap at a time and names the callback that crashes.
- `verify-saves` starts from saved games, and a finding names the save it needs.
- `verify-advice` reports `frozen`, `trapped` and `warning` without failing the run.
- `verify-exit` exits 1 for a crash, a broken rule or a leak, and 0 otherwise.

## How to get to it (user POV)

- CLI: `mj verify <prg|dir> [--secs 30] [--spec F]` ([Finding crashes](../../../../docs/verify.md)).

## Driving it with mj

Preconditions: the doctor passes and `fixtures/verify` and `fixtures/fullpool` are built.

- **Planted bugs.** Run `bun src/cli.ts verify fixtures/verify --spec fixtures/verify/invariants.ts --secs 20`. It exits 1 and prints a `crash`, an `invariant` and a `frozen` finding, each with an `mj run` command.
- **Replay.** Run the `mj run` command under the crash. It exits 2 with the same error.
- **Full pool.** Run `bun src/cli.ts verify fixtures/fullpool --full-pool --secs 5`. It exits 1 with a crash in `FullInput.onKey`, and its command carries `--full-pool-at`.
- **Proof.** Keep the findings, the command and both exit codes.

## Gotchas

- `fixtures/verify` is meant to fail. A clean run there means the search is broken.
- A clean run on another app is a proof only when the search line ends in "no new states are left".
- `NOT CONFIRMED` in the output is a bug in `mj`: a state it went back to differs from the one the steps give. `test/verify-states.test.ts` compares the two.
- The time is a budget, so two runs of one seed can stop at different depths. Compare findings, not counts.
