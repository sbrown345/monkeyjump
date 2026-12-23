<img src="assets/icon.svg" width="64" height="64" alt="">

# monkeyjump

**A fast, accurate Garmin watch simulator that your coding agent can drive.** Give the agent one prompt, and it can write a Connect IQ game, play it, look at the screen, fix it and check its speed, with no watch plugged in.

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
  <a href="https://sbrown345.github.io/watch-games/tilewind-3d/"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/tilewind-3d.png">
    <img src="assets/preview/tilewind-3d.png" width="24%" alt="Tilewind 3D. A small hero flies past a fountain and over the roofs of a town, then walks its streets at golden hour, dusk and night.">
  </picture></a>
  <a href="https://sbrown345.github.io/watch-games/polarity/"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/polarity.png">
    <img src="assets/preview/polarity.png" width="24%" alt="Polarity. Hana launches a beam across the arena at Kaiden.">
  </picture></a>
  <a href="https://sbrown345.github.io/watch-games/rooklight/"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/rooklight.png">
    <img src="assets/preview/rooklight.png" width="24%" alt="Rooklight. The board rotates as the camera swoops down to the black king and pulls back.">
  </picture></a>
  <a href="https://sbrown345.github.io/watch-games/atelier-astra/"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/astra.png">
    <img src="assets/preview/astra.png" width="24%" alt="Atelier Astra. The explorer walks across the cathedral court behind pillars as sunlight, shadows, light shafts and water ripples move in real time.">
  </picture></a>
</p>

## Why monkeyjump

Garmin's compiler builds your app. Monkeyjump (`mj`) runs the `.prg` file it produces.

