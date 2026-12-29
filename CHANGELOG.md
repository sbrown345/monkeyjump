# Changelog

The big changes to `mj`, newest first. There are no version numbers: `git pull && bun install` in your clone gets the latest. The [commit history](https://github.com/sbrown345/monkeyjump/commits/main) has everything else. An entry that starts with **Update:** needs you to change something.

## 2026-12-29

- **Get the activity your app records.** `ActivityRecording.Session.save()` now writes a FIT file, with the app's own `FitContributor` fields and its laps: into `out/activities/` from `mj run`, and as a download in a page. Garmin Connect and other training tools read the format. `Session.addLap` and `setTimerEventListener` work too, and resetting a data field's timer saves its activity. [Recorded activities](docs/scripting.md#recorded-activities)
- **Start a background service for everything a watch starts one for.** Steps, bedtime, wake time, a finished activity and a phone message to a closed app now run the app's service, where only temporal events did. Use `background steps` and the like in a script, or the buttons under **Simulate** in a page. [Background services](docs/scripting.md#background-services-glances-and-notifications)
- **Try an app's sync mode.** `Communications.startSync` now closes the app and runs its sync delegate, with progress and the result in the log, and `sync stop 2s` tries the cancel. `Complications.exitTo` closes the app and says which one it opens. Both did nothing before. [Background services](docs/scripting.md#background-services-glances-and-notifications)
- **An app can open a web page from the browser.** `Communications.openWebPage` now opens a new tab in a page from `mj web` or `mj serve`, where it was only logged. The app needs a phone connected. [Browser controls](docs/web.md#browser-controls-and-settings)
- **Two builds of one app at once no longer damage it.** Garmin's compiler could write a JSON resource twice into the same file, report success, and reuse the bad file in every later build, so the app stopped with `System Error: container type 6`. Builds into the same folder now take turns, and the first build in each folder after this update packs its resources again, which clears any old damage. You can delete `~/.monkeyjump/resources-v1`: the shared cache is now `resources-v2`. [Build cache](skills/monkeyjump/perf.md#when-a-build-takes-minutes)
- **A new demo, MJ Sluice.** Two rooms of a Doom-style shooter with a high roof over low aisles, a lift, a press and a walkway over glowing coolant. [Play it](demos/sluice/README.md)
- **Reuse packed pictures across checkouts.** Builds of apps with self-contained resources, in one folder or several, can skip packing unchanged graphics, and concurrent builds share a memory-based limit. [Build cache](skills/monkeyjump/perf.md#when-a-build-takes-minutes)
- **Update:** drawing calls now drop fractions of a pixel, as the fenix 9 Pro does (firmware 8.26): 120.75 draws at 120, where mj rounded it to 121 or drew between the pixels. An app that passes fractions looks a little different, and anti-aliased shapes no longer glide between pixels. Save its pictures again if you compare them. [Drawing traps](skills/monkeyjump/traps.md#drawing)
- **Update:** shapes now have the fenix 9 Pro's edges (firmware 8.26): circles, arcs, rounded corners, slanted lines and polygons are smooth even with `setAntiAlias(false)`, and plain polygons cover the gaps between them. Thick outlines now sit half outside the shape, on every watch. See-through and textured lines have flat ends, anti-aliased ones round, and a texture on an outline starts at the middle of the pen. Save an app's pictures again if you compare them. [Drawing traps](skills/monkeyjump/traps.md#drawing)
- **Update:** text now has the fenix 9 Pro's letters (firmware 8.26): flat tops and feet fill whole rows, so small text is crisper, and right-aligned text in the watch's own fonts sits 1 px further right. Text widths and turned text stay as they were. Watches whose fonts are bitmaps, such as the fenix 7X, are unchanged. Save an app's pictures again if you compare them. [What mj matches](docs/accuracy.md)
- **`mj verify` confirms more of its warnings.** A warning that only showed up while mj checked that the app can still draw and exit was marked `NOT CONFIRMED`, because its script left those presses out. The script now has them, so it shows the warning again. [Look for a crash in every input order](docs/verify.md#look-for-a-crash-in-every-input-order-mj-verify)
- **Script the simulator from TypeScript in external repos.** After `bun link` in monkeyjump and `"monkeyjump": "link:monkeyjump"` in an app's `package.json`, playtests and tools can import `Session`, `resolvePath`, `setPath`, `render`, `valueToJson`, `codeRows`, `encodeWav`, `Canvas`, `Overdraw`, `liveApp`, `readAppTabs` and VM value types from `"monkeyjump"` instead of keeping a copy of `mj`, and branch in memory with `Session.snapshot()`, `restoreSnapshot()` and `dropSnapshot()`. [Scripting from TypeScript](docs/scripting.md#scripting-from-typescript)

## 2026-12-28

- **Update:** drawing into a buffer costs what the watch takes, up to 5 times what mj said. A 200×200 rectangle after a `setColor` takes 1.8 ms on a fenix 9 Pro, where mj said 0.36, and 1.5 ms on a fenix 7X, where mj said 0.8. If your app redraws a buffer every frame, measure it again. [Drawing into buffers](WATCH-PERF.md#5-drawing-into-buffers-and-presenting-them)
- **Update:** three costs now follow the watch. On a fenix 7X, filling with a small `BitmapTexture` takes about 0.06 ms for each copy of it, so an 8 px texture over the screen takes 80 ms where mj said 1, and `Graphics.fitTextToArea` takes 8.7 ms where mj said 0.06. Big number fonts cost by the size of their digits: six of the largest take 2.6 ms on a fenix 9 Pro and 1.4 ms on a 7X, where mj said 1.5 and 4.2. [Making an app for the fenix 7X](skills/monkeyjump/fenix7x.md#speed)
- **Time drawing into buffers on your watch.** MJ Speed has a new part, `mj lab push speed --from buffers`, for shapes and text drawn into a buffer, number fonts, spaces and small textures. It takes about a minute, and MJ Speed now closes itself when it is done. `mj lab read speed` then sets your watch's costs for number fonts and for spaces in angled and curved text. [Watch experiments](docs/accuracy.md#watch-experiments-in-one-place-mj-lab)
- **Update:** spaces in `drawText` now cost what the watch takes, where mj said nothing. On a fenix 9 Pro one costs 69 µs in the watch's own fonts and 90 µs in a tile font that has no space character, more than a tile. A full-screen tile map that is 10% tiles takes 79 ms, not 11. On a fenix 7X a space costs about as much as a letter. Don't pad a tile map with spaces. [Text](WATCH-PERF.md#7-text)
- **An edit goes straight into the game you're playing.** `mj serve` puts the new build into the running game at the moment you were at, in about 2.5 s for a 97 MB game after 10 minutes of play. When an edit can't go in, the page plays your moves again as before and says why. [How an edit reaches an open game](docs/web.md#how-an-edit-reaches-an-open-game)
- **Measure any watch with Connect IQ 4.0.** `mj lab push --device ID` now includes MJ Calls, which times 198 Toybox functions, and leaves out the ones that watch lacks. It used to stop at the first one on a fenix 7X. On a watch that keeps a short log, such as the fenix 7X, `mj lab read` gets MJ Probe's and MJ Speed's results from screenshots on the watch by itself. `mj lab plan` also names the tests only the fenix 9 Pro has run. [Watch experiments](docs/accuracy.md#watch-experiments-in-one-place-mj-lab)
- **Update:** 192 Toybox functions now cost what the fenix 9 Pro takes, by size. mj charged many of them as a plain call. The big ones: `String.join` and `toString()` of 1,000 items take 1.2 to 3.7 s, `Weather.getCurrentConditions` 15 ms, and measuring 10 characters of text 0.4 ms. Sensor batches of 1 s come every 978 ms, as on the watch. Run `mj perf` again and rewrite its baselines. [What the watch takes](docs/accuracy.md#what-the-probe-runs-found)
- **Update:** app memory now counts what a call works on until the call returns, what callbacks for the web, Bluetooth, ANT and recording hold, and the copies `slice`, `reverse`, `keys`, `values` and `Storage.getValue` make. An app that is close to the limit can now run out of memory in mj. The first of these was checked in Garmin's simulator. [What mj matches](docs/accuracy.md)
- **Update:** `Storage.setValue` now ends the app when one value is over Garmin's 32 KB, as Garmin's simulator does and no `catch` stops. Split a long list over several keys: 6,550 Numbers fit in one. [How the size is counted](docs/accuracy.md#what-the-probe-runs-found)
- **Update:** `Graphics.fitTextToArea`, `getTextDimensions`, `getVectorFont`, `IirFilter` and big new arrays now cost what the fenix 9 Pro takes. mj charged most of them as a plain call. A call no watch has timed now warns as `untimed` once it works through 1,000 items. [Slow calls](docs/accuracy.md#what-the-probe-runs-found)
- **Update:** joining byte arrays with `addAll` and `StringUtil.convertEncodedString` now cost what the fenix 9 Pro takes: about 2 ms to join 40,000 bytes, and 4.6 ms to turn them into Base64. mj charged almost nothing. `Attention.vibrate` costs 5.8 ms, where mj guessed 2, and `Storage.getValue` 10 ms instead of 14, as timed there. AES-128 in ECB mode costs under half as much as before for 4 KB. A sensor listener that enables no sensor never calls back, as on the watch. [Accuracy](docs/accuracy.md)
- **Script the gyroscope and the compass's raw field.** `gyro X Y Z` and `mag X Y Z` set what `Sensor.registerSensorDataListener` gives an app, and `mag` also sets `Sensor.Info.mag`. mj gave `null` and zeros before. [Script steps](docs/scripting.md#script-steps)
- **Update:** a resource id such as `Rez.Strings.AppName` is a `Lang.ResourceId` and no longer a Number, as in Garmin's simulator. Adding to one, storing one or using one as an index now throws. Math functions given a string or `null` say `Invalid Value`, as Garmin's do. `has` also finds what the module of an object's class holds, so `view has :requestUpdate` is `true`. [What mj matches](docs/accuracy.md)
- **Try Monkey C without an app.** `mj eval '"a,b".split(",", null)'` runs a few lines and prints the answer and what they take on the watch. `--out` saves what they drew. [Try a few lines](docs/commands.md#try-a-few-lines-mj-eval)
- **Check an app in one go.** `mj check` builds, lints, launches and tests it, in a few seconds. `--full` adds the release build, `mj verify` and the perf suite. [Check the whole app](docs/commands.md#check-the-whole-app-mj-check)
- **Update:** `Attention.backlight` now throws `BacklightOnTooLongException` on AMOLED watches when a call would keep the light on past a minute, as on the fenix 9 Pro: more than 45 s after the first call. Call it in a `try`, and turn it off and on again when it throws. [Timed pictures](skills/monkeyjump/perf.md#video-and-other-timed-pictures)
- **Update:** every `Sensor` function now needs the `Sensor` permission, and a data field can't call `Sensor` or `WatchUi.animate` at all, as in Garmin's simulator. Both end the app, and no `catch` stops that. [Traps](skills/monkeyjump/traps.md#no-catch-helps)
- **Know the traps.** A new page lists calls that stop an app without a `catch`, units, memory sizes, and short recipes such as keeping the screen on. [Traps](skills/monkeyjump/traps.md)
- **More of the SDK works.** `Sensor.getMaxSampleRateForSensorType` gives each motion sensor's limit, and a loaded sound is an `Audio.AudioResource`, with `getId` and `getFormat`. [What's not done](docs/not-done.md)
- **Look up an API without leaving the terminal.** `mj docs Dc.drawBitmap2` prints Garmin's description, its cost on the watch and what mj has found about it. `mj docs graphics pool` searches Garmin's guides, mj's pages and your app's own notes. It also lists the arguments Garmin's simulator refuses. `mj build` adds a hint to common compiler errors: the SDK call or name of your own you may have meant, the signature, or the missing import or permission. [Look it up](docs/commands.md#look-it-up-mj-docs)
- **Update:** drawing a file's picture now ends the app when `BufferedBitmap`s leave the graphics pool no room to decode it, as on the fenix 9 Pro, and no `catch` stops that. mj used to draw it. Call `get()` on what `loadResource` gives and draw that: `get()` throws `OutOfGraphicsMemoryException`, which can be caught. [Graphics memory](skills/monkeyjump/perf.md#graphics-memory-that-never-comes-back)
- **See what each function takes on your watch.** `mj build --profile` makes a build the watch times, `mj device logs` copies its file, and `mj prof --watch` shows each function's time beside mj's. [Function times from the watch](docs/profiling.md#function-times-from-the-watch)
- **Custom fonts and see-through pictures on older watches.** On watches without Garmin's newer graphics, such as the fēnix 6 and eTrex Touch, an app's own font drew as noise or stopped the app, and see-through parts of a picture could draw white. Both now draw properly. [Which watches work](docs/watches.md)
- **Update:** turning or scaling one buffer into another with `drawBitmap2` now costs what the fenix 9 Pro takes, by size and angle: 2 to 7 ms for a 240×186 buffer, where mj said 1. The first change to a buffer in each frame costs about 3.4 ms more, and a buffer with a palette costs the GPU about a third more to show. Apps that draw into buffers while they run look slower in mj, as they are on the watch: run `mj perf` again and rewrite its baselines. [Drawing into buffers](WATCH-PERF.md#drawing-into-buffers)
- **Update:** drawing one buffer into another now costs what the fenix 9 Pro takes, by its size: about 10 ms full-screen, or 31 ms between two 256-colour palettes, where mj said 1. Clearing a big 16-bit buffer costs less than before. So apps that build pictures at run time time differently: run `mj perf` again and rewrite its baselines. [Drawing into buffers](WATCH-PERF.md#drawing-into-buffers)
- **Turned and curved text, checked on the watch.** A line break in `drawAngledText` or `drawRadialText` now leaves a space, as on the fenix 9 Pro, and curved text with a radius of 0 is straight. The rest already matched the watch. [Accuracy](docs/accuracy.md)

## 2026-12-27

- **Know when mj is old.** Every command prints `OLD MJ` while your clone is behind `main`, and `mj update` brings it up to date. It also updates a copy of mj inside another repository. mj now runs `git fetch` once an hour for this. [Keep mj up to date](docs/using-mj.md#keep-mj-up-to-date)
- **Update:** a picture drawn into a buffer with a palette now has to bring a palette of its own whose colours the buffer has, as on the fenix 9 Pro. mj used to draw it, and the app then crashed on the watch. The warning says how to change the resource. `setPalette` also costs what the watch takes, up to about 0.45 ms for 256 colours, and so do `slice`, `reverse` and `addAll` on long lists. [What mj matches](docs/accuracy.md)
- **See why an app crashed on the watch.** `mj device logs <APP>` lists its crashes with file and line, also the older ones the watch moved to a backup file. [The real watch](skills/monkeyjump/watch.md)
- **See stutters where they happen.** The DevTools timeline fits its scale to the frames in view, and compares each frame with those around it. An app's own tab can have buttons, and the screenshot button copies the picture. [DevTools](docs/web.md#give-devtools-a-tab-of-your-own)
- **Store loaded images.** `Application.Storage` now takes a loaded bitmap, a complication or watch face config id, and a Bluetooth scan result, and keeps them through a relaunch. mj used to refuse them all. A `BufferedBitmap` the app drew is still refused, as in Garmin's simulator. [What mj matches](docs/accuracy.md)
- **Update:** sound an app makes while it runs now plays only where the fenix 9 Pro plays it. A `StreamingAudioSource` is silent, with a warning: build the whole sound as a WAV or Ogg Opus file in a `DynamicAudioSource`. `Application.Storage` now throws when it reaches the 10.44 MB the watch held. [Sound in scripts](docs/scripting.md)
- **Update:** more mistakes now stop an app in mj, as they do in Garmin's simulator: a `null` Dictionary key, a time such as hour 24 in `Gregorian.moment`, and a lone `$` in `Lang.format` (write `$$`). [What mj matches](docs/accuracy.md)
- **Update:** text now measures the same as on the fēnix 9 Pro. Lines could be up to 10 px too short before, so check layouts you tuned by eye in mj. [Accuracy](docs/accuracy.md)
- **Update:** functions the chosen watch doesn't have, modules its app type can't use and many wrong arguments now stop an app or throw, as in Garmin's simulator. mj used to let them through. [What mj matches](docs/accuracy.md)
- **Turned and curved text.** `drawAngledText` and `drawRadialText` now draw along the angle or the circle, with each letter where the fenix 9 Pro puts it. mj used to draw both as straight text, from the top of the letters instead of their baseline. [Accuracy](docs/accuracy.md)
- **Update:** `Complications.updateComplication` now throws for an id that isn't in the app's `<complications>` resource, and for a value, label or ranges of the wrong type, as Garmin's simulator does. `instanceof` with a class on its left stops the app. [What mj matches](docs/accuracy.md)
- **See your app live as you edit.** `mj serve` rebuilds and reloads it in a browser tab, and `mj live` lets an agent watch or drive that same tab. [Live preview](docs/web.md#live-preview)
- **Tell your agent what to change while you play.** Press N in an `mj serve` page, type, and point at the watch. `mj notes` gives your agent the moment, and its answer loads the new build where you were, shows before and after, or offers versions to play and pick from. [Say something](docs/web.md#say-something-to-your-agent)
- **Edits keep your place.** When `mj serve` loads a changed build, the page plays your inputs again and carries on from the same moment. It also notices edits in shared source folders outside the app's own. [Live preview](docs/web.md#live-preview)
- **Play with a real watch.** With `mj serve <app> --controller`, the buttons and touchscreen of a watch running the new MJ Link app drive the simulated one, over Bluetooth on Linux, or with more delay on a Mac. [Set it up](docs/web.md#play-it-with-a-real-watch)
- **Talk while you play.** An `mj serve` page can record your voice with every input. [Recordings](docs/web.md#talk-while-you-play)
- **Compare two builds at the same moment.** `mj replay <recording> --app <dir> --compare out.png` plays both at the recorded frame times, draws them side by side and lists the values and frame costs that differ. `--from` compares two versions of an idea. [Compare two builds](docs/web.md#compare-two-builds-mj-replay---compare)
- **Watch a run back.** `mj play` opens a recording, a report or a run saved with `mj run --demo`, and takes comments. [Watch a recording](docs/web.md#watch-a-recording-mj-play)
- **See which watches work.** A table says what runs on each one and whether its speeds are measured. [Which watches work](docs/watches.md)
- **Catch enum values that aren't what they look like.** In `enum { A = SIX * 4, B }`, Garmin's compiler makes `B` 0. `mj build` now warns about it. [Commands](docs/commands.md)
- **Pages keep their place.** Reload a web page and the app carries on from where it was.
- **Answer an app's yes/no questions.** `select yes` or `select no` in a script answers a `WatchUi.Confirmation`, and so do the buttons and a tap. [Scripting](docs/scripting.md)
- **Update:** after `System.exit()` an app gets only `onStop`, as in Garmin's simulator, and no longer `onHide`. If it saves in `onHide`, save in `onStop` too. [The view lifecycle](docs/accuracy.md#the-view-lifecycle)
- **Update:** a quote that never closes in a script is now an error, since it used to hide the steps after it. Write a lone quote as `\"`. [Scripting](docs/scripting.md)
- **Update:** `mj run --demo` now refuses a script with a `glance` step, since the saved run didn't match what played. Run `glance` without `--demo`. [Watch a recording](docs/web.md#watch-a-recording-mj-play)
- **Update:** `mj record` now stops with an error when the script opens the app again, or when `--from` is past the end. It used to write a file that was cut short or empty. [Commands](docs/commands.md)
- **Update:** a Tinker app that gives `parseInt()` a base other than 10 no longer compiles, since the base was ignored. Work such numbers out digit by digit. [Tinker](demos/tinker)
- **Update:** a flag that a command doesn't use, a flag with its value missing, and extra words after a command or a script step are now errors, since `mj` used to ignore them. `--secs 10` left `mj run` at its usual second, and `wait 2 s` waited 2 ms: write `--for 10s` and `wait 2s`. `mj help <command>` lists what each one takes. [CLI reference](docs/cli-reference.md)

## 2026-12-26

- **Faster `mj verify`.** It goes back to saved states instead of replaying the inputs that led to them.
- **Speed-ups suggested for you.** `mj prof` suggests changes to an app's source. [Profiling](docs/profiling.md)
- **Help for each command.** `mj help <command>` has examples, and errors say what to try next. [CLI reference](docs/cli-reference.md)
- **Lighter builds.** Checkouts share one warm compiler, which uses less than half the memory it did.

## 2026-12-25

- **Measured fēnix 7X timings,** from a real watch on firmware 22.06. The fēnix 9 Pro was the only measured watch before. [Accuracy](docs/accuracy.md)
- **Seven more demos:** Curios, The Second Hands, Kitbash, Undercroft, Switchback, Floodlit and Skylark. [Demos](docs/demos.md)

## 2026-12-24

- **Tinker,** a demo where you write little watch apps in JavaScript beside the watch. Pages can now carry an app's phone app too. [Tinker](demos/tinker)

## 2026-12-23

- **Players can report a problem** from any `mj web` page, in a file that `mj replay` plays again. [Send an agent what you saw](docs/web.md#send-an-agent-what-you-saw-mj-replay)
- **Test on several watches at once.** `mj test --device venu3s,fenix7x`, or `--device all`. [Commands](docs/commands.md)
- **Take a picture apart.** `mj record --layers` saves what each function draws.

## 2026-12-22

- **Find crashes.** `mj verify` looks for one in every input order. [Finding crashes](docs/verify.md)
- **DevTools for web pages.** `mj web --debug` adds breakpoints, a frame timeline, storage, sensors and memory, and `mj replay` plays back what a player did. [Web pages](docs/web.md)

## 2026-12-21

- **Share an app as one web page** with `mj web`. [Web pages](docs/web.md)
- **Runs up to about 8 times faster.**
- **fēnix 9 Pro timings for firmware 8.26.** [Accuracy](docs/accuracy.md)

## 2026-12-20

- **First public release.**
