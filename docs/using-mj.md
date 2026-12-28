# Using mj with your app

`mj doctor [app dir]` checks the setup first: Bun, the SDK, Java, the device files, the signing key, whether the `mj` on your PATH and the skill point at this checkout, Garmin's simulator, the USB link to the watch, and a build and run of a new app. Given an app (or run in its folder), it also checks the app's watches are installed, says which one mj will use and what mj can't model on it, and whether the app has a release build and a `DIAGNOSTICS` switch. Each problem comes with its fix, and it exits 1 if one stops mj working.

**A new app.** `mj new trail-timer` makes a watch app that builds and runs straight away: a debug manifest and a release manifest with their own app IDs (`monkey.jungle` builds the debug one, `release.jungle` the release), a `DIAGNOSTICS` switch the release build compiles out, an App, View and Delegate that draw and take a button press, a launcher icon at the watch's size, a starter perf suite (`perf.json`), and an `AGENTS.md` that sends coding agents to the skill. `--name "Trail Timer"` sets the class names, `--type watchapp|watchface|datafield|glance` picks the starter template, and `--device fenix847mm,venu3` the watches it targets (the fenix 9 Pro by default). It prints the watch's hardware and the commands to run next.

**Your own version of a demo.** `mj new ice-bridge --from firebridge` copies a demo into a folder of your own:

```sh
mj new ice-bridge --from firebridge
cd ice-bridge
mj build .
mj run . "wait 2s; shot out/start.png"
mj web . out/ice-bridge.html --build --release
```

The copy has its own name, main class, `.prg` name and app IDs, so it installs beside the original on a watch. `--name` sets a name other than the folder's. Then change what you like:

- **Code** is in `source/`, and pictures, sounds and text are in `resources/`. Some demos draw their name in code, so search `source/` for it.
- **The shared web page's** title, colours and button labels are in `web.json`. A demo without one gets the defaults ([all the settings](web.md)).
- **The watches it runs on** are listed in `manifest.xml` and `manifest-debug.xml`. Try one that isn't listed with `mj build . --device ID --try`. Some demos need features that other watches lack.

To change the art, edit the pictures in `resources/` and keep their size and transparency. The scripts that made a demo's art stay behind, because they only run inside monkeyjump. The command lists them. Keep `LICENSE-monkeyjump` with the copy. Tic-tac-toe needs two watches.

**An app you already have.** Run mj in its folder:

```sh
mj build .                                   # debug build, into bin/
mj run . "wait 1s; press enter; wait 1s; shot out/after.png"
mj build . --release                         # release.jungle and bin/release/ if the app has a release.jungle
mj perf bin/release/App.prg "wait 2s" --budget 33.3
```

[Split debug and release builds](../skills/monkeyjump/release-build.md) if your app has only one. Keep the `.prg.debug.xml` file beside a release PRG so mj can name source lines.

`mj run` and `mj perf` report `log-budget` when the app prints more than the watch keeps: 128 KB on the fēnix 9 Pro, 10 KB on the fēnix 7X. The warning gives the run's UTF-8 byte count, including newlines. The start would be lost on the watch. Use `--no-log-file` to simulate a watch without the app's log file.

**Memory an app can't get back.** Monkey C counts references and never collects a circle of them, so two objects that point at each other stay in memory after the app drops them, with every buffer they hold. mj keeps such memory taken, as Garmin's simulator does, and `mj run` names the circle:

```text
warning [leak] Pip.mShop -> Shop.mTown -> Town.mPip -> Pip: the app dropped these, but they still refer to each other, so 63 KB of app memory and 2231 KB of graphics memory can't be freed until the app closes.
```

