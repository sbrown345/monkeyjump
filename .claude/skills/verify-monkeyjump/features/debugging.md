# Debugging steps

The debugging steps let a user see inside a running app without adding println calls. `timeline` records events, `watch` follows a value, `inspect` reads one, `call` runs a method, `break` adds a log-point, and `checkpoint`/`restore` replays a run to the same state. [Debugging an app](../../../../docs/debugging.md) has the grammar and the path syntax.

## Sub-features

- `dbg-watch` samples a value after callbacks and logs changes in watch time. A change undone within one callback can go unseen.
- `dbg-inspect` prints a value as Monkey C-ish text.
- `dbg-call` runs a method as its own callback and returns its result.
- `dbg-break` records the stack and locals when a line runs.
- `dbg-checkpoint` saves the run, and `restore` brings it back.
- `dbg-timeline` records callbacks, frames, views, logs and watches, and writes them as JSON lines.

## How to get to it (user POV)

- Steps inside `mj run` scripts.
- Steps not covered below: `set PATH VALUE` (and `PATH[*]`), `until PATH OP V [timeout]`, `until break`, `unwatch`, `unbreak`, `break F:L if PATH OP V`, `timeline on mem`, and `mj run --timeline FILE` ([Debugging an app](../../../../docs/debugging.md)). `set`, like `call`, is a debugging step, not proof of a feature.

## Driving it with mj

Preconditions: `bun src/cli.ts build fixtures/basic` succeeds. Write scratch files to `out/verify/`.

- **Watch and inspect.** Run `bun src/cli.ts run fixtures/basic "watch view.keys; wait 500ms; press enter; wait 300ms; press up; wait 300ms; inspect view"`. The log shows `watch view.keys = 0`, then `= 1` at about 836 ms and `= 2` at about 1286 ms. The inspect shows `keys=2`.
- **Call.** Add `call Util.bump 2` to a script. It returns `{"result":"21",…}`, because the self-test left `Util.counter` at 5 and `bump` adds its argument to `counter` and returns `counter * SCALE`. `inspect Util.counter` then reads `7`.
- **Checkpoint and restore.** Run `bun src/cli.ts run fixtures/basic "wait 500ms; press enter; wait 300ms; checkpoint a out/verify/basic-a.json; press up; wait 300ms; inspect view; restore out/verify/basic-a.json; inspect view"`. The first inspect shows `keys=2` and the second shows `keys=1, lastKey="key4"`. The restore reports the same `watchMs` that the checkpoint did.
- **Break.** Run `bun src/cli.ts run fixtures/basic "break BasicApp.mc:144; relaunch 100ms; break"`. The output ends `[{"at":"source/BasicApp.mc:144","hits":2}]`. Both hits come from the relaunch, one per pass of the shapes loop (`i=0`, `i=1`): the first launch ran before the breakpoint was set.
- **Timeline.** Start the script with `timeline on` and end it with `timeline dump out/verify/basic-t.jsonl`. The dump reports an entry count, and the file has that many lines of JSON.
- **Proof.** Keep the step outputs (the `>` lines) with the command.

## Gotchas

- `call` doesn't redraw. Add `wait 100ms` before a `shot`.
- `restore` starts the timeline over, so hit counts and watch entries after it count from the replay.
- A line the compiler folded has no code of its own. `break` then names nearby lines that do. Pick one of those instead of reporting a bug.
- A line number in a recipe moves when the fixture's source changes. Find the line again before you report a missing hit.
