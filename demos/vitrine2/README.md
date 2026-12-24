# MJ Vitrine II

> **Tech demo.** **Purpose:** Prove that ready-made pictures from Blender can stand in for detailed 3D objects on a watch. **Goal:** Let you turn, tilt, go up to and relight six treasures on one table without noticing one picture hand over to the next.

Six treasures on one table, on the fēnix 9 Pro 51 mm. They were modelled and lit in Blender, and the watch turns them, relights them and moves in on them from ready-made pictures. [Vitrine](../vitrine) draws one textured model at a time from its faces.

![The table from the front, from the side, and between a warm and a cold lamp](../../assets/vitrine2.png)

[Watch the preview (MP4)](../../assets/vitrine2.mp4): the table turns, a tap moves the lamp, the camera tilts overhead and more objects arrive. It was recorded in `mj`.

| Control | What it does |
| --- | --- |
| Hold a finger on the left or right edge | Turn. The table turns by itself again after 3 seconds |
| Hold a finger on the top or bottom edge | Look down on the table, or along it |
| Flick or drag | Orbit and tilt. After a flick the table goes on turning |
| Tap a treasure | Go up to it. Tap it again, or tap beside it, to go back |
| START | Change the light: lamplight, moonlight, fire and ice |
| UP or DOWN | Closer or farther |
| Hold UP | The demo options |
| BACK | Leave |

The demo options, which are in the release build too:

| Item | What it does |
| --- | --- |
| Stats | Frame rate, frame time, objects on the table and pictures changed a second |
| Show | The finished scene, the mesh over it, or the numbers in the pictures |
| Objects | 6, 12, 20, 30 or 45 on the table |
| Place lamp | A tap hangs the lamp over that point of the table. The edges don't turn the table while this is on, but a drag does |

## How it draws

