# MJ Tilewind 3D

Walk and fly anywhere in a small 3D town on the fēnix 9 Pro 51 mm. [Tilewind Town](../tilewind-town) bends pre-rendered panoramas, so its edges swim as you walk. This town has none: the watch draws every wall, roof and paving stone where it is, from the camera you steer, and straight lines stay straight.

It tours itself from launch. Press anything to take over. After 25 seconds of standing still, the tour goes on. There are 23 stars, and 8 of them are up among the roofs.

| Control | What it does |
| --- | --- |
| START | Walk, or stop |
| UP or DOWN | Turn 30° left or right |
| Hold a finger on the screen | Walk that way from Pip, faster the farther the finger is |
| Tap Pip, or hold UP | Leap. Do it again in the air to fly |
| Tap the sky | The next hour: day, golden hour, dusk, night, dawn |
| BACK | Leave |

You can land on the roofs. A thumb that rests costs nothing, but one that keeps moving does: the watch spends 6–9 ms on each event of a drag ([measured](../../WATCH-PERF.md), firmware 7.22).

## How it draws a town

The watch has no 3D calls. It can stretch, turn and shear a bitmap, and everything here is made of that.

- **Walls and roofs.** A sheared bitmap is a parallelogram, and a wall seen at an angle isn't one. So each wall is cut into columns, and each column into two triangles. A triangle's three corners fix one exact shear.
- **The floor.** The paving in front of the camera is turned into a buffer as if seen from above. 36 strips of that buffer, each at its own scale, lay it out to the horizon. Below the camera the paving is kept at 48 pixels to a metre in a patch that moves along, and beyond it at 20.
- **Trees, lanterns and the fountain** look the same from every side, so they are pictures that stand upright.
- **Near and far.** Every face has a small picture in memory. Within 9 m it gets a sharp one, painted a little in every frame, and the farthest make room when they pass 900 KB.
- **The distance.** Hills, sea and clouds are one picture all the way round.

## Light

Blender photographs each wall, roof and tree straight on, and keeps the colour of the paint apart from the light on it. The PRG holds the paint once, and for each hour one 384 × 528 sheet with the light of the whole town. The watch multiplies the two. That is the old palette trick with full colour: a new hour takes one small picture, and lamps, shadows and glowing windows come with it. The curtain closes for 2.2 seconds in `mj` while the town is painted again.

## Speed

`mj` predicts these times for the release build on the fēnix 9 Pro 51 mm, firmware 8.26, over the last 60 frames of each script. **They haven't been checked on the watch.**

| Scene | fps | p50 | p95 |
| --- | --- | --- | --- |
| The tour, square | 17.2 | 56.6 ms | 78.3 ms |
| Walking, square | 16.1 | 55.8 ms | 83.6 ms |
| Flying over the roofs | 20.6 | 48.1 ms | 68.8 ms |
| Standing still | 16.7 | 54.9 ms | 80.7 ms |

The town was meant to reach 20 fps on foot and doesn't. Bytecode takes about half of each frame, and the strips of the floor the largest part of the rest.

Drawing comes first in `onUpdate` and the game's logic after it, so that the GPU can work on the picture meanwhile. It starts on a list of commands when the list is full, and petals fill it up: a list holds ten anti-aliased circles or 143 bitmaps. Without the petals `mj` predicts about 1.6 fps less. This rests on the model fitted to MJ Speed's runs, and the trick itself hasn't been timed on the watch.

## What to know

- **Memory.** The buffers stay under 85% of the watch's 8 MB graphics pool. Above that, `mj` warns that drawing a resource may restart the watch. Garmin's simulator has 3 MB, so there the app stops while it loads.
- **Seams.** A thin dark line shows along the diagonal of a wall in `mj`, where the edge of one triangle fades out. How the watch blends such an edge hasn't been measured.
- **Size.** The release PRG is 7.7 MB, most of it paint.

## Build

```sh
bun src/cli.ts build demos/tilewind-3d --release
bun src/cli.ts record demos/tilewind-3d/bin/release/Town3d.prg out/town3d.mp4 "wait 58s" --from 5s --frames 1100
```

The art is checked in. To change the town, edit `art/plan.py` and bake it again, with Blender 5.3, [uv](https://docs.astral.sh/uv/) and an NVIDIA graphics card.

```sh
B="blender -b --factory-startup --python demos/tilewind-3d/art"
python3 demos/tilewind-3d/art/faces.py
$B/far.py -- pictures
$B/hero.py
for s in 0 1 2; do $B/town.py -- pictures $s 3 & done; wait
uv run demos/tilewind-3d/art/bake.py
```

`town.py -- pictures` skips what it has already rendered, so delete `out/tilewind-3d/raw` after changing the plan. `town.py -- save` writes the scene as `out/tilewind-3d/town.blend`, to look around in.
