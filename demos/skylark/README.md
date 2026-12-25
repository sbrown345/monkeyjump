# MJ Skylark

> **Playable demo.** **Purpose:** Find out whether the watch can fly a camera anywhere over real mountains, tilting and turning freely. **Goal:** a median frame of 70 ms or less over a flight of the whole valley.

A small red plane, a valley 4 km across in the evening sun, and a grass runway, for the fēnix 9 Pro 51 mm. Fly wherever you like, or follow ten gold rings: under the viaduct, over the lake, up past a mountain tarn, between two peaks and back to land. The watch keeps your best score.

![Banking towards the ring under the viaduct, low over the lake with a ring ahead, turning over dark forest against the evening sun, and flying through a ring above the mountain tarn](../../assets/demos/skylark.webp)

| Control | What it does |
| --- | --- |
| Hold a finger on the left or right | Turn |
| Hold a finger on the top or bottom | Climb or dive |
| Hold a corner | Both at once |
| UP and DOWN | A step more or less power |
| START | Set up to land: low power, flaps down. Again: full power |
| BACK | Pause, then leave |

A tap or any button but BACK starts the take-off, and the plane leaves the ground by itself. With no finger down it levels its wings and holds its heading and height, for as long as you like. It doesn't steer round mountains. While a finger is down, nothing works against it.

Fly too slowly with the nose up and the wings stall: a warning sounds, the plane shakes and a wing drops. Let go, and it recovers. Wind rises over slopes that face south-west, and two warm places lift the plane too.

To land, line up with the runway and press START. The plane glides down and brakes by itself. The score is 50 for each ring, and up to 500 for landing gently, straight and near the middle. After a crash, a tap puts you back in the air at the last ring. While paused, UP goes back to the runway and DOWN turns the sound off.

## How it works

The watch has no 3D, only `drawBitmap2`, which can turn, stretch and slant a flat picture. Everything here is that, drawn from far to near. The camera's roll is a turn of the finished frame, and its pitch moves the horizon up and down, so the rest of the work is for a level camera.

- **The land.** `art/land.py` makes a height map and one photograph of the valley, 2 m a pixel, with the evening's shadows in it. Tiles of the photograph are read as the plane moves, into a window that wraps round. A tile that is still to come shows the far land's coarser picture.
- **The floor and hillsides up to 400 m.** `Scene.mc` turns the photograph so that ahead is up, once every few frames. Rows of that plan, five columns each, are then stretched to where their corners stand on the hillside. Between two turns, each piece allows for how the camera has moved. Over the flat floor, whole rows need no heights.
- **Mountains from 400 to 660 m.** These are squares of 128 m that stand still in the world. Each is a flat picture laid on the middles of its four edges. A twisted square can't meet its neighbours at the corners, so it's drawn 5% to 30% larger.
- **Everything farther.** `Distance.mc` paints the far mountains on a picture that is bent round the camera, a few squares a frame, for where the plane will be once it is done. Then it swaps the picture in. In a turn it paints twice as fast and aims ahead of the nose. Layers of haze go on between the squares, so ridges turn bluer with distance.
- **What is behind what.** `art/bake.py` works out ahead of time which squares can be seen from each part of the valley at six heights. The watch reads one list as the plane moves, so it never sorts or tests for that.
- **One slow job a frame.** Turning the plans, reading a tile, painting far squares, starting a sound and reading a new picture of the plane take turns.
- **The plane.** A Blender model from 23 angles of bank by 8 of pitch. The camera leans with 60% of the bank, so the plane rolls against the view.
- **Flight.** `Flight.mc` has lift, drag, weight and thrust, a stall, flaps and the air near the ground.
- **Sound.** `art/sounds.ts` synthesises the engine at six levels of revs, calm and in rushing wind, and the signals. The watch plays one clip at a time.

Two other ways to draw the ground were tried first. Squares laid flat from the photograph with perspective worked out for each took 430 to 480 ms a frame. Squares from pictures already drawn at many slants took 83 to 153 ms, changed the mountains' shapes and left holes.

## Speed

`mj` predicts these times for the release build, firmware 8.26. **They haven't been checked on the watch.** A scripted pilot flies the round with touches and buttons: take-off, ten rings, landing.

| | p50 | p95 | Slowest |
| --- | --- | --- | --- |
| The whole round, 3,350 frames | 69 ms | 90 ms | 115 ms |

`mj verify` measures a peak of 6.3 of 8.0 MB of graphics memory and about 306 of 764 KB of app memory.

## What it can't do

- Roads and rivers step sideways a little where two rows or columns of the ground meet.
- The far land is a picture from a moment ago. It shifts by a few pixels when the next one comes. In a long steep turn its edge can come into view for up to about 3 seconds, with plain green beyond it. That is 6% of the scripted round, mostly a narrow strip.
- Mountains nearer than 660 m are made of flat pieces, and from close by you can see where they overlap. Now and then a sliver of sky shows between two.
- Close to the ground the photograph is coarse: a pixel of it is 2 m.
- The engine's note changes in steps, and nothing else sounds while a signal plays.
- The control surfaces don't move.

## Build

```sh
bun src/cli.ts build demos/skylark --release
```

To check it, have the pilot fly the round, compare flights with and without each press, let go of the controls for two minutes, and fly badly:

```sh
bun demos/skylark/play.ts demos/skylark/bin/release/Skylark.prg
```

The DevTools tab shows the valley from above with every square drawn this frame, the plans and pictures they're cut from, and the land ahead from the side. It needs the debug build:

```sh
bun src/cli.ts web demos/skylark skylark.html --debug
```

The art is checked in. To change it, you need [uv](https://docs.astral.sh/uv/) and Blender 5.3:

```sh
uv run demos/skylark/art/land.py
blender -b --factory-startup -P demos/skylark/art/plane.py
blender -b --factory-startup -P demos/skylark/art/things.py
uv run demos/skylark/art/sky.py
uv run demos/skylark/art/bake.py
bun demos/skylark/art/sounds.ts
```
