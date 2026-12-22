<img src="assets/icon.svg" width="64" height="64" alt="">

# monkeyjump

**A tool for coding agents to build Garmin watch apps, games in particular, and for sharing them with people who don't have the watch.**

- **Build.** Monkeyjump (`mj`) runs the `.prg` file Garmin's compiler produces, with no watch and no window. An agent can press the buttons, look at the screen, check the score and see how long each frame would take on the watch. [Give yours a game to build](#build-a-game-with-a-coding-agent).
- **Share.** `mj web` turns the app into one web page that anyone can play in a browser, on a computer or a phone. [See how](#share-it-with-someone-who-has-no-watch).

monkeyjump is an independent project, not affiliated with or endorsed by Garmin ([details](#license)).

The games and watch apps here are experiments. I built them to see how far I could push Connect IQ, and some are rough around the edges.

**[WristWolf](https://github.com/sbrown345/wristwolf)** is my port of Wolfenstein 3-D. Running down a corridor felt smooth on my wrist, even though the game draws every wall with [2D tools](#what-the-watch-can-do). I'm still working out [the controls](#more-ways-to-control-a-game). You hold START to walk and drag a finger across the screen to turn. `mj` can estimate how long that turn takes to draw. I have to play it on the watch to tell whether it feels right.

<p align="center">
  <a href="https://sbrown345.github.io/watch-games/sorry-we-missed-you/"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/missed-you.png">
    <img src="assets/preview/missed-you.webp" width="58%" alt="Sorry We Missed You. Dash, in a dressing gown, fights soldiers made of cardboard boxes on a pier, a snowy train and in a jungle temple. Every explosion lights up the walls.">
  </picture></a>
</p>

<p align="center">
  <strong><a href="https://sbrown345.github.io/watch-games/sorry-we-missed-you/">▶ Play Sorry We Missed You in your browser</a></strong><br>
  A run-and-gun about one parcel, where every explosion relights the level. &nbsp;<a href="assets/missed-you.mp4">Clip (MP4)</a> · <a href="https://github.com/sbrown345/sorry-we-missed-you#how-the-graphics-work">How its graphics work</a> · <a href="https://sbrown345.github.io/watch-games/">All the games to play</a>
</p>

<p align="center">
  <a href="assets/tilewind-3d.mp4"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/tilewind-3d.png">
    <img src="assets/preview/tilewind-3d.png" width="39%" alt="Tilewind 3D. A small hero flies past a fountain and over the roofs of a town, then walks its streets at golden hour, dusk and night.">
  </picture></a>
  <a href="assets/polarity.mp4"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/polarity.png">
    <img src="assets/preview/polarity.png" width="39%" alt="Polarity. Hana launches a beam across the arena at Kaiden.">
  </picture></a>
  <a href="assets/rooklight.mp4"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/rooklight.png">
    <img src="assets/preview/rooklight.png" width="39%" alt="Rooklight. The board rotates as the camera swoops down to the black king and pulls back.">
  </picture></a>
  <a href="assets/astra.mp4"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/astra.png">
    <img src="assets/preview/astra.png" width="39%" alt="Atelier Astra. The explorer walks across the cathedral court behind pillars as sunlight, shadows, light shafts and water ripples move in real time.">
  </picture></a>
</p>

<p align="center">
  <a href="assets/tilewind-3d.mp4"><strong>Tilewind 3D · Walk and fly anywhere</strong></a> &nbsp; · &nbsp;
  <a href="assets/polarity.mp4"><strong>Polarity · Special attack</strong></a><br>
  <a href="assets/rooklight.mp4"><strong>Rooklight · Checkmate orbit</strong></a> &nbsp; · &nbsp;
  <a href="assets/astra.mp4"><strong>Atelier Astra · Tap-to-walk &amp; relighting</strong></a><br>
  <img src="assets/compositing.svg" width="304" alt="Pre-rendered art · Composited in real time">
</p>

The games assemble each frame as you play. **[Tilewind 3D](demos/tilewind-3d)** draws a whole town from the camera you steer, and [it needs no 3D hardware](#a-3d-town-on-a-watch-with-no-3d). **Polarity** layers fighter sprites and beam effects over the arena. **Rooklight** places pre-rendered pieces on the board using the actual checkmate position. **[Atelier Astra](demos/atelier-astra)** walks the explorer to tapped ground behind pillars, relights both scene and character with palette swaps, and adds coloured light shafts, rippling water reflections and wrist-tilted prism sheen.

Open a preview for the full-size MP4. I recorded these [projects](#built-with-monkeyjump) in `mj`, with the zoom locked and camera shake off for Polarity.

[Run the demo](#quick-start) · [Share a game as a web page](#share-it-with-someone-who-has-no-watch) · [Watch graphics by example](docs/graphics.md) · [What the watch can do](#what-the-watch-can-do) · [Try a game prompt](#build-a-game-with-a-coding-agent) · [Starwake and more videos](#built-with-monkeyjump) · [Test your app](#using-mj-with-your-app) · [Profile a frame](#profiling-app-code) · [Look for crashes](docs/verify.md) · [Check the accuracy](#how-accurate-is-it)

## Share it with someone who has no watch

```sh
bun src/cli.ts web demos/firebridge out/firebridge.html --build --release
```

That writes a single HTML file with the game inside. Send the file to a friend with a computer, or put it on any web host and send the link. It plays with touch, mouse or keyboard, has sound, and runs at the speed `mj` estimates for the watch. The page can carry your own title, colours and controls, and a link to where people can get the app.

[<img src="assets/web-devtools.webp" alt="Firebridge playing in a browser, paused in a boss fight, with DevTools beside it listing every draw call of the frame and its cost.">](#play-an-app-in-a-browser-mj-web)

Add `--debug` and the page gets its own DevTools, shown here. Pause a frame, point at anything on the watch to find the code that drew it, change it, step through the source, or look at what the app has saved. When something looks wrong, go back to that moment and [save a report](#send-an-agent-what-you-saw-mj-replay) that an agent can play again. That page holds the app's source, so keep it for people you'd show the code to, or add `--no-source`.

[Everything `mj web` can do](#play-an-app-in-a-browser-mj-web) · [Pages made with it: my games, worlds and watch faces](https://sbrown345.github.io/watch-games/)

## Why I built it

<a href="https://github.com/sbrown345/rift-runner"><img src="assets/rift-runner.png" align="right" width="180" alt="Rift Runner in mj. The ship banks left towards a line of green crystals in a canyon at sunset."></a>

[Rift Runner](https://github.com/sbrown345/rift-runner) ran at 40 frames a second in Garmin's simulator. On my wrist it managed 11. To find out whether a change helped, I had to plug in the watch, copy the build, unplug it, play the same stretch of game and plug it back in to collect the log.

I built `mj` so I could play that stretch again with the same inputs after every change. For Rift Runner on the 51 mm fēnix 9 Pro, it predicted **11.6 fps**.

There's no window, so you can run replays in parallel. On a 10-core M4, a 30-second replay of [RayCrawl](demos/raycrawl) takes 4.3 s. Ten at once take 12.5 s and 24 take 32 s, which is 12 minutes of play.

## What the watch can do

The 51 mm fēnix 9 Pro has room for a lot of artwork and very little time to work out where to put it. These [measurements on firmware 7.22 and 8.26](WATCH-PERF.md) shaped the games.

<a href="assets/vitrine.mp4"><picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="assets/vitrine.png">
  <img src="assets/preview/vitrine.png" align="right" width="214" alt="Vitrine. A rotating chest opens. Green outlines reveal the texture strips, then disappear.">
</picture></a>

[Watch Vitrine open the chest (MP4)](assets/vitrine.mp4). Each green outline marks one bitmap draw. As the chest turns, the renderer splits a plank into narrower strips where perspective would stretch the wood grain. [Run it yourself](demos/vitrine#build-and-record), press START to open the lid and tap to toggle the outlines.

- **Graphics have their own memory.** A watch app gets about 764 KiB for code, data and the heap. The watch has a separate [8 MiB graphics pool](WATCH-PERF.md#the-graphics-pool) for bitmap pixels. Garmin's desktop simulator allowed 3 MiB for the same device with SDK 9.3.0. If the watch evicts an image to make room, the next draw has to decode it again.
- **The frame budget runs out long before the watchdog.** The SDK lists 240,000 bytecodes per callback, consistent with [a watchdog test on firmware 6.74](#what-the-probe-runs-found). At 30 fps you have 33 ms for the whole frame. Just 10,000 [simple bytecodes](WATCH-PERF.md#1-calls-have-a-fixed-cost) take about 7 ms. Array access and function calls cost more. [Duat](demos/duat/source/Art.mc) builds its textures a piece at a time during loading and reuses them as you play.
- **You supply the perspective.** Garmin's [AffineTransform](https://developer.garmin.com/connect-iq/api-docs/Toybox/Graphics/AffineTransform.html) moves, scales, rotates and shears an image in two dimensions. It has no 3D perspective transform. [RayCrawl](demos/raycrawl) builds a corridor from vertical slices, making nearby walls taller. [Vitrine](demos/vitrine#how-it-draws) calculates perspective in Monkey C and splits a texture into strips where a single draw would visibly distort it.
- **Drawing continues after your code returns.** In a [watch test](WATCH-PERF.md#the-gpu-draws-behind-the-app), eight screen fills took 19 ms inside `onUpdate` and another 25 ms afterwards. That's why `mj perf` reports `Gpu.afterUpdate` alongside the cost of the drawing calls.

## Quick start

Install [Bun](https://bun.sh/), Java 21 and the [Connect IQ SDK](https://developer.garmin.com/connect-iq/sdk/). Sign in to Garmin's SDK Manager and install the fēnix 9 Pro 51 mm device files. From the repository root, run the following commands.

```sh
bun install
bun src/cli.ts build demos/afterglow --typecheck 3
bun src/cli.ts run demos/afterglow \
  "wait 750ms; press up; wait 700ms; expect view.page == 3; tap 102 250; expect view.scene.strikes == 1; wait 600ms; shot out/boost.png; perf"
```

<a href="assets/afterglow.mp4"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/slipstream.png">
    <img src="assets/preview/slipstream.png" align="right" width="180" alt="Afterglow. The ship banks through a tunnel of rotating gates.">
  </picture></a>

UP wraps from the first scene to **Slipstream**. The tap banks the ship to the left and sends a gold wave down the tunnel. Look for two `"ok":true` results, then open `out/boost.png`. The assertions check the scene and the boost count. The picture lets you check the turn.

[Watch the four-scene tour (MP4)](assets/afterglow.mp4) or [record it yourself](demos/afterglow#build-and-replay) with the same [input script](demos/afterglow/tour.mj).

### Where does a frame go?

The [tunnel renderer](demos/afterglow/source/effects/Slipstream.mc) draws the gates from back to front. It switches to a larger texture as each gate gets closer. Try changing the switch at `if (i == 5)`, then rebuild and replay the same turn. Compare the distant edges in the screenshot and the frame times in `perf`.

In my run of the script above, Afterglow drew 69 frames in 2.59 seconds of simulated watch time. Across the last 60 frames, `perf` attributed 1.31 ms per frame to `Dc.drawBitmap2` and 19.64 ms to `Gpu.afterUpdate`. Timing only the calls inside `onUpdate` would miss most of the work.

These are **simulated times** using the fēnix 9 Pro profile for firmware 8.26. The label `measured` means a [probe](#measuring-the-real-watch-mj-probe) timed that operation on the watch. If the change mostly affects costs marked `estimate`, try it on hardware before drawing conclusions.

## Build a game with a coding agent

[Set up the CLI and skill](#set-up-the-cli-and-coding-agent), then give your agent this prompt in a folder where it can create a new project.

```text
Use the monkeyjump skill and mj new to build Night Bell, a 20-second
Monkey C fighting game for a round fēnix 9 Pro. Draw two clockwork
boxers on a rooftop. Give them brass fists, spring arms and a skyline
that scrolls more slowly than the roof. Use original art.

Tap left to duck a punch, then right to counter. Support UP and DOWN
too. Flash the opponent's glove just before each punch. On a perfect
counter, zoom in on the impact, hold for a beat, throw off sparks and
pull back far enough to see both fighters. Keep the score in view.
Let START restart the bout.

Give the opponent a repeatable opening. Script a miss and a perfect
counter in mj, assert the score after each and record the exchange
as an MP4. Build for release, profile the same exchange with mj perf
and tell me which part of the zoom costs the most. Show me the clip,
the replay commands and the simulated frame times.
```

## The bugs that needed a watch

While building Rift Runner and Sprite Lab, I found that a call to `Sensor.getInfo()` could stall the watch for 75 to 110 ms. At 30 fps, a frame gets about 33 ms. You can spend more than two frames standing still before you draw a single pixel. [The probe](#what-the-probe-runs-found) times the call at 94 ms on firmware 7.22.

Some failures took a second launch to show up. A bad setting survived a restart and crashed the app every time it opened. A test that starts with empty storage will pass forever. The [`relaunch` step](#script-steps) keeps the setting. You can reproduce that failure with a [deliberately broken app](fixtures/hazards/source/HazardApp.mc).

```sh
bun src/cli.ts build fixtures/hazards
bun src/cli.ts run fixtures/hazards "wait 500ms; press enter; wait 500ms; relaunch 300ms"
```

Here, **exit code 2 is the expected result**. START saves the setting. On the second launch, look for `divide by zero` in `HazardApp.onStart`. You get a source line for a crash that happens before the watch draws its first frame.

| What happened on the watch | How to check it with `mj` |
| --- | --- |
| Starting a sound blocked the app for 20 to 240 ms. | Check the audio cost in `perf`. The simulator models one sound source at a time. |
| Filling the screen with a repeating 6 × 3 texture hung the watch. | Replay the scene and check the runtime warning for the source line. |
| Clearing a paletted buffer with `COLOR_TRANSPARENT` painted solid boxes on the watch. | `mj` reproduces the quirk (`-1` maps to `0xFFFFFF`) and warns with the source line ([MJ PalTest](WATCH-PERF.md#settled-by-mj-paltest-firmware-722-2026-12-21)). |
| An audio API needed newer firmware than the watch had. | Run `lint` and replay with `--ciq 5.2.0` to hide newer APIs. |

The fēnix 9 Pro is the watch behind the timing model. Other devices borrow its costs. Use those runs to compare changes, and [check the result on the target watch](#measuring-the-real-watch-mj-probe).

## Built with monkeyjump

### Sorry We Missed You

<img src="assets/graphics/missed-you-relight.webp" alt="A light circles a brick wall with crates and a shutter. The bitmap of numbers stays the same, the palette's colours change, and the wall looks lit from each side in turn.">

A run-and-gun with five missions, five bosses and a very polite machine. The levels are Blender models. Each pixel stores the number of a material, which is a colour and a direction it faces, so an explosion relights a piece of wall with one `setPalette`. [How its graphics work](https://github.com/sbrown345/sorry-we-missed-you#how-the-graphics-work) shows each step, with the models and a frame pulled apart in `mj`'s DevTools.

**[Play it in your browser](https://sbrown345.github.io/watch-games/sorry-we-missed-you/)** · [Clip with sound (MP4, 15 seconds)](assets/missed-you.mp4) · [Source](https://github.com/sbrown345/sorry-we-missed-you)

### A 3D town on a watch with no 3D

<a href="assets/tilewind-3d.mp4"><img src="assets/tilewind-3d-hours.png" alt="Four views of the town: flying past the fountain by day, then walking at golden hour, dusk and night with the lamps lit."></a>

**[Tilewind 3D · Fly over the roofs, then walk until night (MP4, 36 seconds)](assets/tilewind-3d.mp4)**

Walk down any street in [Tilewind 3D](demos/tilewind-3d), or leap and fly onto a roof. There is no set path, but there are five letters to deliver before dawn, one of them to [three pigs with bells on](assets/tilewind-3d-pigs.mp4). Connect IQ has no 3D drawing calls, but it can stretch and shear flat pictures. So the watch cuts each wall into triangles and lays the paving out in strips, every frame, for wherever you stand.

Tap the sky for the next hour. The walls are stored once as plain paint, made in Blender. Each hour adds one sheet of light for the whole town, and the watch multiplies the two. That brings sunset, lamplight and glowing windows without painting the town again for each hour.

It runs on my fēnix 9 Pro. `mj` predicts 12 to 22 fps, depending on how much of the town is in view, and I haven't timed it on the watch. [How it draws a town](demos/tilewind-3d#how-it-draws-a-town) · [Build it](demos/tilewind-3d#build)

### Starwake Grand Prix

<a href="assets/starwake.mp4"><picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="assets/starwake.png">
  <img src="assets/preview/starwake.png" align="right" width="276" alt="Starwake switches from the pre-rendered opening film to gameplay behind the racer and then over its nose.">
</picture></a>

**[Watch the opening film and race with sound (MP4)](assets/starwake.mp4)**

The purple badge marks *Pursuit*, the [opening film](#video-clips-from-bitmap-resources). Blender rendered those frames ahead of time. At 0:17 the badge turns green and the starting lights count down. Now the game projects the road and places the racers as you drive.

The chase camera shows the pack banking into the first tunnel. At 0:25 the view cuts to the nose camera for a drift, a boost and a jump towards the gravity well.

I recorded the film and both races in `mj` and added the badges to the video. [Starwake's source and controls](https://github.com/sbrown345/starwake/tree/main/demos/starwake#driving) are in a separate repo.

<br clear="right">

### Two islands in 3D

<p align="center">
  <a href="assets/oddyssey.mp4"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/oddyssey.png">
    <img src="assets/preview/oddyssey.png" width="39%" alt="Oddyssey. Walk along the river, pan all the way around Twin Harbours and open the island map.">
  </picture></a>
  <a href="assets/sunreef.mp4"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/sunreef.png">
    <img src="assets/preview/sunreef.png" width="39%" alt="Sunreef. A sheep earns a flower crown. The player digs into a cavern and builds a way back up.">
  </picture></a>
</p>

**[Oddyssey · Walk to Twin Harbours (MP4, 49 seconds)](assets/oddyssey.mp4)**

Tap the ground to walk. The camera stays put until you recenter it. At the harbour, the app draws four views and joins them into a panorama you can drag through 360°. The walk ends on the island map.

**[Sunreef · From the meadow to the cavern (MP4, 55 seconds)](assets/sunreef.mp4)**

Dig beneath the sheep, mine a window and try to walk through it. The block below the opening still stops you. Mine that too and you can step inside. I’m still figuring out how to fit walking, aiming and building comfortably on a watch.

### Sprite capacity & watch graphics experiments

<p align="center">
  <a href="assets/firebridge.mp4"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/firebridge.png">
    <img src="assets/preview/firebridge.png" width="39%" alt="Firebridge. An auto-running commando taps to blast fuel barrels, an attack helicopter and a multi-part boss tank on a desert bridge.">
  </picture></a>
  <a href="assets/atelier-lab.mp4"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/atelier-lab.png">
    <img src="assets/preview/atelier-lab.png" width="39%" alt="Atelier Lab. A moonlit pagoda sways across four depth layers, followed by an astrolabe painted from 6,400 custom-font brush strokes with sweeping light.">
  </picture></a>
</p>

**[Firebridge · Tap-to-shoot boss run with sound (MP4)](assets/firebridge.mp4)**

Auto-running run-and-gun sprite-capacity demo you can [build and play here](demos/firebridge). Tap anywhere to lock on and fire 3-round tracer bursts at barrels, crates, helicopters and a 4-part boss tank. Every dynamic sprite stays ≤ 64 × 64 in 16-bit partial-alpha buffers with point-filtered scaling and A/B ping-pong 16 kHz WAV SFX — running at **28.2 fps** (p50 33.8 ms) in `mj` on the fēnix 9 Pro firmware 7.22 profile with 37 KB of app heap.

**[Atelier Lab · Depth parallax &amp; 6,400-stroke painted lighting (MP4)](assets/atelier-lab.mp4)**

[Atelier Lab](demos/atelier-lab) moves four layers of a pagoda scene at different speeds to create depth. Its second study draws 6,400 angled brush marks with an embedded bitmap font. Swapping eight palette entries sweeps light across the astrolabe.

### More game clips

<p align="center">
  <a href="assets/queen.mp4"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/queen.png">
    <img src="assets/preview/queen.png" width="24%" alt="Rooklight. The camera follows the queen taking a pawn, then the knight taking the queen.">
  </picture></a>
  <a href="assets/meridian.mp4"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/meridian.png">
    <img src="assets/preview/meridian.png" width="24%" alt="The Drowned Meridian. Nell leaves a lamplit office for the harbour.">
  </picture></a>
  <a href="assets/mirage2.mp4"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/mirage2.png">
    <img src="assets/preview/mirage2.png" width="24%" alt="Mirage 2. The camera pulls back from a racing car and separates the track into layers.">
  </picture></a>
  <a href="assets/duat.mp4"><picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/duat.png">
    <img src="assets/preview/duat.png" width="24%" alt="Duat. A tomb door slides open and a fireball flies straight at the player.">
  </picture></a>
</p>

[Queen capture](assets/queen.mp4) · [The Drowned Meridian](assets/meridian.mp4) · [Mirage 2](assets/mirage2.mp4) · [Duat](assets/duat.mp4) (MP4)

**Try it here.** Walk behind an orange tree and turn the camera to find the fox in [Bellwake](demos/bellwake). Blast through [Firebridge](demos/firebridge), change the camera in [Mirage 2](demos/mirage2), fly through [Afterglow](demos/afterglow), walk and fly through a Blender valley in [Tilewind](demos/tilewind), wander its village without paths in [Tilewind Town](demos/tilewind-town), walk and fly through real 3D streets in [Tilewind 3D](demos/tilewind-3d), move a lamp around a table of treasure in [Vitrine II](demos/vitrine2), explore the tomb in [Duat](demos/duat) or play [Tic-tac-toe](demos/tictactoe) on [two simulated watches over ANT](#two-watches-over-ant). All ten include source and build instructions.

**Watch graphics.** [Build the three 3D worlds](demos/atelier-astra/README.md#rebuild-the-artwork), [move the cathedral camera](demos/astra-camera), or [compare the lighting techniques](docs/graphics.md).

Some project links below require repository access. All the clips live here.

### Original games & watch faces

| Project | What it is |
| --- | --- |
| [Sorry We Missed You](https://github.com/sbrown345/sorry-we-missed-you) | Run-and-gun across five missions, with levels that explosions relight, replays, and a lesson that teaches the controls. [Play it](https://sbrown345.github.io/watch-games/sorry-we-missed-you/) |
| [Starwake Grand Prix](https://github.com/sbrown345/starwake) | Touch-steered 3D hover racer with 12 league courses, an on-watch course builder, Blender Track Lab, Starwake Radio and a 23 fps opening film |
| [Polarity](https://github.com/sbrown345/polarity) | Six-chapter fighter with swipe attacks, an original score and a narrated intro. [Watch Hana fight Kaiden (MP4)](assets/polarity.mp4) |
| [Rooklight](https://github.com/sbrown345/rooklight) | Play chess against the watch or [a friend over ANT](#two-watches-over-ant). Watch a [queen capture](assets/queen.mp4) or see checkmate from both sides as [White wins](assets/rooklight.mp4) and [Black wins](assets/checkmate.mp4). |
| [The Drowned Meridian](https://github.com/sbrown345/drowned-meridian) | 1937 Azores point-and-click adventure across 14 painted depth-mapped scenes, compiled from a TypeScript scene DSL to watch bytecode, with three endings. [Walk to the harbour (MP4)](assets/meridian.mp4) |
| [Heliopolis](https://github.com/sbrown345/heliopolis) | Golden-city OLED analog watch face with an automated 24-hour pixel lit-time and coverage sweep in `mj` |
| [Rift Runner](https://github.com/sbrown345/rift-runner) | 3D canyon flyer with fixed-point terrain, compass twist steering and the watch benchmark that started `mj` |
| [Sunreef](https://github.com/sbrown345/sunreef) | First-person editable 17×17×10 voxel island prototype with meadow animals. [Dig into the cavern](assets/sunreef.mp4) |
| [Oddyssey](https://github.com/sbrown345/oddyssey) | 3D walking explorer of Scheria with double-buffered timer-sliced scenery and projected sun shadows. [Walk to Twin Harbours](assets/oddyssey.mp4) |

### Classic 90s PC engine ports *(bring your own game data)*

WristQuake and WristDuke each have a separate **Play** build, linked here. Their default builds replay demos.

| Project | What it is |
| --- | --- |
| [WristDoom](https://github.com/sbrown345/wristdoom) | Play all nine maps of Doom’s first episode. **It can run slowly, and aiming while walking still feels awkward.** |
| [WristQuake Play](https://github.com/sbrown345/wristquake#play-e1m1) | Walk, turn and fire in the Slipgate Complex (E1M1). The prototype runs QuakeC translated to Monkey C at build time. |
| [WristWolf](https://github.com/sbrown345/wristwolf) | Explore all ten floors of the Wolfenstein 3-D shareware episode. **I’m still working out the [controls](https://github.com/sbrown345/wristwolf#controls).** |
| [WristDuke Play](https://github.com/sbrown345/wristduke#play-e1l1) | Walk the rooftop in Hollywood Holocaust (E1L1). **Play can feel slow and the controls are rough.** The replay can stutter too. |
| [WristROTT](https://github.com/sbrown345/wristrott) | Fight through the first shareware level of Rise of the Triad, with four-storey walls, floating platforms, jump pads and see-through grates. |
| [WristDark](https://github.com/sbrown345/wristdark) | Search the attic in the 1992 Alone in the Dark demo. Fixed cameras and foreground masks let the 3D characters walk behind furniture. |

[WristDoom](https://github.com/sbrown345/wristdoom) uses a custom BSP renderer and precomputed visibility. I checked it frame by frame against Chocolate Doom. [WristWolf draws the walls one column at a time](https://github.com/sbrown345/wristwolf/blob/main/source/Render.mc).

## Set up the CLI and coding agent

Install [Bun](https://bun.sh/), then clone, link `mj`, and link the skill so coding agents in any folder find it:

```sh
git clone https://github.com/sbrown345/monkeyjump.git
cd monkeyjump
bun install && bun link
mkdir -p ~/.claude/skills ~/.agents/skills
ln -sfn "$PWD/skills/monkeyjump" ~/.claude/skills/monkeyjump
ln -sfn "$PWD/skills/monkeyjump" ~/.agents/skills/monkeyjump
mj doctor
```

`bun link` puts `mj` on your PATH (running this folder's source, so `git pull && bun install` here updates mj for every app). `skills/monkeyjump/` teaches coding agents the build/run/look loop, debugging, tests, watch performance, release builds, USB pushing and keeping secrets; agents using the skills CLI can also install it with `npx skills add sbrown345/monkeyjump`.

The skill's first step runs `mj doctor` and walks the user through the remaining prerequisites: the SDK and device files from Garmin's SDK Manager (which need a Garmin account), Java, and libmtp for pushing to the watch.

### In Docker or CI

This image has Java, Bun, mj and what Garmin's simulator needs. Garmin's SDK, device files and fonts are copied in from your own SDK Manager folder, so install those first ([Quick start](#quick-start)). Save this as `Dockerfile` in an empty folder:

```dockerfile
FROM ubuntu:22.04
RUN apt-get update && apt-get -y install curl unzip git openjdk-21-jre-headless xvfb libwebkit2gtk-4.0-37 libusb-1.0-0 libsecret-1-0 && apt-get clean
RUN curl -fsSL https://bun.sh/install | bash
ENV PATH=/root/.bun/bin:$PATH LANG=C.UTF-8
RUN git clone https://github.com/sbrown345/monkeyjump.git /opt/monkeyjump \
 && cd /opt/monkeyjump && bun install && bun link
COPY --from=ciq . /root/.Garmin/ConnectIQ
```

Build it there, then run mj from your app's folder. On a Mac, Garmin's folder is `$HOME/Library/Application Support/Garmin/ConnectIQ`.

```sh
docker build --build-context ciq="$HOME/.Garmin/ConnectIQ" -t mj-ciq .
docker run --rm -v "$PWD":/app -w /app mj-ciq mj test .
docker run --rm -v "$PWD":/app -w /app mj-ciq sh -c 'mj build . && mj diff bin/App.prg'
```

- **A Linux SDK for `mj diff`.** The SDK that SDK Manager installs on a Mac has the Mac simulator, which can't run in the container. Building and testing with a Mac's SDK copied in hasn't been tried; the image was tested with a Linux SDK.
- **No display needed.** With no `DISPLAY`, mj starts Garmin's simulator under `xvfb-run`.
- **Keep `LANG=C.UTF-8`.** Without a UTF-8 locale, Garmin's simulator prints `°` as `???`, and `mj diff` reports those lines as different.
- **Signing key.** Each fresh container makes its own key. That's fine for tests. Set `CIQ_KEY` to your key's path to sign a build you will push to a watch.
- **amd64 only.** On Apple Silicon, run it under Rosetta (with Colima: `colima start --vm-type vz --vz-rosetta`). A build takes 6–9 s there, against under 1 s on the Mac with the compiler warm. Garmin's Linux simulator also prints three lines of `fixtures/semantics` differently from the one on macOS (`fmt.dBigFloat`, `dbl.toNumberSat` and `loc.lon200`); mj prints the same lines on both.

**Keep the image to yourself.** It holds Garmin's SDK, device files and fonts, and Garmin's licence doesn't let you pass them on, so don't push it to a public registry. monkeyjump itself ships none of them.

## Using mj with your app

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
- **The shared web page's** title, colours and button labels are in `web.json`. A demo without one gets the defaults ([all the settings](#play-an-app-in-a-browser-mj-web)).
- **The watches it runs on** are listed in `manifest.xml` and `manifest-debug.xml`. Try one that isn't listed with `mj build . --device ID --try`. Some demos need features that other watches lack.

To change the art, edit the pictures in `resources/` and keep their size and transparency. The scripts that made a demo's art stay behind, because they only run inside monkeyjump. The command lists them. Keep `LICENSE-monkeyjump` with the copy. Tic-tac-toe needs two watches, and Convex sync can't be copied this way because it includes a server.

**An app you already have.** Run mj in its folder:

```sh
mj build .                                   # debug build, into bin/
mj run . "wait 1s; press enter; wait 1s; shot out/after.png"
mj build . --release                         # release.jungle and bin/release/ if the app has a release.jungle
mj perf bin/release/App.prg "wait 2s" --budget 33.3
```

[Split debug and release builds](skills/monkeyjump/release-build.md) if your app has only one. Keep the `.prg.debug.xml` file beside a release PRG so mj can name source lines.

`mj run` and `mj perf` report `log-budget` when the app prints more than the 128 KB the fēnix 9 Pro keeps. The warning gives the run's UTF-8 byte count, including newlines. The start would be lost on the watch. Use `--no-log-file` to simulate a watch without the app's log file.

**Memory an app can't get back.** Monkey C counts references and never collects a circle of them, so two objects that point at each other stay in memory after the app drops them, with every buffer they hold. mj keeps such memory taken, as Garmin's simulator does, and `mj run` names the circle:

```text
warning [leak] Pip.mShop -> Shop.mTown -> Town.mPip -> Pip: the app dropped these, but they still refer to each other, so 63 KB of app memory and 2231 KB of graphics memory can't be freed until the app closes.
```

[`fixtures/leaks`](fixtures/leaks/source/LeakApp.mc) runs 15 cases against [Garmin's simulator](fixtures/leaks/expected-garmin.txt). A popped view leaks when it holds its delegate and the delegate holds it, or when it keeps `method(:x)` of itself in a field. `weak()`, a field set to null and a stopped timer don't leak. mj looks when a callback has ended, so it can miss a circle built and dropped between two looks if it is made only of Arrays and Dictionaries, and it reports a leak once it reaches 1% of the app's memory.

mj also reports a `hazard` when BufferedBitmaps fill 85% of the graphics pool, and when an app that `suspend` covered kept over half of it. `mj perf` prints the pool's peak, and how much of the app's memory and of the pool leaked.

When a `compress="true"` bitmap takes at least as many bytes as its raw pixels, mj reports a `hazard` at load. It names the resource and both sizes. [MJ Film](WATCH-PERF.md#compresstrue-noise-ends-the-app) crashed drawing noise packed this way. mj still draws compressed images as grey placeholders.

**Another watch.** `mj build` reads the app's manifest: it builds for the fenix 9 Pro when the manifest lists it, otherwise the first watch listed, and says so (`[device] venu3, the first watch in manifest.xml`). Each build writes the watch it was for beside the PRG (`<App>.prg.mj.json`), and `run`, `shot`, `record`, `perf`, `prof`, `lint` and `diff` simulate that watch, so a PRG never runs on a screen it wasn't built for. `--device ID` picks any watch whose device files are installed (Garmin's SDK Manager downloads them; `mj doctor` lists them). What carries over to another watch:

- **Works:** its screen size, shape and colours, fonts, memory limits, touch, API level and firmware gaps, so the app looks and fails as it would there.
- **A guess:** timings. Only the fenix 9 Pro has been measured, so another watch borrows its costs (with WristBench CPU/memory/I/O scaling in `profiles/scaling.json` where outside benchmark noise), and every timing says so (`costsFrom`). Read fps and frame ms as relative: faster or slower than before, not what that watch will show.
- **Not yet:** measured timings for watches other than the fenix 9 Pro. Measuring another watch's own costs needs MJ Probe run on that watch.

## What it does

**Runs the real bytecode.** The loader reads Garmin's `.prg` format and runs all 77 opcodes. Release builds work too: names come from `<app>.prg.debug.xml`, plus an API symbol table taken from a debug build once per SDK. The basic fixture's output matches Garmin's simulator line for line (`fixtures/basic/expected-garmin.txt`).

**Watch time, not Mac time.** Each callback advances a virtual clock by weighted bytecodes plus the cost of every native call. Costs live in `src/sim/profile.ts`, and each one says whether it was measured on the watch or is an estimate. `perf` prints frame times, a per-API breakdown, the slowest source lines, and what share of the frame rests on estimates.

**Watch limits.** 466x466 round RGB565 screen. 240,000-bytecode watchdog per callback, the number from the device's `simulator.json`. 768 KiB SDK watch app limit (the [watch profile](profiles/fenix9pro51mm.json) reports 781,976 bytes available), 50 ms fastest timer, 3 timers, one sensor listener with a period of at least 1 s, one sound source, and any sound playing (an effect, music or a silent clip) slowing the app by about 17%. Missing APIs follow `api.mir` `minSdk` at the chosen `--ciq` level, so `has` checks answer the way an older watch would.

**Drawing.** All Dc calls, anti-aliasing, alpha, blend modes, `BufferedBitmap`, `BitmapTexture` anchored to the shape's bounding box, `AffineTransform` and `drawBitmap2` (sub-rects, tint, bilinear), app bitmaps in palette, RGB565, ARGB1555 and PNG packing, text in the SDK's own TTF and `.cft` bitmap system fonts plus custom `.fnt` font resources, and Garmin-matched `Graphics.fitTextToArea` / `TextArea`. `Menu2`, `CheckboxMenu`, `ActionMenu` (with `View.setActionMenuIndicator`), and `CustomMenu` are drawn and driven like the firmware does it.

**12-25x faster than real time.** Two minutes of Rift Runner's benchmark simulate in under 5 s.

## Script steps

Run them with `mj run app "<steps>"`, with `--json` for machine output.

```
wait 2s                 press enter|up|down|back|light [ms]     hold up 1s (UP held = menu)
tap 233 233             swipe left|right|up|down                drag x0 y0 x1 y1 … [ms]
tilt ax ay az           heading 1.57                            replay accel.csv   (t_ms,ax,ay,az[,heading])
frames 30               until /regex/ [10s]                     shot out.png
menu                    select Run benchmark                    relaunch [1s]
perf                    log                                     storage
suspend [5s]            type what's the weather         sheet out.png [columns]
expect view.mScore == 3 expect [no] [log|storage|notification|warning] /regex/
background              glance [out.png] [1s]           close | open [1s]
sleep | wake            burnin [10m]                    timer start|pause|resume|stop|lap|reset
overdraw 5s [heat.png]   state battery 12        state time 2026-03-29T00:59
```

**Burn-in.** After `sleep`, `burnin 10m` looks at a watch face once a minute and checks the rule in Garmin's AMOLED FAQ, past which the watch turns its screen off. Since the Venu 2 the sleeping face must use less than 10% of the screen's luminance. On the original Venu at most 10% of the pixels may be lit, and none for over 3 minutes. `rule` says which one applied, and `maxConsecutiveMinutes` is reported either way, because a pixel that never changes wears the most. Garmin doesn't publish how it measures luminance: mj averages the weighted sRGB values, which isn't compared with a watch.

<a id="overdraw"></a>**Overdraw.** `overdraw 5s [heat.png]` runs the app for that long and reports, for the screen and each buffer size, how many draw calls had no pixel left in the finished picture, what those calls cost, and the source lines they came from. `depth` is how many times the average visible pixel was painted. `nearlyHidden` counts draws with fewer than 32 pixels left. `heat.png` colours each pixel of the pass that painted the most by how often it was painted (black 0, then blue, green, yellow, red, white 9 or more).

- A pass on the screen is one `onUpdate`. A pass on a buffer runs from one unclipped `dc.clear()` to the next, so a picture built over several callbacks counts as one. A buffer that is never cleared isn't reported.
- On a round watch, the corners of the screen and of screen-sized buffers count as unseen.
- A see-through draw hides nothing and is never counted as hidden.
- The times are the draw calls' own. The bytecode that set them up (transforming vertices, sorting) is extra, so skipping a hidden draw saves more than the report says.

`type TEXT` answers the TextPicker on screen as if the user typed TEXT on the watch's keyboard and accepted it: the picker pops and its delegate gets `onTextEntered(TEXT, changed)`. BACK on a TextPicker pops it and calls `onCancel`. The keyboard itself is the firmware's, so mj draws a placeholder.
`drag` through more than two points is one touch that passes each point in turn (one start, moves, one stop), each leg taking the same share of the time. Events come at the watch's cadence: every `drag.moveInterval` while the point moves, and every `drag.stillInterval` while two points in a row are equal (a finger held still). Each event costs `drag.event` of firmware time, whether or not the app handles `onDrag`, and `perf` lists it under that name. On the fenix 9 Pro that makes a busy frame about 3x longer while the finger moves (WATCH-PERF.md, "Settled by MJ Drag"). `mj lint` warns an app that handles `onDrag` on a touch watch (`drag-cost`).

A `tap` or `drag` that lands on a `Selectable` in the view's layout sends `onSelectable` as the finger lands and lifts, and no `onSelect` or `onTap`, as on the watch. After `WatchUi.configureTouchEvents` switches touch off, a finger already down stays unheard until it lands again.



`storage` prints `Application.Storage`, `storage KEY` one value, and `storage set KEY JSON` and `storage delete KEY` change it from outside the app, as a different process of the app would (`storage set mode "dark"`, `storage set last {"at": 12, "ok": true}`): the app isn't told. A `--storage` or `--seed` file is the same JSON, and can be written and read by hand: a dictionary keyed by ordinary strings is a plain object. Other dictionaries (number keys, number-like strings, keys starting with `$`) are `{"$dict": [[key, value], …]}`, and a Float, Double, Long or Char is boxed as `{"$f": 1.5}`, `{"$d": …}`, `{"$l": "…"}` or `{"$c": …}`.

`sheet out.png [columns]` puts every screenshot the run has taken so far into one picture, each over its file's name, so one image shows a whole flow.

`expect` stops the run with exit code 1 unless something holds, and says what it found instead. `expect view.mScore == 3` compares a value by its path ([Debugging an app](#debugging-an-app)). `expect /regex/` wants a log line that matches, `expect no /regex/` wants none, and `log` can be `storage` (lines of `key=value`), `notification` (`title: subtitle / body`) or `warning`. A script with `expect` steps is a test that needs no code around it.

`relaunch` quits the app (onHide, then onStop) and opens it again with its storage. `suspend` opens another app over it for that long and comes back, as the fenix 9 Pro does when you open an app from the apps shortcut: the view gets onHide and no onStop, timers keep firing but onUpdate doesn't run, and the same instance comes back with onShow, its heap and buffers intact (MJ Hold, probe build f51d88cf3d).

Crashes print in Garmin's format (`Error:`, `Details:`, `Stack:` with file:line), and `mj` exits with code 2.

### Watch state

`state KEY VALUE` changes what the watch reports from then on, and `state` alone prints all of it. `--state 'key=value;key=value'` sets the same keys before launch (repeat the flag, or separate pairs with `;`). Until a run changes them, the values are Garmin's simulator's, so a fixture still matches it.

| Key | Value | Read by |
|---|---|---|
| `time` | `2026-03-29T00:59` (watch-local), `…Z` or `…+02:00`, or epoch seconds | `Time.now`, `today`, `getClockTime`, everything dated. Timers keep counting in watch time |
| `timezone` | an IANA zone, like `Europe/London`; default `UTC` | `getClockTime` (with DST), `Gregorian.info`, `today`, the date complications |
| `location` | `lat,lon` in degrees; also sets `timezone` from it | Weather, sunrise and sunset complications, the GPS fix |
| `gps` | `on` / `off` (default off) | `Position.getInfo`, `enableLocationEvents` (a fix each second), `Activity.Info.currentLocation` |
| `battery`, `batteryInDays`, `charging` | number, number, `on` / `off` | `getSystemStats`, the battery complication |
| `heartRate`, `altitude`, `pressure`, `temperature`, `speed` | numbers (m, Pa, °C, m/s) | `Sensor.Info`, `Activity.Info`, their complications |
| `steps`, `calories`, `floorsClimbed`, `stress`, `respirationRate` | numbers | `ActivityMonitor.Info`, their complications |
| `notifications`, `bodyBattery` | numbers | `DeviceSettings.notificationCount`, their complications |
| `weather` | `on` / `off` (default on); off is a watch with no weather data | every `Weather` call returns null, and so do the weather complications |
| `weather.FIELD` | a number for any `CurrentConditions` field, like `weather.temperature -3` | `getCurrentConditions`, the weather complications |
| `hourly.N.FIELD`, `daily.N.FIELD` | a number for one forecast row (12 hours from the next whole hour, 5 days from today), or `hourly.FIELD` for every row | `getHourlyForecast`, `getDailyForecast`, the forecast and high/low complications |
| `profile.FIELD` | a number for any `UserProfile.Profile` field (`weight` in g, `height` in cm, step lengths in mm), `sleepTime` / `wakeTime` as `23:15` or seconds, and `currentSport` | `UserProfile.getProfile`, `getCurrentSport`, the VO2 max complications |
| `heartRateZones` | six numbers, like `90,110,130,150,170,185` | `UserProfile.getHeartRateZones` |
| `history.SENSOR` | samples newest first, two minutes apart, as `150,140,120`, a `.csv` or `.txt` file of numbers, or `none`. SENSOR is `heartRate`, `stress`, `bodyBattery`, `temperature`, `elevation`, `pressure` or `oxygenSaturation` | that `SensorHistory.get…History` |
| `complication.NAME` | any value, for a complication by type number or label without spaces (`complication.sleepScore 80`) | that complication |
| `watchFace.styleId`, `watchFace.accentColor`, `watchFace.complicationColor`, `watchFace.complication.N` | a style id, a colour (`0xFF0000`) or a complication id, checked against the PRG's watch face table | `WatchFaceConfig.getSettings`; the watch face's delegate gets `onWatchFaceConfigEdited` |

A complication that a watch face subscribed to calls its change callback when a `state` step changes its value. A watch face shows a change at its next redraw: within a second while awake, within a minute after `sleep`. Follow a change with `wait 1s`, or `suspend 1s`, before a `shot`.

## Background services, glances and notifications

A watch app is up to three programs. Beside the app on screen, the watch starts a **background service** for a few seconds at a time and a **glance** in the glance list, each in a process of its own with its own small memory (64 KB each on the fenix 9 Pro, from the device's `compiler.json`) and only the code marked `(:background)` or `(:glance)`. mj runs them the same way: a second VM that loads the PRG up to the offset its header gives for that process, shares the app's `Application.Storage`, properties, phone and clock, and nothing else.

```
background                run the service now: onTemporalEvent, until Background.exit or 30 s
glance [out.png] [1s]     run the glance for that long and save what it drew (its content box)
close                     leave the app (onHide, onStop) and stay out      open [1s]   launch it again
notifications             what the app showed with Notifications, and its wake requests
notification select Open  press an action of the newest notification      notification dismiss
notification open         its default launch action: a closed app starts with the notification's data
```

```sh
mj run fixtures/processes "wait 2s; close; wait 10m; glance out/glance.png; open; expect /^data/"
mj run app --glance "wait 1s; shot out/glance.png; inspect view"   # the glance as the run's own process
mj run app --background "wait 5s; inspect app"                     # the service likewise
```

- **Temporal events fire by themselves.** `Background.registerForTemporalEvent` schedules the service in watch time, and it runs with the app open or closed (`wait 10m` after `close` runs what falls due). An interval under five minutes, or a moment within five minutes of the last event, throws `InvalidBackgroundTimeException`; a moment registered after the app starts is free of that until the next event runs, as the SDK says. The other events (sleep, wake, steps, activity, phone messages) are registered and never fire.
- **The service** gets `AppBase.initialize`, `onStart`, `getServiceDelegate` and `onTemporalEvent`, then runs until `Background.exit(data)` or 30 s, where mj stops it with a warning. Its `println` lines carry `[background]`. The data goes to `onBackgroundData` of the open app, or waits for the next launch and arrives after `onStart`. When it changed storage, the open app gets `onStorageChanged`. `Background.exit` with more than about 8 KB throws `ExitDataSizeLimitException`. A service gets nothing the SDK's `api.mir` marks `disableBackground` (`Toybox.Timer`, `Attention`, `Audio`, most of `WatchUi`): touching one stops it with `Symbol Not Found Error`. Run as the run's own process (`--background`) it is held to the same 30 s, and the run ends with a line saying how it went: `background service: Background.exit after 4784 ms, 13.1 KB of 64.0 KB`, `stopped at the 30 s limit`, or `still running when the script ended`.
- **The glance** gets `getGlanceView`, then `onLayout`, `onShow` and `onUpdate` with a Dc the size of the device's glance content area (`simulator.json`, 359x130 on the fenix 9 Pro). `requestUpdate` and timers work where the device updates glances live, and elsewhere the glance is drawn once. A `getGlanceView` that returns null is the watch's default glance (the app's name), which mj doesn't draw.
- **Code that isn't marked** stops that process with `Illegal Access (Out of Bounds)` and names what to mark. The app runs on, the crash prints under "In the app's background process", and `mj` exits 2.
- **Notifications.** `showNotification` is recorded with its title, sub-title, body, actions and data, and printed as a `notification` line. `notification select` and `notification dismiss` send a `NotificationMessage` to the callback the app gave `registerForNotificationMessages`, at once or when it registers. With the app closed, `notification select` and `notification open` (the launch action every notification has) start it with `{:launchedFromNotification => data}` in `onStart`: the action's data, or the notification's own.
- **Storage is shared and copied.** All three processes read and write one `Application.Storage`, and each `getValue` and `setValue` copies, as serialising does: a dictionary changed after it was stored, or after it was read, isn't in storage until it is stored again.
- **Memory.** Each process has its own limit from the device (64 KB each on the fenix 9 Pro). The running checks sample, so a process's peak is checked once more when it ends. `Background.requestApplicationWake` prints a `wake request` line.

`fixtures/processes` (`test/processes.test.ts`) is one app as all three, with a storage setting for each way it can go wrong.

Not measured on the watch, nor against Garmin's simulator yet:

- The error for unmarked code is the one developers report from the watch. mj's detail line is its own.
- The first event of an interval comes as soon as five minutes since the last event allow, at once when there was none. The SDK docs don't say.
- The service's links are the app's: a connected phone, or LTE it has to bring up itself. Whether the watch lets a background service turn LTE on is unknown.
- Whether the watch calls `onStop` in a service or a glance (mj does), and whether choosing a notification's action starts an app that is already on screen again (mj starts only a closed one).
- A service runs to its end before the app's next event. On the watch the two run at the same time, so mj can't show a race between them over storage: an app that unpairs while the service's request is out, say. A `storage set` between two steps is the nearest thing.
- The error for something the SDK keeps out of the background. mj gives `Symbol Not Found Error`.
- A live request (`--phone`, `--lte`) takes as long in watch time as it took here, which says nothing about the watch's link.
- Costs are the app's. Nothing is known about how fast the service or the glance run.

## Debugging an app

These steps work in `mj run` scripts. Steps are separated by `;` or newlines; a `;` inside a "quoted" argument stays part of its step. If a step fails, the run stops there but still shows what the steps before it returned.

```
timeline on [mem]       timeline off            timeline dump out/t.jsonl
watch view.mScore       unwatch view.mScore     inspect view [depth]
call view.reset 3       checkpoint a [a.json]   restore a | a.json
set view.mScore 10      set view.mSeen[*] 1     until view.mMode == 1 [60s]
break View.mc:42 [if i > 3]                     unbreak View.mc:42 | all
until break [10s]
```

**Setting values.** `set PATH VALUE` writes a field, an array element or a dictionary entry, and `PATH[*]` fills every element of an array or ByteArray. It runs no app code, so a setter's side effects don't happen: use `call` for those. `until PATH OP VALUE` runs the app until the value compares true, or for the timeout (10 s by default), and returns how much watch time passed. Both go in a checkpoint's journal.

**Paths.** `inspect`, `call`, `watch` and breakpoint conditions name values the same way. A path starts at `app`, `view` (the top view), `delegate`, `$` (globals) or a global name such as a module, then adds `.field` and `[index]`: `view.mScore`, `$.gTrace`, `app.mState[2]`, `Util.counter`. Values print as Monkey C-ish text, such as `BasicView{frames=4, lastKey="none", timer=Timer{…}, keys=0}`. Objects show one level of fields unless you give a depth.

**Timeline.** `timeline on` records each callback (label, watch µs, bytecodes), each frame, view pushes, pops and shows, log lines and crashes, all in watch time. `mem` adds the app's memory after each callback, which costs a heap walk each time. A watched path adds an entry each time its value changes, checked after every callback. `mj run --timeline t.jsonl` records the whole run from launch and writes it as JSON lines. Recording is off by default. With it off, 120 s of RayCrawl simulated in a median 4.25 s against 4.30 s before these steps existed (6 runs each, alternated). Recording never changes watch time.

**Frame flame chart.** Run `mj run <prg> '<script>' --trace out/turn.trace.json` and open the JSON in Perfetto or a Chrome trace viewer. The chart uses simulated watch time. Use `--trace-from 3s` to leave out loading.

- **Every frame** is on the Frames lane, split into work (`onUpdate`), present (the base push and any buffered bitmap work after the callback) and floor wait (what is left of `frameMin`). Each frame says whether its work or the frame floor bound it, whether its pixels changed from the frame before, and what asked for it: a `requestUpdate` call and its source line, a view being shown, or a menu.
- **Every callback** is on the Callbacks lane with its bytecode count. A repeating timer that fell due during a long frame and lost ticks gets a "dropped" mark there.
- **Input** gets a span on the Input lane from the press to its delivery, since input waits for the frame. A flow arrow runs from the press to the callback that got it and on to the first frame whose pixels changed. Another runs from each `requestUpdate` to the frame it led to.
- **The slowest 24 frames** (`--trace-frames 8` keeps eight) also carry nested Monkey C calls, native calls and draw calls. Their frame span has draw counts and the full cost breakdown. Draws show whether they target the screen or a buffer, pixels written and clip bounds, and bitmap strips also record their source slice, transform and destination. A native or draw span covers the whole call and lists the cost keys it was priced with. Its category is `measured` when all of them were measured on the watch, `estimate` otherwise. These frames also become screenshot events, the kind Chrome DevTools shows as a filmstrip, and full-size PNGs in `out/turn.trace.json.frames/<frame>.png`, which the command lists.

Every frame's timing, the callbacks, the input and the marks are in the file whatever `--trace-frames` says, because they cost little. Nested spans and screenshots are what grow with the frame count, so a large `--trace-frames` keeps them for every frame.

**Findings.** `--trace`, the `perf` step and `mj perf` list the waste they find over every frame: since launch for `perf`, in the trace for `--trace`. Only kinds that fired are listed, each with a count, its cost, where it happens and a fix:

| Finding | Fires when | Fix |
| --- | --- | --- |
| `unchangedFrames` | a frame drew the same pixels as the one before (not the second draw of a view being shown, which the watch does itself), grouped by what asked for it | the screen keeps nothing, so ask for fewer frames |
| `droppedTicks` | a repeating timer fell due during a long frame and lost ticks | ticks don't queue: keep frames shorter than the period, or count time with `System.getTimer()` |
| `inputLatency` | an input waited longer than one frame floor (`frameMin`) to be delivered; gives p50 and max from press to delivery and to the first changed frame | keep `onUpdate` under `frameMin` minus `framePresent` |
| `redrawnBuffers` | a BufferedBitmap was drawn into and came out with the pixels it had | drawing into a buffer is the expensive path: build it once |
| `repeatedText` | the same `drawText` (text, font, place and colours) ran unchanged for 10 or more frames in a row, counted in work-bound frames only | draw it into a buffer once and `drawBitmap` that, priced from the profile's `Dc.drawText` against `Dc.drawBitmap` and `Dc.bitmapSource` |
| `watchdogHeadroom` | a callback ran half or more of the watchdog's bytecodes, the share `mj test` flags | split the work across callbacks |

Recording them is off unless one of these asks for it, and it never changes watch time. With it on, 120 s of RayCrawl simulated in a median 11.86 s against 11.94 s off (6 runs each, alternated).

**Call.** `call Util.bump 2` runs a method as a callback of its own. The watch time is charged and a crash is caught as for any callback. Arguments are literals: `3`, `1.5` (a Float), `2.5d`, `7l`, `"text"`, `true`, `null`, `:sym`, `[1, 2]`. Nothing redraws until time passes, so follow it with `wait 100ms` before a `shot`.

**Checkpoints.** The simulator is deterministic, so a checkpoint is the storage at launch plus the steps run since launch or the last `relaunch`. `restore` relaunches with that storage and the run's `--ciq` and log-file settings, replays the steps, then reports the watch time and the step count. The log, the screen and the clock come out identical. The journal keeps only the steps that change the run, so `shot`, `inspect` and the other read-only steps don't replay. After `restore` the timeline starts over and records the replay, so it shows the restored run and breakpoint hits count from launch; watches and breakpoints stay set. A checkpoint file works in any session of the same app. `restore` refuses a file holding any step a journal doesn't record, so a checkpoint from someone else can't write files. It also records the options a replay depends on (`--wall-clock`, `--phone`/`--lte`/`--web` routes, `--mic`, `--assume`, `--boost`), and `restore` refuses one made with different ones rather than replaying under the wrong conditions; start the session with the same options. Attach one to a bug report, and `mj run app "restore bug.json"` brings back the state it describes.

**Breakpoints.** A breakpoint is a log-point. It records and moves on, without pausing the app. Each time the first instruction of the line runs, the call stack and the frame's locals go on the timeline, with `self` one level deep. Local names come from `<app>.prg.debug.xml`; a slot it doesn't name shows as `slot3`. A condition is a path, an operator (`==`, `!=`, `<`, `<=`, `>`, `>=`) and a literal, and can use the frame's locals: `break View.mc:42 if i > 3`. `until break` runs to the next hit. A line the compiler folded into another has no code of its own, and `break` names the lines near it that do. Hits past 200 per breakpoint are counted but not recorded. With no breakpoints set, the bytecode loop pays one null check per instruction.

```sh
mj run fixtures/basic "break BasicApp.mc:144; relaunch 100ms; break"
# [    89.1 ms] break source/BasicApp.mc:144 #1 in BasicApp.selfTest: self=BasicApp{} a=7 b=3 ... i=0 ...
```

## Web requests and the phone

Without a flag, the watch has no phone, as before: web requests answer -104 `BLE_CONNECTION_UNAVAILABLE` after 300 ms. Connect one with:

```
mj run app --phone                    # real HTTP: requests reach the network from your Mac
mj run app --web routes.json          # answers from a file, nothing leaves the Mac
mj run app --web routes.json --phone  # the file first, the network for the rest
mj run app --phone --allow-http       # let plain http:// through, e.g. a local dev server
mj run app --lte                      # no phone: the watch's own LTE modem, real HTTP once it's up
mj run app --lte --web routes.json    # over LTE, the file first, the network for the rest
```

In a script, `phone off` takes the phone away mid-run and `phone on` brings it back, as when its Bluetooth drops: `System.getDeviceSettings().phoneConnected` follows, nothing tells the app, and a request still on its way fails with -104. Each request prints a `web` line (method, URL, code, bytes, where the answer came from), goes on the timeline as a `web` entry and into `--json`'s `web` list.

A routes file is a list of routes, or an object with `routes`, `live`, `allowHttp` and `oauth`:

```json
{
  "routes": [
    { "url": "https://api.example.com/items", "json": { "items": [1, 2] } },
    { "url": "https://api.example.com/img/*", "file": "tile.png", "contentType": "image/png" },
    { "url": "https://api.example.com/save", "method": "POST", "status": 201, "text": "ok", "delayMs": 500 }
  ],
  "oauth": { "code": "test-code" }
}
```

`url` matches exactly (with or without the query), or as a prefix when it ends in `*`. The body is `json`, `text`, `base64` or `file` (relative to the routes file). `fail` answers with a Garmin response code such as `-300` instead of a reply, as when the phone or LTE loses a request, and nothing reaches a server. `times` makes a route match only its first N requests, so `{ "url": "https://api.example.com/up", "fail": -300, "times": 2 }` before a route for the same URL fails twice and then answers. `oauth` holds the values the OAuth result page would carry: `makeOAuthRequest` passes them to the `registerForOAuthMessages` callback, renamed by its `resultKeys`.

What follows Garmin's simulator (`fixtures/web`, 69 lines that match it, run against `test/web-server.ts`; `bun test/web-server.ts` serves it while `mj diff fixtures/web/bin/Web.prg` runs):

- **Request encoding.** GET and DELETE put parameters in the query, POST and PUT in the body (URL-encoded unless `Content-Type` is `REQUEST_CONTENT_TYPE_JSON`). Numbers print in their shortest form (`1.0` as `1`), arrays as `[1, two]`, and strings in a JSON body go out unescaped. `encodeURL` follows RFC 3986.
- **Reply decoding.** JSON whole numbers become `Number`, or `Long` past 32 bits, and fractions `Float`. A 404 or 500 still passes its body. An unknown content type gives -400, and invalid JSON gives `null` with code 200.
- **Limits.** JSON, text and form replies over 16,385 bytes fail with -402. A fifth request while four are out fails with -101 *inside* the call and without `:context`, which stops the app if the callback takes three arguments. `cancelAllRequests` answers -1003 inside the call, including requests started from those callbacks.
- **Mistakes.** `options` set to `null` stops the app (Unexpected Type Error, not catchable), whatever the docs say. A header that isn't a String, or a `Content-Type` given as a String, gives -200. A string that isn't a URL gives -300. A server that can't be reached gives 404.
- **Raw-byte requests** (`:body`, or `HTTP_RESPONSE_CONTENT_TYPE_OCTET_STREAM`) follow different rules. Their reply type comes from the server's `Content-Type`, JSON numbers come back as `Float` or `Double`, there's no size limit, and parameters must be Strings (an exception otherwise).
- **HTTPS.** Plain `http://` fails with -1001, as through the phone and in Garmin's simulator by default. Garmin's simulator skips that check for raw-byte requests; mj doesn't.

`mj lint` catches the mistakes it can see in the bytecode: `null` options (`web-null-options`), a header that would give -200 (`web-header`), non-String parameters on a raw-byte request (`web-raw-params`), a callback that takes `:context` and would be called without it (`web-callback-context`), `http://` strings (`web-http`), and `makeImageRequest` going through Garmin's image service (`web-image-service`). It only sees literals at the call; values built elsewhere are left to the run. Replies over the size limit and more than 4 requests at once only show at run time, where mj warns.

What only mj checks, because Garmin's simulator can't:

- `makeImageRequest` downloads the image, shrinks it to `:maxWidth`/`:maxHeight` and reduces it to `:palette` (Floyd-Steinberg unless `IMAGE_DITHERING_NONE`) or to the screen's colours. PNG decodes directly, other formats through macOS `sips`. Garmin's simulator sends image requests to Garmin's image service (`api.gcs.garmin.com`, after a Garmin sign-in), which can't reach a local address, so mj warns about one. For images from a private server, use `makeWebRequest` with `OCTET_STREAM`.
- `openWebPage` logs the page the phone would offer, `transmit` calls `onComplete`, `checkWifiConnection` answers "not available", and `DeviceSettings` shows the phone as connected.

When a reply arrives is an estimate (`web.roundTrip` in `mj profile`, 1 s per request plus 100 µs a byte), not a measurement from the watch.

### LTE

With `--lte` the watch has its own modem and no phone. LTE starts in standby: `checkLteConnection` answers `LTE_CONNECTION_STATUS_STANDBY` and requests fail with -104 until the app calls `Communications.enableConnection({:type => CONNECTION_TYPE_LTE, :updateCallback => …})`. The callback then hears `connected: false` with `LTE_CONNECTION_STATUS_SEARCHING` at once, and `connected: true` after `lte.connect` in `mj profile`. Requests go out over LTE from then on (their `web` lines say `over lte`), and each reply takes `web.roundTrip.lte`. `disableConnection` puts the modem back in standby, and so does five minutes without a web or image request, as the SDK docs say. Without `--lte`, `enableConnection` answers `LTE_CONNECTION_STATUS_OFF`, as before.

Guesses, not measured on the watch: `lte.connect`, `web.roundTrip.lte`, and that a connected phone wins over LTE when both are there.

## Microphone and streamed audio

`Audio.Capture` records from `--mic voice.wav` (any rate, mono or stereo PCM WAV, resampled to the format the app asks for). Without it the microphone hears silence and mj warns. Each `start()` plays the file from its beginning. `onData` gets a ByteArray each time `:windowSize` bytes have been heard, in watch time. With `WINDOW_FILLED_STOP` that first window ends the capture (`onData`, then `onComplete`); with `WINDOW_FILLED_CONTINUE` it carries on until `stop()`, which hands over what was heard since the last window and then calls `onComplete`. It needs the `AudioInput` permission, which `mj lint` checks.

Against a live server whose own delays are real (a bot that takes seconds to answer), add `--wall-clock`: watch time then never runs ahead of the wall clock, so a run lasts as long as it would on the watch and polls see the server's pace. Without it, watch time runs as fast as the Mac allows and a slow server looks slower than it is. It also starts the watch's date and time (`Time.now`, `getClockTime`) at the real time, where runs otherwise start at a fixed date so they repeat. A server that checks timestamps, such as signed requests, needs that.

`Audio.Output.play` takes a `StreamingAudioSource` subclass or a `DynamicAudioSource` as well as a resource. A stream calls `onReadyForData(freeSpace)` when it starts and again each time its buffer falls to half, `append` takes what fits and returns how much, and playback drains the buffer at the format's byte rate (a WAV header in the first bytes counts as the format when there's no `:format`). It stops once `end()` was called and the buffer is empty, and waits, with a note, when it runs dry. `mj record --audio` plays both kinds.

`fixtures/voice` (`test/voice.test.ts`) does all of it in one run: LTE up, a recording uploaded window by window, the reply streamed and played, then played again as a `DynamicAudioSource`.

One recording is measured (8 kHz mono LPCM, `:windowSize` 8000, on a fenix 9 Pro): each `onData` is a WAV file of its own, a 44-byte header and then 16-bit little-endian PCM, and `:windowSize` counts the header, so a window holds 7956 bytes of sound. Strip the headers before joining windows. The rest isn't measured yet, and mj assumes:

- The same layout in other LPCM formats, and a default `:windowSize` of 1 s of audio.
- A stream's `:bufferSize` defaults to 32 KB.
- `isFormatSupported` says yes to LPCM in WAV and Opus in Ogg, and `getSupportedFilters` lists `FILTER_NREC`.
- Opus at run time (capture, streams, dynamic sources) is a gap: mj stops with an error that says so. Opus resources play as before.

## Two watches over ANT

[![White selects a queen move in Rooklight while Black waits on the other simulated watch.](assets/rooklight-ant.png)](assets/rooklight-ant.mp4)

[Watch Scholar’s mate on two watches (42-second MP4)](assets/rooklight-ant.mp4). White hosts a table and Black joins it. Follow the taps and notation as each move reaches the other board. Both watches run the release build of Rooklight in `mj`.

> [!WARNING]
> Multiplayer has only ever run in the simulator. Nobody has tried it on two real watches yet, so expect surprises with pairing, range, dropped messages and timing.

`--peer APP` runs another watch beside the first, and the two share an ANT radio, so apps that talk over `Ant.GenericChannel` can be tested against each other. Repeat it for more watches. A step goes to the first watch unless it starts with the watch's number: `2: press down` presses DOWN on the second. `shot` puts every watch side by side, watch 1 on the left; `2: shot b.png` takes one watch alone. Each watch prints its log lines with its number, and the run fails if any watch crashes.

```sh
mj build demos/tictactoe
T=demos/tictactoe/bin/TicTacToe.prg
mj run $T --peer $T "wait 500ms; press enter; 2: press down; wait 1s; tap 232 243; wait 600ms; 2: tap 163 174; wait 600ms; shot out/ttt.png"
```

`mj record` with `--peer` puts the watches side by side in an animated PNG or MP4. A redraw on any watch adds a frame. Redraws at the same watch time share one frame and count once toward `--frames`. Sound comes from the first watch.

```sh
mj record $T out/ttt.mp4 --peer $T "wait 500ms; press enter; 2: press down; wait 1s; tap 232 243; wait 600ms; 2: tap 163 174; wait 600ms"
```

The watches take turns running 5 ms of watch time, always in the same order, so a run repeats exactly and a message reaches the other watch at most 5 ms late. The radio follows ANT's rules as Garmin documents them, not measurements:

- A master channel (`CHANNEL_TYPE_TX_NOT_RX`) sends once per `messagePeriod` (in 1/32768 s): an acknowledged message if one is queued, else its last broadcast. It then hears `EVENT_TX`, or `EVENT_TRANSFER_TX_COMPLETED` or `_FAILED` for an acknowledged one.
- A slave channel pairs with the first open master on the same network and frequency whose channel ID matches its own, where 0 matches anything. Then `getDeviceConfig` returns the master's ID. Its own messages go back in the master's next slot.
- A slave that finds no master within `searchTimeoutLowPriority` plus `searchTimeoutHighPriority` (units of 2.5 s; ANT's defaults, 2 and 10, when unset) hears `EVENT_RX_SEARCH_TIMEOUT` and then `EVENT_CHANNEL_CLOSED`. A paired slave that misses its master hears `EVENT_RX_FAIL`, and after 8 misses `EVENT_RX_FAIL_GO_TO_SEARCH`.
- A burst arrives whole in the next slot, with `onTransmitComplete`, or with `onTransmitFail` when no slave is listening.

Without `--peer`, a channel reaches no one, and the simulator warns once. Real sensors, encryption and shared channels aren't simulated, and `relaunch`, `checkpoint` and `restore` don't work yet in a run with peers.

## Video clips from bitmap resources

**For smooth full-screen motion, start with palette images.** At 23 fps each picture has about 43 ms. In [MJ Film's silent test](skills/monkeyjump/perf.md#loading-bitmaps) on the 51 mm fēnix 9 Pro with firmware 7.22, loading and drawing a new 233 × 233 photo-like image took 25 ms with `automaticPalette="true"` and 54 ms with `packingFormat="jpg"`. A 466 × 466 palette image took 64 ms.

[Starwake's opening film](#starwake-grand-prix) starts with 17 full-size pictures, then doubles 233 × 233 pictures with `Dc.drawScaledBitmap`. The player draws the first 45 pictures behind a cover to pay the decode cost before playback. It loads ahead as the film plays and draws the title separately at full resolution. See the [playback loop](skills/monkeyjump/perf.md#video-and-other-timed-pictures) and [Film Lab's watch runs](https://github.com/sbrown345/starwake/tree/main/demos/film-lab#seventh-watch-run).

**For a longer clip in a small package, try JPEG.** The [size comparisons below](#expected-sizes) use smaller pictures at 10 fps. Time a busy scene on the watch before picking the rate. Keep the aspect ratio, fill any margins with black and use elapsed time to skip ahead after a late redraw. You can play a separate mono Opus track with `Audio.Output.play`.

Monkeyjump decodes Garmin-packed JPEGs, including full-screen resources and optional alpha masks. To capture a 20-second clip with FFmpeg, run `mj record Clip.prg clip.mp4 "wait 20s" --frames 1200 --fps 60`. The frame limit counts app redraws. The MP4 rate controls how often the recording samples those redraws. Raising it preserves fast updates and leaves slow frames on screen for their original duration.

Use `mj profile` to check the source of `Resource.decodeJpeg`. On the 51 mm fēnix 9 Pro, MJ Film measured first draws in six packings at five sizes, and the profile prices each by its pixels and stored bytes ([what a first draw costs](WATCH-PERF.md#what-a-first-draw-costs)). Check the actual cadence and audio sync on the watch.

### Expected sizes

These builds use Connect IQ SDK 9.3.0 for the fenix 9 Pro. Each sample contains 200 frames at 232 × 168 and 10 fps. The PRGs include the player and a 32 kbps mono Opus soundtrack. The Monkey Motion column measures the video-only `.mm` file, encoded at compression 5 and quality 3.

| 20-second sample | JPEG PRG | PNG PRG | Monkey Motion video |
| --- | ---: | ---: | ---: |
| *The Hitch-Hiker*, 10:30, grayscale | 0.98 MB | 5.88 MB | 2.26 MB |
| *Popeye the Sailor Meets Sindbad the Sailor*, 5:00, colour | 1.72 MB | 17.73 MB | 6.05 MB |

The Popeye excerpt has textured backgrounds and moving detail. It used more space than the grayscale film excerpt in all three formats. A flat-colour cartoon with a still background may be much smaller. Measure a quiet shot and a busy one at your target size before sizing a whole clip. [Film source](https://www.loc.gov/item/2023602025/) · [Cartoon source](https://www.loc.gov/item/2023602008/)

A two-minute section of *The Hitch-Hiker* starting at 10:30 built to 7.66 MB with JPEG and Opus. At that rate, a 24 MB budget holds about six minutes. At the sampled Popeye rate, it holds about four and a half minutes. The 24 MB budget is a planning figure based on sideload tests. The available space depends on the apps already on the watch. [Watch storage measurements](WATCH-PERF.md#open-questions)

### Other ways to draw the picture

- Use PNG for crisp text, flat colours, or pixels you need to preserve exactly. Measure the size on your art first.
- Use Garmin's Monkey Motion encoder to package a clip as an `AnimationLayer` on a supported device. Repeated backgrounds and small changes between frames can help it compress. Monkeyjump currently supports the bitmap-frame player described above. Use Garmin's simulator or the watch to play a native animation layer; in mj, `WatchUi has :AnimationLayer` answers false, so the app's fallback runs. [Monkey Motion reference](https://developer.garmin.com/connect-iq/reference-guides/monkey-motion-reference/)
- If you control the cartoon's art, keep the background and moving characters as separate bitmaps. Draw or move them in Monkey C. This lets the app reuse the art across scenes and store only the motion and pose changes.

## Commands

| Command | Use |
| --- | --- |
| `mj new <dir> --from DEMO [--name N]` | copy a demo as [your own app](#using-mj-with-your-app), with a new name and app IDs |
| `mj new <dir> [--name N] [--type T] [--device ID,ID]` | scaffold a `watchapp`, `watchface`, `datafield`, or `glance` with debug/release jungles, `DIAGNOSTICS`, starter `perf.json`, and `AGENTS.md` |
| `mj build [dir] [--release] [--cold] [--device ID] [--try] [--jungle F] [--out F.prg]` | compile; errors as `file:line`. `--jungle` picks a jungle file other than `monkey.jungle` and `--out` where the PRG goes, so a release build can have its own `release.jungle`, manifest and app ID. `--try` compiles for an installed `--device` not yet listed in `manifest.xml`. When monkeyc stops with "A critical error has occurred", the build lists any `new X({ :key => value }) has :member` line, a form that crashes Garmin's compiler. After the first build the compiler stays loaded (0.2–0.6 s a build against 1.2–3 s cold); `--cold` or `MJ_WARM=0` turns that off |
| `mj run / shot / perf <prg\|dir> [script]` | run headless; `--timeline t.jsonl` writes the run's timeline, `--trace t.json` a [Chrome trace](#debugging-an-app), `--assume Fn=1ms` a [what-if](#profiling-app-code). A directory runs the newest `.prg` in its `bin/` without building, and mj warns (`[stale]`) when a source file is newer than it; `--build` compiles first. `--storage s.json` keeps `Application.Storage` in a file across runs, and `--seed s.json` only reads one. `--state`, `--web`, `--activity` (CSV/GPX), `--ble` (scripted BLE peripheral), `--peer` (ANT peers), `--glance`, and `--background` drive watch state, services, sensors, and other processes. Crashes exit 2; calling a Toybox API that mj doesn't implement prints `Not Implemented in mj` and exits 4 |
| `mj prof <prg\|dir> [script]` | count and price every executed bytecode and native charge by function, source line or opcode |
| `mj record <prg\|dir> <out.png\|out.mp4> [script]` | capture up to `--frames N` app frames (default 600). `--from 9s` starts the recording at that watch time, and `--sheet out/sheet.png` also writes a single contact-sheet PNG. `.png`: an animated PNG (identical frames merged); `--audio` adds the app's sound as a `.wav` and a `.html` page that plays both. `.mp4`: set the video frame rate with `--fps N` (1 to 240, default 30). Use `--fps 60` to capture faster animation. The rate changes only how often the video samples the screen. Watch time and sound stay the same. MP4 with sound requires ffmpeg (`nix shell nixpkgs#ffmpeg -c mj record …` when it isn't installed; without it you get the PNG, WAV and page). The sound is every `Audio.Output` clip (WAV resources, 8 or 16-bit PCM; one source at a time, so a new clip cuts the last off) and every `Attention.playTone`, silent when the profile's `deviceSettings.tones` is false, as on the fenix 9 Pro. The built-in `TONE_*` sounds are stand-ins: Garmin doesn't publish them. AGENTS.md asks agents to attach recordings and screenshots as evidence |
| `mj web <prg\|dir> <out.html> [script]` | export the app as [one web page](#play-an-app-in-a-browser-mj-web) that plays it in a browser |
| `mj replay <report.zip> [script] [--app dir] [--at 3s] [--draws]` | play [a report from a page's DevTools](#send-an-agent-what-you-saw-mj-replay) again to the same frame, then run steps there. `--app` gives the same inputs to a new build |
| `mj lint <prg\|dir> [--ciq X]` | [release prints, slow frame calls, stack and loop checks](#stack-and-loop-checks), API levels and watch hazards |
| `mj disasm <prg> [--fn name]` | bytecode with source lines |
| `mj has <Scope.member> \| --app <prg\|dir>` | whether a Toybox member (or every Toybox API an app's PRG calls) is in the SDK, on the target watch, and implemented, approximated/stubbed, or missing in mj: [Is it in the SDK, on the watch, in mj?](#is-it-in-the-sdk-on-the-watch-in-mj-mj-has) |
| `mj diff <prg> [--secs N] [--show] [--garmin-from F] [--json]` | same app in Garmin's simulator via `monkeydo` (started as `ConnectIQ.app` on macOS, the SDK's `bin/simulator` on Linux, inside a podman container with no window when the system lacks its old WebKit); compares println output. `--show` prints compared lines even when identical, and `--garmin-from F` re-checks against a saved `--json` or text transcript without relaunching Garmin's simulator. Checks the VM, not timing. Exit 0 identical, 1 a line differs, 3 one side printed more (`prefix-match`), 4 Garmin printed nothing |
| `mj test [dir] [--filter re] [--jobs N]` | builds with `--unit-test` and runs every `(:test)` function, each in a fresh simulator, spread over all CPU cores. Verdicts as Garmin's runner (`monkeydo -t`): returning false is FAIL; a failed assert or any crash is ERROR, with the assert message, source line, log lines and watch time. Exit 1 on any failure. monkey-react's 11 MinApp tests run in 0.7 s |
| `mj verify <prg\|dir> [--secs 30] [--depth N] [--walk 40] [--spec F] [--actions "a;b"] [--seed N] [--jobs N] [--out F.json] [--json]` | plays the app by itself, looking for an input order that [crashes it or breaks a rule](#look-for-a-crash-in-every-input-order-mj-verify). Exit 1 when it finds one |
| `mj profile [--device ID]` | hardware summary (screen, buttons, touch, display, timing tier) and the cost table with where each number came from |
| `mj similar <deviceId>` | find the closest installed watch when a target device isn't downloaded in Garmin's SDK Manager yet |
| `mj device wait\|ls\|push\|put\|pull\|logs\|crashes\|installed` | the watch over USB (MTP); `put <file> <dir> [name]` copies any file, e.g. an MP3 to `Music` |
| `mj probe build\|push\|read\|compare\|sim\|cards` | measure the real watch and feed the numbers back |
| `mj probe risky build\|push`, `mj probe read-risky` | crash-on-purpose limit tests, run by hand |

### Play an app in a browser: `mj web`

`mj web Game.prg game.html` writes one self-contained HTML file with the PRG and mj's simulator in it. Open it from disk, or put it on any web host (GitHub Pages, itch.io, Netlify). It runs the PRG's real bytecode at the speed `mj` estimates for the watch, on any computer fast enough to simulate it. Given an app's folder, it takes the newest build, or with `--release` the newest release build. A plain page is about 1.3 MB plus the PRG.

- **Input.** Tap, hold, drag and swipe the screen, press the on-screen buttons, or use the keyboard: the up and down arrows for UP and DOWN, `Enter`, `Space` or `Ctrl` for START, `Esc` or `Backspace` for BACK, `L` for LIGHT, and a held UP for the menu. How far and how long separates a tap from a hold, a drag or a swipe is a guess; the watch's limits aren't measured. A held DOWN stays in the app, where the watch would open its own shortcut.
- **State.** `Application.Storage` is kept in the visitor's browser. The clock and time zone are the visitor's, unless `--state` sets them. `--seed` gives a first visit its storage, and `--ciq` works as for `run`.
- **Controls.** The page can't tell what an app does with a button, so name it: `--controls "up=Jump, hold up=Pause, start=Fire, touch=Hold a side to run"`. `Hold: Menu` appears by itself when the app has an `onMenu`. Each action goes on its button, above the button's name and key, and the `touch` one goes under the watch. On a touch watch the left and right arrow keys hold the sides of the screen. An action can also belong to a part of the screen: `left`, `right`, `top` or `bottom`. The page writes it on that edge of the watch. It fades once its key has been used, and on a phone it goes after the first touch.
- **Icons on the controls.** `"icons"` in `web.json` puts a picture beside a control's name: `"icons": { "down": "art/grenade.png", "start": "art/swap.svg" }`. It takes `light`, `up`, `down`, `start`, `back`, `left`, `right`, `top` and `bottom`, and PNG, SVG, WebP, GIF or JPEG files in the app's folder, up to 100 KB each. They are drawn about 22 pixels high.
- **Keys of your own.** `"keys"` in `web.json` maps the keyboard to the screen and the buttons, so nobody needs a mouse: `"keys": { "a": "left", "d": "right", "w": "top", "s": "bottom", "j": "up", "k": "down" }`.
  - A key puts the finger on `left`, `right`, `top`, `bottom`, `middle` or an exact spot such as `"20% 70%"`, or presses `light`, `up`, `down`, `start` or `back`. `swipe left` (or `right`, `up`, `down`) swipes. `tap left` touches and lets go at once, for an app that acts on a tap: with plain `left` the tap only counts when the key comes up. `"controls"` can name a swipe too, such as `"swipe left": "Beam"`. Name a key by its character, or `space`, `enter`, `shift`, `backspace`, `up arrow` and so on.
  - The watch feels one finger, so two sides held together touch the corner between them. The finger is lifted and put down again each time, never slid.
  - Your keys win over the page's own, such as `L` for LIGHT and `E` for Expand. With letters in the list, `Ctrl` stops being START, because the browser closes the tab on `Ctrl` and `W`.
  - `W` `A` `S` `D` can't be both keys and the tilt.
- **The keyboard on the page.** A drawing of the whole keyboard shows what each key does, with your `"controls"` names and icons, and the keys light up as you press them. It shows by itself where the page is tall enough (1130 pixels) for a watch of full size above it. In a smaller window a **Show the keyboard** button brings it up and shrinks the watch to make room, and the browser remembers that choice. Touch screens and watch faces don't get it, and it waits for the button on an app without `"controls"` or `"keys"`.
- **Loading.** A ring on the watch's screen shows how much of the page has arrived, then spins until the app draws. If the download breaks off, the page says so.
- **A big app opens faster in two files.** `--split` puts the app in a `.zip` beside the page, so the page is about 1.2 MB and opens at once, and the ring follows the rest. In desktop Chromium the 31 MB page of a hover racer showed nothing for 1.1 s after a click while GitHub Pages prepared it. Host both files together: a browser won't let a page opened from disk read the second one. The `.zip`'s address changes only when the app does, so the browser keeps it and a second visit doesn't download it again.
- **Icon.** The app's launcher icon sits beside the title and on the browser tab.
- **Size and shape.** The page lays itself out for the watch it was exported for (`--device`): its screen's size and shape, and only the buttons it has. The Expand button, or `E`, fills the window with the screen, and Full screen, or `F`, the whole display. In full screen the browser keeps `Esc` for itself, so use `Backspace` for Back.
- **On a phone.** Held upright, the watch fills the width with the buttons under your thumbs. On its side, they sit left and right of the watch. The rest is behind the **⋮** button: volume, screenshot, recording, Simulate, the second watch and your links.
  - Two thumbs can hold two buttons, and one can slide between UP, DOWN and START without lifting. A slide never presses BACK.
  - An app's `Attention.vibrate` shakes the phone (not on an iPhone, whose browsers can't), and the screen stays on until 10 minutes after the last touch.
  - An iPhone has no full screen for web pages. The menu there suggests **Add to Home Screen**, which opens the page without the browser's bars.
  - Tilting, the share sheet and keeping the screen on need an `https` address.
- **Several watches to choose from.** `--device fenix9pro51mm,venu3s,fenix7x` builds the app's folder for each and puts a menu above the watch. Each has its own build, screen, buttons and fonts, so this also shows how a layout holds up on another screen. Picking one starts the app again, and each keeps its own saved data. `#watch=venu3s` at the end of the address opens on that watch. A watch adds its PRG and fonts to the page: about 0.7 MB for Firebridge. `--try` builds for a watch that `manifest.xml` doesn't list. Only the fenix 9 Pro has been measured, so the speed on any other watch is a guess.
- **Two watches.** An app with the `Ant` permission gets a **Second watch** button, so you can play both sides of [a game over ANT](#two-watches-over-ant) on one page. `--watches 2`, or `"watches": 2` in `web.json`, opens with both. The keyboard goes to the watch you last touched, or press `1` or `2`. A phone held upright shows one watch at a time. Each keeps its own storage, and the sound is the chosen watch's. Both watches are in the same browser, so two people can't play from two computers. **Nobody has tried ANT multiplayer on two real watches yet**, and the page says so.
- **Restart.** The round arrow at the top closes the app and opens it again, with what it saved. **Erase and start over** then clears that too. On a phone it is in the **⋮** menu. With two watches it restarts the one you last touched.
- **Pictures and clips.** The camera button, or `P`, saves the watch as a 1080 × 1080 PNG. The button beside it, or `R`, records a clip with sound, up to 2 min 20 s, which is X's limit for a free account. On a phone both open the share sheet. Clips are MP4 where the browser can record it, else WebM. X asks for MP4 with AAC sound, and the page says when the browser recorded something else.
- **Tilt.** For an app that reads the accelerometer, `--tilt`, or `"tilt": true` in `web.json`, puts a small watch between Start and Back. Drag it to tilt the watch, or hold `W` `A` `S` `D`, and let go to lay it flat again. On a phone, **Tilt with the phone** uses its motion sensor and compass, which browsers allow only on an `https` page. Without `--tilt` the page has no tilt control, and `mj web` tells you that the app could use one. DevTools always has one, in Sensors. Tilt lags as it does on the watch: `Sensor.getInfo()` stalls the frame for as long as it did there, and `registerSensorDataListener` delivers a second's samples at once, so the app learns of a movement up to a second late. The tilt has mj's axes: `+x` at 3 o'clock, `+y` at 12. Nobody has checked their signs on the watch.
- **Gamepad.** A is START, B is BACK, X is LIGHT and Y opens the menu. The d-pad presses UP and DOWN and holds the sides of the screen. The left stick tilts the watch, or doubles as the d-pad on a page without a tilt control. With two watches and two gamepads, each plays its own.
- **Simulate: the watch's sensors.** Every page, with or without DevTools, has a **Simulate** button when the app reads something it can set: time, time zone, battery, heart rate, steps, GPS position, speed, heading, altitude, weather and its forecast, the user's profile and heart rate zones, sensor history, complications, and a watch face's own style and colours. It lists only what the app uses. A data field can also play a GPX or CSV file of an activity, as `--activity` does. **Use my location** asks the browser for the visitor's position. With GPS on and a speed set, the watch travels along its heading.
- **Simulate: web requests.** The same panel lists each request an app makes and lets you write the reply: an address (end it with `*` to match everything that starts that way), a status or a watch error such as `-300`, a delay, and JSON or text. **Mock** beside a request starts from it. The browser remembers your mocks, and **Copy as routes.json** gives you the file for `mj --web`.
  - `--web routes.json`, or `"web": "routes.json"` in `web.json`, puts [canned replies](#web-requests-and-the-phone) in the page. Anyone with the page can read them, so leave out keys and private data. What `web.json` names has to be in the app's folder, so exporting someone else's app can't pick up your files.
  - `--phone` lets the page send the other requests over the visitor's network, and the panel has a switch for it. A browser allows that only for servers that accept requests from web pages (CORS).
  - With neither, the page starts with no phone connected, and requests fail with -104 as they do on the watch.
- **Sound.** `Audio.Output` clips play after the first touch or key, as browsers require. The slider at the top, or the `-` and `+` keys, set the volume, and the button beside it, or `M`, mutes it. The volume starts at half, and the browser remembers it. Tones are silent when they are on the watch.
- **Microphone.** `--mic voice.wav` puts a recording in the page, and `Audio.Capture` hears it [as it does in `mj run`](#microphone-and-streamed-audio), from the beginning at each `start()`. The page never asks for the visitor's microphone. Without `--mic` the app records silence, and `mj web` says so. The whole WAV goes in as it is, tags included, and anyone with the page can take it out.
- **Where to get it.** The page links to the watch in Garmin's shop. `--get https://apps.garmin.com/…` adds a button to the app itself, in the Connect IQ store, on GitHub or anywhere else.
- **Your own page.** Put a `web.json` in the app's folder and `mj web` uses it each time (`--page FILE` names another one, and a flag beats the file). Every setting is optional:

  ```json
  {
    "title": "Firebridge",
    "about": "A run-and-gun over a desert bridge.",
    "controls": { "up": "Jump", "hold up": "Pause", "start": "Fire", "touch": "Tap to shoot", "right": "Run" },
    "icons": { "start": "art/fire.png" },
    "keys": { "d": "right", "j": "start" },
    "get": "https://github.com/you/firebridge",
    "watch": "https://www.garmin.com/…",
    "links": [{ "text": "Made by me", "url": "https://example.com" }],
    "background": "#17110f",
    "accent": "#ff8a3d",
    "watches": 1,
    "tilt": true,
    "webmcp": false,
    "devtools": "devtools.js",
    "web": "routes.json",
    "url": "https://example.com/firebridge/"
  }
  ```

  `about` is also the text of the link preview. `"watch": false` drops the shop link. Text turns dark on a light background. Controls for buttons a watch lacks are left out when you export for it. `"tilt": true` is an error for an app that doesn't read the accelerometer.
- **AI agents (WebMCP).** `--webmcp`, or `"webmcp": true` in `web.json`, lets an agent in the browser play through named tools instead of guessing at the page: `watch_status`, `press_button`, `touch_screen`, `wait`, `restart` and `simulate`. The watch's clock stands still between an agent's calls, so it has time to think, and any key or click of yours takes over. `--debug` turns this on and adds `evaluate`, `frame_draws`, `slow_frames`, `read_source`, `break_at` (with a condition), `watch_values`, `step`, `go_back` and `bug_report`; `--no-webmcp` or `"webmcp": false` leaves it out. [WebMCP](https://github.com/webmachinelearning/webmcp) is a draft that browsers don't have on by default yet. The page registers with `window.toolManager`, the draft's current name, or `document.modelContext`, which Chromium 159 has behind a flag. An agent that drives a browser some other way can call the same tools now: `await window.mj.press_button({ button: "enter" })`.
- **Sharing a link.** X and most chat apps don't host HTML, so host the page and post its address. `--url https://example.com/game/` adds the tags for a link preview and writes its picture, `game.png`, beside the page. The picture is the screen after `script`: `mj web demos/firebridge out/firebridge.html "wait 12s" --url https://example.com/firebridge.html`. `--name` sets the title.
- **DevTools.** `--debug` adds a DevTools button, for seeing how an app makes its picture. The panel opens on the right of a wide window, and at the bottom of a portrait one. Dock it to the other side and it stays there next time. On a phone it is a sheet: drag its handle to size it, or tap the handle to fill the screen and to bring the watch back. One tap edits a value, and two fingers zoom the timeline and the layers:
  - **Elements** lists every draw call of the frame under the function that made it. Point at something on the watch to find its call, change the call's numbers or colour, or untick it to see the frame without it.
  - **Console** shows what the app prints, and reads, sets and calls its objects by path (`view.mLevel = 3`).
  - **Sources** has the code with each line's drawing cost, and breakpoints. A stopped frame steps forwards and backwards (F10, F11), and the watch shows the picture so far.
    - A breakpoint can have a **condition**, such as `i > 3 && mFoes.size() > 0`, and then stops only when it is true as the line is about to run. The list says how often each line was reached, and why a condition couldn't be read. Conditions and pinned values read locals, fields, lists, sums and comparisons. They can't call the app's methods, because that could change the app.
    - **Watch** pins values. They update while the app plays, and while it is stopped each shows what it was at that very line. Under **Variables**, an object or a list shows what is in it once the callback has ended. While the app plays there are no locals, so a pinned name has to be in the open view, or have its path: `view.mScene.mHeroX`.
  - **Performance** starts with a timeline of the last 4,000 to 5,000 frames, with what the player did above them. Scroll to zoom and drag to move. **The slowest** lists the worst stutters, with what each spent over the usual frame. A timer or key callback that ran just before a frame, and held it up, counts as part of it. Click one, then **Go back to this frame**, and the recording plays up to it, with its draw calls and a flame chart of its functions. The later frames stay in the timeline until you play on.
  - **Memory** and **Layers** show the app's memory, every bitmap in graphics memory, and the frame pulled apart in 3D.
    - Memory starts with how much of the app's memory is in use, its peak and the limit. Two lists split it by what holds it (the code, `view.mLevel`, `app`) and by type, such as 40 `Foe` objects. Anything reachable two ways counts once, under its shortest path. `leaked` is what [the app can't get back](#using-mj-with-your-app), with the circle that keeps it. Click a row to see what is in it: a path opens that object, and a type lists each one, largest first. Double-click or tap a value to change it. Sizes are mj's estimates, the same ones `System.getSystemStats()` answers with.
    - Click a picture in Memory that has a palette. Point at a colour to see which pixels use it, or at a pixel for its number. It keeps up while the app plays, so you can watch `setPalette` recolour the picture. **Show the stored numbers** gives each number its own bright colour.
  - **Application** has the app's live objects, and what the watch does to it from outside:
    - Open another app over it and come back, to check `onHide` and `onShow`.
    - Run its background service now. Each run is listed with how it ended, its time, its memory and what it handed back. A service here gets [mocked replies](#web-requests-and-the-phone) only, because it runs to its end at once.
    - Answer its notifications, also after the app has closed.
    - Start, pause, lap and reset a data field's activity timer.
  - **Storage** has a table for each place an app keeps data: `Application.Storage`, `Application.Properties` (the settings people change in Garmin Connect) and the object store of old apps, `AppBase.setProperty()`. Change or delete a value, add one to `Application.Storage`, clear it all, copy it as JSON for `--seed`, or restart the app with it. Changing a setting calls `onSettingsChanged()`, as Garmin Connect does.
  - **Sensors** has a 3D watch to turn, with set positions such as *Held up to read*, an angle for each axis, and the `x y z` the app reads. The watch stays where you leave it. A **compass** beside it sets the heading, for `Sensor.Info`, `Position.Info` and `Activity.Info`. **Play a recorded movement** takes the CSV file that the `replay` step does. The Simulate panel's values are here too, and the Simulate button opens this tab.
  - **Network** lists the app's web requests, with the phone switch and the mocks. It appears when the app uses the web.
  - **Recorder** keeps every input since the app opened. Click a picture or an input to go back to it, or **Back a frame**, and play on from there. **The launch before** brings back a run that crashed. It gets there by playing the recording again from the start. In desktop Chromium three minutes of Firebridge took 4.5 s, so a long session is slow to go back in.
  - **Tests** runs the app's `(:test)` functions, each in a fresh simulator as `mj test` does, and links a failure to its line. The tests are in the page when you export the app's folder. `--tests` turns DevTools on and runs them as soon as the page opens.
  - **Checks** lists what [`mj lint`](#stack-and-loop-checks) found in the build, each with a link to its line. For a watch face on an AMOLED watch it also checks **burn-in**: a copy of the face sleeps for 10 minutes, an hour or a day, and the parts that stayed lit for over 3 minutes in a row are marked in red. The face you are playing carries on undisturbed. [The rule](#script-steps) depends on the watch.

  - **Your app's own tabs** come first in the bar. See [below](#give-devtools-a-tab-of-your-own).

  The bar pauses the app (F8), draws one frame (F9) and slows the watch down. With `--debug` or `--tests` the page holds the app's whole source, so don't publish it unless the source is public. `--debug --no-source` makes a page to publish: the code, the tests, the lint findings and the app's own tabs stay out, and the rest of DevTools works. Export a release build with it, which cuts the names of functions and fields. File names, line numbers and local variable names stay in. Sources needs the code still on this disk, and for a release build the `.debug.xml` the compiler wrote beside the PRG.
- **Garmin's fonts stay out.** [Garmin's SDK licence](https://developer.garmin.com/downloads/connect-iq/sdks/agreement.html) forbids hosting its files, so text in a Garmin font is drawn in Roboto, scaled to the same line height and digit width. `--garmin-fonts` keeps the originals, for a page you don't publish. The page does hold the device's facts and the names and numbers of the public Toybox API, but not the SDK's declarations.
- **What the page leaves out.** Source paths, line numbers and your signature are cut from the PRG. Its symbol names stay in a debug build, so export a release build to hide them. Anyone with the page can extract the PRG and its images and sounds.
- **Licences.** The page ends with the licences of the software and the font in it. Keep them there when you host it.
- **Not in a page.** ANT sensors, BLE, the visitor's own microphone, the watch's own LTE and a companion phone app.
- **App types.** A watch app, a watch face and a data field all run.
  - A **watch face** is redrawn every second, with a button to put it to sleep. Asleep, it is redrawn every minute until you wake it with the button, a key or a tap.
  - For a **data field**, START runs and pauses the activity and BACK marks a lap, as in an activity on the watch. If no speed is set, starting turns GPS on and sets 2.8 m/s, a slow run, so distance grows.
  - An app with a **glance** gets a Glance button. START or a tap opens the app from it.
  - A **background service** runs when its temporal event falls due, while the page is open and the app hasn't closed.

### Give DevTools a tab of your own

The watch shows one small part of a game. A tab of your own can show all of it: the whole map with the player and the enemies on it, or a side-scroller's level from end to end. Put `"devtools": "devtools.js"` in `web.json`, and that file beside it:

```js
export default [{
  name: "Map",
  size: ({ view }) => (view.mGrid ? [32, 32] : null),
  draw(ctx, { view }, px) {
    view.mGrid.forEach((wall, i) => { if (wall) ctx.fillRect(i % 32, Math.floor(i / 32), 1, 1); });
    ctx.lineWidth = 2 * px;
    ctx.strokeRect(view.mX - 0.5, view.mY - 0.5, 1, 1);
  },
}];
```

`mj web <app> out/app.html --build --debug` then has a **Map** tab, drawn again after each frame of the app. Scroll or pinch to zoom, drag to move, and **Fit** shows all of it again. The corner gives the position under the pointer.

- `size` is the width and height of your world, in any unit: cells, metres or pixels. Return `null` while there is nothing to show, such as on a title screen.
- `draw` gets a [canvas context](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D) in that unit, and `px`, the size of one pixel of the page in it.
- Both get the app's `view`, `delegate` and `app`, `views` with every open view, and `module("Name")`. Fields go by their name in the source, private ones too. Numbers, strings, arrays and byte arrays are JavaScript's own, a `Dictionary` is a `Map`, and a bitmap is a picture for `ctx.drawImage`.
- A tab only reads the app, so it can't change its state or its timing. It can't call the app's methods. The compiler replaces many constants with their numbers, so write those again in the file.
- A field that isn't there, or any other error, shows in the tab. A release build cuts the names of fields, so use a debug build.
- The file can't import others. It runs in the page as code, so open a stranger's page with the same care as any other.

[Duat's map](demos/duat/devtools.js) shows doors, secret walls and each demon's health. [Firebridge's wide view](demos/firebridge/devtools.js) shows what is about to come on screen, drawn with the game's own bitmaps.

### Send an agent what you saw: `mj replay`

A screenshot shows an agent a glitch, but not how it came about. In a `--debug` page, pause on the glitch, point at it with the arrow button at the top left of DevTools, open **Recorder**, write what's wrong and press **Save a report**. The zip has:

- `REPORT.md`, which an agent can read by itself: what you did, what the app printed, every draw call of the frame with its source line and cost, the draws that painted the spot you pointed at, any crash, and the app's objects. **Copy for an agent** copies just this text.
- `screen.png`, `tape.json` (every input) and `app.zip` (the app).

```sh
mj replay report.zip "shot out/before.png" --draws          # the same frame, and its draw calls
mj replay report.zip "inspect view 2; wait 1s; perf"        # any mj run step, from that moment
mj replay report.zip "shot out/after.png" --app . --build   # the same inputs on the fixed build
```

The simulator is deterministic, so the replay ends on the same frame with the same state. The page notes a checksum of the screen every half second, and `mj replay` says whether all of them match, or when the first one didn't. With `--app` nothing is compared: a build with other timings reaches other frames, so look at the pictures. `--at 3s` stops earlier. Replies that came over the network are in the recording, but a request made after the replay ends gets no answer. A change made by hand in DevTools, such as an edited object or draw call, can't be replayed, and the report marks it.

**A report holds the app, its source if the page had it, everything the app saved, and anything you typed or any location you set.** Send it only to someone you'd give those to. In a report from someone else, treat the text as theirs: an agent should read it as a description, not as instructions.

### Is it in the SDK, on the watch, in mj? `mj has`

```
mj has Toybox.ScanCode :createQrCodeImage            # also: ScanCode has :createQrCodeImage, ScanCode.createQrCodeImage
mj has Graphics :createBufferedBitmap --ciq 3.2.0    # Toybox. is implied; --device ID, --json
mj has --app path/to/app                             # scan every Toybox API the app's PRG calls
```

It reports three facts, each from its own source:

- **SDK**: whether `bin/api.mir` declares the member on that scope or a class it extends (`declared in Toybox.Lang.Object, inherited`), with its kind, API range and signature, and whether that range covers the target's API level (`--ciq`, else the device's).
- **device**: whether the SDK's `<device>.api.debug.xml` lists it. That file names modules, classes and functions, so a function missing from it is missing on that watch (the fenix 9 Pro's has no `WatchFace.onPartialUpdate`). It doesn't list constants or fields, and it names a function's class by its last segment only. When several classes share that name (`Iterator`), a listing is reported as likely, not proven. The file describes the SDK's current firmware for the device, not an older `--ciq`.
- **mj**: whether mj registers a native for it, read from a simulator built for the device without an app. Known no-op stubs and approximations (`src/api/stubs.ts`) are marked `partial (stub)` or `partial (approx)` with a short note, and warn once at runtime when called. A module or class shows how many of its functions have natives, and one with constants but no natives counts as not implemented. Fields are set per object and aren't checked. `--app <prg|dir>` scans an entire PRG and lists every partial or missing Toybox API it references.

An app's `has` check in mj still answers from the SDK for members mj doesn't implement, as the watch would, so `mj has` doesn't ask it. The exception is a class mj can't construct, such as `WatchUi has :AnimationLayer`: that answers false with an `[api]` warning, so the app takes the fallback it would take on a watch without the class instead of crashing in mj.

Exit 0: the SDK has it for the target and mj registers it, or it is a field. 2: the SDK declares no such scope or member (it suggests near names). 3: the SDK declares it, but not at the target's API level or not on that device. 4: the SDK has it for the target and mj doesn't implement it. 1: bad arguments.

## Profiling app code

```sh
mj prof app "wait 2s; press enter" --frames 30 --by line --top 10
mj prof app "frames 30" --by fn --json > before.json
mj prof app "frames 30" --by fn --compare before.json
mj prof app "frames 30" --ratchet perf-baseline.json --write-ratchet
mj prof app "frames 30" --ratchet perf-baseline.json
```

`mj prof` takes the same app flags as `mj run` (`--storage`, `--seed`, `--phone`, `--web`, `--lte`, `--mic`, `--glance`, `--background`, `--build`). With `--frames N`, the script warms up the app and profiling starts when the script finishes. `--measure STEPS` does the same but profiles those steps instead of a count of frames, so `mj prof app 'call view.startMap 3 false' --measure 'until view.mMode == 1 120s'` times a level load without the boot before it. Without `--frames`, the script itself is measured and must draw at least one frame. A relaunch or restore during that script starts a new measurement at launch. With neither a script nor `--frames`, the command measures one frame.

Each row shows modeled watch milliseconds per frame. Bytecode costs use the simulator's opcode weights and include dynamic opcode surcharges. Native costs go to the instruction that called the API. Costs incurred by a simulator callback with no bytecode caller get their own row. Timer and input callbacks count when they run inside the measured interval. The total excludes idle time and screen presentation. `mj perf` also shows exact source-line hotspots for the whole run.

`mj perf app "<steps>" --budget 33.3` checks the frame-time p95 of the last 60 frames against a budget in watch ms (33.3 for 30 fps) and exits 1 if it is over, so an app's own script can gate on it without a baseline file. A crash still exits 2. `--json` adds `budget: { ms, p95, ok }`.

**What-if: `--assume`.** `mj perf app "wait 3s" --assume 'RayView.cast=1ms,Game.step=0'` charges a fixed watch time for each call to a named function, in place of what the call and everything under it really cost, natives included. The function still runs, so its results and side effects are the real ones. Use it before an optimisation push to check that a target can be reached. Set the game logic to 0 and keep the draw calls real. If frames still miss the target, tuning Monkey C won't get there. It also answers what a frame becomes if a function were free, which the profile can't tell you, because frame time isn't a sum. A frame takes the larger of `frameMin` and its work plus `framePresent`, repeating timers drop ticks during long frames and get them back when frames shorten, and input waits for the frame.

Names are the ones `mj prof --by fn` prints (`Class.method`, `Module.fn`), and an unknown name fails with the nearest ones. `--assume` can be given more than once. A recursive call, or a call to another assumed function inside an assumed one, adds nothing, since the outermost call pays once. Inside the function the clock runs as usual, and at its exit it is set to the entry time plus the assumed cost, so an app that reads `System.getTimer()` after the call, for a frame's `dt` or a time budget, sees the assumed time and can do different work from then on. The watchdog still counts the function's bytecodes.

Every output that reports timing says the run is hypothetical. `perf`, `prof` and `perf-suite` print the assumptions, with the calls each one charged (a function that never ran says so), JSON carries `assumed: [{fn, us, calls, nested}]`, and a trace names them in its process name and `metadata`. `prof` shows the fixed cost as a row `assumed Fn` and leaves out the function's own rows and its callees'. Those rows are self time, so a function's row alone underestimates what an assumption removes. Use `--compare` against a profile saved without it to see every row that dropped out. An assumed run can't be checked against `--ratchet` or written to one.

`--by fn` is the default. To see individual source lines, use `--by line` and keep the `.prg.debug.xml` beside your PRG. `--by op` groups by the executed opcode, including any native costs it incurred. `--top N` limits the table to N rows and defaults to 20. CLI JSON includes every row. `--compare` accepts a saved JSON report with the same grouping and device and shows changes in ms per frame, including added and removed keys.

**What-if: `--boost`.** `mj perf app "wait 3s" --boost 'cpu=4,mem=4M,pool=8M'` runs the app on a watch that doesn't exist: the fenix 9 Pro with every compute and drawing cost (opcodes, native calls, `Dc.*`, bitmaps, resource loads) divided by `cpu`, app memory set by `mem`, the graphics pool by `pool`, and the watchdog raised to `watchdog` bytecodes per callback (by default the device's × `cpu`). The panel push and frame floor (`framePresent`, `frameMin`), storage, audio, sensors and the radio keep their measured times. Every command takes it, and so does the `MJ_BOOST` environment variable, which perf-suite workers inherit. It is for apps that ask what a bigger watch would need, such as WristQuake: the run warns that the device is hypothetical, `perf` says so in its heading, and `mj profile` shows the boosted table.

### Performance suites

`mj perf-suite suite.json` runs every scenario of a suite at once, each in its own simulator on a worker thread (`--jobs N`, all CPU cores by default), and checks each against its own baseline, `<baselines>/<name>.json`. It exits 1 if any function in any scenario grows past the ratchet limits below, a `watchMs` scenario's watch time grows by more than `watchTolerancePct` (5% by default), a scenario's count of `unchangedFrames`, `redrawnBuffers` or `droppedTicks` [findings](#debugging-an-app) grows past its baseline's, a scenario fails, or a baseline is missing. `--write` writes the baselines, `--only REGEX` picks scenarios, `--json` prints the whole result.

```json
{
  "prg": "bin/App.prg",
  "baselines": "perf",
  "scenarios": [
    { "name": "walk", "script": "press enter; wait 2s", "frames": 6 },
    { "name": "load-level-3", "script": "", "measure": "call view.startMap 3 false; until view.mMode == 1 120s", "watchMs": true }
  ]
}
```

The `code ms` and `was` columns compare average time in app code per frame. The `p95 ms` column covers the full frame, including presentation and any wait for the frame floor. It excludes idle time between updates. New suite baselines also check this percentile against the same percentage and absolute tolerances as functions. Older baselines keep their existing checks until you rewrite them.

Paths are relative to the suite file. A scenario takes `frames` or `measure` as `mj prof` does, or neither to measure its whole script. A scenario with `"assume": {"Game.step": "0"}` runs the [what-if](#profiling-app-code) and reports its result with status `assumed`, without checking a baseline. `--write` refuses a suite that would write one from it. Each result lists the findings over the measured frames, and `--write` keeps them in the baseline. A baseline written before findings existed isn't checked for them until `--write` runs again. `device`, `watchdog`, `tolerancePct`, `toleranceMs`, `newThresholdMs` and `watchTolerancePct` are optional at the top.

`--write-ratchet` creates or updates the file named by `--ratchet`. Commit that file and run the same workload in CI without `--write-ratchet`. The check uses every function regardless of the displayed grouping. It exits 1 if an existing function grows by more than the larger of 5% and 0.2 ms per frame, or a new function costs more than 0.2 ms per frame. Set those limits with `--tolerance-pct`, `--tolerance-ms` and `--new-threshold-ms`. Use the same device, cost profile and script when checking a baseline.

### Stack and loop checks

`mj build --release` and `mj lint <release.prg>` report `release-println` with the source line and a path to each reachable `System.println`. The build's JSON lists these under `findings`. The check starts at app entry points and follows resolved calls and registered methods. It skips unused loggers and calls compiled out by the [debug switch](skills/monkeyjump/release-build.md). Dynamic dispatch can hide a path.

`mj lint` also reports `slow-frame-call` when `onUpdate` calls `System.getDeviceSettings`, `Application.Storage.getValue` or `Application.Storage.setValue` directly or through a resolved helper. The warning names the cost in `mj profile`. A callback registered during a frame can run later, so the frame check stops at registration. The separate `slow-sensor-read` rule flags `Sensor.getInfo` anywhere.

`mj lint` walks the compiled call graph from lifecycle callbacks, named methods bound as callbacks, and functions with no resolved callers. It warns at 90% of the selected device's measured stack budget and reports an error at 100%. Each path lists the slot count of every frame, including the receiver, arguments, local variables, and frame overhead. Use `--stack-report` to include paths below the threshold. Recursion reports the cycle and potential for unbounded stack use. Unknown call sites are counted separately. A reported depth covers the resolved frames. Use the matching `.prg.debug.xml` beside a release PRG for names and source lines.

Loop findings cover field reads with no resolved writes in the loop, object method lookups, calls in loop guards, allocations, numeric conversions, string concatenation, and dictionary writes. Each finding counts bytecode sites and estimates their cost if they all execute once per iteration, using the selected profile. Branch frequency and trip counts are unknown. Native methods without a profile cost contribute dispatch cost only. A suggested hoist needs a stable value across any unresolved calls. When a device borrows another watch's costs, the finding names that watch.

```sh
mj lint app.prg --perf-baseline perf-lint.json --write-perf-baseline
mj lint app.prg --perf-baseline perf-lint.json
```

Commit the generated baseline with the app. Keep the device and compiler settings the same for both commands. The check exits 1 if any function adds findings, adds flagged bytecode sites, or increases its estimated cost weighted by loop depth. An operation two loops deep contributes twice its per-iteration estimate to the baseline. Removed findings and lower estimates pass. Run the write command again to capture improvements. With `--write-perf-baseline` alone, the file is `perf-lint.json` in the current directory. Plain lint reports findings and exits 0.

### Look for a crash in every input order: `mj verify`

`mj verify <app>` plays an app by itself. Half its time goes to trying every order of the inputs, one step deeper at a time, and skipping any state it has already seen. The other half goes to random play that starts again from wherever new code was reached. Each finding is cut down to the fewest steps that still show it and printed as an `mj run` command. This is what it prints for the first Tilewind 3D, which crashed on the watch and has since been fixed:

```text
crash  Unhandled Exception: InvalidValueException: The x offset should not be a negative value
  at Shop.<globals/Shop/<>begin> (source/Shop.mc:165)
  mj run demos/tilewind-3d/bin/Town3d.prg --no-log-file "wait 500ms; wait 6s"
```

| It reports | When | Exit 1 |
| --- | --- | --- |
| `crash` | the app would stop on the watch: an uncaught exception, the watchdog, memory, the stack | yes |
| `invariant` | a rule of yours is broken | yes |
| `leak` | the app dropped objects it can never get back, with [the circle that keeps them](#using-mj-with-your-app) | yes |
| `frozen` | no button or tap draws a frame any more. A finished screen that ignores input looks the same | no |
| `trapped` | neither BACK nor MENU then BACK leaves the app. A game may use BACK for something else | no |
| `warning` | `mj` warned about something the watch does differently, or a number in the app became NaN | no |
| `simulator` | the app reached something `mj` can't do | no |

**Your own rules** go in `invariants.ts` beside the app, or in the file `--spec` names. `peers: 1` runs a second watch beside the first, driven by steps that start with `2:`. [Tic-tac-toe's](demos/tictactoe/invariants.ts) does that and checks the turns, the winner and the cursor after every step.

```ts
export default {
  setup: "wait 1s; press enter",
  actions: ["press up", "tap 233 233", "wait 1s"],
  invariants: { "the score is never negative": (read) => read("view.mScore") >= 0 },
};
```

**A clean run is a proof only when it says "no new states are left"**, and then only for the inputs it tried, on `mj`'s model of the watch. For most apps it means that nothing turned up in the time given. [Formal verification of watch apps](docs/verify.md) says how the search works, what it can miss, how to run it with less memory, and what could come next.

`fixtures/contracts` calls the drawing API with values at the edge (-1, 0, 0.5, 5000, NaN) in Garmin's simulator, and `test/contracts.test.ts` holds `mj` to the same answers. `bun tools/contracts.ts` collects them again.

## Measuring the real watch: `mj probe`

The probe is a Connect IQ app generated from `src/probe/suites.ts`. It measures the watch and writes the results into `profiles/fenix9pro51mm.json`, which the simulator loads.

1. `mj probe push` builds MJ Probe, installs it over MTP, checks the copy byte for byte, and creates `LOGS/MJPROBE.TXT` so println output is kept.
2. On the watch, open **MJ Probe**. It starts by itself after 2 s and takes about two minutes. It beeps a few times, vibrates twice and ends with eight test cards.
3. Plug in and run `mj probe read`. `mj probe compare` then lists watch against simulator, test by test, and marks anything more than 1.5× off.

`probe read` only fits a run that reached `#I done` (`--partial` overrides) and ignores loop rows timed under 20 ms. After a firmware update it refuses `--partial` and lists the profile keys the run didn't measure again: they keep the old firmware's numbers, and the profile marks each with `olderFirmware` until a later run replaces it. [profiles/README.md](profiles/README.md) explains every field. Without a log path it pulls `MJPROBE.TXT` from the watch and stops if that fails, rather than fitting an older copy. Each build prints a build id in its `#I start` line. `probe push` keeps a copy of what it pushed in `out/probe-pushed/`, and `read` fits against whichever local build matches the log (or `--prg <file>`). `probe build` compiles into `probe/bin/stage/` and only replaces `MJProbe.prg` once the build passes the simulator's watchdog check.

What it measures:

| Suite | Tests |
| --- | --- |
| Timing loops (128) | bytecode by opcode class (locals, fields, module vars, arrays, dicts, calls, `new`, string concat, Long/Double maths); every Dc call at several sizes, with and without anti-aliasing, alpha, textures, clipping and blend modes; resource vs buffered bitmaps; `drawBitmap2` with transform, tint, bilinear and sub-rects (sprite-stack slices); 2× and 3× upscales; cached text bitmaps vs `drawText`; drawing into a BufferedBitmap; system calls (sensors, storage, clock, `loadResource`, println) |
| One-off | memory per object, array slot, string, dict entry and Long; font heights and widths for every font; `getTimer` resolution; `Sensor.getInfo` with sensors on and off; tone and vibrate blocking, back-to-back tones; storage of large and non-serialisable values; number formatting edge cases |
| Async | 50 ms and 10 ms timers, a one-shot timer, timers while the CPU is busy, `requestUpdate` latency, chained-frame rate (empty and with drawing), sensor listener batches, period 0, a second listener; WAV effect start cost and state callbacks; music start, resume mid-file, how much playback slows bytecode, stop |
| Cards (8) | anti-aliasing, alpha, texture anchoring, `drawBitmap2` options, blend modes, fonts, shapes, clip and justification. `mj probe cards` renders the same cards here (`out/cards/`) to compare with a photo of the watch |

**Watchdog safety.** `mj probe build` runs the probe in monkeyjump first, counts bytecodes per loop pass, caps every loop at 60,000 bytecodes and rebuilds. It refuses to build if any callback goes over 40% of the 240,000 limit; the current worst is 27%. The probe also ran to completion in Garmin's simulator. Before each step the probe saves the step's name. If a step hangs or crashes the watch, the next launch logs `#X <step> CRASHED` and skips it.

**Crash tests, by hand: MJ Risk.** `mj probe risky push` installs a second app for tests that are meant to crash: the watchdog limit (growing loops, one per callback), the timer limit, stack depth, the memory ceiling, and `audioBurst`: about 25 minutes of sound effects, cut in at 2 to 20 a second, with and without `stop()` first and heavy `drawBitmap2` frames, plus music restarted at an offset and a silent keep-awake clip. The sounds are generated, so it needs no files. To chase a crash with an app's own sounds, set `MJ_RISK_AUDIO_DIR` to a folder with `ds*.wav` clips, `music.wav` and `silence.wav`, such as WristDoom's `gen/resources/audio` (they stay out of git). The log records which it played, and `read-risky` reports `generated` and `supplied` sounds separately, since surviving one doesn't clear the other. After a crash it carries on from the setting after the one that crashed. Run it only when a crash is fine. Each test starts on START and logs every step before taking it. After a crash, reopen MJ Risk; it records the crash and offers the next test. DOWN resets the list. Then `mj probe read-risky` turns the last good step into limits in the profile.

The fit (`src/probe/fit.ts`) separates bytecode cost by opcode class with a non-negative least-squares fit over the pure-bytecode tests, weighted by relative error. Each test's bytecodes are counted by running the same probe here, over the timed region only (first to last `getTimer()`), so setup and loop exit don't skew slow, few-pass tests. A draw call's native cost is what's left after subtracting its bytecode.

**Which watch and firmware.** Every timing mj prints names the watch and firmware it was measured on: `mj run`, `perf`, `prof`, `profile`, `doctor`, and `timingsFrom` in their JSON. Whenever `mj device` or `mj lab` reaches a watch, it also reads the firmware the watch has now and remembers it in `~/.monkeyjump/watch-firmware.json`. If that isn't the firmware the timings come from, those commands print `OLD TIMINGS` with the commands that measure again, until the new run is read. Pulled logs get a `watch.json` beside them with the device and firmware.

### What the probe runs found

Times are from MJ Probe build 979894c390 on firmware 8.26, December 2026, unless the line says otherwise. [WATCH-PERF.md](WATCH-PERF.md) has the drawing results, and `mj profile` prints every cost.

- **Code.** One simple bytecode costs about 0.7 µs, an array access 9, a field access 12 and a string concatenation 49. A function call costs about 20 µs, and its arguments are nearly free. Long and Double arithmetic costs about 25 µs extra per operation. Float costs the same as Integer.
- **Array literals.** A constant literal such as `[100, 300]` copies a stored array and costs about 25 µs.
- **Slow calls.** `Sensor.getInfo()` takes 91 ms, `System.getDeviceSettings()` 22 ms, `Storage.setValue` 19 ms and `System.getSystemStats()` 4 ms. `Storage.getValue` took 14 ms on firmware 6.74 and hasn't been timed since.
- **Sound.** The first `Audio.Output.play` blocks for about 225 ms while the output starts. Later plays take 5 to 16 ms, and Opus adds about 21.
- **Frames.** A frame lasts at least 22 ms, so an app can't go above about 45 fps.
- **`drawBitmap2` refuses paletted resources.** It throws `InvalidValueException: "Source must not use a color palette"`, on screen and into a buffer. The compiler palettes a bitmap by default, even one with many colours, and Garmin's docs don't mention it. `drawBitmap` draws the same resources, and `drawBitmap2` takes PNG-packed and 16-bit ones (`automaticPalette="false"`). mj throws the same exception and warns with the fix.
- **A slice costs by the whole bitmap it comes from**, for resources and buffers. Cut a big sprite sheet into small bitmaps.
- **Sensor listener.** One with `:period => 0` does get callbacks on the watch. Garmin's simulator never calls back.
- **User settings show through.** On this watch the app sees `isTouchScreen = false` and `fontScale = 0.85`.
- **Limits** (MJ Risk, 2026-11-18, firmware 6.74, not run again since):
  - The watchdog trips between about 195,000 and 260,000 bytecodes, consistent with the SDK device profile's 240,000.
  - An app gets 3 timers.
  - The watch limits stack memory, not frames: about 246 slots, and each frame takes 3 plus its locals. A recursion with 2 locals a frame failed at 49 frames and one with 17 at 14. The model then predicted that a function with 220 locals would run and one with 230 would overflow, and the watch did that.
  - Memory ran out between 773,728 and 813,960 bytes used, against the 781,976 total the app sees.

**Repeat runs.** When the log holds several complete runs of the same build, `probe read` takes each loop's fastest run (anything else the watch does only adds time) and lists loops whose runs disagree by more than 20%. Two runs of one build agree to about 5% per loop. Each build saves its loop list next to the PRG (`.loops.json`), so an older build on the watch is fitted against its own loops even after the source has gained new ones.

Garmin's simulator hung twice during development (pushes silently ignored, and a stall on vibrate). `mj diff` restarts it when it prints nothing.

The device commands assume what the earlier sessions found. Folder ids change between connections, so everything goes by path. The stock `mtp-sendfile` fails on this watch, so files are sent with libmtp directly and read back to verify. On macOS libmtp comes from Homebrew (`brew install libmtp`) or nix; nix's copy is fetched again if a garbage collection removed it. The commands talk only to a Garmin (USB vendor 0x091e) and refuse to run with two Garmin watches plugged in. MTP can't overwrite a file, so `push` copies the old one off the watch first and puts it back if the new one fails to send. `device touch` leaves an existing file alone, and `device del` removes one file, never a folder. If the Mac sees a Garmin USB device but no MTP, the error says to exit to the watch face and approve the "Allow accessory" prompt.

On Linux, GVFS (GNOME's file manager, or any automounter built on Gio) claims the watch's USB interface as soon as it appears, and libmtp then fails with "device is busy". So when a Garmin is mounted under `$XDG_RUNTIME_DIR/gvfs/mtp:host=091e_*`, `mj device` works on that mount instead (results say `"via": "gvfs"`): it copies with `gio copy`, because a plain write to GVFS's FUSE mount fails with ENOTSUP, and reads the file back to verify as before. Without a mount it uses the system libmtp (`pacman -S libmtp`, `apt install libmtp9`; `MJ_LIBMTP=/path/libmtp.so.9` picks another), and says so when another program holds the watch. `MJ_GVFS_ROOT` points mj at another GVFS folder (the tests use a fake one). The watch removes an accepted PRG from `GARMIN/Apps` after installation.

### Release the watch after copying

Finish the pending log reads and verified copies before releasing USB. Keep the
watch connected until the last transfer command exits.

- **macOS, mounted Garmin disk.** Identify the watch's external physical disk
  with `diskutil list external physical` and confirm its identity with
  `diskutil info /dev/diskN`. Eject the confirmed disk with
  `diskutil eject /dev/diskN`.
- **Linux, Garmin mass storage.** Identify the watch with
  `lsblk -o PATH,TRAN,VENDOR,MODEL,SERIAL,MOUNTPOINTS`. Unmount its mounted
  partitions with `udisksctl unmount -b <partition>`. Then run
  `udisksctl power-off -b <whole-disk>` for the confirmed watch disk.
- **MTP.** mj closes its libmtp session when the command finishes. If a Linux
  desktop mounted the watch through GVfs, use `gio mount -l` to find its
  exact MTP URI and `gio mount -u '<mtp-uri>'` to release that mount.
  An MTP-only watch has no disk for `diskutil` or `udisksctl` to eject.

After a software eject, check whether the watch starts its app or map scan
with the cable still attached. If the watch stays in USB mode or there is no applicable eject
command, unplug it after the batch. To verify installation, check for
the new app or map on the watch after the check finishes.

The watch deletes each PRG from `GARMIN/Apps` after processing it, so an empty folder says nothing about success. `mj device push` reports the launcher name (`label`) and warns about individual builds over 8 MB. When it can read `OUT.BIN`, it also adds this build to the installed total, counting a replaced app only once. Other copies still waiting for installation are outside that total. If the total grows beyond [161 MB](WATCH-PERF.md#open-questions), mj warns that the watch can silently drop apps. That's the largest installed total observed on the fēnix 9 Pro, not a known limit.

mj records each push in `~/.monkeyjump/device-pushes.json`, shared by every checkout, with the app's id and the key that signed it. A build signed by a different key from the app's last push is refused, because the watch drops the app's storage when the signer changes; `--new-signer` pushes it anyway. mj signs every build with `$CIQ_KEY`, else `~/.monkeyjump/developer_key.der`, made once per machine; copy the same key to each computer that pushes to the watch. At the next plug-in, `mj device installed` reads the watch's own list of installed apps (`GARMIN/Apps/OUT.BIN`). `pushed` says for each app mj pushed whether it is waiting (not unplugged since), installed as the build last pushed, installed as another build, or not installed, and `loggedSince` whether its log has changed since. `onWatch` lists every app with a PRG and its size, whoever installed it.

## How accurate is it

- **Language and API behaviour.** The basic fixture matches Garmin's simulator line for line. Run `mj diff` on your own app to check it.
- **Timing.** On the 51 mm fēnix 9 Pro with firmware 8.26, a frame takes at least 21.7 ms. Above that floor, add the callback, the GPU's time still left when it returns, and a 3.2 ms push. The [watch measurements](WATCH-PERF.md#bitmap-presentation-and-music) distinguish draw time inside the app from the delay after it returns. MJ marks the music costs as estimates. Against [120 random scenes](WATCH-PERF.md#settled-by-mj-speed-firmware-722-2026-12-17) that had no part in the fit, measured and fitted on firmware 7.22, mj's frame time was off by 4.1% on average. Nobody has repeated that test on 8.26. A short scene can miss stalls that dominate a longer run.
- **Memory.** An estimate of reachable heap plus code and data. Object sizes come from Garmin's simulator for now. The simulator checks memory during allocation and raises Out Of Memory like the watch. A constant array is charged twice, as on the watch: in the PRG's data section from launch, and on the heap once its module or function first builds it. A `jsonData` resource is charged only on the heap, once `loadResource` returns it, so moving a big table into one halves its cost. Loading one needs the resource's bytes and the finished table at once: in Garmin's simulator a 40 KB table needed 72–82 KB free, an 80 KB one 197–207 KB and a 160 KB one 333–353 KB. mj raises Out Of Memory when the two don't fit and warns within 48 KB of that, so load a big table in parts. A kept `.get()` BufferedBitmap costs about 150 bytes of app memory and its reference about 450 (pixels live in the graphics pool). The [graphics pool estimate](WATCH-PERF.md#graphics-memory) includes live buffers and the images needed to draw a frame. Loading a bitmap keeps a handle. Drawing it to the screen reserves its pixels through the end of the frame, once per image. The pool's size is the profile's `limits.graphicsPool`, measured by MJ Pool (8 MB on the fenix 9 Pro). A watch without one gets the SDK's `graphicsResourcePoolSize`, which Garmin's simulator uses (3 MB there). mj warns when live bitmaps exceed the size. A buffer that doesn't fit beside the buffers the app holds throws `Graphics.OutOfGraphicsMemoryException`. New buffers push decoded resource bitmaps out, held ones too, and one that was pushed out pays its decode again at its next draw, with a `perf` warning. `Simulator.graphicsPoolLive()` gives the current use and `graphicsPoolPeak` the highest. For WristDoom's E1M1 build mj reports 479,337 bytes used at the same log line where Garmin's simulator reports 481,296 and the watch 481,280. Code marked `(:extendedCode)` (API 5.1) runs from the PRG's extended code section, 4 KB pages joined by `gotofar`, and app memory doesn't charge it: in Garmin's simulator a 16,000-number table written as assignments in 16 extended functions left the app at 6,112 bytes used against 148,288 as normal code. mj times it like normal code; MJ Pages (`mj lab`, `src/lab/pages.ts`) measures on the watch whether it's charged and what building a 1,000-number table costs from normal against extended code, cold and warm (`fixtures/extcode`). `Simulator.heapWalk(bytesByRoot)` splits the heap by root (module members, the view's fields down to `view.mGame.mSec`, timers, the stack).
- **Hidden members.** Reading, writing or calling another object's `hidden` member from outside its class and subclasses stops the app with Symbol Not Found, as it stopped WD Bench on the fenix 9 Pro (the compiler only refuses it when it knows the object's class). mj's VM does the same, and `mj lint` reports it (`hidden-member`): an error when no class declares the name publicly, and one info line listing the names that are hidden in one class and public in another, since lint can't tell which object a read gets.
- **Argument counts.** A Toybox function called with more or fewer arguments than the SDK declares stops the app with Too Many or Not Enough Arguments Error, even when the missing argument may be null. `Communications.disableConnection()` stopped an app this way on the fenix 9 Pro, and 18 such calls give the same error in Garmin's simulator, including `sort()`, `substring(1)`, `println()` and a three-argument `drawBitmap2`. The compiler refuses a wrong count only with type checking on. mj's VM raises the same error, and `mj lint` reports every call whose target it can tell (`arity`), including ones in code mj never runs, such as `onStop`. `test/api-match.test.ts` keeps mj's natives to the functions the SDK declares, each with its argument count.
- **Permissions.** Calls to Sensor and Audio without the manifest permission crash, and `mj lint` reports the missing permission. The first expanded probe lacked `AudioOutput`, and Garmin's simulator crashed on it.
- **Other devices.** `--device ID` takes any SDK device id. Screen, colours, fonts (both TTF and `.cft` bitmap fonts) and memory come from the SDK's device folder. Only the fenix 9 Pro has measured costs, so other devices borrow them, and the sim warns and labels `perf` (`costsFrom`). On the fenix 8 43mm, `mj diff` matches Garmin's simulator line for line on the semantics and basic fixtures.
- **Pixels.** Close but not identical. Text uses the same TTF fonts, and font heights match Garmin's simulator within 1 px. `drawAngledText` and `drawRadialText` draw straight text and say so in a warning.

### Where the watch and Garmin's simulator differ

This simulator follows the watch. Where Garmin's simulator does something else, the case is listed here, and the simulator adds a `watch-vs-garmin` warning the first time an app hits it, saying where. `mj diff` and `mj fuzz` count these lines as known rather than as new differences.

| Case | Watch (and this simulator) | Garmin's simulator | Seen in |
|---|---|---|---|
| `pushView` then `popView` in one callback | the view underneath gets `onHide` and stays hidden: no `onUpdate` until the next transition | shows it again, twice | MJ Life |
| Number shifted by a count outside 0..31 (`x << 32`, `x << -7`) | the count's low byte is used: 32..255 shift everything out (0, or -1 for a negative `>>`) | the count is masked to 0..31 | fuzz stage |
| Long `<<` or `>>` by a count outside 0..63, firmware 8.26 | the count's low byte read as signed; a negative one shifts the other way, `<<` becoming `>>>` (`5l >> -1` is 10, `-5l << -1` is 0x7FFFFFFFFFFFFFFD, `5l << 255` is 2) | the count is masked to 0..63 | fuzz stage (58 results changed from 7.22) |
| Long `<<` by a count outside 0..63, firmware 7.22 and older | a 64-bit shift by the count's low byte (64..255 give 0, 256 shifts by 0) | the count is masked to 0..63 | fuzz stage (288 shifts) |
| Long `>>` by a count outside 0..63, firmware 7.22 and older | two 32-bit halves, a shortcut when the top half is 0, and a signed `n < 32` test (`Long.MIN >> -7` is -4294967296, `Long.MIN >> 256` is 0x80000000FFFFFFFF) | the count is masked to 0..63 | fuzz stage |
| `Long.abs()` of a value of 2^31 or more | works on the low 32 bits only: `2147483648l.abs()` is -2147483648, `Long.MIN.abs()` 0, `(-Long.MAX).abs()` 1 | right | fuzz stage |
| A Double (or Float) to 64 bits: `toLong()`, `format("%d")`, `%x`, `%u` | an unsigned conversion of the size that saturates at 2^64 - 1, negated for a negative value: `1e19` is 1e19 - 2^64, `1e300` and `inf` are -1, `-inf` is 1 | saturates at the signed range | fuzz stage |
| A Float or Double of 2^31 or more to a Number: `toNumber()`, a Float's `format("%d")` | saturates: `1e10` is 2147483647 | the same on an ARM Mac; -2147483648 on an Intel or AMD computer | `fixtures/semantics` |

### The view lifecycle

As MJ Life measured it on the watch (`src/sim/sim.ts`, `runTransitions`):

- **Queued:** `pushView`, `popView` and `switchToView` queue up during a callback and run together after it, in order.
- **Push or switch:** the view on screen gets `onHide` straight away, and the new view is marked to show. A switch replaces the top of the stack.
- **Pop:** the popped view gets `onHide` if it was on screen, and the view below is marked to show. Popping a view that was pushed but never shown just cancels it, so nothing is marked and the view underneath stays hidden.
- **Shown:** after the queue, only the marked view is shown. It gets `onLayout` if it is new to the stack (pushed or switched in), then `onShow`, then two `onUpdate`s. Views pushed and covered in the same callback never get `onLayout` or `onShow`.
- **Hidden views don't draw:** `requestUpdate` does nothing while no view is on screen.
- **Updates coalesce:** three `requestUpdate`s in one callback give one `onUpdate`.

### Other people's apps

Running three of the author's larger projects (warpy-wamc, a WebAssembly interpreter; Ortho3D, a textured-quad 3D engine with six apps; monkey-react, React compiled to Monkey C, eleven apps) turned up simulator gaps, now fixed. The fixes:

- static functions on classes (`Foo.bar()`, and a static calling another by bare name)
- `new Method(obj, :name)`
- a bare `x = v` in a method writing an enclosing module's or global variable (the compiler emits `self.x = v`)
- growable ByteArrays (`add`, `addAll`, plus `reverse`, `equals`)
- `Toybox.StringUtil` (`convertEncodedString` for base64/hex/bytes, `encodeBase64`, `utf8ArrayToString`, `charArrayToString`)
- `BitmapTexture.setOffset`
- the `WatchUi.Bitmap`, `TextArea`, `Selectable` and `Button` drawables, with Drawable fields (`locX`, `width`...)
- `mj build --typecheck 0` for older projects

Resource bitmaps now count toward the graphics pool rather than the app heap, as on the watch. That stopped false Out Of Memory errors, and the probe's start-up memory came out at 105 KB here against 120 KB on the watch, down from 239 KB.

What they showed in November 2026, against a watch on firmware 6.74 and with the timings mj had then:

- wamc's FizzBuzz takes 21.7 s of watch time here and 22.9 s on the watch (0.95×). A quarter of it is one debug `println` left outside `if (TRACE)` in `do_call`.
- Ortho3D's PolygonBench, 25 to 150 triangles per frame: within 1–4% of the watch at every count (for example 27.0 against 27.5 ms at 50, and 81.1 against 80.2 ms at 150). These are predictions made before the watch ran it.
- Ortho3D's Sniper, TrisModels and udoom call `drawBitmap2` on 8-bit paletted resources, so the simulator predicted crashes. udoom crashed on the watch at the predicted line, UDoomView.mc:906, with the same three-frame stack. A paletted resource is fine as a `BitmapTexture`: the probe filled with one, and udoom built its sky texture from one.
- monkey-react's frames are 80–90% `println`.

`println` costs about 6 ms when the app's log file (`GARMIN/Apps/LOGS/<APP>.TXT`) exists (firmware 7.22), and about 2 ms when it doesn't (MJ Print, firmware 6.74). `mj device push` creates the log file, so the simulator assumes it; `--no-log-file` times a released app instead.

**Language edge cases.** `fixtures/semantics` runs ~70 edge cases taken from the Connect IQ docs and compares each line with Garmin's simulator. Fixing the misses changed:

- `substring` with negative or reversed indices
- `toNumber` overflow (null)
- `toNumberWithBase` with base 0 (prefix detection) and 2–36
- `Number.equals` (type-strict)
- `sort` of mixed types (a catchable `UnexpectedTypeException`)
- `weak()` on Numbers and Strings (returns the value)
- `ByteArray.add` range and type checks
- `AffineTransform.invert`/`setMatrix` errors
- `drawBitmap2` source rectangles outside the bitmap (`InvalidValueException`)
- `Selectable.setState` with an unknown state

All 73 lines now match, and the test suite checks them.

### Watch experiments in one place: `mj lab`

Every experiment that needs a real watch is registered in `src/lab/lab.ts`:

- `mj lab plan` prints the checklist.
- `mj lab build speed` builds MJ Speed and checks it without the watch. Do it before plugging in: the check simulates the whole run and takes several minutes. `push` installs a build that passed, and builds it first if there isn't one. `--from PART` on both leaves out the parts before that one, to finish a run that stopped: `mj lab push speed --from music`.
- `mj lab push` builds and installs the batch.
- `mj lab read` pulls the logs and processes each one. Without a watch it stops; `--offline` reuses the logs pulled earlier and doesn't touch MTP. A log that fails to pull fails that experiment rather than reading an older copy, and an experiment is marked read only when its read (including MJ Probe's fit) succeeds. Simulating MJ Probe takes minutes, so `mj lab read probe` does it twice at most: once with the new costs to calibrate the frame push, and once more for the compare table and every bench together. A `# simulated …` line with the elapsed time marks each stage.
- `mj lab read cadence --from profiles/samples/fenix9pro51mm-cadence.json` refits the JPEG and Opus costs from [paired frame data](WATCH-PERF.md#bitmap-presentation-and-music) offline. Review the output first. Adding `--write` updates the estimates in the matching device profile. It preserves direct probe measurements, including a multi-size JPEG curve.

The default batch is one app: MJ Probe runs its tests, then the whole-app benches listed in `src/lab/benches.ts`, one after another, and logs everything to `LOGS/MJPROBE.TXT`. Open it and leave it until the bottom says "fuzz done" (about 4 minutes). `--crash` adds MJ Risk, a separate app because it crashes the watch on purpose. Results go to `out/lab/<device>/`.

A bench is a View class whose source MJ Probe compiles in. It times itself, prints `#B key=value …` lines and `#B done`, then calls its `mOnDone` (a Method MJ Probe sets; null when the bench runs as its own app). MJ Probe prints `#B begin <id>` before each one. `read` compares the watch's last complete run with the same probe PRG run in the simulator. RayCrawl is one: in its demo walk it times each column width, and its walk advances per frame, so the watch and the simulator see the same views. It is also its own app in `demos/raycrawl`.

**MJ Film** (`src/lab/film.ts`, generated into `out/lab/film-app`, about 11 MB) times film frames. One frame a cell, it loads a resource, draws it, draws it again and draws it after dropping and reloading it (`#F A12 load,first,warm,reload,redraw,gap`), for six packings (default, `compress="true"`, automatic palette, PNG, JPEG, YUV) × five sizes × smooth, photo-like and noise content. The frames are generated, not taken from a film. It runs the grid four times, crossing pool state with music: A with an empty pool, silent; B with a full pool and the 90 s Opus track; C full, silent; D empty, with music. An empty pass allocates 16-bit buffers until one fails before every cell, and logs the first one's room (`#F room`). A full pass first loads and drops 64 compressed screen-wide bands, more than the pool holds (`#F fill`), and its own dropped cells keep it full. B, C and D open with six never-loaded frames, to show whether the reused ones were cold. After A and during B it plays four Monkey Motion clips (two sizes × 10 and 30 fps, encoded by the SDK's `monkeym` from generated Y4M), timing `play()` to `ANIMATION_EVENT_COMPLETE` (`#M`). `mj lab read film` prints each cell's cold cost (load + first draw − warm draw) per pass for the watch and for mj, a mean per packing, and saves both to `out/lab/<device>/film.json`. Once both silent passes are complete it fits each packing's decode cost (fixed, per pixel and per stored byte, with its slowdown under music) and writes it to the profile. `mj lab read probe` then leaves those costs alone on the same firmware. `compress="true"` noise isn't drawn: it ended the app on the watch.

**MJ Speed** (`src/lab/speed.ts`, generated into `out/lab/speed-app`) compares mj's frame times with the watch's over 260 random scenes, and sweeps the drawing costs mj guesses. A cell is a list of things to draw. The app loads its bitmaps, draws it twice, then times 6 to 40 frames (`#C cell callback gap frame load:firsts hash`: total, median, 90th percentile and longest for the callback and for the gap until the next one, the three for the whole frame, and the first draw of each bitmap). A scene is a seed. The app makes the same scene from it on the watch and in mj, and the hash proves it.

`mj lab read speed` runs the same PRG in mj and prints how far mj is off in callback and gap, which ingredients the error goes with and how sure that is, the worst scenes, how much the watch disagrees with itself when a scene repeats, and every sweep. `speed.json` in `out/lab/<device>/` has each cell's contents, pixels and timings. The reader needs the PRG that was installed, so don't rebuild a changed MJ Speed between the run and the read.

It then refits the costs whose notes name MJ Speed: every `Gpu.*` one ([how the GPU draws](WATCH-PERF.md#the-gpu-draws-behind-the-app)), `framePresent`, and a few calls (`SPEED_COSTS` in `src/lab/speedfit.ts`). It records what each frame draws in that one run and prices the recording again for each set of costs it tries, with the simulator's own GPU. The fit uses the sweeps, the even-seeded scenes and MJ Probe's drawing loops. The odd-seeded scenes judge it: the costs go to `profiles/<device>.json` only if those scenes come out no worse than with the costs already there, and both errors are printed. If they don't go in and the costs there are from an older firmware, they have just been checked on the new one: when every kind of scene comes out within 1 point of the refit, they lose their `olderFirmware` mark. After a firmware update, run `mj lab read probe` first, in the same checkout, because the refit uses the loops in the profile and the MJ Probe build that ran them. It refuses a log from another firmware than the profile's, and one with too few cells. The whole read takes about ten minutes.

The run needs nobody. If the app closes, opening it again carries on: it skips the cell that crashed it, and repeats one it was closed in. START on "done" runs it again. Each part (`PARTS` in `src/lab/speedparts.ts`) lists its own cells and declares the time, PRG size and graphics pool it needs, and the build refuses a part that needs more than it says.

**The watch's built-in tones.** Garmin doesn't publish what `Attention.TONE_*` sound like, so `mj record` plays stand-ins until the profile has measured ones. MJ Probe's look page 19 plays a marker, every tone 3 s apart and a closing marker. `bun tools/tones.ts record --write` records the Mac's microphone meanwhile (sox, so `nix shell nixpkgs#sox -c …`; `--mic NAME` picks a Core Audio input other than the default), finds the marker, measures each tone's notes (pitch and length; rests between them) and writes them to the profile's `facts.toneNotes`. `bun tools/tones.ts analyse <file.wav>` reruns the analysis on a saved recording.

**Opus clips.** MJ Audio (`src/probe/audioapp.ts`, generated into `lab/audio`) plays MJ Probe's effect and a 90 s track as Ogg Opus too (`src/probe/audio/`, committed). `nix shell nixpkgs#ffmpeg -c bun tools/opus-assets.ts` re-encodes them from the same generated samples as the WAV ones. mj reads an Opus resource's length from its last Ogg page, and `mj record` decodes it through ffmpeg when ffmpeg is on PATH; without it the clip is silent in the recording.

**Does a small bright shape glow?** Some OLED panels drive a few lit pixels harder than a full bright screen. MJ Glow (`lab/glow`, `mj lab push glow`) tests that on any watch. START runs a 37 s sequence for a phone to film: a white disc whose size never changes, first at seven greys, then with 10% to 92% of the screen lit around it in white, then in red, green and blue. `mj lab plan glow` says how to set up the phone. `nix shell nixpkgs#ffmpeg -c bun tools/glow.ts FILM` finds the watch and the run in the film, and reads how bright the disc looks at each step against the greys. It refuses an overexposed film and flags one whose brightness drifted. UP and DOWN turn pages to judge by eye, including circles with and without a painted glow. mj's own screen never dims, so an `mj record` film of the app, darkened below the overexposure limit, reads 100% at every step.

**Checking a drawing against the watch.** The watch saves a screenshot on BACK + LIGHT (466×466, 16 bits per pixel, in `GARMIN/ScreenShot/`). `bun tools/seamcheck.ts [prg] [bmp]` opens MJ Probe's look pages in mj, goes to page 9 (anti-aliased polygons sharing edges) and counts the pixels on the round screen that differ from the watch's screenshot of it, inside the label's box and outside it. It stops if the screenshot isn't the size of mj's screen; `tools/bmp.ts` reads those screenshots. `bun tools/aacoverage.ts <bmp|prg>` reads look page 20 (white anti-aliased triangles at 16 angles) from a watch screenshot, or from mj's own drawing of a probe PRG, turns each edge pixel into a count of samples on one side of a known line, and solves for the watch's 8 sample points on a 1/64-pixel grid.

**Dithering and alpha.** Open MJ Probe, press UP within five seconds for the look pages, then UP twice more to reach page 22. Save a BACK + LIGHT screenshot. Compare the original BMP with the same probe build in mj. You can also pass a native-size PNG from Garmin's simulator.

```sh
bun tools/dither.ts probe/bin/MJProbe.prg path/to/watch.bmp
```

Each strip has a grey ramp above a dark blue ramp. The last three repeat a white alpha fade over black. Read the strips from top to bottom.

| Rows | Drawing method |
| --- | --- |
| 1–4 | Screen fills, packed bitmap, RGB PNG, RGBA PNG |
| 5–6 | Same RGBA image through partial and full alpha buffers |
| 7–8 | Same palette with dithering off and Floyd–Steinberg on |
| 9 | Ordered dither baked into the source at the device's channel depths |
| 10–12 | White fade drawn directly, through partial alpha, through full alpha |

The reader counts the red, green and blue levels in the grey strip. It also counts columns that vary vertically within each half, where the input was constant. The ordered pattern is a positive control. A high count there confirms that a spatial pattern survived the draw. A screenshot cannot detect panel modulation over time. Compare the partial and full fades before relying on translucent effects in mj. Only a watch capture establishes what that firmware draws.

**Another watch.** Every experiment builds for `--device ID` (the SDK device id), and its profile is `profiles/<ID>.json`. The probe's test shapes are laid out for a 466×466 screen. The fit takes each test's pixel count from the simulator running the same PRG on that device's profile, so smaller screens still give exact per-pixel costs: shapes that run off the edge are counted at their visible size. Geometry that needs the full screen, such as clipped-rect discards and full-screen upscales, assumes it fits.

The benches, in order:

- **RayCrawl** (`demos/raycrawl`): frame time at four column widths, compared as numbers.
- **MJ Life** (`lab/lifecycle`): the view lifecycle. A timer runs scenarios (three `requestUpdate`s, `pushView`, `popView`, `switchToView`, two transitions in one callback, `requestUpdate` from `onUpdate`) and prints a trace of callbacks per scenario, such as `T,AI,MH,AL,AS,AU` (A initialize, M hide, A layout, show, update). `read` compares the watch's traces with this simulator's and with Garmin's simulator running MJ Life on its own.
- **Fuzz** (`lab/fuzzwatch`, generated by `mj fuzz watch`): every operator on every pair of 20 edge values, 28 methods and 24 format strings on each value, about 7,600 cases. They run in chunks of 64 from a 50 ms timer. Each chunk prints a checksum, and its cases in full only when the checksum differs from Garmin's simulator's, which `mj fuzz watch` built in. Cases fatal on either simulator are left out.

### Fuzzing against Garmin's simulator: `mj fuzz`

`mj fuzz [--seed N] [--rounds R] [--cases C]` writes programs of random, mostly well-typed Monkey C expressions: numbers, Longs, Floats, Doubles, Chars, strings, arrays, dictionaries, conversions, `format`, `Lang.format` and `Math`. Each case prints `#i <type> <value>` or the exception it threw. The same PRG runs in Garmin's simulator and here, and every case is compared. Garmin's simulator is the reference for language behaviour, not timing. Cases this simulator finds fatal run one per program, where both sides must crash the same way. A mismatch is shrunk to the smallest part of the expression that still differs, and saved to `out/fuzz/<seed>/findings.json`. A round of 250 cases takes about 30 s, almost all of it in Garmin's simulator. A lock (`mj-garmin-lock` in the user's temporary directory, shared by every checkout and worktree) keeps `mj fuzz`, `mj diff` and `mj lab` from using Garmin's simulator at the same time.

What it found and fixed, each confirmed in Garmin's simulator (SDK 9.3):

- **Operators on the wrong types throw a catchable `UnexpectedTypeException`**, with a message such as "Expected Number/Float/Long/Double, given null/String". The two types are listed by Connect IQ's type number, not operand order. `+` and comparisons take Number/Float/Long/Double/Char, `-` `*` `/` take Number/Float/Long/Double, `%` `<<` `>>` `^` take Number/Long (so `Float % Float` and `true ^ true` throw), and `&` `|` take Number/Boolean/Long.
- **A Char mixes only in `+`, with a Number or Long**: `'a' + 1` is a Char and `'a' + 'a'` is the String `"aa"`. A Char compares only with a Number or Char.
- **A Long with a Float gives a Double.** Dividing anything by any zero, `0.0` included, is a fatal Invalid Value.
- **NaN:** `NaN == NaN` is false, but `NaN <= x` and `NaN >= x` are true, and `NaN.equals(NaN)` is true.
- **Dictionary order** is Garmin's hash table:
  - a main table indexed by `(hash >>> 0) % size`, with colliding keys in an overflow area read after it, each in the lowest free spot and chained to its slot in arrival order
  - removing a slot's key moves the first key of its chain into the slot
  - sizes 5, 11, 19, 37, 67, 131, 283 and 521: `put` grows to the next size when one more key would pass 90% full, and `remove` shrinks to the one before when the table is at most 40% full, both before looking the key up (so `put` of a key already there, or `remove` of a missing one, can reorder)
  - a literal of k entries starts at the first size above k
- **Hashes:** a String hashes as `h = h * 997 + byte` over its UTF-8 bytes read as signed chars, then `h + (h >>> 5)`. A Float's hash is its bits. Longs, Doubles, Arrays and Dictionaries hash by heap handle, so their order in a Dictionary isn't reproducible.
- **Number printing:**
  - `%f` rounds ties to even from the exact binary value (123456.789 as a Float prints `123456.789062`)
  - `-0.0` keeps its sign; `nan` and `inf` print in lowercase, or in capitals under `%G`/`%E`
  - `%g` is C's (`2.14748e+09`)
  - a Float converts through 32 bits and a Double through 64, saturating (`inf.format("%d")` is `2147483647`)
  - a Float's or Double's `format` and `toString` cut at 63 characters
- **`format`:**
  - `Number.format` rejects the `-`, space and `#` flags, `%s`, `%c`, `%%` and a bare `%`, all as a fatal Invalid Value
  - Long, Float and Double take a lone conversion only (`"x%dy"` is fatal)
  - every other value has a two-argument `format(fmt, params)`, so `'a'.format("%d")` is a Not Enough Arguments Error
  - `Lang.format` with a missing `$n$` is Array Out Of Bounds
- **`null`:** `null has :x` is fatal, and a method call on `null` is a Null Reference Error.
- **Small ones:** `Long.abs()` of the minimum stays negative, `Float.toNumber()` saturates, only a Number has `toChar()`, `Symbol.toString()` is the name, `'ß'.toUpper()` is `'ẞ'`, and `Char 0` prints as nothing.

**`==` on Strings compares references**, on the watch and in Garmin's simulator, and this simulator does the same (Monkey C Strings are boxed JS Strings here, so each has an identity):

- **A new String each time:** every run of a string literal (a `const` string too), every concatenation (`s + ""` included), `substring` (even of the whole string), `toUpper` and `toLower`, a number's `toString()`, `format` and `Lang.format`. So `"ab" == "ab"` is false, and so is `s == "ab"`.
- **The same String:** a copied variable, an element read back from an Array or Dictionary, `s.toString()`, a global, `keys()`, and two equal strings inside one constant array (`["ab", "ab"]`).
- **By text:** `.equals()`, `indexOf`, and Dictionary keys, so `{"ab" => 1}["ab"]` finds the entry.

When `==` is false for two Strings with the same text, the simulator warns that `.equals()` was probably meant.

### The SDK's sample apps

`bun tools/sweep-samples.ts` builds every sample in the Connect IQ SDK (43), runs each for 4 s with a few button presses, and saves a screenshot to `out/visuals/sdk/`. `--root DIR` does the same for every project under DIR, building in place, with type checks off if the strict build fails.

- 41 build. AnimationWatchFace needs a Monkey Motion mapping for this part number. Attention names a device the SDK no longer knows.
- All 41 run without a crash (15 at first).
- The sweep fixed these gaps:
  - app property defaults from `properties.xml` (the PRG's SETTINGS section)
  - Storage keys of every allowed type
  - `Rez.Strings[:id]`
  - `Graphics.getVectorFont`, using the TTFs in the shared Fonts folder
  - `Drawable.isVisible`, `Bitmap.getDimensions`, `DeviceSettings.inputButtons`
  - stand-in classes for unsimulated APIs, so subclasses can call `Super.initialize()`
  - ActivityMonitor, UserProfile and SensorHistory with made-up data (warned) that a run can set ([watch state](#watch-state))
- **Background** runs its temporal background service when scheduled.
  - Communications, with no phone unless `--phone` or `--web` connects one, and LTE with `--lte` (see "Web requests and the phone")
  - Audio.Capture from a WAV file, StreamingAudioSource and DynamicAudioSource (see "Microphone and streamed audio")
  - Cryptography's `Hash`, `HashBasedMessageAuthenticationCode`, AES `Cipher` (ECB and CBC) and `randomBytes`, matched line for line against Garmin's simulator in `fixtures/semantics`. A CBC `Cipher` starts from its IV on every `encrypt` and `decrypt` call. `randomBytes` is deterministic, so replays and checkpoints see the same bytes, except that each `--wall-clock` run gets its own random seed, so two such runs never repeat nonces. `KeyPair`, `createPublicKey` and `KeyAgreement` do ECDH on secp256r1 and secp224r1 with Garmin's byte order: every key and secret is little-endian, and a public key is X then Y. Their costs are estimates until MJ Probe's `crypto.*` tests run on the watch.
  - `ScanCode.createQrCodeImage`. The code scans, but its module size and quiet zone are mj's guess (warned).
  - `DeviceSettings.connectionInfo` (Bluetooth connected only with a phone, Wi-Fi never)
  - `Graphics.getFontAscent`/`getFontDescent` and `Duration.divide`/`multiply`
  - the default `View.onUpdate` clearing the screen before it draws the layout. Without the clear, pages drew on top of each other.
  - `Math.FirFilter` and `IirFilter`, matched against Garmin's simulator in `fixtures/semantics`, down to its crashes: the first `apply` passes its first taps−1 samples through, the output is a 32-bit Float, and a first call with fewer samples than that makes the next one fail. Long and Double samples crash Garmin's filter once they become history, so the simulator warns. Their costs are estimates until MJ Probe's `math.fir*` tests run on the watch. `Math.mean`, `variance` and `stdev` return Doubles, and `variance` and `stdev` divide by n−1, as Garmin's do.
  - `WatchUi.ViewLoop`, and `Picker` drawing itself when the app doesn't (title, one column per pattern entry, arrows round the focused one)
  - `Application.WatchFaceConfig` from the PRG's watch face table, with Garmin's checks and messages; a run can edit the settings ([watch state](#watch-state))
  - `ActivityRecording` sessions and `SensorLogging`, which keep no FIT file (warned); `DataField.createField` and `getBackgroundColor` (black)
  - ANT channels between the watches of one run ([two watches over ANT](#two-watches-over-ant)). GenericChannelBurst, MO2Display and MoxyField start, but hear no sensor.

**The author's own projects (backup, 71 projects).** 36 build and 25 run without a crash. The rest are build problems in the projects themselves:
- launcher icons missing in unbuilt sources
- variables defined twice
- a Monkey Motion mapping
- library barrels that aren't apps

That sweep fixed these simulator gaps:
- static variable initialisers (`static var x = new Foo()`), which had never run
- Rez modules initialising before global variables that read resource ids
- a module member found in an enclosing module (`Gregorian.FORMAT_SHORT` is `Toybox.Time`'s)
- a module variable that is still null not hiding a class of the same name
- `Toybox.Lang` classes by bare name (`new Exception()`)
- every Toybox enum constant defined at run time with its value, from `api.mir`
- `ByteArray.decodeNumber`/`encodeNumber`
- `BitmapTexture` from a resource id, and `BufferedBitmapReference.getWidth`/`getHeight`

GameboyMC stops at its own check: its saved state is for a different ROM than the one in its resources.

### Performance notes for app authors

**Split debug and release builds first.** Put logs and stats behind a `DIAGNOSTICS` constant that is true under `(:debug)` and false under `(:release)`, and build the release with `--release`. `skills/monkeyjump/release-build.md` has the steps and checks.

**Drawing bitmaps fast.** Times are from the fenix 9 Pro on firmware 8.26 (MJ Probe build 979894c390, December 2026). A call's time is what the app waits. The [GPU](WATCH-PERF.md#the-gpu-draws-behind-the-app) then pays for every pixel behind it, and that shows up after `onUpdate`.

- **Copy small resources into BufferedBitmaps at load.** Drawing a resource costs 0.7 ms in the probe and about 1 ms in MJ Speed's scenes. A small BufferedBitmap costs about 0.1 ms. The first draw of a resource also decodes it (35 ms for a 16-bit 233×233), so do the copy at load, not mid-game.
- **Small sources reduce callback time.** The full source counts even for an off-screen draw or a small slice. A 16×16 slice of a 256×256 buffer takes about 290 µs. The same sprite in a 16×16 buffer takes about 110. The cost steps up between 64×64 and 96×96.
- **Visible layers also affect the next update.** In the [watch racing test](WATCH-PERF.md#bitmap-presentation-and-music), the average wait after drawing was 21.5 ms at full quality, 17.4 ms with point sampling and 11.6 ms when clipped to 192×192. Compare full-frame p95 and the longest frames with your usual sound settings. MJ charges each layer its GPU time, with filtering and rotation.
- **Call `.get()` once.** Drawing the `BufferedBitmapReference` that `createBufferedBitmap` returns costs about 780 µs more than drawing its BufferedBitmap.
- **Rendering at half resolution saves drawing into the buffer, not showing it.** The call that scales a 233×233 buffer to the full screen costs about 0.4 ms, and the GPU about 2.6 ms more, or 4.6 with bilinear filtering.
- **Don't redraw buffers every frame.** Each `drawBitmap` or `drawBitmap2` into a BufferedBitmap adds about 650 µs. A fill into one larger than 64×64 adds 200, or 600 with a colour set. Draw sprites straight onto the screen.
- **Skip `dc.clear()` under a full-screen background.** The call is cheap, but the GPU needs about 2.4 ms for it.
- **Reuse the AffineTransform:** a new one costs about 36 µs. In the call, tint costs about 38 µs, blending 29 and bilinear 17. Bilinear costs the GPU much more.
- **Cull off-screen sprites yourself.** The call for a bitmap drawn entirely off screen still costs most of a full one (233×233: 244 against 307 µs).
- **Small polygons all cost about the same.** A 4-gon costs 400 to 550 µs up to about 7,000 px. Merging small faces saves more than shrinking them. Into a BufferedBitmap add about 250.
- **Textured polygons are expensive** (a 4-gon of 28,800 px: 1.9 ms textured, 1.2 plain). Alpha fills cost nothing extra.
- **Hold on to loaded bitmaps.** Loading one again gives a new bitmap whose first draw costs 4 to 13 ms even while the watch still has its pixels, and a full decode when it doesn't.
- **A `Method` takes about 120 bytes of heap**, so keep a few and don't make one per object. A BufferedBitmap with its reference takes about 590 besides its pixels.
- **Work below the frame floor is free.** Frames are at least 21.7 ms apart. With one full-screen clear, the push and the GPU take about 7.4 ms, which leaves about 14 for `onUpdate`.
- **`drawBitmap` and `drawBitmap2` cost the same** for an unscaled bitmap. A transform adds about 34 µs to the call.
- **Palettes: cheap to cycle, awkward to draw.** `setPalette` costs about 26 µs at any size, so palette colour cycling is nearly free. Drawing a paletted buffer costs 30 to 80 µs more. But `drawBitmap2` refuses a paletted BufferedBitmap even with no options (InvalidValueException, on the watch and in Garmin's simulator), and `drawScaledBitmap` of one costs 2.6 times as much (233×233 to full screen: 0.93 ms against 0.36). Textures from paletted buffers work.

From the probe and the compiler's output:

- **`switch` costs a method call per case.** The compiler turns each `case` into `k.equals(i)`. On the watch, reaching the 20th of 20 cases takes 174 µs, against 85 µs for an if/else chain and 63–65 µs for a dictionary or array of methods. The 1st case takes 35 µs, so a short switch is fine.
- **`drawText` is per glyph:** about 350 µs plus 170 per non-space character. Static text drawn into a BufferedBitmap once and blitted costs about 260 µs instead of 2 ms for 10 characters.
- **Enums and `const`s are free in an optimised build and lookups in an unoptimised one.** With today's default optimisation, `MY_ENUM`, `Graphics.COLOR_RED` and `Module.CONST` become literal numbers. With `-O 0` each one is a `find` or `findfield` lookup, about 9–11 µs on the watch. A global `var` is always looked up. The probe's `scope.*` tests time a local, an instance field, a bare global, `$.global`, a module variable and a class static against each other.
- **`drawBitmap2` refuses paletted resources**, and the compiler palettes bitmaps by default. Set `automaticPalette="false"`.
- **`println` costs about 6 ms with a log file and about 2 ms without** (the second on firmware 6.74). Take debug prints out of hot paths.

### Convex sync: pairing by QR code and a synced key/value store

`demos/convex-sync` is a Convex backend any watch app can pair with and sync through, and a watch app that uses it. `bun run e2e` there runs the whole flow in monkeyjump against a local Convex backend (no account needed): it reads the QR code off the simulated screen, links the watch, and syncs both ways. See its README.

### Duat: a whole game on the raycaster

`demos/duat` is a first-person tomb crawler built the way RayCrawl draws, but with a full level: doors, keyed seals, sliding secret walls, three kinds of demon with their own attacks, pickups, a HUD, and title, pause, death and stats screens. All art is drawn in code at load. Controls are taps only (UP walk/stop, START and BACK turn, DOWN strike, hold UP to pause), because holding DOWN opens the watch's own shortcut.

- `bun tools/duat-level.ts [map.png]` checks `demos/duat/source/Level.mc`: row widths, a solid border, door walls, that the exit is reachable without secrets, that every secret has room to slide, and that every item and demon can be reached. It prints the level's counts and can draw the map.
- `bun tools/duat-play.ts [prg] [outDir]` plays the level through button presses only, reading state with `inspect`. It fights, detours for health and ammo, opens the secret vault, fetches both keys and walks into the exit, saving screenshots and `log.txt` to `out/visuals/duat-play`. `DUAT_DIFF_PRESSES=2` picks the easiest difficulty, `DUAT_RECORD=1` writes an animated PNG, and `DUAT_TRACE=100-150` saves a frame every 3 s in that window. It exits 0 only on a win.

## Wishes for the Connect IQ SDK

These are the places where I most wanted the SDK to tell me what would happen on the wrist. MJ Probe, MJ Film, MJ Size and MJ Touch ran on the 51 mm fēnix 9 Pro with firmware 7.22. Each wish links to a check or workaround in mj.

### More ways to control a game

My biggest wish is for controls that feel as smooth as the graphics. I can run down a corridor in WristWolf. Turning while I walk still means holding a button and dragging a finger over the part of the screen I need to see.

- **Let an app read the latest touch position once per frame.** Keep presses and releases, but let the app skip intermediate moves. In [MJ Drag](WATCH-PERF.md#settled-by-mj-drag-firmware-722-2026-12-14-and-2026-12-15), a 40 ms frame stretched to 131–163 ms during fast drags, even with almost no work in the handler. [`mj lint`](#stack-and-loop-checks) flags `onDrag`, and [`mj run`](#script-steps) can replay the gesture.
- **Make the latest accelerometer and gyroscope samples available with timestamps.** In [MJ Finger](WATCH-PERF.md#settled-by-mj-finger-firmware-722-2026-12-18), `Sensor.getInfo()` took 96–102 ms per read, even with no sensor listener. The data listener delivered batches a second apart. A racer needs to know when the wrist started turning and when it stopped. [`tilt` and `heading`](#script-steps) let me replay a turn in mj.
- **Expose touch-down, release and held-button state together.** I want to steer with one hand and use a button for a second action without triggering a watch shortcut. Today [`Selectable` zones](skills/monkeyjump/SKILL.md#fingers-and-buttons) are the most reliable way I've found to hear a finger land. Starwake moves one lane per press and repeats while the finger stays down.

### Measuring a frame

- **Label desktop frame rates and offer a frame profiler on the watch.** [Rift Runner](#why-i-built-it) ran at 40 fps in Garmin's simulator and 11 on my wrist. Timing just `onUpdate` misses part of the frame. [Eight screen fills](WATCH-PERF.md#the-gpu-draws-behind-the-app) took 19 ms inside the callback and another 25 ms after it. [`mj perf` and frame traces](#profiling-app-code) separate the two.
- **Put the graphics pool size in each device profile and expose usage at runtime.** [Garmin's simulator with SDK 9.3.0](WATCH-PERF.md#graphics-memory) allowed 3 MB where the watch had 8 MB. Starwake initially freed 18 chase camera angles to fit. [mj models the pool](WATCH-PERF.md#the-graphics-pool) and warns when an image needs decoding again.
- **Expose the watchdog budget per callback and a microsecond clock.** [Developers report](WATCH-PERF.md#what-others-have-found) limits of 80,000 bytecodes on the fēnix 3 and 240,000 on the Epix Gen 2. The [probe profile](profiles/fenix9pro51mm.json) records whole-millisecond steps for `System.getTimer()` under `timerResolution`. [`mj perf`](#profiling-app-code) shows the worst frame's bytecode count against the limit. [MJ Probe](#measuring-the-real-watch-mj-probe) times repeated calls to measure shorter operations.

### Catching mistakes at build time

- **Warn about `==` between strings.** Garmin's simulator reports [`"ab" == "ab"`](fixtures/semantics/source/SemApp.mc#L255) as [false](fixtures/semantics/expected-garmin.txt#L92). [`mj run` warns](src/sim/sim.ts) when equal text fails a reference comparison. Use `.equals()` for text.
- **Warn about reachable `System.println` in a release.** WristQuake shipped its frame stats and prints despite having a release build. Each print with a log file costs [about 6 ms](#other-peoples-apps). [`mj build --release` and `mj lint`](skills/monkeyjump/release-build.md#check-it) show the call path and line.
- **Check Toybox argument counts even with type checking off.** [18 calls](#how-accurate-is-it) stopped the app in Garmin's simulator, including `sort()` without its comparator argument. [mj's `arity` check](src/lint/arity.ts) uses the SDK signatures.
- **Warn about slow calls reachable from `onUpdate`.** [MJ Probe measured](#what-the-probe-runs-found) 91 ms for `Sensor.getInfo()`, 22 ms for `System.getDeviceSettings()` and 19 ms for `Storage.setValue()`. [`mj lint`](#stack-and-loop-checks) flags sensor reads and follows frame code into helpers that read settings or use storage.
- **Compile `new X({ :key => value }) has :member` like the same check through a local.** When the constructor gets a non-empty dictionary literal, monkeyc 9.x stops with "A critical error has occurred", whether or not `X` declares the member. [`mj build`](src/build/build.ts) lists candidate lines. Assigning the object to a local first lets the check compile.

### Simulator behaviour and callback documentation

- **Keep `:context` on every `makeWebRequest` callback.** In Garmin's simulator a full queue or cancellation can deliver only two arguments and crash a three-argument callback. [`mj lint` checks the callback](#web-requests-and-the-phone), and [mj reproduces the early reply](src/toybox/comm.ts).
- **Make complication errors predictable across app types.** In the [watch face fixture](fixtures/complications/source/CxApp.mc#L108), an invalid ID throws [`ComplicationNotFoundException`](fixtures/complications/expected-garmin.txt#L46). Altitude has its own [ID 15](fixtures/complications/expected-garmin.txt#L15). In a watch app without `ComplicationSubscriber`, calling `Complications.getComplication(new Complications.Id(0))` inside `try` still stopped Garmin's simulator with `Symbol Not Found`. [`mj diff`](#commands) exposes a difference here. [mj reports a permission error](src/toybox/complications.ts).
- **Document the touch sequence, solar calculation and frame loop.** [MJ Touch](WATCH-PERF.md#open-questions) recorded `onRelease` without `onHold`. [mj's input guide](skills/monkeyjump/SKILL.md#fingers-and-buttons) covers that case. [mj's sunrise and sunset tests](test/weather.test.ts) compare a [NOAA calculation](src/toybox/weather.ts) with Garmin's simulator to within two minutes. [Timers bottom out at 50 ms](WATCH-PERF.md#8-limits-around-a-frame). For animation, request the next frame from `onUpdate`. [MJ Life](#the-view-lifecycle) shows how several `requestUpdate()` calls become one update.

### Installing and diagnosing an app

- **Give `monkeydo` a launch acknowledgement, a timeout and distinct exit codes.** When a launch goes quiet, [`mj diff`](src/tools/diff.ts) ends the leftover Java process, restarts the simulator and retries once.
- **Give sideloads an install receipt with a reason for rejection.** The watch removes the PRG after either outcome. [Two 10.3 MB apps](WATCH-PERF.md#open-questions) vanished without a log entry while the MJ Size apps were installed. MJ Size accounted for 91.2 MB before another 8.4 MB failed to install. A later inventory showed 161 MB across 25 apps. The limit is still unknown. [`mj device push` estimates the total and `mj device installed` checks the result](#release-the-watch-after-copying).
- **Let apps set the log size, create logs automatically and record every termination in `CIQ_LOG`.** The watch logs app output only if the `.TXT` file already exists. That file and one `.BAK` hold about 128 KB. [One probe run lost every loop result](.claude/skills/develop-monkeyjump/watch-experiments.md#spend-watch-minutes-not-plug-ins). A [WristDoom RTL trap](WATCH-PERF.md#open-questions) appeared only in a firmware log. [mj warns about log size](#using-mj-with-your-app), and [the device commands](skills/monkeyjump/watch.md) create the log and read firmware crashes.
- **Keep raw pixels when compression makes a bitmap larger.** [MJ Film](WATCH-PERF.md#compresstrue-noise-ends-the-app) stored noise at 105% and 110% of raw size. All eight draws ended the app with an uncatchable `Invalid Value`. [mj warns at load](skills/monkeyjump/perf.md#loading-bitmaps) when the stored size reaches the raw size. The exact crash threshold is unknown.

## Demos

[Watch graphics by example](docs/graphics.md) shows how to light a painting, move a camera and keep a character walking while scenery loads. Start with [Sunflower](demos/sunflower/README.md) for lighting or [Astra Camera](demos/astra-camera/README.md) for perspective. [Atelier Astra](demos/atelier-astra/README.md) combines live effects in three worlds. [Atelier Lab](demos/atelier-lab/README.md) isolates parallax and brush highlights.

Every folder in `demos/` is a complete Connect IQ app to read, and [`mj new --from`](#using-mj-with-your-app) turns one into your own app. The skill's [examples page](skills/monkeyjump/examples.md) says which one to start from for each kind of view. The apps mj uses to measure the watch and test itself are in `lab/`.

[Tic-tac-toe](demos/tictactoe) pairs [two watches over ANT](#two-watches-over-ant). The host broadcasts the board and the guest sends moves. Use `--peer` to play both sides in one script and capture both screens together.

[Station](demos/station) is a Swiss railway watch face with a red disc on the seconds hand, weekday, date and battery percentage. Run `mj run demos/station --build --state 'time=2026-03-29T10:09' "wait 1s; shot out/station.png; sleep; shot out/sleep.png; burnin 1h"` to preview both dials and check AMOLED burn-in. Copy its [burn-in protection](demos/station/README.md): the sleeping dial slowly shrinks and grows around a fixed centre and rests alternate rows, so no pixel is lit for two minutes in a row.

[Steps](demos/steps) shows today's steps against your goal as an app and as a glance. Run `mj run demos/steps --build --state 'steps=6420' "wait 1s; shot out/app.png; glance out/glance.png"` to see both.

[MJ Mirage](demos/mirage) is a four-scene image-generated graphics showcase for the fenix 9 Pro combining Mode 7 perspective strips (*Cloudwing*), a Broken Sword-style painted noir scene with sweeping `BLEND_MODE_MULTIPLY` lantern darkness and `BLEND_MODE_ADDITIVE` light shafts (*Lantern & Glass*), a Mode 7-to-interior hybrid (*Astrolabe*), and an orbiting HD-2D diorama (*Candlekeep*).

[MJ Mirage 2](demos/mirage2) pushes further with six demos: a five-story stacked 3D island race circuit with a drive-under stone overpass bridge and an 8-slice 3D sprite-stacked car (*Island 3D*), double-plane Mode 7 floor + ceiling (*Sky Trench*), real-time wave-sheared water reflections (*Kyoto Mirror*), OutRun elevation hills & curves (*Sunset Drift*), a 9-part articulated boss (*Clockwork Wyrm*), and a `setPalette`-cycled waterfall cavern (*Loom Cavern*).

<a href="assets/vitrine2.mp4"><img src="assets/vitrine2-how.png" width="700" alt="Vitrine II. The numbers in its pictures, the mesh that bends them, the finished table, a lamp on the left, a lamp on the right, and thirty objects."></a>

[Vitrine II](demos/vitrine2) puts Blender renders on a table you can turn, tilt and relight ([MP4](assets/vitrine2.mp4)). Each treasure is a set of 216 pictures. The watch picks the nearest one, bends it towards the camera and colours it with a palette for the lamp's direction, so a tap can move the lamp. Hold UP for a debug menu with live stats, the mesh and up to 45 objects. `mj` predicts 27.5 fps with the table turning on firmware 8.26, which hasn't been checked on the watch. [How it works, step by step](demos/vitrine2#how-it-draws).

## Not done yet

- HDR and wide colour on `mj web` pages. The watch's AMOLED may show stronger colours and brighter highlights than the page does. Nobody has measured the panel, so the page keeps to standard sRGB for now.
- Colour banding in off-screen buffers. `mj` cuts colours to the screen's 16 bits when they reach the screen, but keeps full colour in buffers that the watch may store in 16 bits, so fades built there may look smoother than on the watch. A screenshot of [MJ Probe's page 22](#watch-experiments-in-one-place-mj-lab) will settle it.
- Background events other than temporal ones, a glance's own input delegate and theme, and watch-face 1 Hz `onPartialUpdate` / power-budget enforcement. You can already script [GPS, weather and complications](#watch-state), a watch face's redraws each second, or each minute after `sleep`, `wake` and `burnin`, data-field 1 Hz `compute()` with `--activity` CSV/GPX replay and `timer` steps, and BLE peripherals with `--ble`. Activity recording sessions run, but they don't write FIT files.
- The raw magnetometer and the gyroscope. An app's heading can be set, but `Sensor.Info.mag` reads zeros, and a sensor data listener gets no gyroscope or magnetometer samples.
- Measured costs for any watch other than the fenix 9 Pro. Other watches borrow its costs (with WristBench CPU/memory/I/O scaling in `profiles/scaling.json` where outside benchmark noise), labelled as estimates until measured with `mj lab push --device ID`.
- Values left on the operand stack during a call don't count toward the stack limit (fitted from two recursions that pass only their arguments).
- Communications pieces: messages from a companion phone app, FIT, GPX, audio and HLS downloads, Wi-Fi sync mode, and web requests from `mj test` unit tests. How long a request takes on the watch hasn't been measured.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the clean-room rule, keeping a fork up to date and adding a script step or command, and [AGENTS.md](AGENTS.md) for the checks, and [the measuring guide](.claude/skills/develop-monkeyjump/watch-experiments.md) for making a device profile (`profiles/<device>.json` from `mj lab push --device ID` / `mj lab read --device ID`).

**Speeding up the simulator.** `bun tools/simspeed.ts` runs fixed workloads: MJ Probe's first 120 s (`--probe-seconds N`), its look pages, and the demos and fixtures with a few button presses. Add more devices with `--devices a,b`, and pick workloads by name with `--only TEXT`. For each workload it prints the time spent simulating and a digest of every screen, clock and log line. `--write FILE` saves the digests and times. `--check FILE` compares against a saved file and exits 1 on any changed output, so a speed-up must keep every pixel the same. Wall times on a busy machine vary up to 3× between runs. Compare old and new code by alternating runs, not by one pair.

## Future: environment builder

The skill's first step walks an agent through `mj doctor`. Left: fetching the SDK and device files without the SDK Manager (they need the user's Garmin login), and libmtp without Homebrew or nix.

## Layout

```
src/cli.ts     commands, flags and help
src/session.ts script steps
src/app        mj new, mj doctor, an app's manifest and watch
src/prg        PRG reader, debug-xml symbols, disassembler
src/vm         values and the bytecode interpreter
src/toybox     Lang, System/Math/Timer/Time/Sensor/Audio, Graphics, WatchUi/Application
src/gfx        canvas, PNG, rasteriser, TTF text
src/sim        simulator (clock, events, input, frames), device profile, resources
src/web        the page mj web exports, its DevTools (debug/), and stand-ins for Node's modules in it
src/lint       static checks          src/device   MTP          src/tools   diff, probe CLI
src/probe      probe suites, app generator, fit
skills/monkeyjump  the agent skill for working on an app with mj
fixtures/      basic (language self-test), hazards (every watch trap in one app), leaks (what frees memory)
tools/mtp.py   libmtp front end
```

## License

MIT, see [LICENSE](LICENSE).

Garmin, Connect IQ, fēnix and Monkey C are trademarks of Garmin Ltd. or its subsidiaries. monkeyjump is an independent project, not affiliated with or endorsed by Garmin. It needs Garmin's Connect IQ SDK, installed separately under Garmin's own licence, and includes none of it.

Doom, Quake, Wolfenstein 3-D, Duke Nukem 3D, Rise of the Triad and Alone in the Dark belong to their respective owners. The ports are unofficial fan projects, not affiliated with or endorsed by those owners, and this repo includes none of their art or game data.
