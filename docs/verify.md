# Formal verification of watch apps

`mj verify` looks for an input order that crashes an app or breaks one of its rules. This page lists the command, what it reports and how to write rules, then says how it works, what a clean run proves, and what it leaves out.

## Look for a crash in every input order: `mj verify`

`mj verify <app>` plays an app by itself. Half its time goes to trying every order of the inputs, one step deeper at a time, and skipping any state it has already seen. The other half goes to random play that starts again from wherever new code was reached. Each finding is cut down to the fewest steps that still show it and printed as an `mj run` command. This is what it prints for the first Tilewind 3D, which crashed on the watch and has since been fixed:

```text
crash  Unhandled Exception: InvalidValueException: The x offset should not be a negative value
  at Shop.<globals/Shop/<>begin> (source/Shop.mc:165)
  mj run demos/tilewind-3d/bin/Town3d.prg --no-log-file "wait 500ms; wait 6s"
```

| It reports | When | Exit 1 |
| --- | --- | --- |
| `crash` | the app would stop on the watch: an uncaught exception, the watchdog, memory, the stack | yes |
| `invariant` | a rule of yours is broken | yes |
| `leak` | the app dropped objects it can never get back, with [the circle that keeps them](using-mj.md) | yes |
| `frozen` | no button or tap draws a frame any more. A finished screen that ignores input looks the same | no |
| `trapped` | neither BACK nor MENU then BACK leaves the app. A game may use BACK for something else | no |
| `warning` | `mj` warned about something the watch does differently, or a number in the app became NaN. That a held button opens a shortcut of the watch is reported only when your own `setup` or `actions` hold one | no |
| `simulator` | the app reached something `mj` can't do | no |

**Your own rules** go in a TypeScript file such as `invariants.ts`, loaded only when you pass `--spec <file>` (it executes as TypeScript on this machine, so inspect it first on an app you didn't write). `peers: 1` runs a second watch beside the first, driven by steps that start with `2:`. [Tic-tac-toe's](../demos/tictactoe/invariants.ts) does that and checks the turns, the winner and the cursor after every step.

```ts
export default {
  setup: "wait 1s; press enter",
  actions: ["press up", "tap 233 233", "wait 1s"],
  invariants: { "the score is never negative": (read) => read("view.mScore") >= 0 },
};
```

**A clean run is a proof only when it says "no new states are left"**, and then only for the inputs it tried, on `mj`'s model of the watch. For most apps it means that nothing turned up in the time given. The sections below say how the search works, what it can miss and how to run it with less memory.

**From saved games.** `--saves a.json,b.json`, or a folder of them, plays from each one, and a finding's `mj run` command names the save it needs. A save is `Application.Storage` as JSON, which `mj run <app> --storage a.json` writes. `mj verify --storage a.json` plays from that save as well, and never writes to it. For a longer hunt, raise `--secs` and the steps in each random walk: `--saves saves --secs 600 --walk 200`. A rule can read what the app saved, as in `read('storage["story"]') !== null`.

`fixtures/contracts` calls the drawing API with values at the edge (-1, 0, 0.5, 5000, NaN) in Garmin's simulator, and `test/contracts.test.ts` holds `mj` to the same answers. `bun tools/contracts.ts` collects them again.

## Is it formal verification?

It is the kind called explicit-state model checking: run the real program from every state it can reach and check each one. For an app whose states run out, that is a proof. For a game it is a bug hunt, because the states never run out in the time given.

| `mj verify` says | What you know |
| --- | --- |
| a finding | It happens in `mj`. The `mj run` command under it shows it again |
| "no new states are left" | No order of the listed inputs breaks a rule, on `mj`'s model of the watch |
| neither | Nothing turned up in the time given |

## How it works

1. **The app runs unchanged.** `mj` executes the compiled PRG, so there is no separate model to write or keep up to date.
2. **A state is the list of steps that led to it.** The simulator is deterministic, so running the steps again gives the same state, and every finding comes with its script.
3. **Going back to a state is a copy, not a replay.** `mj` saves the whole simulator, linked watches included, at a state it goes on from. It puts that copy back before each input it tries there. Copies take up to 64 MB in each of the `--jobs` workers, and the least recently used go first. A state whose copy is gone is played again from the nearest one left, or from launch. That changes how fast the search is, not what a state is.
4. **The search** tries every input order, one step deeper at a time. It stops at a state it has seen before: the app's globals, objects, views, storage and running timers, and what a step or the app set on the watch, such as its battery, sensors, phone link, activity timer and notifications.
5. **The random walks** use the other half of the time. They press, tap, drag, tilt, cover and reopen the app, starting from wherever new code was reached.
6. **Shrinking** first plays a finding's steps from a new launch, without copies and with every draw, then drops steps for as long as it still happens.

