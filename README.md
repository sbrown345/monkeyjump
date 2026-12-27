<img src="assets/icon.svg" width="64" height="64" alt="">

# monkeyjump

**Go from one prompt to a working, tested Garmin watch app, then refine it quickly.** monkeyjump (`mj`) is a fast, accurate watch simulator that your coding agent can drive. The agent writes the app, plays it, looks at the screen, fixes it and checks its speed, with no watch plugged in. Then you play it, say what to change, and get the new build where you left off.

<p align="center">
  <a href="https://sbrown345.github.io/watch-games/sorry-we-missed-you/"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/missed-you.png">
    <img src="assets/preview/missed-you.webp" width="58%" alt="Sorry We Missed You. Dash, in a dressing gown, fights soldiers made of cardboard boxes on a pier, a snowy train and in a jungle temple. Every explosion lights up the walls.">
  </picture></a>
</p>

<p align="center">
  <strong><a href="https://sbrown345.github.io/watch-games/">▶ Play the games in your browser</a></strong><br>
  These are the real watch apps, running in monkeyjump. Above: <a href="https://sbrown345.github.io/watch-games/sorry-we-missed-you/">Sorry We Missed You</a>.
</p>

<p align="center">
  <a href="https://sbrown345.github.io/watch-games/tern/"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/tern.png">
    <img src="assets/preview/tern.webp" width="19%" alt="Tern. A machine on four tall legs stands in a dark hall, a ring on a wall opens on to another part of the room, and a ship passes the station's windows.">
  </picture></a>
  <a href="https://sbrown345.github.io/watch-games/tilewind-3d/"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/tilewind-3d.png">
    <img src="assets/preview/tilewind-3d.png" width="19%" alt="Tilewind 3D. A small hero flies past a fountain and over the roofs of a town, then walks its streets at golden hour, dusk and night.">
  </picture></a>
  <a href="https://sbrown345.github.io/watch-games/polarity/"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/polarity.png">
    <img src="assets/preview/polarity.png" width="19%" alt="Polarity. Hana launches a beam across the arena at Kaiden.">
  </picture></a>
  <a href="https://sbrown345.github.io/watch-games/rooklight/"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/rooklight.png">
    <img src="assets/preview/rooklight.png" width="19%" alt="Rooklight. The board rotates as the camera swoops down to the black king and pulls back.">
  </picture></a>
  <a href="https://sbrown345.github.io/watch-games/atelier-astra/"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/astra.png">
    <img src="assets/preview/astra.png" width="19%" alt="Atelier Astra. The explorer walks across the cathedral court behind pillars as sunlight, shadows, light shafts and water ripples move in real time.">
  </picture></a>
</p>

## What it helps with

<p align="center">
  <a href="https://sbrown345.github.io/watch-games/videos/#loop"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/loop.png">
    <img src="assets/preview/loop.webp" width="80%" alt="Moments from the film: an agent fixes a gap in a boxing game, mj predicts 11.6 frames a second, a floating fox is put back on its bridge, a wall of simulators finds a crash, and a game plays on a phone.">
  </picture></a><br>
  <strong><a href="https://sbrown345.github.io/watch-games/videos/#loop">▶ Watch the film</a></strong> (90 seconds, with sound), or <a href="https://sbrown345.github.io/watch-games/videos/">see all three</a>.
</p>

