# MJ Sluice

> **Playable demo.** **Purpose:** Find out whether MJ Kitbash's way of drawing can carry low aisles under a high roof, a walkway that lies across the squares, and floors that move. **Goal:** 10 fps or more in play.

Two rooms for the fēnix 9 Pro 51 mm: a tiled hall between low aisles, and a tank of coolant with a walkway over it. mj predicts 69 to 93 ms a frame in thirteen views of them (firmware 8.26 costs). It has not been timed on a watch.

![A brute in the tiled hall seen from a low aisle, the hall between its vats, and the tank: the press over the walkway, and a drone over the glowing coolant](../../assets/demos/sluice.webp)

| Control | What it does |
| --- | --- |
| UP and DOWN on the title | Choose a level |
| START | Play, and fire |
| UP | Walk, or stop |
| DOWN | Step back, or stop |
| Swipe up anywhere | Change between the gun and the rocket launcher |
| Hold a finger on the left or right | Turn |
| Hold a finger in the bottom left or right corner | Strafe |
| Hold a finger in the middle | Walk |
| BACK | Pause, then go to the title, then leave |

Stand on the striped square by the hall's north wall to ride the lift. Mind the press over the walkway, and stay out of the coolant.

```sh
bun src/cli.ts serve demos/sluice
```

The Map tab in its DevTools shows the rooms, with buttons that jump to the lift, the press, the trap and the secret. A debug build also lists LOW ROOMS, the same map under one low ceiling.

## Playtest it

```sh
bun src/cli.ts build demos/sluice
bun demos/sluice/play.ts demos/sluice/bin/Sluice.prg out/sluice    # screenshots go to out/sluice
```

[`play.ts`](play.ts) plays with button presses and touches only, unlike the bot in the game, which the coolant doesn't hurt. Four players take the lift, find the secret, are interrupted and make for the way out, four go straight there, and one stands in the coolant until it dies. It prints how each ended with its health, kills and frame times. It fails if nobody on a route gets out, or if pausing, the best time or a fresh start goes wrong.

## How it works

`source/engine` is a later version of the engine in [MJ Kitbash](../kitbash), whose README explains how it draws. The machines, guns and sounds are Kitbash's too. The rooms, walls and floors are Sluice's own: `art/plan.py` has the map and the walkway, `art/walls.py` paints the walls without Blender, and `source/App.mc` hurts whoever leaves the walkway. After changing the map or a wall, run:

```sh
uv run demos/sluice/art/bake.py
```

Each part of the map has its own floor, ceiling, wall and lamps: timber and iron aisles, a tiled hall under a skylight, a red passage and a concrete tank with portholes. What that costs:

- Floors, ceilings, painted light and the colours of lamps cost no time, and no memory beyond the pictures that every level has.
- A wall part costs about 0.2 MB of the watch's 8 MB for graphics, or 0.6 to 0.7 MB with its largest pictures, which no part of the tall level has now.
- A high wall that is common needs four pictures: itself, what is over it, a pair of each for where a low ceiling hides some of it, and a stack of all for where none does. Without the pairs, the view down the passage took 10 ms longer.
- A side room with a low ceiling took up to 17 ms where it was in sight, so there is none.

What it borrows from other first-person shooters, all of which go by predicted times:

- The view nods and sways as the player walks, and jolts away from a hit or a blast. `source/Feel.mc` moves the finished picture, by `STEP_NODS` pixels at the most. Changing the height of the eye instead took 6.7 ms more in every frame, as each strip of the floor and ceiling had to be set again.
- A hit lights only the side of the screen that it came from, and a player who dies slumps over.
- One wall of the hall is a door, with rockets behind it. Light gets out under it and it has scraped the floor.
- A lift by the hall's north wall goes up to a ledge with rockets on it, and a press comes down on the walkway. It kills machines and takes 40 health. `source/Movers.mc` has both. They are blocks whose sides are pictures of walls, squashed or raised, and whose tops are plain polygons. There is nothing under the ledge, and no block can be wider or slanted.
- The far end of the walkway is a trap: the lights go out and a door between the rooms opens behind the player.
- The passage's lamp is failing, pickups float, and bubbles burst on the coolant.

The nodding takes under 1 ms. All of these together take 6 to 9 ms in a still view, and 10 to 13 ms while walking. From afar each side of the ledge and the press is one picture, and where a vat hides the ledge it isn't drawn. Pairs of a vat's squares as one picture saved only 1 ms, took 0.7 MB of graphics memory and flattened the light on them, so there are none.

**Known faults.** The walkway only looks raised, and is as high as the coolant. A shot tints the walls, but picks out no edges on them. About 0.05% of the pixels are drawn in the wrong order.
