# Real watch

A plugged-in watch is reachable over MTP. A user lists its apps and logs, pulls crash logs, and reads the lab checklist. This skill only reads from the watch. Installing, measuring and crash tests go through `mj lab` and `mj probe` when the user asks for them ([watch-experiments.md](../../develop-monkeyjump/watch-experiments.md)).

## Sub-features

- `watch-detect` reports whether a watch is on USB.
- `watch-ls` lists a folder on the watch.
- `watch-logs` copies an app's println log and the watch's crash logs to a local folder.
- `watch-plan` prints what `mj lab` would run, and shows any recorded push times.

## How to get to it (user POV)

- CLI: `mj device wait|ls|logs` and `mj lab plan` ([Commands](../../../../docs/commands.md) and [Watch experiments in one place](../../../../docs/accuracy.md#watch-experiments-in-one-place-mj-lab)).

## Driving it with mj

Read [the watch guide](../../../../skills/monkeyjump/watch.md) before any device command. After a fresh connection, run `bun src/cli.ts device wait 90` to allow time for MTP. Without a watch, `device ls` reports `no Garmin MTP device` and exits 1. Record the error and continue with `lab plan`.

- **Detect.** Run `bun src/cli.ts device wait 2`. With a watch, it prints `"ok": true` and a `root` that contains `GARMIN`. Without one, it prints the plug-in hint after 2 s.
- **List.** Run `bun src/cli.ts device ls`. It lists `GARMIN/Apps`, with `LOGS` among the entries. Run `bun src/cli.ts device ls GARMIN/Apps/LOGS` to see which app and crash logs exist and their sizes.
- **Crash log.** Run `bun src/cli.ts device logs "" out/verify/device-logs`. It prints the last 40 lines of `CIQ_LOG.YML`, `CIQ_LOG.TXT` and `ERR_LOG.TXT` (or `missing …`) and saves them to `out/verify/device-logs/`. Use a fresh destination and verify the saved files. The command exits 0 even if every pull reports an error. `device crashes <dir>` decodes the firmware's crash records, and `device pull <path>` fetches one file, such as a `GARMIN/ScreenShot/*.BMP`. `device touch` and `device del` write to the watch.
- **Lab checklist.** Run `bun src/cli.ts lab plan`. It names the watch and lists the batch without needing a connection. An `installed <time>` line appears only for an experiment with a recorded push. Confirm installation separately with `device installed`.
- **Proof.** Keep the JSON or text output. A claim about the watch's timing needs a complete probe run, which this skill doesn't cover.

## Gotchas

- Without a destination folder, `device logs` writes to `out/device-logs/`, the user's own pulls. Pass a scratch folder for verification.
- Skip all writes, including `device put` and all push commands. `probe risky build` compiles locally. Never push or run MJ Risk during verification. It crashes the watch on purpose.
- Never delete a file on the watch.
- The watch rotates an app's log at about 64 KB, so `<APP>.BAK` holds the lines just before `<APP>.TXT`. `device logs <app>` puts them back together.
