# Release and debug builds

Every new app gets both builds from the start. Check this before optimising anything else and before every `mj device push`. WristDoom (`release.jungle`, `DIAGNOSTICS` in `source/App.mc`) is the model. A release jungle and app name alone are not a split: WristQuake had both and still shipped its frame stats and `println`s.

## Set it up

1. Declare the switch once. The compiler drops `(:debug)` code from a `-r` build and `(:release)` code from the others:

   ```
   (:debug)
   const DIAGNOSTICS = true;
   (:release)
   const DIAGNOSTICS = false;
   ```

2. Put every `println`, timing sum, stat counter and reset inside `if (DIAGNOSTICS) { ... }`. Start with the inner loops. Wrap the call as well as the body: building a log string costs time even if nothing prints it.
3. Give each build its own app ID, name and output path (`monkey.jungle` with `manifest-debug.xml`, `release.jungle` with `manifest.xml`), so both can be installed side by side.
4. Build the debug build with `mj build <dir>` and the release with `mj build <dir> --release`: when the app has a `release.jungle`, `--release` builds with it into `bin/release/`. `--jungle` and `--out` pick others. `mj new` sets all of this up.

## Check it

- `mj build <dir> --release` and `mj lint <release.prg>` report `release-println` with the source line and a call path. Guard the call and rebuild. The check follows resolved calls and registered callbacks. A dynamic call can escape it, so exercise the release build too.
- `mj disasm release.prg` shows what survived. The inner loops should hold no stat fields and nothing should call the logger. An unreachable logger function may still be listed.
- Compare builds on the same views: pause the app, then read a frame counter with `inspect` before and after a long `wait`. A release build logs nothing, so its log lines can't be compared.
- Screenshots of the two builds at a paused view should be identical.
- Run the release build itself through the whole app. It is different bytecode from the debug build.

## What to expect

- `-r` already optimises: in SDK 9.3.0 WristQuake's release PRG was byte-identical at the default, `-O 2p` and `-O 3p`. Without `-r` the default matched `-O 1` in size and timing. `-O 0` was about 20% slower (three paused views in mj).
- The gain depends on how much logging is in the hot path. WristQuake logs once every 30 frames and gained about 1% in mj from dropping it. An app that prints every frame gains far more (mj's `docs/profiling.md`, "Performance notes for app authors", has the cost of `println`).
- mj charges for bytecodes and API calls. Whether the watch itself runs a stripped PRG faster has not been measured.

## Pushing

`mj device push` says which build it copied, and `mj run` warns when a release PRG prints (`warning [release]`).

Push the release for play. Push the debug build when you need its log back, and say which one you pushed.
