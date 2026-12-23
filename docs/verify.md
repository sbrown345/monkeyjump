# Formal verification of watch apps

`mj verify` looks for an input order that crashes an app or breaks one of its rules. This page lists the command, what it reports and how to write rules, then says how it works, what a clean run proves, and what could come next.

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
| `warning` | `mj` warned about something the watch does differently, or a number in the app became NaN | no |
| `simulator` | the app reached something `mj` can't do | no |

**Your own rules** go in a TypeScript file such as `invariants.ts`, loaded only when you pass `--spec <file>` (it executes as TypeScript on this machine, so inspect it first on an app you didn't write). `peers: 1` runs a second watch beside the first, driven by steps that start with `2:`. [Tic-tac-toe's](../demos/tictactoe/invariants.ts) does that and checks the turns, the winner and the cursor after every step.

```ts
export default {
  setup: "wait 1s; press enter",
  actions: ["press up", "tap 233 233", "wait 1s"],
  invariants: { "the score is never negative": (read) => read("view.mScore") >= 0 },
};
```

**A clean run is a proof only when it says "no new states are left"**, and then only for the inputs it tried, on `mj`'s model of the watch. For most apps it means that nothing turned up in the time given. [Formal verification of watch apps](verify.md) says how the search works, what it can miss, how to run it with less memory, and what could come next.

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
3. **The search** tries every input order, one step deeper at a time. It stops at a state whose app data it has seen before: globals, objects, views, storage and running timers.
4. **The random walks** use the other half of the time. They press, tap, drag, tilt, cover and reopen the app, starting from wherever new code was reached.
5. **Shrinking** drops steps from a finding for as long as it still happens.

The code is in `src/tools/verify*.ts`.

## What it can miss

- **The clock, the random seed and a timer's phase** aren't part of a state. With them in, no app would reach the same state twice, so the search would never run out of new ones. A bug that depends on one of them can hide. An app that keeps the time in a field, such as `mNow = System.getTimer()`, brings the clock back into its state, so there the search stops when its time is up, not when it has seen every state.
- **The watch, where `mj` is wrong about it.** A verifier is only as strict as its model. The first version passed Tilewind 3D while the watch crashed on it, because `mj` accepted a texture offset that the watch refuses. `fixtures/contracts` and `fixtures/leaks` now hold `mj` to Garmin's simulator on 544 drawing calls and 15 ways to drop an object.
- **Whatever comes from outside.** By default the whole graphics pool is free, the phone answers and storage has room.

## Try it with less memory

`--boost` changes the device, so an app can be checked as if something else held part of the graphics pool:

```sh
mj verify demos/tilewind-3d --boost pool=6M
```

The Tilewind 3D build that opened to a black screen on the watch (firmware 8.26) runs out of graphics memory this way, as the watch's log said it did. The build after it no longer crashes, but it needs about 6.2 MB. With less it waits for ever. A game that waits still draws, so only a rule finds that:

```ts
export default {
  setup: "wait 15s",
  actions: ["press up", "wait 10s"],
  invariants: { "the town is on screen": (read) => read("view.walk") !== null },
};
```

## Where it could go

In the order that looks most useful. None of this is built.

1. **Break the outside world on purpose.** Run each app with part of the graphics pool taken, storage full, the phone gone, web requests failing or late, and sensors that answer null. Memory is the first one to do, because it is what stopped a real game, and `--boost pool=` already does half of it.
2. **Leave and come back like a person.** A palm over the screen, a held button's shortcut, a notification and a call all cover the app. `suspend` stands for all of them today. What a covered or closed app does to the next one's graphics memory has to be measured on the watch first.
3. **Find an app that is stuck, not only one that has crashed.** `frozen` needs an app that stops drawing. The better question is whether some input still leads back to play, for every state the search reached. It has those states already.
4. **Start from a real session.** Turn a watch log or a report from `mj web` into the steps to start from, and search around the moment it went wrong.
5. **Change the timing.** Let frames take longer and timers fire in another order, within what the watch was measured to do. That reaches the bugs the state leaves out.
6. **Lose messages between watches.** Two linked watches never drop or reorder one in `mj verify`. Tic-tac-toe may be small enough to prove with every loss tried.
7. **Prove small functions for every value.** Turn a function's bytecode into logic for a solver such as Z3, and prove that an index stays inside its array or a divisor is never 0 for all inputs, not only the ones that were played. This suits rules, scoring and camera limits. Whole games are out of reach.
8. **Compare more of `mj` with Garmin's simulator.** Extend `fixtures/contracts` past drawing to Storage, Timer, Sensor and Communications, and run the drawing cases on the watch. Every missing refusal is a crash that `mj verify` can't see.
9. **Run it on every change.** Keep each script that found a bug as a test, and give every demo a short run before a push.
