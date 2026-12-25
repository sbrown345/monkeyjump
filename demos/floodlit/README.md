# MJ Floodlit

> **Prototype.** **Purpose:** Find out whether tapping left and right feels like running, and what eight runners in a 3D stadium cost. **Goal:** A 100 metres that quick tapping wins, at 60 ms a frame or less.

One 100 metres race, for the fēnix 9 Pro 51 mm. Eight different runners, modelled in Blender, race in a full stadium on a bright day. You are the one in orange, in the near lane. A tap on the result runs again.

![Eight runners in their blocks at SET, just off the start line, side by side at 6.1 seconds, and the runner in orange crossing the finish](../../assets/demos/floodlit.webp)

| Control | What it does |
| --- | --- |
| Tap the left and right of the screen in turn | Run, one step a tap, with one finger or two |
| UP or DOWN, and START | A left and a right step |
| BACK | Pause, then leave |
| DOWN on the title or while paused | Sound off and on |

Wait for the gun after SET. Going early is a false start, and a second one puts you out. The dot on the side whose foot comes next swells as that foot falls due. The bar shows your pace: left of the green is too slow, and quicker is never worse. The line above it shows how far all eight have got, in the colours of their kits.

## How a tap becomes a step

- **What counts.** `Input.mc` puts a wide `Selectable` on each half of the screen and counts a finger landing. A touch that shows itself in another way (a lift, a tap, a release or a drag on a side no finger was known to be on) counts too, because nobody has measured what the watch sends when two fingers overlap.
- **What a step is worth.** `Stride.mc` compares the pace of the last four gaps with the pace the runner can take, which rises from 3.4 steps a second out of the blocks to 5.7 from 60 m. Too slow loses speed, and up to 6% is gained for quicker. An even rhythm at the runner's own pace wins too. The first rule tied the runner up for tapping too fast, and its first player, tapping as fast as they could, came last in 21 seconds.
- **A step that goes missing** is filled in, if the gap says there was one. Quick taps on one side count as one.
- **Rivals** (`Rivals.mc`) run times settled at the gun, from about 10.1 to 12.5 seconds.

## Who wins

Real touches and buttons in `mj`, release build. The first step comes 0.18 s after the gun, unless the line says otherwise.

| Player | Time | Place | Top speed | Steps counted / taps |
| --- | ---: | ---: | ---: | ---: |
| nobody | stopped at 0.0 m | - | 0.0 | 0 / 0 |
| ten taps, then nothing | stopped at 38.3 m | - | 10.7 | 11 / 11 |
| 3 a second | 12.05 | 7 | 9.6 | 36 / 37 |
| 4 a second | 10.49 | 3 | 10.9 | 42 / 43 |
| 5 a second | 9.77 | 1 | 11.6 | 48 / 50 |
| 6 a second | 9.62 | 1 | 11.7 | 57 / 58 |
| 7 a second | 9.53 | 1 | 11.9 | 66 / 67 |
| 9 a second | 9.38 | 1 | 12.1 | 83 / 84 |
| 12 a second | 9.29 | 1 | 12.4 | 110 / 111 |
| 16 a second | 9.28 | 1 | 12.4 | 146 / 147 |
| careless mashing, 11 a second | 9.91 | 1 | 11.9 | 70 / 107 |
| left only, 2.5 a second | 12.10 | 7 | 9.5 | 54 / 31 |
| left only, 5 a second | 11.69 | 6 | 9.6 | 55 / 59 |
| left only, 9 a second | 11.14 | 4 | 9.8 | 61 / 100 |
| random, 5 a second | 12.15 | 7 | 11.3 | 52 / 61 |
| random, 9 a second | 10.49 | 3 | 11.5 | 61 / 95 |
| perfect rhythm | 9.75 | 1 | 11.7 | 48 / 49 |
| perfect, off the gun in 0.30 s | 9.88 | 1 | 11.7 | 48 / 49 |
| rhythm, 25 ms jitter | 9.79 | 1 | 11.6 | 48 / 49 |
| rhythm, 50 ms jitter | 10.02 | 1 | 11.5 | 50 / 51 |
| rhythm, 25 ms, 5% missed | 9.80 | 1 | 11.6 | 48 / 48 |
| rhythm, 25 ms, 15% missed | 9.97 | 1 | 11.6 | 49 / 43 |
| follows the dot, 35 ms jitter | 10.18 | 2 | 11.6 | 47 / 48 |
| follows the dot, no jitter | 9.82 | 1 | 11.7 | 47 / 48 |
| rhythm, 35 ms jitter | 9.97 | 1 | 11.6 | 49 / 51 |
| rhythm, rests 1 s at 5 s | 10.48 | 3 | 11.6 | 47 / 48 |
| beginner 1 | 11.63 | 6 | 10.3 | 47 / 45 |
| beginner 2 | 11.17 | 5 | 10.4 | 47 / 45 |
| beginner 3 | 11.82 | 6 | 10.2 | 45 / 43 |
| buttons, 25 ms jitter | 9.78 | 1 | 11.7 | 48 / 49 |
| two fingers overlap | 9.79 | 1 | 11.6 | 48 / 49 |
| two fingers, second lost | 11.60 | 5 | 9.5 | 56 / 59 |
| two fingers, second late | 9.87 | 1 | 11.7 | 48 / 50 |

