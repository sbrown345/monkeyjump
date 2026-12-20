---
name: monkeyjump
description: Build, run, see, debug, test and speed up Garmin Connect IQ (Monkey C) watch apps with mj, a headless fenix 9 Pro simulator whose timings come from the real watch. Use whenever you write or change Monkey C (.mc files, Toybox APIs), a .prg, a monkey.jungle or a Connect IQ app, before saying it works, before optimising it, and before pushing it to a watch.
---

# Working on a watch app with mj

mj runs the real `.prg` in watch time and charges each call what it cost on a fenix 9 Pro, so an app can be built, driven, looked at and timed without a watch. Check every change in mj. Never claim an app works or got faster from reading the code.

## Read Garmin's guides first

Before designing, changing or troubleshooting a Connect IQ app, read the relevant guides and best practices in the installed SDK. Find the SDK folder on the `sdk` line of `mj doctor`. Open `doc/index.html` or search `doc/docs/` by topic.

- Start with `User_Experience_Guidelines/` for the app type. For watch faces, read `User_Experience_Guidelines/Watch_Faces.html` and the AMOLED advice in `Connect_IQ_FAQ/` for AMOLED watches.
- Check `Core_Topics/` and `Reference_Guides/` for implementation guidance. Check `doc/Toybox/` for API levels, supported devices, permissions and deprecated calls.
- For settings controlled by the watch, check the model's owner’s manual. Say what the guides establish and what still needs a device test.

## Setup

`mj version` prints the commit and the monkeyjump folder. That folder's README.md documents every command and script step, and its WATCH-PERF.md is the watch's measured performance profile. `mj help` lists the commands and steps.