7. **Most draws to the screen are left out**, because nobody sees them. `mj` still charges their time, and still draws whatever a cost, a warning or a buffer depends on, so a run takes the same watch time and ends in the same state (`test/screen-unseen.test.ts`). A rules file whose steps use `shot` or `burnin` gets every draw.

Two lines in the output say when this went wrong:

- `NOT CONFIRMED` marks something the search saw that the same steps from launch don't show. It is a fault in `mj`, or in a rule that remembers something between calls, not a finding about the app. It isn't counted with the findings, but an unconfirmed crash, broken rule or leak still exits 1, because the run can't be trusted.
- `slower:` means the app held something `mj` can't copy, and names it. Those states were played again instead, so the search is complete but covers less in the same time.

The code is in `src/tools/verify*.ts`.

## What it can miss

- **The clock, the random seed and a timer's phase** aren't part of a state, nor are an activity's totals and the readings of a recorded one. The last date that a `state time` step set is. With the rest in, no app would reach the same state twice, so the search would never run out of new ones. A bug that depends on one of them can hide. An app that keeps the time in a field, such as `mNow = System.getTimer()`, brings the clock back into its state, so there the search stops when its time is up, not when it has seen every state.
- **The watch, where `mj` is wrong about it.** A verifier is only as strict as its model. The first version passed Tilewind 3D while the watch crashed on it, because `mj` accepted a texture offset that the watch refuses. `fixtures/contracts` and `fixtures/leaks` now hold `mj` to Garmin's simulator on 548 drawing calls and 15 ways to drop an object.
- **Whatever comes from outside.** By default the whole graphics pool is free, the phone answers and storage has room.

## Try it with less memory

`--boost` changes the device, so an app can be checked as if something else held part of the graphics pool:

```sh
mj verify demos/tilewind-3d --boost pool=6M
```

`--full-pool` finds what one size of pool misses. After the search, it plays again to each place that makes a BufferedBitmap and leaves no room for that one, taking one place from each callback in turn, for up to `--secs` more:

```sh
mj verify . --full-pool --saves saves
```

An app that catches `OutOfGraphicsMemoryException` in `onUpdate` can still crash in a key press. The finding's command carries `--full-pool-at N`, which `mj run` also takes by hand.

The Tilewind 3D build that opened to a black screen on the watch (firmware 8.26) runs out of graphics memory this way, as the watch's log said it did. The build after it no longer crashes, but it needs about 6.2 MB. With less it waits for ever. A game that waits still draws, so only a rule finds that:

```ts
export default {
  setup: "wait 15s",
  actions: ["press up", "wait 10s"],
  invariants: { "the town is on screen": (read) => read("view.walk") !== null },
};
```

## What it leaves out

- **The outside world going wrong.** It doesn't fill the storage, drop the phone, fail or delay web requests, or make sensors answer null. `--boost pool=` runs the app with less graphics memory, and `--full-pool` with none for one BufferedBitmap at a time.
- **The different ways an app gets covered.** A palm over the screen, a held button's shortcut, a notification and a call all cover the app. `suspend` stands for all of them. What a covered or closed app does to the next one's graphics memory isn't known.
- **An app that is stuck but still drawing.** `frozen` needs an app that stops drawing. It doesn't check that some input still leads back to play, so write a rule for that.
- **Real sessions.** It can't start from a watch log or a report from `mj web`. Put the steps in `setup` yourself.
- **Other timings.** Frames always take the time `mj` predicts, and timers fire in one order.
- **Lost messages between watches.** Two linked watches never drop or reorder one.
- **Every possible value.** It checks the values that were played. It doesn't prove that an index stays inside its array for all inputs.
- **Refusals `mj` doesn't copy.** `fixtures/contracts` compares drawing calls with Garmin's simulator, but not Storage, Timer, Sensor or Communications. `mj verify` can't see a crash that `mj` doesn't reproduce.