The idea is the impostor: a picture that stands in for a 3D model. [Needle's box impostors](https://github.com/needle-tools/image-3d) store depth in the picture and search it for every pixel on the screen. The watch has no shaders, so an app can't do that. Here the computer uses the depth when it bakes, and the watch gets only what it takes to bend a picture.

![Six views of one scene: the picture numbers in false colour, the mesh over the finished scene, the finished scene, the lamp beside the crown, the lamp beside the vase, and thirty objects](../../assets/vitrine2-how.png)

Top: the numbers in the pictures, the mesh that bends them, and the finished scene. Bottom: a lamp placed on the left, the same lamp on the right, and 30 objects. All six come from the demo options.

### On the computer

1. **Render** ([`art/props.py`](art/props.py)). Blender renders each prop from 36 directions at 6 heights, from 6° to 66° up: 216 pictures a prop. Each one has the position of every pixel in 3D, and 16 lamps in a ring around the prop, each in a layer of its own.
2. **Turn colours into numbers** ([`art/bake.py`](art/bake.py)). Storing 16 lit copies of every picture would take far too much room. Instead, the baker sorts all of a prop's pixels into 255 groups that look alike under all 16 lamps. A pixel keeps only the number of its group, so a picture takes 1 byte a pixel.
3. **Mix the palettes.** A palette says what colour each of the 255 groups has under one lamp direction. Each prop gets 32 directions for each of the three lights.
4. **Work out the bends.** The camera is usually between two pictures. The positions from step 1 say how far each pixel should move as the camera turns or tilts. The baker fits that movement to a 3 × 3 mesh for the chest and to one transform for each small prop, and stores only the fit.

### On the watch, for each frame

1. **Aim the camera** (`look()` in [`source/Scene.mc`](source/Scene.mc)). One camera places every prop on the screen and sorts them from back to front.
2. **Pick the pictures** (`place()` in [`source/Prop.mc`](source/Prop.mc)). Each prop finds the picture nearest to its own angle. At most two props change picture in a frame, unless one is far behind, so the work spreads out.
3. **Light them** (`light()`). A new picture is copied into a buffer as numbers, the palette for the lamp's direction turns the numbers into colours, and the result is kept until the picture or the lamp changes. Shadows and glints move with the lamp, because the palette came from real renders.
4. **Draw** (`draw()`). The table is one flat picture and each shadow is one soft blob. Each prop is then drawn with `drawBitmap2` and a transform: its bend, times how far the camera has turned since that picture. That is 1 draw for a small prop and 9 for the chest.

### The lamp

- **It stands still by default.** A lamp that moves by itself goes in 32 steps, and each one repaints every prop, which flickers.
- **It can hang over the table.** Each prop then works out its own direction to it and takes the palette for that. A tint dims the far ones, and shadows point away from it.
- **Its height can't change**, because every picture was lit from 48° up. That would take more lamps in the bake, and a number would have to stand for more looks.

### How well the bend works

How far off the pixels are halfway to the next picture, in pixels of the picture, from `art/bake.py`:

| Prop | Turned 5°, not bent | Bent | Tilted 6°, not bent | Bent |
| --- | --- | --- | --- | --- |
| Chest | 4.89 | 0.96 | 4.97 | 1.57 |
| Crown | 2.67 | 0.89 | 2.03 | 1.33 |
| Goblet | 1.73 | 1.03 | 2.58 | 1.74 |
| Vase | 1.87 | 0.56 | 2.29 | 0.88 |
| Coins | 2.24 | 0.58 | 1.51 | 0.82 |

**Why not 72 directions?** They halve the error of a turn (the chest's from 1.01 px to 0.49), but one height of them doesn't fit the 8 MB graphics pool with the rest of the scene. The watch would decode pictures again as the table turns, and `mj` predicts 19.0 fps instead of 27.5. More heights cost PRG size only, because the table turns within one of them.

**What it can't do.** Props cast no shadows on each other and don't reflect each other. They can't pass through each other either, because each is sorted as a whole. A picture seen from below or from straight above doesn't exist.

### See it work

Run `mj web demos/vitrine2 out/vitrine2.html --build --debug`, open the page and press **DevTools**. The **Table** tab shows the table from above with you, the lamp and which way each picture faces. Beside it is how the chest, or the treasure you tapped, gets its picture, and below are the 216 pictures with the ones in use lit.

## Arrange your own table

The scene is the list in [`source/Layout.mc`](source/Layout.mc): which prop, where, how big and how far turned. A prop can stand in it more than once, as the vase does, and the second one shares the first one's pictures.

To add a prop, write a function for it in `art/props.py`, add its line to `PROPS` in `art/orbit.py` and bake. A small prop adds about 2 MB to the PRG, which is 21.5 MB now.

## Use it in a game

It suits a few detailed things that stand upright: a shop or inventory, a board game, a dungeon room, or a hero with a few enemies and pickups. Plan for about 10 small objects over a cheap background ([how many fit](#how-many-objects)). It doesn't suit crowds, fast action or things that tumble.

- **Can change while it runs:** where an object stands, its size, how far it's turned about its upright axis, the camera, and the lamp's direction, position, colour and brightness.
- **Needs a new bake:** an object lying on its side, one seen from below, a moving part such as the chest's lid, or a lamp at another height.

## Speed

`mj` predicts these times for the release build on the fēnix 9 Pro 51 mm, firmware 8.26, over the last 60 frames of each script. **They haven't been checked on the watch.**

| Scene | Script | fps | p50 | p95 |
| --- | --- | --- | --- | --- |
| The table turning | `wait 12s` | 27.5 | 34.6 ms | 40.8 ms |
| Up to the chest | `wait 6s; tap 233 200; wait 6s` | 24.5 | 39.0 ms | 46.7 ms |
| Up to the crown | `wait 6s; tap 105 260; wait 6s` | 22.7 | 43.8 ms | 50.0 ms |
| Holding the left edge | `wait 6s; drag 30 233 30 233 4s` | 20.4 | 44.7 ms | 51.1 ms |
| Three drags | `wait 6s; drag 120 200 340 160 1s; drag 340 160 120 300 1s; drag 120 300 340 200 1s` | 12.2 | 37.8 ms | 136.8 ms |

A sliding finger costs the watch about as much as the whole scene, whatever the app does with it ([MJ Drag](../../WATCH-PERF.md)). A resting finger costs little, so the edges are the smooth way to turn.

### How many objects?

The chest and five props, then small ones added from the demo options. The turning camera has Stats on, which costs about 5 ms a frame. The still one doesn't.

| Objects | Camera turning, p50 | fps | Camera still, p50 | fps |
| --- | --- | --- | --- | --- |
| 6 | 39.4 ms | 24.4 | 34.3 ms | 29.2 |
| 12 | 56.3 ms | 17.7 | 46.3 ms | 21.6 |
| 20 | 80.0 ms | 12.5 | 61.6 ms | 16.2 |
| 30 | 110.7 ms | 8.9 | 82.0 ms | 12.2 |
| 45 | 156.6 ms | 6.3 | 111.7 ms | 9.0 |

A small object costs about 2 ms a frame, and 3 ms while the camera turns, because then its picture keeps changing. Objects of the same kind share their pictures, so more of them take little memory. Each new kind takes about 0.4 MB of the graphics pool for the height on show.

The app decodes 180 pictures behind its loading ring, so the table turns without waiting for one. The other heights are decoded when a drag first reaches them.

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
