# MJ Tilewind Town

> **Tech demo.** **Purpose:** Prove that 360° panoramas, bent by a depth mesh, let you walk anywhere and look any way without a picture for every view. **Goal:** Cross the whole village with hardly a jump between panoramas, and show the method's limit: near things tear and turn grainy at their edges.

Walk anywhere in a small 3D village on the fēnix 9 Pro 51 mm. [Tilewind](../tilewind) keeps you on paths. Here there are no paths: 328 m² of square, alleys, two gates and a lookout over the sea, with the camera free to stand on any of it and face any way.

![Walking up to a gate in the village, the fountain by the clock tower, and the square at dusk and at night with its lamps lit](../../assets/demos/tilewind-town.webp)

It tours itself from launch. Press anything to take over. After 25 seconds of standing still, the tour goes on. There are 19 stars. The watch keeps the ones you find, but not the tour's. Once you have them all, the next launch starts again from none.

| Control | What it does |
| --- | --- |
| START | Walk, or stop |
| UP or DOWN | Turn 30° left or right |
| Hold a finger on the upper part of the screen | Walk, and turn towards that side |
| Hold a finger low on the left or right | Turn on the spot |
| Hold a finger at the bottom | Step back |
| Tap the sky | Skip three hours forward |
| Hold UP | Show the colour layer, the ink layer, the mesh, or everything |
| BACK | Leave |

Walk at a wall and the camera turns along it until the way is clear.

## How it can go anywhere

The camera could be at any point. Three things make a small set of pictures enough.

- **Spots.** Blender renders a 360° panorama from each of 263 spots, 1.2 m apart in a triangular lattice. Turning only slides the panorama, so it needs no pictures of its own.
- **A mesh.** Each panorama has the distance of its scene at 112 points. The watch moves those points by how far the camera is from the spot, and bends the picture between them. Near things pass by faster than far ones, and the next panorama takes over where the last one left off.
- **Sprites.** Lanterns, stars and Pip are too thin or too close to bend, so they are drawn on top at their true place. Each spot lists the lanterns and stars it can see, and how far Pip can walk ahead before meeting something.

`art/rehearse.py` walks the tour offline and measures how far things land from their true place, in pixels of the 240-pixel picture (one is two screen pixels).

| Method | Off by, mean | Jump when the spot changes, mean | Median | 95% within |
| --- | --- | --- | --- | --- |
| Zoom and slide the panorama | 8.3 | 17.5 | 13.7 | 46.5 |
| Bend it with the mesh | 2.0 | 3.3 | 2.3 | 9.5 |

What still shows when the spot changes is the grain of the tiles, and the edges of things within about 2 m. Close to a wall, a gate or a stall those edges tear, because the mesh is too coarse to part a near thing from what is behind it. [Tilewind 3D](../tilewind-3d) avoids this by drawing each wall itself.

To see it work, run `mj web demos/tilewind-town out/town.html --build --debug` and open DevTools. The **Spots** tab ([`devtools.js`](devtools.js)) shows every spot from above, with the camera, the spot on screen and the next one. **Bent panorama** shows that spot's panorama, and the mesh that bends it to where the camera is.

## Tiles and palettes

The layers are Tilewind's: a colour layer that names materials, relit by its palette, and an ink layer cut into 12 × 12 tiles. The panoramas use 486,024 tiles, and 11,000 in a font stand in for all of them. The village shares Tilewind's palettes, Pip and `source/shared`.

The watch keeps two panoramas, the one on screen and the next, and only half of each. It builds a few rows of the next one in each frame, starting from where the camera is heading. If one isn't ready in time, the camera slows down until it is.

## Speed

`mj` predicts these times for the release build on the fēnix 9 Pro 51 mm, firmware 8.26, over the last 60 frames of each script. **They haven't been checked on the watch.**

| Scene | Script | fps | p50 | p95 |
| --- | --- | --- | --- | --- |
| South gate, walking | `wait 5s` | 21.5 | 48.7 ms | 59.4 ms |
| Square, walking | `wait 14s` | 22.1 | 47.3 ms | 55.7 ms |
| Lookout, walking | `wait 28s` | 26.3 | 35.3 ms | 51.5 ms |
| Standing still | `wait 1s; press enter; press enter; wait 6s` | 30.5 | 31.8 ms | 37.7 ms |

The release PRG is 7.0 MB. Each spot adds about 21 KB, so size limits how big a free area can be: 1,000 m² at this spacing would take about 800 spots and 18 MB.

## Build

```sh
bun src/cli.ts build demos/tilewind-town --release
bun src/cli.ts record demos/tilewind-town/bin/release/Town.prg out/town.mp4 "wait 58s" --frames 3000
```

The art is checked in. To change the village, edit `art/plan.py` and bake it again. That takes about a minute with Blender 5.3, [uv](https://docs.astral.sh/uv/) and an NVIDIA graphics card. The valley around it comes from Tilewind's `world.py` and `scene.py -- camera`, so run those two first.

```sh
B="blender -b --factory-startup --python demos/tilewind-town/art/town.py --"
$B spots
$B lantern
for s in 0 1 2 3; do $B frames $s 4 & done; wait
uv run demos/tilewind-town/art/panorama.py
uv run demos/tilewind-town/art/bake.py
uv run demos/tilewind-town/art/rehearse.py bent out/tilewind-town/bent.mp4
```

`frames` skips spots it has already rendered, so delete `out/tilewind-town/raw` after changing the plan. `town.py -- save` writes the scene as `out/tilewind-town/town.blend`, to look around in.
