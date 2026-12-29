# Background service, glance and notifications

A watch app runs as up to three processes: the app, a background service and a glance. mj runs the other two beside the app, each loading only the code marked for it, in its own memory limit, sharing the app's storage.

## Sub-features

- `background-temporal` fires a registered temporal event in watch time, with the app open or closed.
- `background-events` starts it for steps, bedtime, wake time, a saved activity and a phone message.
- `sync-mode` closes the app for `startSync`, runs its sync delegate and reports how it ended.
- `background-step` runs the service on demand and reports how it ended, its data and its memory.
- `background-data` delivers `Background.exit` data to the open app or queues it for the next launch. Only the open app receives the storage change callback.
- `glance-step` runs the glance and saves what it drew in the device's glance box.
- `process-scope` stops a service or glance that touches unmarked code, and names it.
- `notifications` records `showNotification` and `requestApplicationWake`, and delivers a selected action.
- `process-flags` runs the glance (`--glance`) or the service (`--background`) as the run's own process.
- `expect-sheet` checks a run inside its script (`expect`) and joins its screenshots (`sheet`).

## How to get to it (user POV)

- CLI: the steps `background`, `glance`, `close`, `open`, `notifications`, `notification`, `expect` and `sheet` in any `mj run` script, and the flags `--glance`, `--background`, `--seed` and `--build` ([Background services, glances and notifications](../../../../docs/scripting.md#background-services-glances-and-notifications)).

## Driving it with mj

Preconditions: the doctor passes, and `bun src/cli.ts build fixtures/processes` has run. The fixture's storage key `mode` selects a scenario. Options include `unmarked`, `hang`, `big`, `short`, `timer`, `alias` or `noglance`.

- **Temporal event, app open and closed.** Run `bun src/cli.ts run fixtures/processes "wait 2s; close; wait 10m; open; expect /^data \{runs=>2\}/"`. The log shows `[background] service run 1`, then `storage changed, runs 1` and `data {runs=>1}` in the app, a second service run at 600 s with the app closed, and `data {runs=>2}` straight after the second `start`. Exit 0.
- **The other events.** Build `fixtures/service`, then run `bun src/cli.ts run fixtures/service "wait 1s; state steps 1000; call app.record; wait 1s; close; message {\"n\": 2}; open" --phone`. The app logs `data steps` and `data activity 1 3`, the `message` step reports a `service` that ended with `Background.exit`, and the second launch logs `data message {n=>2}`.
- **Sign-in.** Run `bun src/cli.ts run fixtures/service "wait 1s; call app.signIn; signin; signin http://localhost/?code=abc; wait 1s" --phone`. The first `signin` prints the address to open, and the app logs `signed in 200 {myCode=>abc}`. In a page of the same fixture, Down shows the card.
- **Sync mode.** Run `bun src/cli.ts run fixtures/service "wait 1s; call app.sync; wait 1s; open"`. The log shows `sync started: "Fetching"`, `sync 25%` to `sync 75%`, `sync complete`, and the `open` step reports launch 2.
- **Notification and wake request.** The same run prints `notification "Proc": run 1 [Open | Later]` and `wake request "open me"`. Add `notification select later` after `wait 2s`: the app logs `message 2 later 1`.
- **Glance.** Run `bun src/cli.ts run fixtures/processes "wait 1s; glance out/visuals/glance.png"`. The step reports `"size":"359x130"` and the log `[glance] glance 359x130`. Open the picture: white `runs 1` on black.
- **Unmarked code.** Put `{"mode":"unmarked"}` in a file and run with `--seed file.json "wait 1s"`. The output has `In the app's background process:` with `Illegal Access (Out of Bounds)` and `Unmarked isn't loaded in the background process (mark it (:background))`, and the exit code is 2 although the app itself ran on.
- **A check that fails.** `bun src/cli.ts run fixtures/processes "wait 1s; expect app.missing == 1" --quiet` prints `app.missing == 1 is false` and exits 1.
- **Contact sheet.** `bun src/cli.ts run fixtures/processes "wait 1s; shot out/visuals/a.png; glance out/visuals/b.png; sheet out/visuals/sheet.png"` writes one picture with both, each over its name. Open it.
- **Proof.** Keep the log lines and the exit code, and the glance picture or the sheet for anything drawn.

## Gotchas

- None of this is measured on the watch or against Garmin's simulator. That page lists what mj assumes; don't cite a run as proof of what the watch does there.
- `glance` and `background` start a new process each time, as the watch does: nothing in memory carries over, only storage.
- After `open` or `relaunch`, `expect /regex/` looks at the new launch's log only.
- `--storage` writes the file back as the app saves. Use `--seed` for a fixed starting state.
