# The real watch

`mj device …` talks to a plugged-in fenix 9 Pro over MTP: `wait`, `ls`, `push`, `put`, `pull`, `logs`, `crashes`, `installed`.

- **Connecting.** The watch takes 10–60 s after plugging in to appear. "no MTP device" right after the user plugs in usually means it's still connecting: run `mj device wait 90`, which polls and, if the watch never appears, says what to check on this OS. Only then ask them to replug.
- **Never tell the user to hold LIGHT.** A long hold starts an SOS. To restart the watch, open the controls menu and use its power button.
- **Signing.** Every build is signed with `$CIQ_KEY`, else `~/.monkeyjump/developer_key.der`. On a second computer, copy that key there before pushing an app the watch already has: an update signed by another key loses the app's `Application.Storage`. `device push` refuses a build signed differently from the app's last push. `--new-signer` overrides it and starts the app over.
- **A copy is not an install.** After unplugging, the watch installs each PRG and deletes it from `GARMIN/Apps`, whether the install worked or not, so an empty `GARMIN/Apps` is normal. An app that doesn't fit vanishes without a log. Tell the user the exact name `device push` reports to look for, and at the next plug-in run `mj device installed` before assuming an app ran or which build did: it reads the watch's own list, with sizes. If one is missing, ask the user to delete old apps on the watch rather than pushing again.
- **Check the size warning.** `mj device push` warns above 8 MB for one PRG. When `OUT.BIN` is readable, it also checks the installed apps plus this build, counting updates once. mj warns if the total grows beyond 161 MB, the largest total observed on the fenix 9 Pro. The actual limit is unknown. Other PRGs awaiting installation are outside this total.
- **Push the release build** to play, the debug build only to get its log back, and say which you pushed ([release-build.md](release-build.md)).
- **Never delete a file on the watch you haven't looked at:** `mj device ls` first.
- **Logs.** `mj device logs <APP>` pulls the app's println log, `mj device crashes` the crash logs. The watch keeps only the last 128 KB of an app's log, so print compactly. The `log-budget` warning in `mj run` and `mj perf` gives the bytes printed when the start would be lost. `--no-log-file` disables the check.
- **Screenshots from the watch.** The user takes a pixel-exact one with BACK + LIGHT. It lands in `GARMIN/ScreenShot/<date-time>.BMP`. Pull it with `mj device pull` rather than asking for a photo, and compare it with mj's screenshot of the same screen.
- **Plug-ins are slow for the user.** Batch: have the next build ready before asking them to plug in, pull the last log and push the next build in the same plug-in, and never ask them to plug in just to read a log.
- **Watch timings are noisy**, about 5% between runs. Compare runs of the same build.