Run `mj doctor` (in the app's folder) when a build or run fails for a reason outside the app's code: it checks the SDK, Java, the watch's device files and the signing key, and names each fix. Inside the monkeyjump repo itself, run `bun src/cli.ts` instead of `mj`, so you test the checkout you're changing.

**First use on a computer.** Run `mj doctor` before writing any code, and fix what it reports in this order. Run it again after each fix, until it reports no failure: its last check builds and runs a test app.

1. **`mj` not found.** mj needs Bun (bun.sh). Run `bun install` and then `bun link` in the folder two levels above `realpath` of this file.
2. **SDK, devices, fonts.** Only the user can do this, because it needs their Garmin account. Ask which watch they own. Then ask them to install Garmin's SDK Manager (developer.garmin.com/connect-iq/sdk), sign in, download the latest SDK, and under Devices download their watch and the fenix 9 Pro, whose measured costs every timing uses.
3. **Java.** monkeyc runs on Java. Install JDK 21.
4. **Signing key.** The first build makes one. If the user has already pushed apps to this watch from another computer, copy that computer's key here first ([watch.md](watch.md)).
5. **Watch over USB.** Needed only to push to the watch: `brew install libmtp` on macOS, libmtp or GVFS's MTP backend on Linux.

If `mj doctor` reports a missing system font or other gap on the user's watch, tell the user before starting.

- **A new app:** `mj new <dir> [--name "Trail Timer"] [--device ID,ID]` makes one with debug and release builds, a perf suite and an `AGENTS.md`, and prints the commands to run next.
- **An existing app:** run mj in its folder. It builds and runs for the manifest's watch (the fenix 9 Pro if listed, else the first) and prints which. `--device ID` picks another installed watch. If it has one build only, split it first ([release-build.md](release-build.md)).
- **Another watch:** its screen, fonts, memory and APIs are its own, but its timings are the fenix 9 Pro's, labelled as borrowed. Compare them, don't quote them as that watch's speed.
- **Onto the user's watch:** build the release (`mj build . --release`), plug the watch in, and `mj device push bin/release/<App>.prg` ([watch.md](watch.md)). The app appears in the watch's app list after the user unplugs it.

## The loop

1. `mj build <app dir>` (add `--release` for a release build). Errors come back as `file:line`.
2. Drive it as a user would: `mj run <app dir> "wait 1s; press enter; wait 2s; shot out/after.png"`. `run`, `shot`, `perf` and `record` on a directory load the newest PRG in `bin/` and don't build, so build first or pass `--build`.
3. Open every screenshot before you cite it. A blank frame, or the start screen after input, is a finding.
4. Read the output: log lines with watch-time stamps, warnings, then a summary. A crash prints in Garmin's format and exits 2. `--json` gives output to assert on.
5. Change the code and go round again.

Script steps go in one string, separated by `;`: `wait 2s`, `press enter|up|down|back|light`, `hold up 1s`, `tap X Y`, `swipe left`, `select LABEL` (in a menu `hold up 1s` opened; `menu` lists its items), `frames N`, `until /regex/ 10s`, `shot out.png`, `perf`, `relaunch`, `storage`, `expect view.mScore == 3`. A script with `expect` steps is a test (exit 1 when one fails).

`mj record <app> out/x.png "<steps>"` saves every frame as an animated PNG. Use it for anything that moves.

## Fingers and buttons

**Build a game's controls from presses on the screen and button taps.** They are the only inputs that keep a busy game near its full frame rate on the fenix 9 Pro (firmware 7.22), and the ones the owner liked after trying every kind on the watch:

| Input | Use it for |
|---|---|
| Press a side of the screen | Steering. In a fast game, move one fixed step for each press, such as one lane, and repeat while the finger stays down. Turning for as long as the finger is held suits slow scenes: it felt best in MJ Feel's simple one, but in Starwake half a second of it crossed the road, and the driver called it random. Build either from `Selectable`s, below |
| Button taps | Boost, fire, jump, next, back. Never a held button |
| Sliding a finger | Only very simple scenes, such as panning one picture: 16 to 23 fps in MJ Feel, where a still finger gave 44 |
| Compass | An optional extra. About 20 readings a second, and once it stayed frozen for a whole race |
| Twisting the wrist (`Sensor.getInfo().accel`) | Nothing that moves: 8 fps |
| Blowing on the microphone | A novelty. 20 levels a second |

mj's screenshots have no hand in them. Check these for every screen the user touches or holds a button on:

- **Give the touchscreen one job while playing, over the whole screen.** Nobody can feel where an invisible zone starts, and a thumb lands low. In one Starwake race 15 of 97 presses hit a strip at the bottom that attacked instead of steering. Put other actions on buttons.
- **The finger hides the spot it touches and everything below it**, because it comes up from the bottom of the watch. Put what the user must read while touching (prompts, values, feedback) above the touch point, and the touch target in the lower half. In each screenshot, cover the target and everything under it: what's left has to be enough.
- **Keep text small enough to sit clear of the target.** Use one short line per prompt, and look at the screenshot at the watch's real size.
- **Don't make holding a button a control.** Many users have set shortcuts on held buttons and button pairs, and those take over the screen. On the fenix 9 Pro holding DOWN opens the user's shortcut, holding UP is the menu (`onMenu`), and holding LIGHT starts an SOS. Use presses and touches for controls, and the UP hold only to open a menu.
- **`onTap` alone misses ordinary presses.** On the fenix 9 Pro (firmware 7.22) only a touch of about 0.1 s is a tap. A longer one can send just `onRelease`, and one held longer sends `onHold` first. Treat an `onRelease` that no hold or drag has already used as a press.
- **Put `Selectable`s under a control that must answer at once.** They are the only thing that hears a finger land: `onSelectable` says `:stateHighlighted` on landing and `:stateDefault` on lifting. A row of them, never drawn, is a slider you press and hold, and a finger at rest costs nothing. Three traps: a touch exactly on the edge between two of them reaches neither and arrives as `onTap`, `onHold`, `onRelease` or `onDrag`, so use a few wide ones and make those events do the same thing; a touch that does land sends no `onTap`, `onHold` or `onRelease`, so call `setLayout([])` when a menu opens; and sliding onto another one doesn't light it, so read `onDrag` for slides. `fixtures/zones` in mj is a small example.
- **Without one, no event says a finger has landed.** A finger that doesn't move sends no `onDrag`, though mj's `drag` step does, so try still presses on the watch. When a drag event does come, answer the first one instead of waiting for the hold or the release.
- **The compass can stay frozen without an error.** On the fenix 9 Pro (firmware 7.22) `Activity.getActivityInfo().currentHeading` gave the same value for one whole race, then live ones in the same game an hour later. After a cold start the first new value can take over a second. So don't make it the only way to steer. If you offer it, ease the view towards each reading, set the centre when play starts, handle the wrap at north, and let a touch set it again. `Sensor.getInfo()` is far too slow for this, and sensor listeners deliver once a second.
- **Don't make the user follow timed prompts to test something.** Log input from the real app while they use it, and read the log afterwards.

## Pick the file for the task

| Task | Read |
| --- | --- |
| Making it faster, or anything that runs every frame | [perf.md](perf.md) |
| Finding out why it misbehaves | [debugging.md](debugging.md) |
| Unit tests, lint, API levels, comparing with Garmin's simulator | [testing.md](testing.md) |
| Setting up a new app, timing it, or pushing it | [release-build.md](release-build.md) |
| Pushing to the watch, reading its logs or screenshots | [watch.md](watch.md) |
| Keys, tokens, pairing, anything private | [watch-security.md](watch-security.md) |
| Drawing a new kind of view (watch face, raycaster, 3D, Mode 7) or syncing with a backend: start from a demo | [examples.md](examples.md) |

## Rules

- Say which build (debug or release) and which script every timing came from, in watch ms.
- Never tell the user to hold LIGHT on the watch. On the fenix 9 Pro a long hold starts an SOS.
- Never delete a file on the watch you haven't listed with `mj device ls`.
- When mj gets something wrong or can't do what the app needs, say so and note it for monkeyjump (what the app did, what mj did, what the watch or Garmin's simulator did). Don't work around it in the app.