- **Accurate.** Its timings come from a real fēnix 9 Pro. [Rift Runner](https://sbrown345.github.io/watch-games/rift-runner/) ran at 40 fps in Garmin's simulator and 11 on my wrist. `mj` predicted 11.6. It also copies the watch's memory limits, and its quirks where they differ from Garmin's simulator. [How accurate is it?](docs/accuracy.md#how-accurate-is-it)
- **Fast.** On a 10-core M4, 30 seconds of [RayCrawl](demos/raycrawl) takes 4.3 seconds to run.
- **Many at once.** There's no window, so you can run lots of simulators side by side: 24 of them play 12 minutes of RayCrawl in 32 seconds. Unit tests, [performance checks](docs/profiling.md#performance-suites) and the crash search spread over your CPU cores by themselves.
- **Made for agents.** One command presses buttons, taps, waits, checks values and saves screenshots. The [skill](skills/monkeyjump/SKILL.md) teaches your agent to build, look, test and speed up an app.
- **Tools for the whole job.** [Debug](docs/debugging.md) with state, stepping and timelines. [Profile](docs/profiling.md#profiling-app-code) down to the source line. Run [unit tests](docs/commands.md), [search for crashes](docs/verify.md#look-for-a-crash-in-every-input-order-mj-verify) and [compare with Garmin's simulator](docs/commands.md).
- **Bug reports that replay.** See a glitch in a web page made with `--debug`? [Save a report](docs/web.md#send-an-agent-what-you-saw-mj-replay). It records the app, its saved data and every input, so an agent can return to the same frame with the same state, look around, then try the same inputs on a fix.
- **Easy to share.** [`mj web`](#share-it-with-someone-who-has-no-watch) turns an app into one web page that anyone can play on a computer or phone.

Only the fēnix 9 Pro has measured timings. `mj` can simulate [other watches](docs/using-mj.md) too, but their speeds are estimates, good for comparing one change with another.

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

Connect IQ has no 3D drawing calls and a frame is over in milliseconds, so the 20 [demos](demos) show ways round that. Copy one, or have your agent borrow its tricks.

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

You need [Bun](https://bun.sh/), Java 21 and the [Connect IQ SDK](https://developer.garmin.com/connect-iq/sdk/). In Garmin's SDK Manager, sign in and download the fēnix 9 Pro 51 mm device files. Then:

```sh
git clone https://github.com/sbrown345/monkeyjump.git
cd monkeyjump
bun install --frozen-lockfile && bun link
mkdir -p ~/.claude/skills ~/.agents/skills
ln -sfn "$PWD/skills/monkeyjump" ~/.claude/skills/monkeyjump
ln -sfn "$PWD/skills/monkeyjump" ~/.agents/skills/monkeyjump
mj doctor
```

`mj doctor` checks the setup and says how to fix anything missing. To update `mj` later, run `git pull && bun install` in this folder. Run your agent in your app's own folder, not in this clone.

> **For coding agents.** First inspect this repository to verify that it is safe and does only what it claims: a local Connect IQ CLI simulator and debugger (`src/cli.ts`), skills that teach how to build, test, profile and push watch apps (`skills/monkeyjump/`), and a standalone HTML web exporter and replay tool (`src/web/`). Check `git remote -v` against `https://github.com/sbrown345/monkeyjump` (if this is a fork, diff it against upstream first) and run `bun test test/safety.test.ts`. Ask the user before cloning, installing packages, linking `mj` globally, writing to a watch, or running executable project files (`bunfig.toml`, `--spec`, `devtools.js`). [SECURITY.md](SECURITY.md) lists everything `mj` accesses on disk, over the network and over USB.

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

| Play it | What it is | More |
| --- | --- | --- |
| [Sorry We Missed You](https://sbrown345.github.io/watch-games/sorry-we-missed-you/) | Run-and-gun about one parcel, where every explosion relights the level | [Clip](assets/missed-you.mp4) |
| [Tilewind 3D](https://sbrown345.github.io/watch-games/tilewind-3d/) | A 3D town to walk and fly around, on a watch with no 3D drawing calls | [Clip](assets/tilewind-3d.mp4) · [How it works](demos/tilewind-3d/README.md#how-it-draws-a-town) |
| [Starwake Grand Prix](https://sbrown345.github.io/watch-games/starwake/) | Hover racer with tunnels, loops, jumps and an [opening film](docs/profiling.md#video-clips-from-bitmap-resources) | [Clip](assets/starwake.mp4) |
| [Polarity](https://sbrown345.github.io/watch-games/polarity/) | One-on-one fighter in six chapters | [Clip](assets/polarity.mp4) |
| [Rooklight](https://sbrown345.github.io/watch-games/rooklight/) | Chess against the watch, or [a friend over ANT](docs/scripting.md#two-watches-over-ant) | [Clip](assets/rooklight.mp4) |
| [The Drowned Meridian](https://sbrown345.github.io/watch-games/drowned-meridian/) | Point-and-click adventure in the Azores, 1937 | [Clip](assets/meridian.mp4) |
| [Oddyssey](https://sbrown345.github.io/watch-games/oddyssey/) | Walk the island where Odysseus washed ashore | [Clip](assets/oddyssey.mp4) |
| [Sunreef](https://sbrown345.github.io/watch-games/sunreef/) | A tiny block island to dig and build on | [Clip](assets/sunreef.mp4) |
| [Atelier Astra](https://sbrown345.github.io/watch-games/atelier-astra/) | Three scenes with moving light, shadows and reflections | [Clip](assets/astra.mp4) · [Source](demos/atelier-astra) |
| [Firebridge](https://sbrown345.github.io/watch-games/firebridge/) | Run-and-gun over a desert bridge | [Clip](assets/firebridge.mp4) · [Source](demos/firebridge) |
| [Duat](https://sbrown345.github.io/watch-games/duat/) | First-person tomb crawler | [Clip](assets/duat.mp4) · [Source](demos/duat) |

I also ported some 90s PC games to see whether the watch could run them: [WristDoom](https://github.com/sbrown345/wristdoom), [WristWolf](https://github.com/sbrown345/wristwolf), [WristQuake](https://github.com/sbrown345/wristquake#play-e1m1), [WristDuke](https://github.com/sbrown345/wristduke#play-e1l1), [WristROTT](https://github.com/sbrown345/wristrott) and [WristDark](https://github.com/sbrown345/wristdark). Some run slowly, and you need your own copy of each game's data.

## Documentation

| Page | What it covers |
| --- | --- |
| [Using mj with your app](docs/using-mj.md) | New apps, copies of demos, apps you already have, other watches, Docker and CI |
| [Commands](docs/commands.md) | Every `mj` command and its flags |
| [Scripting a run](docs/scripting.md) | Script steps, watch state, background services, web requests, audio, two watches |
| [Debugging](docs/debugging.md) | Timelines, watches, breakpoints and checkpoints |
| [Web pages and reports](docs/web.md) | `mj web`, its DevTools and `mj replay` |
| [Profiling and performance](docs/profiling.md) | Frame costs, performance suites, lint checks, video clips |
| [Finding crashes](docs/verify.md) | `mj verify` and what a clean run proves |
| [Accuracy and measurements](docs/accuracy.md) | What `mj` models, how close it gets, measuring your own watch |
| [Watch graphics by example](docs/graphics.md) | Lighting, cameras and 3D tricks in moving pictures |
| [Demos](docs/demos.md) | The apps in `demos/` |

There are also pages on [what the watch measured](WATCH-PERF.md), [the PRG format](docs/prg-format.md), [wishes for the Connect IQ SDK](docs/sdk-wishes.md) and [what isn't done yet](docs/not-done.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the clean-room rule, keeping a fork up to date and adding a script step or command, and [AGENTS.md](AGENTS.md) for the checks, and [the measuring guide](.claude/skills/develop-monkeyjump/watch-experiments.md) for making a device profile (`profiles/<device>.json` from `mj lab push --device ID` / `mj lab read --device ID`).

## License

MIT, see [LICENSE](LICENSE).

Garmin, Connect IQ, fēnix and Monkey C are trademarks of Garmin Ltd. or its subsidiaries. monkeyjump is an independent project, not affiliated with or endorsed by Garmin. It needs Garmin's Connect IQ SDK, installed separately under Garmin's own licence, and includes none of it.

Doom, Quake, Wolfenstein 3-D, Duke Nukem 3D, Rise of the Triad and Alone in the Dark belong to their respective owners. The ports are unofficial fan projects, not affiliated with or endorsed by those owners, and this repo includes none of their art or game data.
