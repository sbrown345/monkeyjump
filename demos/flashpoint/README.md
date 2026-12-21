# MJ Flashpoint

A side-scrolling run-and-gun for the fēnix 9 Pro where every explosion relights the level. The scenery was modelled in Blender, the sprites were generated with Codex, and both carry a surface direction for every pixel. The level runs from a pier through a loading dock, a foundry and a tank yard to a walking boss tank at the citadel gate.

It plays by itself from launch. Touch any control to take over, and leave the controls alone for 8 seconds to hand them back.

| Control | Action |
| --- | --- |
| Hold the left or right half of the screen | Run |
| START | Five-round burst, aimed at the nearest target ahead |
| BACK | Jump |
| DOWN | Grenade |
| UP | Autopilot on or off |
| Hold UP | Menu: Resume, Restart, Quit |

## Normal maps out of palettes

A watch app can't run a shader, but it can change a bitmap's palette in one call. So each pixel's 8-bit index names a *material*: its colour at night, the firelight it reflects, and one of 32 directions its surface faces. `art/bake.py` picks the 255 materials for each set of art with k-means.

To light a bitmap from the left, `Book.palette` works out all 255 colours for a light on the left, and `setPalette` swaps them in. The palettes for 9 directions and 5 strengths are made while the loading bar is up. During play, relighting a 128 × 152 piece of level is one `setPalette`, however many pixels it has.

- **The level** is a grid of these pieces. Their edges are dithered into each other, so a lit piece doesn't end in a hard line.
- **Soldiers, drones, barrels and smoke** keep a buffer for each light, because several can share the screen with different lights. The hero and the boss change palette instead.
- **Shadows** are soft bitmaps. Strong firelight picks one that stretches away from it.
- The lowest bits of each palette colour hold its index. RGB565 drops them, but they keep any two colours from being equal, which would merge their materials.

## Keeping it quick

`mj` predicts these times for the release build on the fēnix 9 Pro 51 mm, firmware 8.26, over 60 frames ending at each point of the autopilot's run. They haven't been checked on the watch.

| Scene | Script | fps | p50 | p95 |
| --- | --- | --- | --- | --- |
| Pier | `wait 9s; frames 150` | 35.7 | 26.8 ms | 43.5 ms |
| Foundry | `wait 20s; frames 150` | 27.5 | 34.3 ms | 58.9 ms |
| Tank yard | `wait 32s; frames 150` | 39.0 | 23.6 ms | 34.9 ms |
| Boss | `wait 45s; frames 150` | 25.3 | 37.3 ms | 54.9 ms |

- The scenery is drawn before the game logic runs, followed by 13 tiny circles. The circles fill the GPU's command list, so the GPU starts on the scenery while the code is still busy (`Stage.submit`). In `mj` this is worth 6 to 11 fps. **It is untested on the watch.** The debug build turns it on and off every 2 seconds and logs `#F early=… fps=…`, so one run there settles it.
- Smoke, sparks and scrap are never moved. Each remembers where, when and how fast it started, and drawing works out where it is now.
- A bullet knows its target and arrival time when it is fired, so bullets in flight are never tested against enemies.
- The level is relit every other frame.
- A silent clip plays when nothing else has for 1.5 seconds. Starting a sound after a longer silence froze a frame for 267 ms in `mj`.

## Build

```sh
bun src/cli.ts build demos/flashpoint --release
bun src/cli.ts record demos/flashpoint/bin/release/Flashpoint.prg out/flashpoint.mp4 "wait 58s" --frames 4000 --from 6s
```

The art and sounds are checked in. To change the level, edit `art/level.py` and rebuild it with Blender 5.3 and [uv](https://docs.astral.sh/uv/). `bake.py` caches what it learned about each set in `out/flashpoint-raw`, so a fresh checkout has to bake every set once, and the sprite sets need the generated sheets, which aren't in the repo.

```sh
blender -b --factory-startup --python demos/flashpoint/art/level.py -- out/flashpoint-raw
uv run demos/flashpoint/art/bake.py level skyline
python3 demos/flashpoint/art/burst.py
```
