# Demos

[Watch graphics by example](graphics.md) shows how to light a painting, move a camera and keep a character walking while scenery loads.

Every folder in `demos/` is a complete Connect IQ app to read, and [`mj new --from`](using-mj.md) turns one into your own app. The skill's [examples page](../skills/monkeyjump/examples.md) says which one to start from for each kind of view. The apps mj uses to measure the watch and test itself are in `lab/`.

These are tech demos: each one is here to prove or teach something, and its README opens with its purpose and goal. [Duat](../demos/duat) and [The Second Hands](../demos/second-hands) are whole games as well.

Press a picture to play it in your browser.

<table>
<tr><td width="160"><a href="https://sbrown345.github.io/watch-games/sunflower/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="../assets/thumbs/sunflower-still.webp"><img src="../assets/thumbs/sunflower.webp" width="140" alt="Light moves over a thickly painted sunflower"></picture></a></td><td>

[Sunflower](../demos/sunflower/README.md) is the one to start with for lighting.

**Purpose:** Teach how to light a still picture so that its surface looks raised.

</td></tr>
<tr><td width="160"><a href="https://sbrown345.github.io/watch-games/astra-camera/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="../assets/thumbs/astra-camera-still.webp"><img src="../assets/thumbs/astra-camera.webp" width="140" alt="The camera circles a cathedral court"></picture></a></td><td>

[Astra Camera](../demos/astra-camera/README.md) is the one to start with for perspective.

**Purpose:** Prove that a stack of flat pictures can act like a 3D room with a camera you place yourself.

</td></tr>
<tr><td width="160"><a href="https://sbrown345.github.io/watch-games/atelier-astra/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="../assets/thumbs/atelier-astra-still.webp"><img src="../assets/thumbs/atelier-astra.webp" width="140" alt="An explorer walks through a cathedral court with moving light"></picture></a></td><td>

[Atelier Astra](../demos/atelier-astra/README.md) combines live effects in three worlds.

**Purpose:** Prove that a detailed 3D scene made in Blender can stay alive while you walk through it.

</td></tr>
<tr><td width="160"><a href="https://sbrown345.github.io/watch-games/atelier-lab/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="../assets/thumbs/atelier-lab-still.webp"><img src="../assets/thumbs/atelier-lab.webp" width="140" alt="Layers of a pagoda courtyard slide past each other"></picture></a></td><td>

[Atelier Lab](../demos/atelier-lab/README.md) isolates parallax and brush highlights.

**Purpose:** Teach two ways to bring a finished picture to life: layers that slide, and paint that catches the light.

</td></tr>
<tr><td width="160"><a href="https://sbrown345.github.io/watch-games/vitrine2/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="../assets/thumbs/vitrine2-still.webp"><img src="../assets/thumbs/vitrine2.webp" width="140" alt="A treasure chest turns on a table"></picture></a></td><td>