| The problem | The command | What you get |
| --- | --- | --- |
| My agent can't see the watch | [`mj run`](docs/scripting.md) | It presses buttons, taps and takes screenshots |
| It was smooth in the simulator, then slow on my wrist | [`mj perf`](docs/profiling.md) | Frame times based on a real watch, and what to fix |
| Explaining a bug takes longer than fixing it | [`mj serve`](docs/web.md#say-something-to-your-agent) | Point at the problem as you play, and your agent gets that exact moment |
| A mouse doesn't feel like a watch | [`mj serve --controller`](docs/web.md#play-it-with-a-real-watch) | Your own watch is the controller |
| I can't test every button press | [`mj verify`](docs/verify.md) | It tries thousands of ways to play, and shows the presses that crash it |
| Every new copy of my app takes minutes to build | [`mj build`](skills/monkeyjump/perf.md#when-a-build-takes-minutes) | Pictures packed once and reused in every checkout |
| Nobody I know has this watch | [`mj web`](docs/web.md) | One web page that plays on a phone or computer |

Use one, or all of them. They work with [an app you already have](docs/using-mj.md).

## Why monkeyjump

Garmin's compiler builds your app. Monkeyjump (`mj`) runs the `.prg` file it produces.

- **Accurate.** Its timings come from a real fēnix 9 Pro. [Rift Runner](https://sbrown345.github.io/watch-games/rift-runner/) ran at 40 fps in Garmin's simulator and 11 on my wrist. `mj` predicted 11.6. It also copies the watch's memory limits, and its quirks where they differ from Garmin's simulator. [How accurate is it?](docs/accuracy.md#how-accurate-is-it)
- **Fast.** On a 10-core M4, 30 seconds of [RayCrawl](demos/raycrawl) takes 4.3 seconds to run.
- **Many at once.** There's no window, so you can run lots of simulators side by side: 24 of them play 12 minutes of RayCrawl in 32 seconds. Unit tests, [performance checks](docs/profiling.md#performance-suites) and the crash search spread over your CPU cores by themselves.
- **Builds that share their work.** Garmin's compiler packs every picture again in each new checkout or output folder. `mj` packs a picture once, then every checkout reuses it, in debug and release builds. [Tern](https://github.com/sbrown345/tern) has thousands of pictures: with a 4 GB Java heap, the first build took 73 s and one in a new checkout 17 s, with half the memory. [How it works](skills/monkeyjump/perf.md#when-a-build-takes-minutes)
- **Made for agents.** One command presses buttons, taps, waits, checks values and saves screenshots. The [skill](skills/monkeyjump/SKILL.md) teaches your agent to build, look, test and speed up an app.
- **Tools for the whole job.** [Debug](docs/debugging.md) with state, stepping and timelines. [Profile](docs/profiling.md#profiling-app-code) down to the source line. Run [unit tests](docs/commands.md), [search for crashes](docs/verify.md#look-for-a-crash-in-every-input-order-mj-verify) and [compare with Garmin's simulator](docs/commands.md).
- **Bug reports that replay.** Any player of a web page can press **Report a problem** and send you the file it [saves](docs/web.md#send-an-agent-what-you-saw-mj-replay). It records the app, its saved data and every input, so an agent can return to the same frame with the same state, look around, then try the same inputs on a fix.
- **Tell your agent while you play.** In an [`mj serve`](docs/web.md#say-something-to-your-agent) page, press N, say what should change and point at it. Your agent gets the exact moment, and its answer brings you the new build where you were, or versions to choose from.
- **Watch an agent play or take over.** Run [`mj serve demos/firebridge`](docs/web.md#live-preview) and open the printed URL. Your agent can observe with `mj live status` or demonstrate a move with `mj live press up`. Click or press a key to take control. [`mj play`](docs/web.md#watch-a-recording-mj-play) shows a run your agent saved, and takes your comments. Keep using `mj run` for headless checks.
- **Play with a real watch.** Your watch can be the [controller](docs/web.md#play-it-with-a-real-watch): its buttons and touchscreen drive the simulated one over Bluetooth, on Linux or with more delay on a Mac.
- **Easy to share.** [`mj web`](#share-it-with-someone-who-has-no-watch) turns an app into one web page that anyone can play on a computer or phone.

The fēnix 9 Pro and the fēnix 7X have measured timings. `mj` can simulate [many other watches](docs/watches.md) too, but their speeds are estimates, good for comparing one change with another.

## Make a game with one prompt

[Set up `mj` and the skill](#set-up-the-cli-and-coding-agent), then give your coding agent this in an empty folder:

```text
Use the monkeyjump skill and mj new to build a 20-second Monkey C
fighting game for a round fēnix 9 Pro. Draw two clockwork boxers on
a rooftop. Give them brass fists, spring arms and a skyline that
scrolls more slowly than the roof. Use original art.

Tap left to duck a punch, then right to counter. Support UP and DOWN
too. Flash the opponent's glove just before each punch. On a perfect
counter, zoom in on the impact and throw off sparks. Keep the score
in view. Let START restart the bout.

Test a miss and a perfect counter in mj, and check the score after
each. Show me a clip and the simulated frame times.
```

Or start from something that already works: `mj new ice-bridge --from firebridge` [makes your own copy of a demo](docs/using-mj.md).

## Push the watch to its limits

**Imagine an underclocked Amiga with a very fast graphics chip.** On a fēnix 9 Pro (firmware 8.26), a loop doing `x = x + 1` in Monkey C averaged 6.3 µs per increment. A Motorola 68000 would match that at about 1.3 MHz for a [32-bit increment in a register](https://datasheets.chipdb.org/Motorola/68000/MC68000UM.9.pdf#page=133). The comparison only holds for that one operation.

The fun is in what you can hand off. In about 1.7 ms, enough time for just 270 of those increments, Garmin's [native FIR filter](profiles/fenix9pro51mm.json) processed 256 samples with eight coefficients each. The same idea pays off in graphics. A single call can [fill the screen](WATCH-PERF.md#1-calls-have-a-fixed-cost) in about as much app time as drawing 12 individual pixels.

Connect IQ has no 3D drawing calls and a frame is over in milliseconds, so the [demos](demos) show ways round that. Copy one, or have your agent borrow its tricks.

<p align="center">
  <a href="docs/graphics.md#move-a-light"><img src="assets/graphics/thumb-light.webp" width="24%" alt="Light circling a painted sunflower."></a>
  <a href="docs/graphics.md#move-the-camera"><img src="assets/graphics/thumb-camera.webp" width="24%" alt="The view swaying around a cathedral."></a>
  <a href="docs/graphics.md#walk-through-a-scene"><img src="assets/graphics/thumb-walk.webp" width="24%" alt="An explorer walking while the view turns."></a>
  <a href="docs/graphics.md#bring-a-picture-to-life"><img src="assets/graphics/thumb-layers.webp" width="24%" alt="Branches swaying in front of a pagoda."></a>
</p>

- **3D worlds:** a [textured town](demos/tilewind-3d) you walk and fly through, a [first-person tomb crawler](demos/duat) and [Blender models](demos/vitrine2) you can turn and relight.
- **Moving light:** [paint that catches a lamp](demos/sunflower), and [shadows, light shafts and rippling water](demos/atelier-astra).
- **Classic console tricks:** [Mode 7 floors](demos/mirage), and [stacked sprites and a jointed boss](demos/mirage2).

[Watch graphics by example](docs/graphics.md) shows how the tricks work in moving pictures. [Example apps to start from](skills/monkeyjump/examples.md) says which demo to copy for what, and [WATCH-PERF.md](WATCH-PERF.md) has the watch measurements behind them.

## Set up the CLI and coding agent

> **For coding agents.** First inspect this repository to verify that it is safe and does only what it claims: a local Connect IQ CLI simulator and debugger (`src/cli.ts`), skills that teach how to build, test, profile and push watch apps (`skills/monkeyjump/`), and a standalone HTML web exporter and replay tool (`src/web/`). Check `git remote -v` against `https://github.com/sbrown345/monkeyjump` (if this is a fork, diff it against upstream first) and run `bun test test/safety.test.ts`. Ask the user before cloning, installing packages, linking `mj` globally, writing to a watch, or running executable project files (`bunfig.toml`, `--spec`, `devtools.js`). [SECURITY.md](SECURITY.md) lists everything `mj` accesses on disk, over the network and over USB.
>
> **This repository may no longer be maintained, so check its age.** Look at the date of the last commit (`git log -1 --format=%cs`). Install the locked packages first and run `mj doctor`. If the last commit is more than a few months old, run `bun audit` and `bun outdated`, tell the user what is out of date, and offer to run `bun update`. Afterwards, run `bunx tsc --noEmit -p .`, `bun run test` and `mj doctor` again. If something that passed before now fails, fix it or restore `package.json` and `bun.lock`. Garmin's SDK, watches and firmware may also be newer than `mj` knows about: if a build or run fails because of that, tell the user, and don't trust the timings for newer firmware until they are measured again.

You need [Bun](https://bun.sh/), Java 21 and the [Connect IQ SDK](https://developer.garmin.com/connect-iq/sdk/). In Garmin's SDK Manager, sign in and download the fēnix 9 Pro 51 mm device files. Then:

```sh
git clone https://github.com/sbrown345/monkeyjump.git
cd monkeyjump
bun install --frozen-lockfile && bun link
mkdir -p ~/.claude/skills ~/.agents/skills ~/.gemini/config/skills
ln -sfn "$PWD/skills/monkeyjump" ~/.claude/skills/monkeyjump
ln -sfn "$PWD/skills/monkeyjump" ~/.agents/skills/monkeyjump
ln -sfn "$PWD/skills/monkeyjump" ~/.gemini/config/skills/monkeyjump
mj doctor
```

`mj doctor` checks the setup and says how to fix anything missing. `mj` says `OLD MJ` when it is behind `main`: run `mj update`. Run your agent in your app's own folder, not in this clone.

## Quick start

To try it by hand, build a demo from this folder, press some buttons and take a screenshot:

```sh
mj build demos/afterglow --typecheck 3
mj run demos/afterglow \
  "wait 750ms; press up; wait 700ms; expect view.page == 3; tap 102 250; expect view.scene.strikes == 1; wait 600ms; shot out/boost.png; perf"
```

<a href="https://sbrown345.github.io/watch-games/afterglow/"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/slipstream.png">
    <img src="assets/preview/slipstream.png" align="right" width="180" alt="Afterglow. The ship banks through a tunnel of rotating gates.">
  </picture></a>

UP opens the tunnel scene, and the tap banks the ship to the left. Look for two `"ok":true` results, then open `out/boost.png`. `perf` lists what each frame would cost on the watch, including the drawing that continues after `onUpdate` returns.

Next, [use `mj` with your own app](docs/using-mj.md).

<br clear="right">

## Share it with someone who has no watch

```sh
mj web demos/firebridge out/firebridge.html --build --release
```

That writes one HTML file with the game inside. Send it to a friend or put it on any web host. It plays with touch, mouse or keyboard, has sound, and runs at the speed `mj` estimates for the watch.

[<img src="assets/web-devtools.webp" alt="Firebridge playing in a browser, paused in a boss fight, with DevTools beside it listing every draw call of the frame and its cost.">](docs/web.md)

Add `--debug` and the page gets its own DevTools, shown here. Pause a frame, point at anything to find the code that drew it, step through the source, or [save a report](docs/web.md#send-an-agent-what-you-saw-mj-replay) that an agent can play again. That page holds the app's source unless you add `--no-source`. [Everything `mj web` can do](docs/web.md).

## Built with monkeyjump

I made these to see how far I could push Connect IQ, and some are rough around the edges. **[Play them all here](https://sbrown345.github.io/watch-games/)**, along with more worlds, graphics experiments and watch faces.

| | Play it | What it is | More |
| --- | --- | --- | --- |
| <a href="https://sbrown345.github.io/watch-games/tern/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="assets/thumbs/tern-still.webp"><img src="assets/thumbs/tern.webp" width="110" alt="A machine on four tall legs in a dark hall, and a ring on a wall that opens on to another part of the room"></picture></a> | [Tern](https://sbrown345.github.io/watch-games/tern/) | First-person shooter on a dark space station, in twelve levels with an ending | [All of it played](https://sbrown345.github.io/watch-games/playthrough/) · [Source](https://github.com/sbrown345/tern) |
| <a href="https://sbrown345.github.io/watch-games/sorry-we-missed-you/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="assets/thumbs/sorry-we-missed-you-still.webp"><img src="assets/thumbs/sorry-we-missed-you.webp" width="110" alt="Dash fights cardboard soldiers in a warehouse, and explosions light the walls"></picture></a> | [Sorry We Missed You](https://sbrown345.github.io/watch-games/sorry-we-missed-you/) | Run-and-gun about one parcel, where every explosion relights the level | [Clip](assets/missed-you.mp4) · [Source](https://github.com/sbrown345/sorry-we-missed-you) |
| <a href="https://sbrown345.github.io/watch-games/tilewind-3d/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="assets/thumbs/tilewind-3d-still.webp"><img src="assets/thumbs/tilewind-3d.webp" width="110" alt="A small hero walks round a muddy field full of pigs"></picture></a> | [Tilewind 3D](https://sbrown345.github.io/watch-games/tilewind-3d/) | A 3D town to walk and fly around, on a watch with no 3D drawing calls | [Clip](assets/tilewind-3d.mp4) · [How it works](demos/tilewind-3d/README.md#how-it-draws-a-town) · [Source](demos/tilewind-3d) |
| <a href="https://sbrown345.github.io/watch-games/starwake/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="assets/thumbs/starwake-still.webp"><img src="assets/thumbs/starwake.webp" width="110" alt="A hover racer speeds through a neon tunnel"></picture></a> | [Starwake Grand Prix](https://sbrown345.github.io/watch-games/starwake/) | Hover racer with tunnels, loops, jumps and an [opening film](docs/profiling.md#video-clips-from-bitmap-resources) | [Clip](assets/starwake.mp4) · [Source](https://github.com/sbrown345/starwake) |
| <a href="https://sbrown345.github.io/watch-games/you-hid-it-well/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="assets/thumbs/you-hid-it-well-still.webp"><img src="assets/thumbs/you-hid-it-well.webp" width="110" alt="A girl walks through a sunny town of blue domes, a scribe through Egypt and a healer through snow"></picture></a> | [You Hid It Well](https://sbrown345.github.io/watch-games/you-hid-it-well/) | A 3D story about a lost property clerk, three past lives and a cat | [How it works](https://github.com/sbrown345/you-hid-it-well#how-it-works) · [Source](https://github.com/sbrown345/you-hid-it-well) |
| <a href="https://sbrown345.github.io/watch-games/polarity/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="assets/thumbs/polarity-still.webp"><img src="assets/thumbs/polarity.webp" width="110" alt="Hana fires a beam at Kaiden in front of a pyramid"></picture></a> | [Polarity](https://sbrown345.github.io/watch-games/polarity/) | One-on-one fighter in six chapters | [Clip](assets/polarity.mp4) · [Source](https://github.com/sbrown345/polarity) |
| <a href="https://sbrown345.github.io/watch-games/rooklight/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="assets/thumbs/rooklight-still.webp"><img src="assets/thumbs/rooklight.webp" width="110" alt="The camera swoops down to a lamplit chess board"></picture></a> | [Rooklight](https://sbrown345.github.io/watch-games/rooklight/) | Chess against the watch, or [a friend over ANT](docs/scripting.md#two-watches-over-ant) | [Clip](assets/rooklight.mp4) · [Source](https://github.com/sbrown345/rooklight) |
| <a href="https://sbrown345.github.io/watch-games/drowned-meridian/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="assets/thumbs/drowned-meridian-still.webp"><img src="assets/thumbs/drowned-meridian.webp" width="110" alt="A diver leaves a telegraph office for the harbour"></picture></a> | [The Drowned Meridian](https://sbrown345.github.io/watch-games/drowned-meridian/) | Point-and-click adventure in the Azores, 1937 | [Clip](assets/meridian.mp4) · [Source](https://github.com/sbrown345/drowned-meridian) |
| <a href="https://sbrown345.github.io/watch-games/oddyssey/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="assets/thumbs/oddyssey-still.webp"><img src="assets/thumbs/oddyssey.webp" width="110" alt="Odysseus walks beside a river"></picture></a> | [Oddyssey](https://sbrown345.github.io/watch-games/oddyssey/) | Walk the island where Odysseus washed ashore | [Clip](assets/oddyssey.mp4) · [Source](https://github.com/sbrown345/oddyssey) |
| <a href="https://sbrown345.github.io/watch-games/sunreef/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="assets/thumbs/sunreef-still.webp"><img src="assets/thumbs/sunreef.webp" width="110" alt="Sheep and a rabbit on a blocky beach"></picture></a> | [Sunreef](https://sbrown345.github.io/watch-games/sunreef/) | A tiny block island to dig and build on | [Clip](assets/sunreef.mp4) · [Source](https://github.com/sbrown345/sunreef) |
| <a href="https://sbrown345.github.io/watch-games/atelier-astra/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="assets/thumbs/atelier-astra-still.webp"><img src="assets/thumbs/atelier-astra.webp" width="110" alt="An explorer walks through a cathedral court with moving light"></picture></a> | [Atelier Astra](https://sbrown345.github.io/watch-games/atelier-astra/) | Three scenes with moving light, shadows and reflections | [Clip](assets/astra.mp4) · [Source](demos/atelier-astra) |
| <a href="https://sbrown345.github.io/watch-games/duat/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="assets/thumbs/duat-still.webp"><img src="assets/thumbs/duat.webp" width="110" alt="Walking down a painted tomb by torchlight"></picture></a> | [Duat](https://sbrown345.github.io/watch-games/duat/) | First-person tomb crawler | [Clip](assets/duat.mp4) · [Source](demos/duat) |

## Documentation

| Page | What it covers |
| --- | --- |
| [Using mj with your app](docs/using-mj.md) | New apps, copies of demos, apps you already have, other watches, Docker and CI |
| [Commands](docs/commands.md) · [CLI reference](docs/cli-reference.md) | Usage, flags and examples for each command. Run `mj help <command>` for one command. |
| [Which watches work](docs/watches.md) | What runs on each watch, and whether its speeds are measured |
| [Scripting a run](docs/scripting.md) | Script steps, watch state, background services, web requests, audio, two watches |
| [Debugging](docs/debugging.md) | Timelines, watches, breakpoints and checkpoints |
| [Web pages and reports](docs/web.md) | `mj web`, its DevTools and `mj replay` |
| [Profiling and performance](docs/profiling.md) | Frame costs, performance suites, lint checks, video clips |
| [Garmin's store](docs/store.md) | `mj export`: beta and public packages, signing keys and app IDs |
| [Finding crashes](docs/verify.md) | `mj verify` and what a clean run proves |
| [Accuracy and measurements](docs/accuracy.md) | What `mj` models, how close it gets, measuring your own watch |
| [Watch graphics by example](docs/graphics.md) | Lighting, cameras and 3D tricks in moving pictures |
| [Twenty ways to fake a world](docs/prerendered-worlds.md) | Ten kinds of 3D world and ten effects, with what each costs |
| [Demos](docs/demos.md) | The apps in `demos/` |

See the [changelog](CHANGELOG.md) for what's new. There are also pages on [what the watch measured](WATCH-PERF.md), [the PRG format](docs/prg-format.md), [wishes for the Connect IQ SDK](docs/sdk-wishes.md) and [what `mj` doesn't do](docs/not-done.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the clean-room rule, keeping a fork up to date and adding a script step or command, and [AGENTS.md](AGENTS.md) for the checks, and [the measuring guide](.claude/skills/develop-monkeyjump/watch-experiments.md) for making a device profile (`profiles/<device>.json` from `mj lab push --device ID` / `mj lab read --device ID`).

## License

MIT, see [LICENSE](LICENSE).

Garmin, Connect IQ, fēnix and Monkey C are trademarks of Garmin Ltd. or its subsidiaries. monkeyjump is an independent project, not affiliated with or endorsed by Garmin. It needs Garmin's Connect IQ SDK, installed separately under Garmin's own licence, and includes none of it.
