# MJ Tilewind

> **Tech demo.** **Purpose:** Prove that the watch can show a 3D valley from one shared library of small tiles, relit by swapping palettes, with no 3D drawing. **Goal:** Walk and fly every path at about 30 fps with each picture ready in time, and let you peel the picture into its layers.

Walk and fly through a 3D valley on the fēnix 9 Pro 51 mm. A village, a bridge, a crystal cave and a lighthouse were modelled in Blender and turned into tiles.

![Walking to a striped lighthouse, inside the crystal cave, flying along a river, and flying over lit houses at night](../../assets/demos/tilewind.webp)

The idea comes from [BX3D](https://www.bxfoundry.com/bx3d/), which shows 3D scenes on tile hardware by sharing one library of tiles between many pre-rendered views. BX3D scrolls over a map and turns it. Tilewind follows a chase camera along paths instead, so it plays like an interactive film.

It tours itself from launch. Press anything to take over. After 25 seconds of standing still, the tour goes on.

| Control | At a junction | Walking | Flying |
| --- | --- | --- | --- |
| START, or tap the middle | Leave in the direction of the arrow | Jump | |
| UP or DOWN, or tap a side | Turn to the next way out | Turn round | Steer left or right |
| Swipe up or down | Skip time forward or back | the same | the same |
| Hold UP, or hold a finger | Show the colour layer, the ink layer, or both | the same | the same |
| BACK | Leave | the same | the same |

There are 46 stars. The middle one on each path needs a jump, and the ones in the air need steering. The watch keeps the ones you find, but not the tour's. Once you have them all, the next launch starts again from none.

## How a picture is made

Blender renders 1,312 keyframes: every 0.4 m along each path in both directions, three flights, and 36 directions at each of the 7 junctions. `art/codec.py` splits each one into two layers.

- **Colour** is 60 × 60 pixels, stretched to the screen. A pixel doesn't hold a colour. It names one of 251 materials, such as "west-facing roof tile", "grass under a lamp" or "the third stage of a wave".
- **Ink** is 240 × 240 pixels in four strengths. It adds outlines, shadows and curves, dithered over the colour.

The ink is cut into 12 × 12 tiles. The keyframes use 435,584 of them, and `art/tiles.py` finds 14,843 that can stand in for all the rest. They become the letters of a font, so a picture is 20 lines of text, about 273 letters. Lines leave out the blank tiles at both ends.

Hold UP to see the layers by themselves.

Two tabs in DevTools show more. **Valley** is a map with a dot for every picture, and Pip and the camera on it. **How it is drawn** shows the two layers, the pictures being written, and the palettes of a whole day. Run `mj web demos/tilewind out/tilewind.html --build --debug`, open the page and press **DevTools**.

## Palettes

There are 64 palettes for a day of four minutes, and changing one relights the whole picture.

- Lamps and windows light their surroundings at night, because the ground near a lamp is a material of its own.
- The sun is drawn in six places. The palette shows one at a time and gives the others the colour of the sky.
- Rivers, the sea, the waterfall and the landing pads move by rotating their entries.
- The ink is white in the font and takes its colour from the hour when it is drawn.
- Pip and the stars are ordinary sprites. Pip is tinted by the light of the hour.

RGB565 drops the lowest bits of a colour. They hold the entry's number, so no two entries are ever equal and none merge.

## Moving

The watch shows 10 keyframes a second and redraws the screen about three times for each.

- **Walking and flying** zoom the present keyframe towards the next. `art/codec.py` fits the zoom and shift from the depth of the scene.
- **Turning** slides two keyframes past each other. Each is drawn up to the line halfway between them, where both still reach the edge of the round screen.
- The next two pictures are built a few lines at a time while the present one is on screen.

## Speed

`mj` predicts these times for the release build on the fēnix 9 Pro 51 mm, firmware 8.26, over the last 60 frames of each script. **They haven't been checked on the watch.** In a two-minute tour in `mj`, every keyframe was ready in time.

| Scene | Script | fps | p50 | p95 |
| --- | --- | --- | --- | --- |
| Village path | `wait 14s` | 30.1 | 30.2 ms | 45.6 ms |
| Cave | `wait 34s` | 30.5 | 36.1 ms | 40.8 ms |
| Flight | `wait 62s` | 29.3 | 35.1 ms | 48.6 ms |
| Village at night | `wait 121s` | 34.5 | 30.3 ms | 37.8 ms |

The size of the library is set by memory. In Garmin's simulator a letter takes 8 bytes a row, rounded up to 64, whatever its width up to 32 pixels, and the graphics pool there holds 3 MB. The watch has 8 MB.

## Build

```sh
bun src/cli.ts build demos/tilewind --release
bun src/cli.ts record demos/tilewind/bin/release/Tilewind.prg out/tilewind.mp4 "wait 76s" --from 24s --frames 4000
```

The art is checked in. To change the level, edit `art/world.py` (land, paths, camera) or `art/scene.py` (models) and bake it again. You need Blender 5.3, [uv](https://docs.astral.sh/uv/) and an NVIDIA graphics card.

```sh
uv run demos/tilewind/art/world.py
blender -b --factory-startup --python demos/tilewind/art/scene.py -- camera
for s in 0 1 2 3; do blender -b --factory-startup --python demos/tilewind/art/scene.py -- frames $s 4 & done; wait
blender -b --factory-startup --python demos/tilewind/art/pip.py
uv run demos/tilewind/art/codec.py
uv run demos/tilewind/art/tiles.py
uv run demos/tilewind/art/bake.py
```

`frames` skips keyframes it has already rendered, and `camera` deletes the ones whose view it moved. After changing a model, delete `out/tilewind/raw`. `scene.py -- save` writes the scene as `out/tilewind/tilewind.blend`, to look around in.
