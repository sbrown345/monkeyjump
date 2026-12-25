# MJ Undercroft

> **Playable demo.** **Purpose:** Find out whether one moving lantern can light a whole first-person game on the watch. **Goal:** 15 fps in play, with light that falls off smoothly along the walls, the floor and the ceiling.

A slow horror crawler for the fēnix 9 Pro 51 mm. Climb three small floors to the daylight: an ossuary walled with bones, a brick wine cellar, and a tall chapel with stained glass. Two things live down there. One is blind and comes to noise. The other comes to light.

![A pillar of skulls in the ossuary, the butcher's table in the cellars, candles and stained glass in the chapel, and coloured light from a window on the chapel floor with the lantern out](../../assets/demos/undercroft.webp)

| Control | What it does |
| --- | --- |
| UP | Step ahead |
| DOWN | Turn right |
| START | Light the lantern or put it out, and go on from any screen |
| Hold a finger on the left or right | Turn |
| Hold a finger in the middle | Walk |
| Hold a finger at the bottom | Step back |
| BACK | Pause, then leave |

The lantern burns oil, and boots are loud while it is lit. Without it you feel your way: slower, almost silent, and harder to see. A pale arc on the rim shows which side a step came from, ahead being at the top, and it is wider the nearer the step was. The gates on the second and third floors need a key. DOWN on the pause screen turns the sound off.

## How it works

It grew out of [MJ Kitbash](../kitbash): walls are photographs of 3D parts at 21 slants, and each square has a baked list of the walls in sight, far to near.

- **Three places.** Each floor has six wall parts of its own, its own paving and ceiling, its own wall height and lantern colour, and two or three things that stand about, all modelled in Blender. `Kit` holds one floor's pictures and the creatures that live there. The next floor's take their place while the player climbs.
- **The stairs.** They are a real flight, two squares deep. The camera has few places, so the stairs were photographed from every one of the 40 near them: two squares of walking up, and a quarter turn to either side. The steps, the walls beside them and the light at the top therefore move against each other as they should. Farther off they are slanted pictures, as the walls are.
- **The climb.** Leaving a floor plays 16 pictures of the walk up its stairs, then a card. Pictures load during both, and START skips ahead.
- **Light along the walls.** A wall's slant says how far along a passage it is, so `art/bake.py` puts the lantern's falloff between a wall's two ends into the picture. The watch works out the light at each end and tints up to six slices to join them. The parts are lit from low on the right, where the lantern hangs, so the stone's relief catches it.
- **Walls beside the player.** Only a sliver of such a wall is in view, too little of a slanted picture to be sharp. So the parts most often met that way are also kept as left and right halves of a big picture, slanted when the game loads, and each takes one to three slices.
- **Floor and ceiling.** The player moves in steps and quarter turns of ten poses each, and every square has the same paving. So there are only 19 pictures each of the floor and the ceiling, with the lantern's pool in them, and each takes one draw. A weak light takes up to five strips. The nine for a turn are coarser, as nobody can study a floor that swings by.
- **The flame.** `Light` flickers, swings with each step, and carries less far as the oil runs low. With the lantern out, the eyes get used to the dark in 2.6 seconds.
- **Other lights.** Candles, light from a grate and the daylight on the stairs are baked into the walls near them. Candles and grates also light the floor with additive pictures, and in the Chapel a grate throws the colours of a window.
- **Walls in sight.** `art/bake.py` looks out from each of the camera's places, 76 to a square, and lists only what those can see.
- **Creatures.** 3D models photographed from eight sides, with the light where the lantern is: 93 pictures of the Listener and 78 of the Watcher. `Cast` picks the side from the way a creature faces. The Watcher's eyes shine before the rest of it can be seen.
- **Walking.** The Listener steps with one leg and drags the other, in eight pictures. The Watcher glides, and its hem, hair and rings follow late, in six. The picture goes by the distance walked, so a planted foot stays where it is, and a footstep sounds as a cycle begins. A chase has its own, faster gait from the front. Creatures turn over a quarter of a second, through the sides between.
- **Moods.** At rest they breathe and sway, by a slight shear of the picture. When they lose the player they feel about and look round. On noticing for the first time, a creature freezes, its head alone snaps round to the player whichever way it stands, and then its body turns to follow.
- **The lunge and the catch.** A lunge has five pictures: it crouches, rears up and comes down at the player. Then four close views follow, in which a mouth opens under the cloth or the hands close in. Only one of those is in memory at a time.
- **Shadows.** The outline of a creature's pose is laid on the floor, sheared away from the lantern, so it swings as the lantern does. It is longer and leans farther than a true shadow would, or the creature would hide it.
- **What they know.** Each noise has a reach. A creature in it goes to where the noise was, searches, and gives up. `Field` counts the steps there, a few squares a frame.
- **Learning each threat.** A first figure of each kind only stands there, and the lantern dies by itself as the player comes near. When it burns again, the figure is gone. A creature leaves the player alone until it has been in sight for a while or they come close. The first one of its kind to notice stands and stares for 2.8 seconds, and START puts the light out. The first grab in a game takes only the light and some oil. The next one ends the try.
- **Dread.** The flame shivers, shrinks and leans away from a creature within 5.5 squares, and the player's heart beats on the wrist from four. The drips and moans stop when something is within seven squares.
- **DevTools.** The Undercroft tab has the light on the map with its reach and falloff, the walls in the order they were drawn, each noise, what each creature heard and saw, its path, and charts of the oil and the frame time.
- **Memory.** When another app covers it, the game pauses and gives its graphics memory back, then loads again.

## Speed

`mj` predicts these times for the release build, firmware 8.26. **They haven't been checked on the watch.** The camera is held in every square, facing all four ways, at five poses, with the doors open and the creatures in place.

| Floor | Views | Full lantern, p50 / p95 / slowest | Oil at 20 | Lantern out |
| --- | --- | --- | --- | --- |
| The Ossuary | 1,300 | 41.4 / 57.2 / 70.8 ms | 42.9 / 57.3 / 74.6 ms | 42.1 / 55.4 / 66.3 ms |
| The Cellars | 1,460 | 43.8 / 60.6 / 84.7 ms | 45.2 / 60.4 / 76.8 ms | 44.0 / 58.0 / 74.5 ms |
| The Chapel | 1,400 | 48.4 / 70.7 / 97.0 ms | 49.8 / 69.8 / 83.6 ms | 48.1 / 67.2 / 83.1 ms |

The bot's game from the title to the daylight had a p50 of 53 ms and a p95 of 80 ms, with its own thinking, the climbs and the loading in it. A few frames that load pictures take up to 390 ms, behind the title, a climb or a card. Graphics memory peaked at 6.0 of 8 MB in the Ossuary, 6.1 in the Cellars and 6.7 in the Chapel, where both creatures live. `mj` warns from 6.8 MB, the 85% at which a watch once restarted.

## What it can't do

- The player can't walk freely, because the floor's pictures are for fixed poses.
- Only creatures cast a shadow.
- A bone pillar, a gate or a niche right beside the player is blurry, as its picture is stretched.
- Doors right beside the player show small steps in their edges.
- It needs more graphics memory than any other watch is known to have: Garmin's device files give the ones tried 3 MB. There it says so and doesn't start.

## Build

```sh
bun src/cli.ts build demos/undercroft --release
```

To check it, have the bot play each floor, then the whole game, and time every view:

```sh
bun demos/undercroft/play.ts demos/undercroft/bin/release/Undercroft.prg
bun demos/undercroft/through.ts demos/undercroft/bin/release/Undercroft.prg
bun demos/undercroft/tour.ts demos/undercroft/bin/release/Undercroft.prg 100
```

The art is checked in. The maps and measurements are in `art/plan.py`, and each floor's parts in `art/parts.py` (the Ossuary), `art/cellars.py` and `art/chapel.py`. `art/grounds.py` has the paving and `art/flights.py` the stairs. To change a creature or a thing, replace its pictures in `art/source` and correct its row in `plan.py`. Then run `bake.py`, which needs the renders of `render.py` in `out/undercroft/raw`. To make the pictures again, you need Blender 5.3, [uv](https://docs.astral.sh/uv/) and an NVIDIA graphics card:

```sh
blender -b --factory-startup --python demos/undercroft/art/render.py
blender -b --factory-startup --python demos/undercroft/art/render.py -- angel stairs-chapel   # only those
blender -b --factory-startup --python demos/undercroft/art/things.py
blender -b --factory-startup --python demos/undercroft/art/things.py -- watcher walk   # only that creature, and only that act
uv run demos/undercroft/art/bake.py
bun demos/undercroft/art/sounds.ts
```
