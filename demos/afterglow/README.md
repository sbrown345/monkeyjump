# Afterglow

> **Tech demo.** **Purpose:** Prove that a black hole, a swimming jellyfish, a shape-changing knot and a tunnel of light can each run smoothly on a fēnix 9 Pro. **Goal:** Make each scene answer a tap, with 95% of frames within 33.3 ms.

The first of the four scenes starts as soon as you open the app.

<p align="center">
  <img src="../../assets/sun-eater.png" width="24%" alt="Sun Eater">
  <img src="../../assets/medusa.png" width="24%" alt="Medusa">
  <img src="../../assets/quicksilver.png" width="24%" alt="Quicksilver">
  <img src="../../assets/slipstream.png" width="24%" alt="Slipstream">
</p>

[Watch the four scenes (MP4)](../../assets/afterglow.mp4) · [Replay script](tour.mj)

Swipe left or press **DOWN** to advance. Swipe right or press **UP** to go back. You can also tap the arrows at the top while the caption is visible. **BACK** exits.

| Scene | Tap or press START | How it works |
| --- | --- | --- |
| Sun Eater | Send a star spiralling into the black hole. Tap on different sides to change its approach. Each impact switches between fire and ice. | Each pixel stores a brightness level and a phase in a single palette index. Changing the palette animates both the near and lensed sides of the disk. A separate flare passes behind the hole. |
| Medusa | Launch a brood of five jellyfish. Tap to the left or right to move the parent as it contracts. | Fourteen strips shear the tentacles. Each strip starts where the previous strip ends, so a wave can travel down the filaments without breaking them. |
| Quicksilver | Turn a knot into a heart, a figure eight, a star, then back into a knot. | The four curves share a depth order. The watch interpolates 44 projected points and draws one shaded sphere at each point, back to front. |
| Slipstream | Tap where you want to bank or press START to alternate sides. Each boost sends a gold wave down the tunnel. | Fifteen rotating gates sample a colour wheel at different depths. The aurora behind them cycles through eight palettes as you fly. |

Slipstream shares its renderer with [Starwake](https://github.com/sbrown345/starwake). The watch accepts a paletted sky in `drawScaledBitmap`, but rejects paletted buffers in `drawBitmap2` ([watch measurements](../../WATCH-PERF.md#drawbitmap2-by-source-format-at-wristdooms-chunk-sizes)). Each gate uses a full-colour texture with a separate tint. The closest six gates use the 248-pixel version. The rest use a 62-pixel version that averages each block of 16 pixels by opacity. The ship keeps its own colours.

The **How it works** tab in DevTools takes the open scene apart: the numbers and colour wheels behind the black hole, the jellyfish's strips, the order of the pearls, or the tunnel from above. Run `mj web demos/afterglow out/afterglow.html --build --debug`, open the page and press **DevTools**.

## Build and replay

Run these commands from the repository root. The generated art and curve tables are checked in. Run `bun demos/afterglow/bake.ts` to regenerate them.

```sh
bun src/cli.ts build demos/afterglow --typecheck 3
bun src/cli.ts build demos/afterglow --release --typecheck 3
app=demos/afterglow/bin/release/Afterglow.prg
bun src/cli.ts record "$app" out/visuals/Afterglow.mp4 "$(paste -sd ';' demos/afterglow/tour.mj)" --frames 800
```

The tour checks button and touch input, visits all four scenes and returns to Sun Eater. The debug build logs each action. The release build stays quiet.

## Frame budget

The target is a p95 frame interval of 33.3 ms or less in each scene. The four scripts in [perf.json](perf.json) exercise the effects after loading each scene. To save a local baseline and check a later release against it, run the first command before the change and the second after rebuilding.

```sh
bun src/cli.ts perf-suite demos/afterglow/perf.json --write
bun src/cli.ts perf-suite demos/afterglow/perf.json
```

Use `perf` to check the frame budget. For example, this run measures the Quicksilver shape change.

```sh
bun src/cli.ts perf demos/afterglow/bin/release/Afterglow.prg \
  'press down; press down; wait 500ms; press enter; wait 950ms' --budget 33.3
```

In Monkeyjump the first release prototype with 56 beads had a late button release. Caching the navigation strip and spacing 44 beads around each curve cleared that finding. In five alternating runs of the script above, the last 60 frames had the same p50 and p95 in each run of each build. These timings come from an older version of mj, so compare the two rows with each other only.

| Release | Watch time per run | Frames per run | p50 | p95 |
| --- | ---: | ---: | ---: | ---: |
| Prototype | 2223 ms | 76 | 24.56 ms | 26.45 ms |
| Cached navigation and 44 beads | 2247 ms | 85 | 21.70 ms | 21.70 ms |

In a separate line profile of the first 25 frames after START, the sphere draw line fell from 11.07 to 8.70 ms per frame. The profiles covered 614.03 and 542.50 ms of simulated watch time. The final run reached the simulator's frame floor.

mj has since learned from watch logs that a frame costs more after `onUpdate` returns. On its timings for firmware 8.26, the same script on the release build takes 2444 ms and draws 72 frames, with a p50 and p95 of 27.55 ms. These are predictions for the 51 mm model. Afterglow hasn't been timed on hardware.
