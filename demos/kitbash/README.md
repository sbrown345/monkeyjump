# MJ Kitbash

> **Playable demo.** **Purpose:** Find out whether a Doom-style shooter can be drawn from a small kit of pre-rendered parts. **Goal:** 12 fps or more in play, with clean joins between parts.

Five levels for the fēnix 9 Pro 51 mm, with drones that shoot, brutes that punch, a Warden, a rocket launcher, medkits, ammo, red doors and their keys. The second, The Yard, goes outside at dusk: a ramp, a walkway round the wall, a bridge over goo, stacked containers, barrels that blow up, a cracked wall that a rocket opens, and a room where the lights go out. The fourth, The Cellar, has stone steps and a flooded vault that mirrors what stands round it, and only fires and the lantern you carry light it. The game plays itself behind the title until you press START.

![The Yard at dusk with a moon behind a crane, a shot lighting orange panels in Intake, the steps of The Cellar from the top, and its flooded vault, where a fire and the walls are mirrored in the water](../../assets/demos/kitbash.webp)

| Control | What it does |
| --- | --- |
| START | Fire, and go on from any screen |
| UP | Walk, or stop |
| DOWN | Step back, or stop |
| Swipe up anywhere | Change between the gun and the rocket launcher |
| Hold a finger on the left or right | Turn |
| Hold a finger in the bottom left or right corner | Strafe. With UP pressed before, walk and strafe at once |
| Hold a finger in the middle | Walk |
| BACK | Pause, then leave |

On the web page, E changes weapon too, W walks or stops, S steps back or stops, A and D strafe, and the left and right arrow keys turn.

You start with the launcher and three rockets, so you can try the swipe straight away and no level depends on finding it. Purple packs hold two more. A rocket hurts everything within two squares that no wall hides, you included if you stand too close. After the last one the gun comes back by itself.

Without ammo, START still hits whatever is right in front of you. DOWN on the pause screen turns the sound off.

## How it works

