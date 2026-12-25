# MJ Switchback

> **Playable demo.** **Purpose:** Find out whether the watch can run a driving sim on a textured 3D road with real hills. **Goal:** 20 fps in a race, with speed and grip you can feel.

Three laps of a 2.4 km mountain circuit at dusk against three rivals, for the fēnix 9 Pro 51 mm. A lap takes about 80 seconds: from a village on the valley floor, up 78 m through woods, rock and two hairpins, through a tunnel, and down again above the valley's lights. The watch keeps your best lap.

<p align="center">
  <img src="../../assets/switchback-village.webp" width="32%" alt="The orange car behind a yellow rival, between lit chalets with mountains at sunset beyond">
  <img src="../../assets/switchback-overtaking.webp" width="32%" alt="Overtaking the yellow rival, side by side at 140 km/h">
  <img src="../../assets/switchback-tunnel.webp" width="32%" alt="Braking in the lamplit tunnel, with red light on the road behind the car">
</p>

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

- **The car.** `Car.mc` turns the nose at a rate that depends on speed alone, never on the road, and the tyres then pull the car round to where the nose points. At 100 km/h a held side turns it about 6 degrees in a quarter of a second and 22 in a second. Braking makes it slide for longer. Turning at speed costs speed, so a bend taken too fast comes out wide and slow. Grass has 85% of the road's grip and drags. A wall turns the nose along the road and takes some speed.
- **What you see.** The car's picture turns with its front wheels at once, and the camera swings round behind it more slowly.
- **Near road.** `Scene.mc` picks from pictures of a square of road, already drawn in perspective, and lays the one that fits best on three of its corners. The road under the camera has 40 slants of its own, the rest of the near road 32, far pieces 32 and the tunnel's roof 24. `art/slants.py` picks them from what the camera sees round a lap, and for the nearest road off it too, so that the painted lines meet at the joints.
- **Far road.** Farther off, the floor (`Ground.mc`) is a plan of the circuit, turned once a frame and laid out in seven strips. Each strip has its own height and slope, so the road climbs and the mountain rises on one side and falls away on the other. A row of firs stands along its skyline, and the valley is a picture under the mountains.
- **Walls and rails.** Each is a flat picture at a few slants, scaled to fit. The tunnel, cutting, woods and guard rails are all made this way.
- **Cars.** `Coupe.mc` draws all four cars from one Blender model (`art/car/car.py`), lit by this scene's sunset and dark mountains. Your car has 21 full-colour views of its own, 1.6 degrees apart near the tail, so its glass, tyres and metal keep their colours. Rivals share 106 grey views: 29 close up, 39 at middling distance and 38 far off. A tint gives each its paint, and a second picture on top holds what the tint mustn't colour: lamps, rims, tyres and exhausts. Your car uses those too when it turns more than 33 degrees. The mirror images serve the other side. Each view is stretched a little towards the outline of the next set, so that a car keeps its size as it comes nearer. The soft shadow is a small picture that turns with the car, and an ellipse beyond 17 m.
- **Scenery.** Blender models too, photographed at the angles in `art/shots.py`.
- **Speed.** Red and pale kerbs, 4 m dashes and flecks in the tarmac repeat every 8 m. At 149 km/h the car covers 2.1 m in a 50 ms frame, a quarter of that, so they never seem to stand still or run backwards. As the car speeds up, the camera sinks by 35 cm and sees 7% wider. It drops back under power, comes closer under braking, and shakes by about a pixel near top speed and up to three on grass. Walls throw sparks and grass throws earth.
- **Light.** `art/lights.py` paints the headlamps' pool, the brake lights and their glow on the road, which the watch adds to the finished view. Lamps in the village and the tunnel leave streaks on the wet road and sweep over the car.
- **Order.** `Scene.mc` draws the road section by section from far to near, with each section's walls, scenery and rivals, so nothing needs sorting.
- **Rivals.** They follow a racing line worked out by `art/track.py`, at a share of the speed each bend allows. A rival far ahead of you eases off, and one far behind tries harder.
- **Sound.** `art/sounds.ts` synthesises the engine at six levels of revs, and the crash and race signals. The watch plays one clip at a time, so tyre squeal has its own set of engine clips, and so does the wind above 108 km/h. A rival that goes by, the start gate and both ends of the tunnel whoosh.
- **Memory.** When another app covers it, the game pauses and gives its graphics memory back, then loads again.