"Follows the dot" taps when the picture says so. The dot allows for a tap being heard up to a picture late. "Second lost" is a guess at a watch that ignores a finger landing while another is down, and "second late" at one that reports it once the first lifts. A second's rest at five seconds costs 0.73 s.

A tap shows in the first picture drawn after it, wherever in a frame it lands (5 moments each, on the first and the tenth step).

## How the picture is made

- **Runners.** `art/body.py` builds each one as smooth solids for every moment of a stride, and `art/photograph.py` photographs it from where the watch's camera stands for that lane. So the pictures are drawn at nearly their own size, and a runner has two sets: the drive out of the blocks seen from the start, and the upright stride seen in the race. The player has 16 moments in each, the others 10 and 12.
- **Feet that stay put.** A step taken is seldom as long as the one modelled. `Gait.mc` holds the foot that is down in its place on the track and makes up the difference in the air. In fewer than one picture in twenty is a foot that is down seen to move, mostly in the first strides.
- **Camera.** `Lens.mc` looks back at the line for the start, so that the faces show, then comes round to the side. It is level, so a line along the track is straight in the picture and needs only its two ends worked out.
- **Stand.** 32 m of stand and crowd, cut in 12 pieces that repeat, bent round both ends of the track. The crowd has two pictures.

`uv run demos/floodlit/art/bake.py` makes the runners again, and `… bake.py stadium` the rest. It needs Blender. `Lens.mc` and `Gait.mc` hold numbers that the scripts share, and say which.

## Speed

`mj` predicts 42.5 ms a frame at p50 and 51.8 at p95 over the 8,116 frames of that table's finishers, for the release build with firmware 8.26 costs. The longest race frame is 54 ms. Two of 100 to 130 ms load the picture of the player on the results screen, once the race is over. **It hasn't been checked on the watch.** Graphics memory peaks at 6.4 of 8.0 MB over two races with their results, and app memory at about 85 of 764 KB.

## Sound

The watch has crashed after many sounds started in quick succession, so a tap can't have a sound of its own. About every third step starts a clip of three foot falls at the pace of the taps, over the crowd. `tools/sounds.ts` makes the clips.

## The touch log

The debug build logs each touch and button event of a race and prints them on the results screen, so one ordinary race tells what two overlapping fingers send. `1233:HR1` is 1,233 ms after the gun, H (a finger landed), R (right), and 1 (the left finger was down just before; 2 is the right one and 3 both). `Touches.mc` lists the letters.

## Build

```sh
bun src/cli.ts build demos/floodlit --release
bun demos/floodlit/play.ts demos/floodlit/bin/release/Floodlit.prg
```

`play.ts` prints the table and fails if a runner nobody taps for moves, if quicker tapping is ever slower, or if a good rhythm doesn't win. `controls.ts` checks false starts, pausing, held buttons and touches with parts missing. It and the DevTools tab, which shows every tap and its worth, need the debug build:

```sh
bun src/cli.ts build demos/floodlit
bun demos/floodlit/controls.ts demos/floodlit/bin/Floodlit.prg
bun src/cli.ts web demos/floodlit floodlit.html --debug
```
