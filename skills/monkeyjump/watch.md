# The real watch

`mj device …` talks to a plugged-in fenix 9 Pro over MTP: `wait`, `ls`, `push`, `put`, `pull`, `touch`, `del`, `logs`, `crashes`, `installed`. Ask the user before any command that writes to, pushes to, uses `--new-signer` on, or deletes from the watch.

- **Connecting.** The watch takes 10–60 s after plugging in to appear. "no MTP device" right after the user plugs in usually means it's still connecting: run `mj device wait 90`, which polls and, if the watch never appears, says what to check on this OS. Only then ask them to replug.
- **Never tell the user to hold LIGHT.** A long hold starts an SOS. To restart the watch, open the controls menu and use its power button.
- **Signing.** Every build is signed with `$CIQ_KEY`, else `~/.monkeyjump/developer_key.der`. On a second computer, copy that key there before pushing an app the watch already has: an update signed by another key loses the app's `Application.Storage`. `device push` refuses a build signed differently from the app's last push. `--new-signer` overrides it and starts the app over.
- **A copy is not an install.** After unplugging, the watch installs each PRG and deletes it from `GARMIN/Apps`, whether the install worked or not, so an empty `GARMIN/Apps` is normal. An app that doesn't fit vanishes without a log. Tell the user the exact name `device push` reports to look for, and at the next plug-in run `mj device installed` before assuming an app ran or which build did: it reads the watch's own list, with sizes. If one is missing, ask the user to delete old apps on the watch rather than pushing again.
- **A failed push puts back the file it was replacing**, such as an earlier build still waiting to install, and its error says so. The installed app isn't in `GARMIN/Apps`, so a push doesn't touch it. If the error says "The only copy is", tell the user where before anything else: copy that file somewhere safe (from the watch, with `mj device pull`, before unplugging), then push it again.
- **Read the lint lines.** Before copying, `mj device push` prints the errors and warnings from `mj lint` (all but the `perf-` ones). It copies anyway. Tell the user about any that affects how the app plays, such as `drag-cost`.
- **Check the size warning.** `mj device push` warns above 8 MB for one PRG. When `OUT.BIN` is readable, it also checks the installed apps plus this build, counting updates once. mj warns if the total grows beyond 161 MB, the largest total observed on the fenix 9 Pro. The actual limit is unknown. Other PRGs awaiting installation are outside this total.
- **Push the release build** to play, the debug build only to get its log back, and say which you pushed ([release-build.md](release-build.md)).
- **Never delete a file on the watch you haven't listed with `mj device ls`**, and always confirm with the user first.
- **Function times from the watch.** `mj build <dir> --profile` makes a build whose functions the watch times while the app runs. `mj device logs <APP>` then also copies `<APP>.PRF`, and `mj prof <the same .prg> "<script>" --watch <APP>.PRF` puts its times beside mj's. The fenix 9 Pro (firmware 8.26) stops recording at 5 MB, 17 s of a busy game. Until then every call costs about 55 µs extra going in and again coming out, which made that game's frames up to twice as long, so leave those seconds out of any frame times the app logs. [What the numbers leave out](https://github.com/sbrown345/monkeyjump/blob/main/docs/profiling.md#function-times-from-the-watch).
- **Logs.** `mj device logs <APP>` pulls the app's println log and lists its crashes from the watch's crash logs. `mj device crashes` pulls the firmware's own crash records. The watch keeps only the last 128 KB of an app's log (about 10 KB on the fenix 7X), so print compactly. The `log-budget` warning in `mj run` and `mj perf` gives the bytes printed when the start would be lost. `--no-log-file` disables the check.
- **Screenshots from the watch.** The user takes a pixel-exact one with BACK + LIGHT. It lands in `GARMIN/ScreenShot/<date-time>.BMP`. Pull it with `mj device pull` rather than asking for a photo, and compare it with mj's screenshot of the same screen.
- **Plug-ins are slow for the user.** Batch: have the next build ready before asking them to plug in, pull the last log and push the next build in the same plug-in, and never ask them to plug in just to read a log.
- **Watch timings are noisy**, about 5% between runs. Compare runs of the same build.

## When the watch and mj differ

mj is ordinary TypeScript that people correct as they learn more about the watch. If an app crashes, throws, looks different or runs slower on the watch than in mj, mj is wrong. An app fixed on its own leaves the next app to crash the same way, so fix mj first, in the same turn:

1. **Show the gap.** Play the same steps on the same build in mj (`mj run`). `mj device logs <APP>` lists the watch's crashes with file and line, also the older ones the watch moves to `CIQ_LOG.BAK`.
2. **Find the whole rule, not the one case.** Write a small app that tries the variations: other calls, sizes, colours and formats. Run `mj diff` on it to see what Garmin's simulator does. If Garmin's simulator allows it too, only the watch can tell: log each case there inside `try`/`catch`.
3. **Change mj** in the monkeyjump folder (`mj version` prints it), so the build that crashed on the watch stops at the same line in mj. Add the cases to `fixtures/semantics` or a test. A cost goes in `profiles/<device>.json`.
4. **Then fix the app**, check that it runs in mj, and tell the user both.

If you can't change that monkeyjump folder, or it isn't the user's own, tell the user what differs and offer to report it at https://github.com/sbrown345/monkeyjump/issues.
