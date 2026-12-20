# Real watch

A plugged-in watch is reachable over MTP. A user lists its apps and logs, pulls crash logs, and reads the lab checklist. This skill only reads from the watch. Installing, measuring and crash tests go through `mj lab` and `mj probe` when the user asks for them (AGENTS.md, "The real watch" and "Experiments that need the watch").

## Sub-features

- `watch-detect` reports whether a watch is on USB.
- `watch-ls` lists a folder on the watch.
- `watch-logs` copies an app's println log and the watch's crash logs to a local folder.
- `watch-plan` prints what `mj lab` would run, and when the batch was last installed.

## How to get to it (user POV)

- CLI: `mj device wait|ls|logs` and `mj lab plan` (README, "Commands" and "Watch experiments in one place").

## Driving it with mj

Preconditions: the user has plugged in and unlocked the watch. Without one, `device ls` and `logs` report `no MTP device` and `device wait` says whether macOS sees no watch or a Garmin that isn't speaking MTP. Right after the user plugs in, poll `device ls` every 5 s for up to 90 s (AGENTS.md, "The real watch") before asking for a replug. `lab plan` needs no watch.

- **Detect.** Run `bun src/cli.ts device wait 2`. With a watch, it prints `"ok": true` and a `root` that contains `GARMIN`. Without one, it prints the plug-in hint after 2 s.
- **List.** Run `bun src/cli.ts device ls`. It lists `GARMIN/Apps`, with `LOGS` among the entries. Run `bun src/cli.ts device ls GARMIN/Apps/LOGS` to see each app's `.TXT` log and `CIQ_LOG.YML`, with sizes.
- **Crash log.** Run `bun src/cli.ts device logs "" out/verify/device-logs`. It prints the last 40 lines of `CIQ_LOG.YML`, `CIQ_LOG.TXT` and `ERR_LOG.TXT` (or `missing …`) and saves them to `out/verify/device-logs/`. It exits 0 even when every file is missing, so read the text. `device crashes <dir>` decodes the firmware's crash records, and `device pull <path>` fetches one file, such as a `GARMIN/ScreenShot/*.BMP`. `device touch` and `device del` write to the watch.
- **Lab checklist.** Run `bun src/cli.ts lab plan`. It names the watch, lists the batch and prints an `installed <time>` line. It doesn't need a watch.
- **Proof.** Keep the JSON or text output. A claim about the watch's timing needs a complete probe run, which this skill doesn't cover.

## Gotchas

- Without a destination folder, `device logs` writes to `out/device-logs/`, the user's own pulls. Pass a scratch folder for verification.
- `device push`, `probe push`, `lab push` and every `probe risky` command write to the watch. They're off limits here. MJ Risk crashes the watch on purpose.
- Never delete a file on the watch.
- The watch rotates an app's log at about 64 KB, so `<APP>.BAK` holds the lines just before `<APP>.TXT`. `device logs <app>` puts them back together.