[Vitrine II](../demos/vitrine2) puts Blender renders on a table you can turn, tilt and relight ([MP4](../assets/vitrine2.mp4)). Each treasure is a set of 216 pictures. The watch picks the nearest one, bends it towards the camera and colours it with a palette for the lamp's direction, so a tap can move the lamp. Hold UP for the demo options, with live stats, the mesh and up to 45 objects. `mj` predicts 27.5 fps with the table turning on firmware 8.26, which hasn't been checked on the watch. [How it works, step by step](../demos/vitrine2/README.md#how-it-draws).

**Purpose:** Prove that ready-made Blender pictures can stand in for detailed 3D objects.

</td></tr>
<tr><td width="160"><a href="https://sbrown345.github.io/watch-games/mirage/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="../assets/thumbs/mirage-still.webp"><img src="../assets/thumbs/mirage.webp" width="140" alt="A red biplane flies over a tropical sea"></picture></a></td><td>

[MJ Mirage](../demos/mirage) is a four-scene image-generated graphics showcase for the fenix 9 Pro combining Mode 7 perspective strips (*Cloudwing*), a Broken Sword-style painted noir scene with sweeping `BLEND_MODE_MULTIPLY` lantern darkness and `BLEND_MODE_ADDITIVE` light shafts (*Lantern & Glass*), a Mode 7-to-interior hybrid (*Astrolabe*), and an orbiting HD-2D diorama (*Candlekeep*).

**Purpose:** Show that painted pictures, bent and layered by the watch, can make four kinds of game scene.

</td></tr>
<tr><td width="160"><a href="https://sbrown345.github.io/watch-games/mirage2/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="../assets/thumbs/mirage2-still.webp"><img src="../assets/thumbs/mirage2.webp" width="140" alt="An island race circuit turns, with a bridge over the road"></picture></a></td><td>

[MJ Mirage 2](../demos/mirage2) pushes further with six demos: a five-story stacked 3D island race circuit with a drive-under stone overpass bridge and an 8-slice 3D sprite-stacked car (*Island 3D*), double-plane Mode 7 floor + ceiling (*Sky Trench*), real-time wave-sheared water reflections (*Kyoto Mirror*), OutRun elevation hills & curves (*Sunset Drift*), a 12-part articulated boss (*Clockwork Wyrm*), and a `setPalette`-cycled waterfall cavern (*Loom Cavern*).

**Purpose:** Prove that six old console graphics tricks run smoothly on the watch.

</td></tr>
<tr><td width="160"><a href="https://sbrown345.github.io/watch-games/firebridge/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="../assets/thumbs/firebridge-still.webp"><img src="../assets/thumbs/firebridge.webp" width="140" alt="A commando fights soldiers and a tank on a desert bridge"></picture></a></td><td>

[Firebridge](../demos/firebridge) is a small run-and-gun. It was the proof of concept for [Sorry We Missed You](https://sbrown345.github.io/watch-games/sorry-we-missed-you/). Copy it to start a sprite game: `mj new ice-bridge --from firebridge`.

**Purpose:** Prove that a sprite-heavy run-and-gun with sound files can run on the watch.

</td></tr>
<tr><td width="160"><a href="https://sbrown345.github.io/watch-games/tictactoe/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="../assets/thumbs/tictactoe-still.webp"><img src="../assets/thumbs/tictactoe.webp" width="140" alt="X wins a game of tic-tac-toe down the diagonal"></picture></a></td><td>

[Tic-tac-toe](../demos/tictactoe) pairs [two watches over ANT](scripting.md#two-watches-over-ant). The host broadcasts the board and the guest sends moves. Use `--peer` to play both sides in one script and capture both screens together.

**Purpose:** Prove that two watches can play one game together over ANT radio.

</td></tr>
<tr><td width="160"><a href="https://sbrown345.github.io/watch-games/station/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="../assets/thumbs/station-still.webp"><img src="../assets/thumbs/station.webp" width="140" alt="A railway clock face with a red seconds hand"></picture></a></td><td>

[Station](../demos/station) is a Swiss railway watch face with a red disc on the seconds hand, weekday, date and battery percentage. Run `mj run demos/station --build --state 'time=2026-03-29T10:09' "wait 1s; shot out/station.png; sleep; shot out/sleep.png; burnin 1h"` to preview both dials and check AMOLED burn-in. Copy its [burn-in protection](../demos/station/README.md): the sleeping dial slowly shrinks and grows around a fixed centre and rests alternate rows, so no pixel is lit for two minutes in a row.

**Purpose:** Show how to build an analog face that is safe to leave on an AMOLED screen.

</td></tr>
<tr><td width="160"><a href="https://sbrown345.github.io/watch-games/steps/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="../assets/thumbs/steps-still.webp"><img src="../assets/thumbs/steps.webp" width="140" alt="A ring fills as the step count climbs to 10,000"></picture></a></td><td>

[Steps](../demos/steps) shows today's steps against your goal as an app and as a glance. Run `mj run demos/steps --build --state 'steps=6420' "wait 1s; shot out/app.png; glance out/glance.png"` to see both.

**Purpose:** Prove that glances work.

</td></tr>
</table>

## More demos

| Demo | Purpose |
| --- | --- |
| [Curios](../demos/curios) | Find out which old ways to fake a 3D world still pay off on a watch. Twelve small worlds, with [a write-up of what each costs](prerendered-worlds.md) |
| [Tilewind 3D](../demos/tilewind-3d) | Prove that the watch can draw a solid 3D town with bitmap stretching alone, since it has no 3D calls |
| [Tilewind](../demos/tilewind) | Prove that the watch can show a 3D valley from one shared library of small tiles, relit by swapping palettes |
| [Tilewind Town](../demos/tilewind-town) | Prove that 360° panoramas, bent by a depth mesh, let you walk anywhere and look any way without a picture for every view |
| [Bellwake](../demos/bellwake) | Prove that a few layers of flat pictures can make a scene you walk through and turn all the way round |
| [Lantern Camera](../demos/lantern-camera) | Show how to draw a 3D room that takes several frames without the app stalling |
| [RayCrawl](../demos/raycrawl) | Find out how fast a first-person view drawn in columns can run on the watch |
| [Duat](../demos/duat) (game and tech demo) | Prove that RayCrawl's way of drawing walls can carry a whole first-person game |
| [MJ Kitbash](../demos/kitbash) (game and tech demo) | Prove that a small kit of pre-rendered wall pictures can carry a Doom-style shooter, indoors and out, with a ramp, two floor heights and coloured light from its shots |
| [MJ Sluice](../demos/sluice) (tech demo) | Find out whether Kitbash's way of drawing can carry low aisles under a high roof, a walkway that lies across the squares, a lift and a press |
| [MJ Undercroft](../demos/undercroft) (game and tech demo) | Prove that one moving lantern can light a whole horror game, by moving in fixed steps |
| [MJ Switchback](../demos/switchback) (game and tech demo) | Prove that the watch can race a textured 3D mountain road against cars rendered from Blender models |
| [MJ Floodlit](../demos/floodlit) | Find out whether tapping left and right in rhythm feels like running a 100 metres |
| [MJ Skylark](../demos/skylark) (game and tech demo) | Prove that the watch can fly a camera anywhere over textured 3D mountains, banking and turning freely |
| [The Second Hands](../demos/second-hands) (game and tech demo) | Prove that a rhythm game with a full band works on a watch that plays one sound at a time |
| [Vitrine](../demos/vitrine) | Prove that a watch can draw textured 3D models live, face by face, with correct perspective |
| [Tinker](../demos/tinker) | Prove that a watch can run little apps you write in JavaScript in the page next to it. A hundred come with it |
| [Afterglow](../demos/afterglow) | Prove that a black hole, a swimming jellyfish, a shape-changing knot and a tunnel of light can each run smoothly |
| [SDF Lab](../demos/sdf-lab) | Measure three 46 fps paletted 2D signed distance field effects (including split-palette 2-shape morphing) against a live 58-column CPU sphere-tracer |
| [SDF Hybrids](../demos/sdf-hybrids) | Show five SDF hybrids: morphing watch digits, a `16×16` lit metallic bevel, 3D-projected temple shockwaves, `ByteArray` SDF collision and 1-ray shadows, and a 30-column normal-lit sphere-tracer with a Z-clipped sprite |

This is how Vitrine II draws:

<a href="../assets/vitrine2.mp4"><img src="../assets/vitrine2-how.png" width="700" alt="Vitrine II. The numbers in its pictures, the mesh that bends them, the finished table, a lamp on the left, a lamp on the right, and thirty objects."></a>
