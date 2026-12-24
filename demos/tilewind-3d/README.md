# MJ Tilewind 3D

> **Tech demo.** **Purpose:** Prove that the watch can draw a solid 3D town with bitmap stretching alone, since it has no 3D calls. **Goal:** Walk and fly anywhere, over the roofs too, with straight lines that stay straight and a frame rate you can steer at.

Walk and fly anywhere in a small 3D town on the fēnix 9 Pro 51 mm. [Tilewind Town](../tilewind-town) bends pre-rendered panoramas, so its edges swim as you walk. This town has none: the watch draws every wall, roof and paving stone where it is, from the camera you steer.

![The town by day from the air, then at golden hour, dusk and night](../../assets/tilewind-3d-hours.png)

[Watch it (MP4)](../../assets/tilewind-3d.mp4): a flight over the roofs, then the town's own tour from golden hour to night. It was recorded in `mj`, in two takes.

It tours itself from launch. Press anything to take over. After 25 seconds of standing still, the tour goes on. There are 23 stars, and 8 of them are up among the roofs.

![All 23 stars circle Pip at night, and fireworks go up behind the clock tower](../../assets/tilewind-3d-stars.png)

Find them all and they fly round Pip, night falls, and fireworks go up over the town with the time you took. One star stays with Pip afterwards. While it lasts, `mj` predicts 11.3 fps (firmware 8.26), measured like the scenes under [Speed](#speed). The code is `source/Finale.mc`.

## Pip's round

![The pigs in their mud beyond the arch, Pip bouncing on one, their muddy thank-you, and the last letter](../../assets/tilewind-3d-pigs.png)

When you take over, a letter floats a few metres ahead. Pick it up to start a round, or walk past it and wander as before. There are five letters. Each has a clue instead of an address, and each one you deliver brings the next hour, from day to dawn. One goes on a roof. At night one goes to the pigs, who live in the mud beyond the east arch and wear bells: they ring more often as you get closer, and an arrow at the rim shows the way with each ring, so the round works with the sound off. For the other letters the arrow comes after 45 seconds. The watch keeps your best time.

You can bounce on the pigs at any hour. They don't mind. [Watch it (MP4)](../../assets/tilewind-3d-pigs.mp4).

The letters are a table in `source/Post.mc`, so a new round is a matter of names, clues and places. The pigs are in `source/Props.mc`.

| Control | What it does |
| --- | --- |
| UP | Tap to walk or stop. Held, it walks until you let go |
| Hold a finger on the left or right | Turn, walking or standing |
| Hold a finger above Pip | Walk, and turn as well when it is to one side |
| DOWN | A few steps back |
| Hold a finger at the bottom | Back up |
| START, or tap Pip | Leap. Do it again in the air to fly |
| Tap the sky | The next hour: day, golden hour, dusk, night, dawn. With a letter in hand, read it again |
| Any button or tap | Turn a page |
| BACK, twice | Leave |

You can land on the roofs. A thumb that rests costs nothing, but one that keeps moving does: the watch spends 6–9 ms on each event of a drag ([measured](../../WATCH-PERF.md), firmware 7.22).

## How it draws a town

The watch can stretch, turn and shear a bitmap, and everything here is made of that.

- **Walls and roofs.** A sheared bitmap is a parallelogram, and a wall seen at an angle isn't one. So each wall is cut into columns, and each column into two triangles. A triangle's three corners fix one exact shear.
- **Roofs under the camera.** A corner behind you has no place on the screen, and one just ahead lands thousands of pixels away. So a near slope is cut where its plane leaves the screen (`cutAt` in `source/Town.mc`). An edge that crosses the cut keeps its direction and only gets a new end (`beyond`). Leave both in if you draw your own slopes: a cut at a fixed, short distance magnifies the overlap between two triangles into spikes.
- **The floor.** The paving in front of the camera is turned into a buffer as if seen from above. 36 strips of that buffer, each at its own scale, lay it out to the horizon. Below the camera the paving is kept at 48 pixels to a metre in a patch that moves along, and beyond it at 20.
- **Trees, lanterns and the fountain** look the same from every side, so they are pictures that stand upright.
- **Near and far.** Every face has a small picture in memory. Within 9 m it gets a sharp one, painted a little in every frame, and the farthest make room when they pass 700 KB.
- **The distance.** Hills, sea and clouds are one picture all the way round.

To see it work, run `mj web demos/tilewind-3d out/town3d.html --build --debug` and open DevTools. The **Town** tab ([`devtools.js`](devtools.js)) shows the town from above with Pip, the camera's view, the walls and roofs it draws, the stars and where each letter goes. **One wall** follows the biggest wall in view from the light on it to its triangles to the screen.

## Light

Blender photographs each wall, roof and tree straight on, and keeps the colour of the paint apart from the light on it. The PRG holds the paint once, and for each hour one 384 × 528 sheet with the light of the whole town. The watch multiplies the two. That is the old palette trick with full colour: a new hour takes one small picture, and lamps, shadows and glowing windows come with it. The curtain closes for 2.2 seconds in `mj` while the town is painted again.

## Speed

`mj` predicts these times for the release build on the fēnix 9 Pro 51 mm, firmware 8.26, over the last 60 frames of each script. **They haven't been checked on the watch.**

| Scene | Script | fps | p50 | p95 |
| --- | --- | --- | --- | --- |
| The tour | `wait 40s` | 15.7 | 62.5 ms | 81.6 ms |
| Walking, with a short turn | `wait 7s; press enter; press up; wait 4500ms; tap 390 330; wait 5s` | 20.8 | 45.2 ms | 67.4 ms |
| Walking and turning, finger resting | `wait 7s; press enter; press up; wait 1500ms; drag 390 233 390 233 3000` | 12.5 | 72.0 ms | 102.8 ms |
| Walking and turning, finger sliding | `wait 7s; press enter; press up; wait 1500ms; drag 380 180 395 185 3000` | 8.0 | 81.7 ms | 132.5 ms |
| Flying | `wait 7s; press enter; press up; wait 2500ms; press enter; wait 400ms; press enter; wait 2500ms` | 15.1 | 65.8 ms | 82.5 ms |
| Standing with the whole town in view | `wait 7s; press enter; wait 11s` | 11.8 | 79.8 ms | 114.3 ms |

The town was meant to reach 20 fps on foot and does so only where few houses are in view. Bytecode takes about half of each frame, and the strips of the floor the largest part of the rest.

A sliding finger costs about 36 ms a frame in the watch's own firmware (`drag.event`, measured on firmware 7.22), whatever the app does with it. Turning is smoothest with a finger that rests at the side.

Drawing comes first in `onUpdate` and the game's logic after it, so that the GPU can work on the picture meanwhile. It starts on a list of commands when the list is full, and petals fill it up: a list holds ten anti-aliased circles or 143 bitmaps. Without the petals `mj` predicts about 1.6 fps less. This rests on the model fitted to MJ Speed's runs, and the trick itself hasn't been timed on the watch.

## What to know

- **Memory.** The buffers peak at 6.1 of the watch's 8 MB graphics pool in `mj`, over a 100-second tour, a flight and a whole round. The watch once restarted with 85% of the pool locked, and an earlier build of this app, which reached 88%, closed on it without an error (firmware 8.26). Whether that was the cause isn't known. Garmin's simulator has 3 MB, so there the app stops while it loads. A town cut down to fit runs there, with pale boxes round the trees and lamps, because that simulator multiplies clear pixels by its own rule.
- **Seams.** A thin dark line shows along the diagonal of a wall in `mj`, where the edge of one triangle fades out. Right over a roof, a faint tuft up to about 30 pixels high can show on the ridge where two columns meet. How the watch blends such an edge hasn't been measured.
- **Under another app.** The watch suspends an app that another one covers, with its graphics memory. After 1.5 seconds the town gives its memory back, and it loads again with Pip where it was. If there is too little memory, it waits instead of stopping.
- **Held buttons.** The watch has its own shortcuts on held buttons and on pairs of them, and those cover the game. So a tap is enough for every button here.
- **Size.** The release PRG is 8.0 MB, most of it paint.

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
$B/pigs.py
for s in 0 1 2; do $B/town.py -- pictures $s 3 & done; wait
uv run demos/tilewind-3d/art/bake.py
```

`town.py -- pictures` skips what it has already rendered, so delete `out/tilewind-3d/raw` after changing the plan. `town.py -- save` writes the scene as `out/tilewind-3d/town.blend`, to look around in.
