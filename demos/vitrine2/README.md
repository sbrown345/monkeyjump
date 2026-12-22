# MJ Vitrine II

Six treasures on one table, on the fēnix 9 Pro 51 mm. They were modelled and lit in Blender, and the watch turns them, relights them and moves in on them from ready-made pictures. [Vitrine](../vitrine) draws one textured model at a time from its faces.

![The table from the front, from the side, and between a warm and a cold lamp](../../assets/vitrine2.png)

| Control | What it does |
| --- | --- |
| Hold a finger on the left or right edge | Turn. The table turns by itself again after 3 seconds |
| Hold a finger on the top or bottom edge | Look down on the table, or along it |
| Flick or drag | Orbit and tilt. After a flick the table goes on turning |
| Tap a treasure | Go up to it. Tap it again, or tap beside it, to go back |
| START | Change the light: lamplight, moonlight, fire and ice |
| UP or DOWN | Closer or farther |
| Hold UP | Show the mesh, then the numbers in the pictures, then the finished scene |
| BACK | Leave |

## How it draws

The idea is the impostor: a picture that stands in for a 3D model. [Needle's box impostors](https://github.com/needle-tools/image-3d) store depth in the picture and search it for every pixel on the screen. The watch has no shaders, so an app can't do that. This keeps the depth in the bake, and sends the watch only what it takes to bend a picture.

- **Pictures.** Blender renders each prop from 36 directions at 3 heights. Each picture is transparent around the prop, so props can stand in front of each other.
- **Bending.** Between two pictures, the baker knows how far every pixel should move, because it has the depth. It fits that movement to a 3 × 3 mesh for the chest and to one transform for each small prop. The watch adds the fit, times how far the camera has turned, to a `drawBitmap2` transform.
- **Light.** Blender renders 16 lamps around each prop, each in a layer of its own. A pixel holds no colour, only a number for how it looks under all 16. The palette turns those numbers into colours for one lamp direction, so changing it moves shadows and glints, not only brightness. Each prop has 32 palettes for each of the three lights.
- **The lamp stands still.** Turning it is possible, but it moves in 32 steps and each step repaints every prop, which flickers.
- **One scene.** Every prop gets the same camera and lamp, and they are drawn from back to front. The table is one flat picture and each shadow is one soft blob.

How far off the pixels are halfway to the next picture, in pixels of the picture, from `art/bake.py`:

| Prop | Turned 5°, not bent | Bent | Tilted 8°, not bent | Bent |
| --- | --- | --- | --- | --- |
| Chest | 4.86 | 1.01 | 6.42 | 1.96 |
| Crown | 2.67 | 1.04 | 2.84 | 1.93 |
| Goblet | 1.71 | 1.19 | 3.18 | 2.37 |
| Vase | 1.86 | 0.63 | 2.92 | 1.23 |
| Coins | 2.13 | 0.64 | 2.14 | 1.15 |

**What it can't do.** Props cast no shadows on each other and don't reflect each other. They can't pass through each other either, because each is sorted as a whole. A picture seen from below or from straight above doesn't exist.

## Arrange your own table

The scene is the list in [`source/Layout.mc`](source/Layout.mc): which prop, where, how big and how far turned. A prop can stand in it more than once, as the vase does, and the second one shares the first one's pictures.

To add a prop, write a function for it in `art/props.py`, add its line to `PROPS` in `art/orbit.py` and bake. A small prop adds about 1 MB to the PRG, which is 10.9 MB now.

## Speed

`mj` predicts these times for the release build on the fēnix 9 Pro 51 mm, firmware 8.26, over the last 60 frames of each script. **They haven't been checked on the watch.**

| Scene | Script | fps | p50 | p95 |
| --- | --- | --- | --- | --- |
| The table turning | `wait 12s` | 26.6 | 36.1 ms | 41.6 ms |
| Up to the chest | `wait 6s; tap 233 200; wait 6s` | 23.9 | 40.6 ms | 47.6 ms |
| Up to the crown | `wait 6s; tap 105 260; wait 6s` | 22.4 | 44.7 ms | 50.9 ms |
| Holding the left edge | `wait 6s; drag 30 233 30 233 4s` | 19.6 | 46.4 ms | 53.5 ms |
| Three drags | `wait 6s; drag 120 200 340 160 1s; drag 340 160 120 300 1s; drag 120 300 340 200 1s` | 11.4 | 39.8 ms | 136.3 ms |

A sliding finger costs the watch about as much as the whole scene, whatever the app does with it ([MJ Drag](../../WATCH-PERF.md)). A resting finger costs little, so the edges are the smooth way to turn.

The app decodes 180 pictures behind its loading ring, so the table turns without waiting for one. The other two heights are decoded when a drag first reaches them.

## Build

```sh
bun src/cli.ts build demos/vitrine2 --release
bun src/cli.ts record demos/vitrine2/bin/release/Vitrine2.prg out/vitrine2/demo.mp4 "wait 28s" --from 5s --frames 2000
```

`call view.pose YAW PITCH LAMP` holds the camera and the lamp still for a screenshot, for example `"wait 6s; call view.pose 0.35 0.45 -0.5; wait 800ms; shot out/vitrine2/table.png"`.

The art is checked in. To change it you need Blender 5.3, [uv](https://docs.astral.sh/uv/) and an NVIDIA graphics card. The whole bake takes about a minute.

```sh
B="blender -b --factory-startup --python demos/vitrine2/art/props.py --"
for p in chest crown goblet vase coins; do $B views $p & done; wait
$B table
$B still chest 25 24 "$PWD/out/vitrine2/still-chest.png"
uv run demos/vitrine2/art/bake.py
```

`views` skips pictures it has already rendered, so delete a prop's files in `out/vitrine2/raw` after changing it. `save PROP` writes the prop as a `.blend` file, to look around in.