## Speed

`mj` predicts these times for the release build, firmware 8.26. **They haven't been checked on the watch.** Each driver does three laps with the rivals on the road. The player steers with real touches and brakes with DOWN.

| Driver | Laps | Place | Off the road | p50 | p95 | Slowest |
| --- | --- | --- | --- | --- | --- | --- |
| Bot | 86.6, 82.7, 81.5 s | 1 | 0.2% | 50 ms | 59 ms | 89 ms |
| Good player | 86.0, 82.5, 82.3 s | 1 | 1.1% | 48 ms | 57 ms | 88 ms |
| Slower player | 88.1, 83.9, 83.2 s | 1 | 1.6% | 49 ms | 59 ms | 89 ms |
| Beginner, two races | 89.3 to 94.0 s | 2, 2 | 19 to 20% | 50 ms | 60 to 61 ms | 94 ms |
| Nobody, after one tap | 133.7 s | 4 | 83% | 48 ms | 59 ms | 74 ms |

The slower player looks five times a second, reacts 300 ms late and misses some looks. The beginner reacts later still, misjudges how long to hold and misses a third of the warnings to brake.

**About 5 ms of this rests on a guess.** The watch's GPU starts on a frame only when a list of drawing commands is full, or when the app is done. `Scene.send` draws eleven tiny rings in a hidden corner to fill the list early, so the GPU draws the road while the car and the numbers are worked out. `mj` models that list from watch measurements of other shapes, not of rings this small. Without the trick the bot's first 40 seconds take 57 ms at p50 and 72 at p95, instead of 53 and 62.

`mj verify` measures a peak of 6.7 of 8.0 MB of graphics memory and about 412 of 764 KB of app memory.

### What made it faster

The bot's p50 went from 70 to 50 ms.

| Kept | Why it helped |
| --- | --- |
| One pass finds the road, lays the strips and sorts the pieces | Each place is read and turned once |
| Scenery packed into whole numbers in `Track` | Reading one from an array takes as long as 12 sums |
| Road pictures laid by three corners, with less arithmetic | Half the bytecode for each piece |
| One plan and seven strips, not two and nine | Fewer draws into a buffer and to the screen |
| Walls on the road's edge drawn without a call | A call costs more than the sums in it |
| `Scene.send` | The GPU works while the app does. See above |
| Judging the bend and the sound after the last draw | The picture doesn't wait for them |
| Words and digits as pictures with one bit of transparency | Less memory and faster to draw |
| Road pieces to 100 m, scenery to 78 m, from 118 and 90 | 0.8 ms |

| Dropped | Why |
| --- | --- |
| Longer far pieces | The bends are too tight for them, and the lines broke |
| Every wall drawn without a call | No gain |
| Half-size lights, scaled up | Nobody has measured whether a watch adds light when it scales a picture |
| Road to 84 m, scenery to 66 m | 1.6 ms, but a far chalet goes missing, and beginners still don't reach 50 ms |
| Wind lines at the edges | 0.5 ms, and either too faint to see or in the way |
| Leaning the whole view into bends | Every picture would have to turn. The car leans instead |
| A whoosh for every post | Starting a sound takes 14 ms |

## What it can't do

- The engine note changes in steps, at most twice a second.
- Joints between road pictures still show in places as a thin line or a small step, and the nearest verge can look smeared in a hairpin.
- The car could do 198 km/h, but no straight is long enough: a good lap tops out near 149.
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