[`fixtures/leaks`](../fixtures/leaks/source/LeakApp.mc) runs 15 cases against [Garmin's simulator](../fixtures/leaks/expected-garmin.txt). A popped view leaks when it holds its delegate and the delegate holds it, or when it keeps `method(:x)` of itself in a field. `weak()`, a field set to null and a stopped timer don't leak. mj looks when a callback has ended, so it can miss a circle built and dropped between two looks if it is made only of Arrays and Dictionaries, and it reports a leak once it reaches 1% of the app's memory.

mj also reports a `hazard` when BufferedBitmaps fill 85% of the graphics pool, and when an app that `suspend` covered kept over half of it. `mj perf` prints the pool's peak, and how much of the app's memory and of the pool leaked. When BufferedBitmaps took a quarter of the pool or more, it also lists the lines that made them, with the line that called each one, biggest first.

When one callback copies buffer A into B, clears A and draws B back into A, mj reports a `hazard` with the three lines. On a fenix 9 Pro (firmware 8.26) A came out empty, and [why isn't known](../WATCH-PERF.md#open-questions). mj still draws the picture.

When a `compress="true"` bitmap takes at least as many bytes as its raw pixels, mj reports a `hazard` at load. It names the resource and both sizes. [MJ Film](../WATCH-PERF.md#compresstrue-noise-ends-the-app) crashed drawing noise packed this way. mj still draws compressed images as grey placeholders.

**Another watch.** `mj build` reads the app's manifest: it builds for the fenix 9 Pro when the manifest lists it, otherwise the first watch listed, and says so (`[device] venu3, the first watch in manifest.xml`). Each build writes the watch it was for beside the PRG (`<App>.prg.mj.json`), and `run`, `shot`, `record`, `perf`, `prof`, `lint` and `diff` simulate that watch, so a PRG never runs on a screen it wasn't built for. `--device ID` picks any watch whose device files are installed (Garmin's SDK Manager downloads them; `mj doctor` lists them). [Which watches work](watches.md) lists them. What carries over to another watch:

- **Works:** its screen size, shape and colours, fonts, memory limits, touch, API level and firmware gaps, so the app looks and fails as it would there. The SDK gives no graphics pool size for a few watches (the fenix 7 Pro models without Wi-Fi): mj says so, and never refuses them a BufferedBitmap.
- **Measured or a guess:** timings. The [measured watches](../profiles/README.md) have their own. Any other watch borrows the fenix 9 Pro's costs (with WristBench CPU/memory/I/O scaling in `profiles/scaling.json` where outside benchmark noise), and every timing says so (`costsFrom`). Read its fps and frame ms as relative: faster or slower than before, not what that watch will show. To measure a watch, [run MJ Probe on it](accuracy.md#watch-experiments-in-one-place-mj-lab).

## In Docker or CI

This image has Java, Bun, mj and what Garmin's simulator needs. Garmin's SDK, device files and fonts are copied in from your own SDK Manager folder, so install those first ([Set up the CLI](../README.md#set-up-the-cli-and-coding-agent)). Save this as `Dockerfile` in an empty folder:

```dockerfile
FROM oven/bun:1.5.0 AS bun
FROM ubuntu:22.04
RUN apt-get update && apt-get -y install unzip git openjdk-21-jre-headless xvfb libwebkit2gtk-4.0-37 libusb-1.0-0 libsecret-1-0 && apt-get clean
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
ENV PATH=/root/.bun/bin:$PATH LANG=C.UTF-8
RUN git clone https://github.com/sbrown345/monkeyjump.git /opt/monkeyjump \
 && cd /opt/monkeyjump && bun install --frozen-lockfile --ignore-scripts && bun link
COPY --from=ciq . /root/.Garmin/ConnectIQ
```

Build it there (pin a tag or commit SHA in CI), then run mj offline (`--network=none`) from your app's folder. On a Mac, Garmin's folder is `$HOME/Library/Application Support/Garmin/ConnectIQ`.

```sh
docker build --build-context ciq="$HOME/.Garmin/ConnectIQ" -t mj-ciq .
docker run --rm --network=none -v "$PWD":/app -w /app mj-ciq mj test .
docker run --rm --network=none -v "$PWD":/app -w /app mj-ciq sh -c 'mj build . && mj diff bin/App.prg'
```

- **A Linux SDK for `mj diff`.** The SDK that SDK Manager installs on a Mac has the Mac simulator, which can't run in the container. Building and testing with a Mac's SDK copied in hasn't been tried; the image was tested with a Linux SDK.
- **No display needed.** With no `DISPLAY`, mj starts Garmin's simulator under `xvfb-run`.
- **Keep `LANG=C.UTF-8`.** Without a UTF-8 locale, Garmin's simulator prints `°` as `???`, and `mj diff` reports those lines as different.
- **Signing key.** Each fresh container makes its own key. That's fine for tests. Set `CIQ_KEY` to your key's path to sign a build you will push to a watch.
- **amd64 only.** On Apple Silicon, run it under Rosetta (with Colima: `colima start --vm-type vz --vz-rosetta`). A build takes 6–9 s there, against under 1 s on the Mac with the compiler warm. Garmin's Linux simulator also prints three lines of `fixtures/semantics` differently from the one on macOS (`fmt.dBigFloat`, `dbl.toNumberSat` and `loc.lon200`); mj prints the same lines on both.

**Keep the image to yourself.** It holds Garmin's SDK, device files and fonts, and Garmin's licence doesn't let you pass them on, so don't push it to a public registry. monkeyjump itself ships none of them.

## Keep mj up to date

An old `mj` can pass an app that the watch refuses. So `mj` fetches `main` from its own repository once an hour, in the background, and every command prints `OLD MJ` with the number of commits while it is behind. `mj update` brings it up to `main` and installs its packages. It stops if you have uncommitted changes or commits of your own. Set `MJ_NO_UPDATE_CHECK=1` to turn the check and the fetch off.

If an external app has TypeScript playtests or build scripts that drive the simulator directly, link your installed `monkeyjump` package (`bun link` in `~/.monkeyjump/repo`) and depend on `"monkeyjump": "link:monkeyjump"` in the app's `package.json`. Scripts then import from `"monkeyjump"` ([Scripting from TypeScript](scripting.md#scripting-from-typescript)), so `mj update` updates both the CLI and those scripts with no copy of `mj` inside the app repository.

If a repository holds a copy of mj instead of a clone, put an `mj-copy.json` beside its `package.json`:

```json
{ "commit": "the full hash of the mj commit it was copied from", "own": ["demos", "README.md"] }
```

`own` lists what `mj update` leaves alone. In the copy, `bun src/cli.ts update` merges what changed in mj since that commit with the copy's own edits, and names the files where both changed the same lines. Test the result, then commit it.
