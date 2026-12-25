# MJ Switchback

> **Playable demo.** **Purpose:** Find out whether the watch can run a driving sim on a textured 3D road with real hills. **Goal:** 15 fps or more in a race, with grip you can feel.

Three laps of a 2.4 km mountain circuit at dusk against three rivals, for the fēnix 9 Pro 51 mm. A lap takes about 80 seconds: from a village on the valley floor, up 78 m through woods, rock and two hairpins, through a tunnel, and down again above the valley's lights. The watch keeps your best lap.

| Control | What it does |
| --- | --- |
| Hold a finger on the left or right | Steer, for as long as you hold it |
| Hold a finger on the bottom of the screen | Brake for as long as you hold it. In its corners, brake and steer |
| DOWN | Brake until the car is slow enough for the bend |
| UP | Gas while you hold it. The first press takes the throttle from the car |
| START | The car keeps its foot on the gas again |
| BACK | Pause, then leave |

The car goes where you point it. It turns while you hold a side, more sharply the slower it goes, and drives straight on when you let go. It never follows the road for you, so hold, let go and tap your way round a bend. The grid shows where to hold, and in your first race everybody waits until you press something.

In a browser, A and D or the arrow keys steer, S or the down arrow brakes and W or the up arrow is the gas. On the watch, don't hold the DOWN button: the watch opens a shortcut of its own.

Three chevrons point the way of the next bend and light one after another. At the braking point they turn red and the watch buzzes.

The arc on the left fills while you keep to the road and touch nothing, faster near the quick line. A full arc gives 22% more pull. A tap or any button but BACK starts the race. START or UP starts or goes on from any screen, a tap does on the pause screen, and DOWN on the pause screen turns the sound off.

## How it works

- **The car.** `Car.mc` turns the nose at a rate that depends on speed alone, never on the road, and the tyres then pull the car round to where the nose points. At 100 km/h a held side turns it about 7 degrees in a quarter of a second and 28 in a second. Braking makes it slide for longer. Turning at speed costs speed, so a bend taken too fast comes out wide and slow. Grass has 85% of the road's grip and drags. A wall turns the nose along the road and takes some speed.
- **What you see.** The car's picture turns with its front wheels at once, and the camera swings round behind it more slowly.
- **Near road.** `Scene.mc` picks from pictures of a square of road, already drawn in perspective at 64 pairs of slants, and lays the nearest on its four corners. `art/slants.py` picks those 64 from what the camera sees round a lap, so that the painted lines meet at the joints.
- **Far road.** Farther off, the floor (`Ground.mc`) is a plan of the circuit, turned once a frame and laid out in nine strips. Each strip has its own height and slope, so the road climbs and the mountain rises on one side and falls away on the other. A row of firs stands along its skyline, and the valley is a picture under the mountains.
- **Walls and rails.** Each is a flat picture at a few slants, scaled to fit. The tunnel, cutting, woods and guard rails are all made this way.
- **Cars.** `Coupe.mc` draws all four cars from one Blender model, photographed in grey from 127 views: 50 close up, 39 at middling distance and 38 far off. The mirror images serve the other side. Views are closest together where cars are mostly seen, about 1 to 2 degrees apart near the tail. A tint gives each car its paint, and its lamps are a second picture on top. Each view is stretched a little towards the outline of the next set, so that a car keeps its size as it comes nearer.
- **Scenery.** Blender models too, photographed at the angles in `art/shots.py`.
- **Light.** `art/lights.py` paints the headlamps' pool, the brake lights and their glow on the road, which the watch adds to the finished view. Lamps in the village and the tunnel leave streaks on the wet road and sweep over the car.
- **Order.** `Scene.mc` draws the road section by section from far to near, with each section's walls, scenery and rivals, so nothing needs sorting.
- **Rivals.** They follow a racing line worked out by `art/track.py`, at a share of the speed each bend allows. A rival far ahead of you eases off, and one far behind tries harder.
- **Sound.** `art/sounds.ts` synthesises the engine at six levels of revs, and the crash and race signals. The watch plays one clip at a time, so tyre squeal is mixed into its own set of engine clips.
- **Memory.** When another app covers it, the game pauses and gives its graphics memory back, then loads again.

## Speed

`mj` predicts these times for the release build, firmware 8.26. **They haven't been checked on the watch.** Each driver does three laps with the rivals on the road. The player steers with real touches and brakes with DOWN.

| Driver | Laps | Place | Off the road | p50 | p95 | Slowest |
| --- | --- | --- | --- | --- | --- | --- |
| Bot | 83.5, 80.8, 80.8 s | 1 | 0% | 70 ms | 84 ms | 116 ms |
| Good player | 87.3, 85.2, 85.4 s | 1 | 1.5% | 68 ms | 82 ms | 117 ms |
| Slower player | 86.9, 85.0, 87.6 s | 2 | 5.8% | 68 ms | 81 ms | 116 ms |
| Beginner, two races | 89.6 to 100.7 s | 3, 2 | 21 to 23% | 69 ms | 83 ms | 115 ms |
| Nobody, after one tap | 133.9 s | 4 | 83% | 66 ms | 79 ms | 99 ms |

The slower player looks five times a second, reacts 300 ms late and misses some looks. The beginner reacts later still, misjudges how long to hold and misses a third of the warnings to brake.

The slowest frames are the first ones of the race, on the start line.

`mj verify` measures a peak of 7.2 of 8.0 MB of graphics memory and about 356 of 764 KB of app memory. It warns that a real watch once restarted with more than 85% of that graphics memory in use.

## What it can't do

- The engine note changes in steps, at most twice a second.
- Joints between road pictures still show in places as a thin line or a small step.
- A near wall can stand a little higher or lower than the one behind it.
- The land beside the road is one tilted plane, so distant hillsides are flat apart from their trees.
- There is one circuit, and no ghost or tilt steering.

## Build

```sh
bun src/cli.ts build demos/switchback --release
```

To check it, measure how the car answers a held side (`feel.ts`) and have all the drivers above race. It fails if the car turns too little or by itself, or a driver leaves the road too much or places badly:

```sh
bun demos/switchback/play.ts demos/switchback/bin/release/Switchback.prg
```

The DevTools tab shows the circuit from above, the racing line, the grip of each axle, speed round the lap and what was drawn this frame. It needs the debug build:

```sh
bun src/cli.ts web demos/switchback switchback.html --debug
```

The art is checked in. To change it, you need [uv](https://docs.astral.sh/uv/), and for `--render` Blender 5.3 and an NVIDIA graphics card:

```sh
uv run demos/switchback/art/bake.py --render
bun demos/switchback/art/sounds.ts
```