The idea of building views from shared pieces comes from [BX3D](https://www.bxfoundry.com/bx3d/).

- **Walls.** `art/parts.py` models fifteen parts in Blender and photographs each at 21 slants, because a flat wall's shape on the screen depends only on how much farther one edge is than the other. Distance and position are scaling, which the watch does in the draw call. `Walls.plain` draws a wall far enough off to be one picture, and `Walls.face` cuts a nearer one into slices where the nearest slant would put an edge more than two pixels out.
- **Levels.** `art/plan.py` holds them as letters, one for each square. `art/bake.py` lists the walls each square can see, far to near, for 16 headings, so the watch searches for nothing. It also fails if a key, an item or the way out can't be reached.
- **Parts for each level.** A level uses six to nine of the 23 parts. `Kit.want` drops the others and loads only what's missing. The level's own tables come in four pieces, because loading one takes twice its size, and the old level goes first.
- **Floor and ceiling.** One picture of each for a level, with its light baked in. The watch turns it once a frame into a plan of what's ahead and lays that out in strips. The strips are longer where it's darker, and those that walls hide are left out. The raised floor is laid only in the strips where it shows.
- **Monsters, doors, items and fireballs.** `Cast` sorts them by how many squares away they are, and `Walls.draw` draws each between the walls behind it and those in front. It places what never moves once for each square you enter.
- **Heights.** A floor can be at two heights, joined by a ramp. A wall's picture is sheared to its height, and the strips of a floor move and lean to any height or slope, so none of it needs new pictures. That is why tall things outside are two pictures, one on the other.
- **What covers what.** Distance alone gets this wrong where there are two heights: the side of a ramp is long, and part of it is nearer than a wall that another part is farther than. `art/bake.py` gives each wall a rank for each square and heading: first what lies beyond the ramp, then the ramp and its rails, then the near side. From above, everything low comes before the raised floor. From inside, what is outside comes before the ceiling. `Cast.rank` puts monsters, shots and blasts in the same order. [`depth.ts`](depth.ts) checks it.
- **Shots on slopes.** You never aim up or down. A shot hits what is in the middle of the view if nothing stands on the line between, whatever its height. Monsters find their way with the same steps as before, so they use the ramp.
- **Sky.** `art/sky.py` renders one picture of the whole way round. The watch draws four or five slices of it, bent so the skyline turns at the walls' own pace.
- **Long parts.** Outdoor walls, ledges and containers are modelled two squares wide, so one draw call covers two.
- **Rockets.** `art/things.py` models the launcher, the rocket and five stages of its explosion. Each frame, `World.soar` checks the whole stretch a rocket covers, so a long frame can't take it through a wall, a door or a monster.
- **Swipes.** `Touch` waits until a finger has rested for 90 ms before it walks or turns, so a swipe does neither.
- **Light from shots.** Muzzle flashes, rockets, fireballs and explosions light the bricks, pipes and rivets from the side they are on. [More below](#light-that-follows-the-relief).
- **Finding the way.** `Field` counts the steps from every square to the player, eight squares a frame. Monsters walk downhill on it.
- **Sound.** `art/sounds.ts` synthesises the effects.
- **Memory.** When another app covers it, the game pauses and gives its graphics memory back, then loads again.

## Light that follows the relief

The watch can't work out a colour for each pixel in time, so the part of the work that depends on the shape of a wall is done in Blender.

1. `art/relief.py` photographs each part again in white plaster, with a red light at its left end and a green one at its right. What comes out red leans left, and what comes out green leans right.
2. `art/bake.py` turns that into two *light pictures* for every other slant: only the pixels that lean left, and only those that lean right. The rest is see-through.
3. On the watch, `Lights.at` splits the light that falls on a slice of wall into three. The flat surfaces take their share as the slice's tint. If enough light comes from the left, the left picture is drawn over the slice, tinted with that light, and the same for the right. So one pipe can be orange on one side and blue on the other.

A wall close to a light is cut into more slices, each with its own tint, so the light fades along it. Past three squares from the player, a wall gets the tint alone.

A rocket is the brightest light in the game. It is violet, so it can't be taken for a fireball, and reaches 5.5 squares, sliding along the walls, floor and ceiling as it flies. Its explosion reaches seven squares and cools from yellow to red in half a second. While either is there, the light pictures are used out to 4.6 squares. They are always counted first, so other lights are the ones left out when there are too many.

**Why not swap palettes?** Sorry We Missed You lights its walls by giving one bitmap another palette. Here the same part shows several times in a frame with different light on each, and nobody has checked that the watch can draw one buffer twice in a frame with two palettes. `drawBitmap2` refuses palette buffers too, and `drawScaledBitmap` has no tint for the lamps and the distance. The light pictures need nothing new from the watch: each pixel is either solid or see-through, which every 16-bit buffer can hold.

They take 0.9 MB of graphics memory for a level. The largest wall pictures now share a buffer for every seven slants, which gave back 0.6 MB, because the watch pads each row of a buffer to 64 bytes.

## The Cellar

New kinds of graphics start in a level of their own, so the others stay as fast as they were.

- **Lantern.** `Lantern` is a table of tints by distance. The flicker, and the flash of a shot, only change how the table is read, so a brighter light costs nothing. How the light falls off along a wall is baked into the 21 slants of its pictures.
- **Steps.** `Stairs` draws each step as a top and a front, both as wide as the flight and sharing an edge. A picture can only be stretched and leaned, so a step that is much deeper at one end is cut into up to three pieces. Right underfoot, where that isn't enough, it's drawn as its exact shape in one shade. From 3.6 squares off, one picture holds two fronts.
- **Fires.** Each is a sprite with a soft glow over what's behind it, and its light on the floor and ceiling is baked into their pictures. It doesn't light the walls as a shot does: that took 7 ms of the middle frame, and left hard edges between one piece of wall and the next.
- **Water.** `reflect` draws the walls, monsters and ceiling round the pool upside down, darkened, before the floor. The floor's picture has holes where the water is, so the banks hide whatever isn't over it, and `depth.ts` checks that a reflection joins its wall at the waterline. It needs no picture of its own: the mirrored ceiling is the same plan as the real one, laid like a floor 3.14 squares below the eye. `art/bake.py` lists the walls that can show in the water from each square. Every reflection shares one height, which swells slightly, and two drops at a time leave rings. A dark line along the bank covers the steps in its edge close up.
- **Memory.** It loads its own parts and lets go of the last level's, as every level does. It has no sky and one ceiling, and takes less than The Yard.

## See it work

The **Kitbash** tab in DevTools has a live map of the level: the walls drawn in this frame in their order, their slices, the lights and what they reach, where a rocket will burst and how far that hurts, and the way each monster means to go. Beside it, the wall in the middle of the view is taken apart into its 21 slants and its light pictures, with those in use marked.

```sh
bun src/cli.ts web demos/kitbash out/kitbash.html --build --debug
```

## Speed

`mj` predicts these times for the release build, firmware 8.26. **They haven't been checked on the watch.** The camera is held in the middle of every square at 12 headings, with the doors open and the monsters in place.

| Level | Views | p50 | p95 | Slowest |
| --- | --- | --- | --- | --- |
| Intake | 1,464 | 42.7 ms | 52.6 ms | 61.3 ms |
| The Yard | 1,860 | 48.0 ms | 65.2 ms | 84.3 ms |
| Goo Works | 1,620 | 43.8 ms | 53.3 ms | 64.0 ms |
| The Cellar | 804 | 42.6 ms | 59.2 ms | 75.7 ms |
| The Core | 1,572 | 43.7 ms | 57.1 ms | 65.6 ms |

The Yard is the slowest because it shows the most: two heights of ground, a sky and more walls. Its worst views are from the walkway and the door at its end. The Cellar's are on the steps and at the top of them, where three floors and ceilings, the steps and most of its walls all show at once.

The same views while something lights them, p95:

| Light | Intake | The Yard | Goo Works | The Cellar | The Core |
| --- | --- | --- | --- | --- | --- |
| A shot just fired | 71.0 ms | 83.4 ms | 70.3 ms | 59.2 ms | 75.5 ms |
| One fireball | 69.2 ms | 80.7 ms | 69.0 ms | 71.1 ms | 75.2 ms |
| A shot, a fireball and one of the Warden's | 89.7 ms | 102.8 ms | 88.0 ms | 76.8 ms | 95.7 ms |
| A rocket in flight | 83.4 ms | 96.6 ms | 81.4 ms | 81.8 ms | 88.1 ms |
| A rocket's explosion | 85.1 ms | 98.7 ms | 83.1 ms | 82.1 ms | 90.1 ms |

In a room of Intake, the floor and ceiling take about 17 ms of each frame. In the yard, the ground and sky take about 13 ms.

## What it can't do

- Walls stand on a square grid. There are two floor heights and one straight ramp or flight of steps in a level: no lifts, and no room above another except under a bridge.
- The edge of the raised floor has no railing, so you can walk off it, but only the ramp leads up.
- A wall you stand right beside is smeared along its length, and its bricks step. A step right underfoot is one flat shade.
- Light from shots passes through walls, and a rocket's reaches farthest. It follows the relief to the left and right only, not up and down.
- Far down a corridor, a rocket's light changes in steps from one square of wall to the next.
- Water lies flush with the low floor, and you can't wade in. It doesn't mirror items, the walls in it don't light up with a shot, and the edge of a bank is still stepped, most of all round the fire.
- Floors, ceilings and monsters have no relief: a floor gets a pool of light, and a monster one tint.

## Build

```sh
bun src/cli.ts build demos/kitbash --release
```

To check it, have the bot play each level, then the whole game:

```sh
bun demos/kitbash/play.ts demos/kitbash/bin/release/Kitbash.prg
bun demos/kitbash/through.ts demos/kitbash/bin/release/Kitbash.prg
```

`held.ts` measures the tables above, in one to ten minutes for every light.

`depth.ts` takes the debug build and compares what each pixel shows with what is really nearest there, from every square at 16 headings, with things placed about and doors half open. It fails if more than 0.05% of the pixels it samples are wrong, and saves the worst views. The five levels take two to six minutes:

```sh
bun src/cli.ts build demos/kitbash
bun demos/kitbash/depth.ts demos/kitbash/bin/Kitbash.prg 0,1,2,3,4 out/depth
```

The art is checked in. To change it, you need Blender 5.3, [uv](https://docs.astral.sh/uv/) and an NVIDIA graphics card:

```sh
blender -b --factory-startup --python demos/kitbash/art/parts.py --
blender -b --factory-startup --python demos/kitbash/art/relief.py
blender -b --factory-startup --python demos/kitbash/art/cellar.py
blender -b --factory-startup --python demos/kitbash/art/things.py
blender -b --factory-startup --python demos/kitbash/art/sky.py
uv run demos/kitbash/art/bake.py
bun demos/kitbash/art/sounds.ts
```
