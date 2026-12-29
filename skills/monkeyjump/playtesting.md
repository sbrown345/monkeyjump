# Playtesting a watch game with bots

Use `mj verify` first when random inputs can reach the app's screens. Write a TypeScript bot in Bun when the game needs real play to reach later levels, puzzles, menus, or bosses. Both run headless, deterministic, and offline at zero LLM cost per bot.

## Set up the public `"monkeyjump"` package

Import the simulator from `"monkeyjump"`, never from a hardcoded path inside `~/.monkeyjump/repo/src/`.

Add `"monkeyjump": "link:monkeyjump"` to `devDependencies` in the app's `package.json`, then run `bun install`. If Bun cannot resolve the link, run `bun link` once inside the folder `mj version` prints.

```ts
import {
	MFloat,
	Session,
	resolvePath,
	valueToJson,
	type SessionSnapshot,
} from "monkeyjump";
```

See [Scripting from TypeScript](https://github.com/sbrown345/monkeyjump/blob/main/docs/scripting.md#scripting-from-typescript) for the full export list.

## Drive real inputs and read live state

Start every run with an explicit seed so failures repeat bit for bit.

```ts
const session = new Session("bin/App.prg", { randomSeed: 7 }).start();
```

- Read game fields with `resolvePath(session.sim, "view.mScore")` and unwrap `MFloat`, `MDouble`, or `valueToJson(raw)`.
- Drive the game only through real input steps (`press`, `tap`, `drag`, `hold`, `wait`, `suspend`, `relaunch`).
- Do not call `setPath` to teleport the player, skip collision checks, or refill health. Bugs found after mutating state do not prove a real player can hit them.

## Branch in memory from checkpoints

Replaying from launch for every variation wastes time. Capture an in-memory snapshot at interesting moments and branch from it inside the same `Session`.

```ts
const history: string[] = ["wait 2s", "press enter", "wait 1s"];
for (const step of history) session.run(step);

const snap: SessionSnapshot = session.snapshot();
for (const branchSteps of [
	["press up", "wait 500ms"],
	["press back", "wait 1s", "press enter"],
]) {
	session.restoreSnapshot(snap);
	for (const step of branchSteps) session.run(step);
	// inspect crash, warnings, and state key here
}
session.dropSnapshot(snap);
```

- Keep the exact list of script steps from launch beside every snapshot. That step list is your reproducible test case.
- Call `session.dropSnapshot(snap)` when a snapshot leaves your frontier so memory stays bounded.
- Check `session.snapshotBytes` during long sweeps and pass `session.snapshot({ compress: true })` when holding many snapshots at once.
- Keep snapshots inside the `Session` that created them. Use `session.checkpoint()` and `session.restore(cp)` only when you need a JSON file on disk to resume in a new process.

## Explore unseen states, not only the happy path

A single scripted route catches only regressions on that route. Track state coverage and steer branches toward states you have not seen yet.

1. Define a compact state key from real game fields, such as screen or level, coarse grid cell or phase, menu open flag, active weapon or item, and alive or boss status.
2. Run a short baseline play-through first to record initial states and save checkpoints along the way.
3. Keep a frontier of snapshots where a new state key appeared. Expand low-visit frontier entries with different control sequences, timings, and edge inputs.
4. Exercise risky transitions on purpose: pause and resume, death or crash and retry, backtracking, opening menus during action, `suspend`, and `relaunch` with saved storage.

## Check crashes, warnings, and memory pressure

Check the simulator after every branch, not only at exit.

- `session.sim.crash` reports uncaught exceptions, watchdog trips, stack overflows, and out-of-memory failures with file and line.
- `session.sim.warnings` captures `leak` reference cycles and `hazard` warnings, including graphics memory reaching 85% of the pool or a `suspend` keeping over half of the pool.
- Save screenshots with `session.shot("out/finding.png")` for key milestones and every finding, and open each PNG before citing it.

## Verify every finding from a fresh launch

Before reporting any crash, softlock, progression bug, or memory warning, replay its recorded step list from launch on a brand-new `Session` without calling `restoreSnapshot`.

- A failure that reproduces identically from launch is a confirmed finding. Save its step list so anyone can rerun it with `mj run` or your bot script.
- A failure that happens only after `restoreSnapshot` and disappears from a fresh launch is a snapshot bug in mj, not a game bug. Follow [testing.md](testing.md#when-mj-may-be-wrong).

## Keep runs fast, safe, and reusable

- Cap parallel bot workers to 3 or 4 on a 16 GB machine, and do not run `mj build` while a heavy bot sweep is running.
- Leave a runnable script in the project (for example `bun playtest/bots.ts`) with a short report listing the exact numbers: baseline states vs explored states, total branches, crashes, warnings, and fresh-launch replay confirmations.
- Pair scripted bots with `mj verify` (`--spec`, `--saves`, `--full-pool`, `--boost pool=5M`) when you want automated input-order shrinking or low-pool stress testing. See [testing.md](testing.md).
