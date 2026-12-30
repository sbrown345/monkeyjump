# MJ Curios

> **Tech demo.** **Purpose:** Find out which old ways to fake a 3D world still pay off on a watch when Blender does the drawing. **Goal:** Show twelve of them, each small enough to understand and copy, and keep the ones that didn't work so well.

![Twelve round watch screens, one for each curio](../../assets/curios.webp)

[Watch all twelve (MP4)](../../assets/curios.mp4), or read [how they work, what each costs and which to use](../../docs/prerendered-worlds.md).

| Curio | START | fps |
| --- | --- | --- |
| Lantern & sonar | Puts out the lantern, and sound lights the walls | 46 |
| Palette depth | Colours each depth | 46 |
| Sideways rays | Loops the loop | 25 |
| Turning tower | Turns the fox round | 30 |
| Rolling log | Day or night | 29, or 27 at night |
| Ridge cards | Rolls the plane | 24 |
| Tiny planet | Jumps | 33, or 30 in the air |
| Toy city | Day or night | 21 |
| Doorway postcards | Goes to the next hall | 46 |
| Night drive | Stops the rain | 20, or 28 when dry |
| Floor that remembers | Sweeps the floor | 46 |
| Focus pull | Moves the focus | 43 to 46 |

`mj` predicts these for the release build with timings from firmware 8.26. They haven't been checked on the watch. 46 is the most the screen can show.

UP and DOWN change curio. A tap does the same as START, except that it changes lane in Night drive and throws a spark in Floor that remembers. BACK exits. The lantern takes about three seconds to load, and the others up to two.

## See how each one works

```sh
bun src/cli.ts web demos/curios out/curios.html --build --debug
```

Open the page and press **DevTools**. The tab called **The trick** takes the curio on the watch apart, using its own pictures: the 103 pictures of a corridor and which are in use, the four layers of a hall, the crypt's near half, the rays through the level, the village laid flat, the sixteen sides of a block.

## Build

```sh
bun src/cli.ts build demos/curios              # debug, prints the frame rate every 3 seconds
bun src/cli.ts build demos/curios --release
```

```sh
bun demos/curios/play.ts demos/curios/bin/Curios.prg out/curios-play    # screenshots go to out/curios-play
```

[`play.ts`](play.ts) goes to each curio with the buttons, checks that START and a tap do what the table says, stays 20 seconds, is covered by another app and prints the load time and frame rate. One more player hurries through all twelve.

`call view.go 7` in an `mj run` script opens a curio of the debug build by number, from 0.

## Remake the art

[`scenes.py`](art/scenes.py) models every scene in Blender and renders it to `out/curios/raw`. [`bake.py`](art/bake.py) turns the renders into numbered pictures, their lists of colours and `source/Baked.mc`, in about half a minute.

```sh
blender -b --factory-startup --python-exit-code 1 --python demos/curios/art/scenes.py -- tower planet    # or no names, for all
uv run demos/curios/art/bake.py
```

The mountains, rain, sparks and glows are made in `bake.py` without Blender. `stalker.png` is a Blender render of a figure made for another project.

## Where to look

| File | What's in it |
| --- | --- |
| [Kit.mc](source/Kit.mc) | Loading numbered pictures, stretching and turning them |
| [Tunnel.mc](source/Tunnel.mc) | Corridor rings, sonar, burning away, doorways |
| [Crypt.mc](source/Crypt.mc) | Hiding by depth, embers |
| [Shaft.mc](source/Shaft.mc) | The sideways raycaster |
| [Tower.mc](source/Tower.mc) | Storeys, stairs, time of day |
| [Outdoors.mc](source/Outdoors.mc) | The village, the mountains and the planet |
| [Streets.mc](source/Streets.mc) | The city and the drive |
| [Still.mc](source/Still.mc) | The floor and the focus pull |
