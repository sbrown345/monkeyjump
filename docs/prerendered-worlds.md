# Twenty ways to fake a world on a watch

A fēnix 9 Pro has no 3D calls and gives an app 768 KB of memory. It can stretch a ready-made picture in under a millisecond, though, and it can recolour one even faster. So a computer can do the hard drawing in Blender, and the watch only has to choose, stretch and tint.

We took ten old ways to draw a 3D world and ten effects, changed each to suit the watch, and built them all. Twelve small worlds came out of it, in one app called [Curios](../demos/curios/README.md).

![Twelve round watch screens: a tunnel with a burning ghost, a crypt, a brick shaft, a tower at night, a village, mountains, a tiny planet, a city, a doorway, a wet street, a scorched floor and a lantern.](../assets/curios.webp)

[Watch all twelve (MP4, one minute)](../assets/curios.mp4)

**The frame rates here are predictions.** `mj` works them out from timings taken on a real fēnix 9 Pro 51 mm with firmware 8.26, for the release build. Curios itself hasn't run on a watch yet. The screen can't show more than 46 frames a second, so 46 means "as fast as it goes".

## The short answer

- **Start with a palette.** The three tricks that swap a list of colours instead of drawing anything are the cheapest here and among the best looking: [light and sonar](#1-corridor-rings), [hiding by depth](#2-depth-in-a-palette) and [rain](#10-houses-that-turn-to-face-you).
- **For a first-person level, use rings and doorways.** Both run at 46 fps with most of the time for game code left over.
- **For a toy-like world, use blocks, a tower or a planet.** They run at 21 to 33 fps, which is fine for a slow game.
- **Skip the sideways raycaster** unless your game loops the loop.

## Ten worlds

| World | fps | Verdict |
| --- | --- | --- |
| [1. Corridor rings](#1-corridor-rings) | 46 | Use it |
| [2. Depth in a palette](#2-depth-in-a-palette) | 46 | Use it |
| [3. Sideways raycaster](#3-a-raycaster-on-its-side) | 25 | Works, but hard to read |
| [4. Turning tower](#4-a-turning-tower) | 30 | Use it |
| [5. Rolling log](#5-a-village-on-a-log) | 27 to 29 | Good for a path that only goes forward |
| [6. Ridge cards](#6-mountains-cut-into-cards) | 24 | Good from the air |
| [7. Tiny planet](#7-a-tiny-planet) | 30 to 33 | Use it. The least code of all |
| [8. Toy city](#8-a-toy-city) | 21 | Good for a slow game |
| [9. Doorway postcards](#9-postcards-through-a-doorway) | 46 | Use it |
| [10. Houses that turn to face you](#10-houses-that-turn-to-face-you) | 20 to 28 | Good, with fewer extras |

### 1. Corridor rings

<img src="../assets/curios/sonar.webp" width="230" alt="Walking down a lamp-lit stone corridor. A ghost burns away, then the light goes out and a blue wave of sound runs down the walls.">

A corridor is the same short piece again and again. Blender photographs a plain piece from 103 distances. The watch draws up to seven of them from back to front, and nudges the far ones sideways so that the corridor bends. Arches and candles are thin layers on top.

**Old idea:** the tunnel in early dungeon crawlers. **What's new:** each pixel's number says how deep in the piece it lies as well as its colour. One list of 256 colours can then light the near end and leave the far end dark.

**Getting the walk smooth took three tries**, though it ran at 46 fps all along:

1. **Never stretch a wall near you.** Stretching a photograph moves its walls a little wrongly, and the next photograph snaps them back. With one every quarter of a cell they jumped 20 pixels. Now you walk in strides of 1/48 of a cell, one each frame, and every stride has its own photograph.
2. **Stretch only what is far or thin.** Far walls hardly move, and a thin arch grows evenly, so a few photographs do. Candles in deep niches could do neither. They became candles on brackets.
3. **Light a ring by where it is, not by which photograph it shows.** Otherwise the light flickers at every change.

[distances.py](../demos/curios/art/distances.py) works out where each photograph is taken.

- **Limit:** you look straight ahead. Turning a corner needs its own set of pictures. The pictures take 6.4 MB of graphics memory and about 3 seconds to load.
- **Code:** `Rings` in [Tunnel.mc](../demos/curios/source/Tunnel.mc)

### 2. Depth in a palette

<img src="../assets/curios/crypt.webp" width="230" alt="A shrouded figure walks behind pillars and tombs in a crypt lit by two braziers. Then every depth turns a different colour.">

To walk behind a pillar, a game has to know what is in front. Here the picture itself knows. Its numbers hold one of 8 depths and one of 31 shades. The watch draws the whole crypt, then the walker, then the crypt again with a list of colours that makes everything further away than the walker see-through.

**Give each row of pillars a depth of its own, and compare with its middle.** We first compared the walker with the edges between depths. The walker's path ran along those edges, so they were drawn on top of a pillar they stood behind. The floor needs a depth that never hides anything, or it covers their feet.

- **Limit:** 31 shades for the whole scene, so the picture is dithered. The camera can't move.
- **Watch out:** the crypt is held in memory twice. One copy recoloured twice in a frame looked right in Garmin's simulator, but nobody has tried it on a watch.
- **Code:** [Crypt.mc](../demos/curios/source/Crypt.mc)

### 3. A raycaster on its side

<img src="../assets/curios/rays.webp" width="230" alt="Flying between brick floors and ceilings that step up and down, then looping the loop.">

A raycaster such as Wolfenstein's draws a wall as upright strips. `mj` predicts that plain shapes are quicker to draw flat than upright: one test wall took 17.3 ms in flat strips and 23.8 in upright ones. So this one is turned on its side. Each ray belongs to a row of the screen, the level is a cross-section, and the camera can tilt all the way round.

It works, but the gain doesn't last. Textured strips are stretched pictures, and those cost the same either way round on a real watch. Following the rays in Monkey C then takes half of the 40 ms frame. It is also hard to tell what you are looking at until it moves.

- **Code:** [Shaft.mc](../demos/curios/source/Shaft.mc)

### 4. A turning tower

<img src="../assets/curios/tower.webp" width="230" alt="A fox climbs a spiral stair round a stone tower as evening turns to night and the windows light up.">

The tower looks the same after an eighth of a turn, so sixteen pictures of each storey cover every direction. Four kinds of storey make a tower with no top. The stairs are thirteen small pictures placed round it. Day turns to night by changing colours.

**Old idea:** Nebulus, from 1987.

- **Limit:** the light has to come from the camera's side, or the repeat shows.
- **Code:** [Tower.mc](../demos/curios/source/Tower.mc)

### 5. A village on a log

<img src="../assets/curios/log.webp" width="230" alt="A fox trots along a village path that rolls up over the horizon. Cloud shadows drift by, then night falls.">

The village is one long picture that joins its own start. The watch cuts the part in view into 22 rows and draws them as if they were wrapped round a log. Far rows get thinner and rise over the horizon.

**Old idea:** the rolling worlds of Animal Crossing. The cloud shadows are the [film grade](#ten-effects) below.

- **Limit:** houses are painted on the ground, so they lean away as they come close.
- **Code:** `Village` in [Outdoors.mc](../demos/curios/source/Outdoors.mc)

### 6. Mountains cut into cards

<img src="../assets/curios/ridges.webp" width="230" alt="A red plane weaves and rolls through snowy mountains, leaving two white ribbons.">

A made-up landscape is cut into eight slices, and each slice becomes one picture of what it looks like from the front. The watch draws twelve of them from back to front. Flying forward only makes them bigger.

- **Limit:** near slices turn blurry, and you can't turn round. Nearly half of the frame is the graphics chip stretching pictures. Smoothing only the nearest cards saved time.
- **Code:** `Ridges` in [Outdoors.mc](../demos/curios/source/Outdoors.mc)

### 7. A tiny planet

<img src="../assets/curios/planet.webp" width="230" alt="A fox runs over the top of a small round planet with trees and houses, and jumps.">

Two round pictures turn at different speeds, and a fox runs on the spot. The app does almost nothing: the code takes 2.3 ms of each frame. The graphics chip does the work, because both pictures fill the screen and are turned.

- **Limit:** the ground picture is 400 pixels wide and stretched, so it is a little soft.
- **Code:** `Planet` in [Outdoors.mc](../demos/curios/source/Outdoors.mc)

### 8. A toy city

<img src="../assets/curios/city.webp" width="230" alt="A city turns slowly from above. Traffic flows along the streets, windows blink, and night turns to day.">

Seven kinds of block were photographed from sixteen directions, always from the same slant. The watch lays them out from back to front. No car is ever drawn: the road has numbered dots, and the colours move along them. The windows blink the same way.

**Old idea:** SimCity 2000, with a camera that turns.

- **Limit:** the city turns in small steps, and it takes about a second and a half longer to load than the simplest curio.
- **Code:** `City` in [Streets.mc](../demos/curios/source/Streets.mc)

### 9. Postcards through a doorway

<img src="../assets/curios/doorway.webp" width="230" alt="A walk down a corridor towards an arch, through which a moonlit hall grows until it fills the screen.">

The next room is a photograph hung in the doorway, cut by depth into four layers. Each layer grows at its own speed as you walk: the near columns quickly, the moon hardly at all. So the room opens up as you approach, and nothing is ever swapped. An earlier version changed between four whole photographs, and every change showed.

- **Limit:** you see the room from the doorway only. Cut to the real room when you step inside.
- **Code:** `Doorways` in [Tunnel.mc](../demos/curios/source/Tunnel.mc)

### 10. Houses that turn to face you

<img src="../assets/curios/drive.webp" width="230" alt="Driving at night in the rain between tall lit buildings whose windows shine back from the wet road. Then the rain stops.">

Each house was photographed from sixteen sides. The watch works out the angle to it and shows the nearest one, so you see its front and then its flank as you pass. The wet road is the same houses upside down and darker.

- **Limit:** rain and reflections cost 15 ms, which is the difference between 28 fps and 20. Keep one of them.
- **Code:** `Drive` in [Streets.mc](../demos/curios/source/Streets.mc)

## Ten effects

The costs come from a test with plain shapes, where `mj` timed a 38.2 ms frame with and without each effect. All ten are in Curios.

| Effect | Costs | How it works | See it in |
| --- | --- | --- | --- |
| **Rain and embers** | 2.9 ms | One picture holds the paths of hundreds of drops. The colours move along them, so 400 drops cost the same as 4 | Night drive, Crypt |
| **Sonar in the dark** | about 2.9 ms, not timed alone | A bright band of colour runs through the depths of the corridor | Corridor, after START |
| **Burning away** | 2.9 ms for 5 | Each pixel has one of 8 random turns. They glow and vanish in that order | The ghost in the corridor |
| **A shadow towards you** | 2.1 ms for 3 | The figure's soft outline, squashed and flipped onto the floor | Corridor |
| **Film grade** | 3.6 ms | A tinted sheet multiplied over the whole screen: cloud shadows, night, dust | Rolling log |
| **A floor that remembers** | 1 ms a mark | The floor is a picture you paint on. Old marks cost nothing | Floor |
| **Bursts** | 10.9 ms for 20 | Four pictures of an explosion, turned, stretched and tinted | Floor |
| **Wet streets** | 4.7 ms for 10 | A soft wavy streak under each light | Night drive |
| **Ribbons** | 6.4 ms for 3 | The last twelve places of each wing tip, joined into one shape | Ridge cards |
| **Focus pull** | 4.3 ms for 12 discs | Three layers, each saved sharp, soft and very soft, and round glows that hide the change | Focus |

<img src="../assets/curios/floor.webp" width="230" alt="Sparks burst on a stone floor and leave scorch marks behind."> <img src="../assets/curios/focus.webp" width="230" alt="The focus moves from a lantern to the flowers in front of it, and the city lights behind swell into soft discs.">

**The best value** is the floor that remembers: 46 fps with sparks everywhere. **The dearest** is bursts, so show five and not twenty. **The surprise** is burning away, which is only a list of colours.

## What we got wrong

Before building anything, we timed each world with plain shapes in place of the art. That put them in the wrong order:

| World | Stand-in | Built | Why |
| --- | --- | --- | --- |
| Ridge cards | 24 ms | 41 ms | Large smooth pictures with see-through edges are work for the graphics chip |
| Toy city | 25 ms | 48 ms | Filling a round screen took more blocks than we had guessed |
| Sideways raycaster | 17 ms | 40 ms | The stand-in left out following the rays |
| Turning tower | 18 ms | 33 ms | 26 stairs, each placed by code |
| Doorway postcards | 28 ms | 22 ms or less | Far rings are tiny, so they cost almost nothing |

So test with real art, filling the real screen, before you choose.

Building it also turned up a fault in `mj`. A picture made of numbers keeps them, even while two numbers share a colour. `mj` forgot which was which, so the rain vanished. It is fixed, and matches Garmin's simulator.

## Rules that came out of it

1. **Copy pictures into buffers when a scene loads.** Drawing straight from a resource costs several times more.
2. **Work palettes out on the computer.** Mixing 248 colours on the watch takes about 20 ms. Loading a finished list takes nothing during play.
3. **Cut off empty space.** Trimming the blank top off each block made the city faster.
4. **Smooth only what is stretched.** A distant card looks better without smoothing, and costs less.
5. **Free one scene before loading the next.** Curios never uses more than 6.4 of the 8 MB of graphics memory.

To see any of these taken apart, open Curios with [DevTools](../demos/curios/README.md#see-how-each-one-works).
