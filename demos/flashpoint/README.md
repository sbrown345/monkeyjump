# MJ Flashpoint

A run-and-gun for the fēnix 9 Pro where every explosion relights the level. Sgt. Dash Flint waited in all day for a parcel. The card says "Sorry we missed you". The delivery network is run by M.U.M., a polite machine who has noticed that people slow her down, so Dash goes to collect it in person.

The scenery was modelled in Blender. The sprites and story pictures were generated with Codex. The music and most of the sounds are synthesised by the scripts in `art/`.

![Dash fires from the pier as an explosion lights the containers](../../assets/flashpoint.png)

## Play

| Control | Action |
| --- | --- |
| Hold the left or right half of the screen | Run |
| UP | Jump, and again in the air for a second jump |
| START | Fire, aimed at the nearest target ahead. Hold to keep firing |
| BACK | Grenade |
| DOWN | Swap weapon |
| Hold UP | Pause: resume, start again or give up |

To play it in a browser, export it as a web page:

```sh
mj web demos/flashpoint flashpoint.html --build --release --name "MJ Flashpoint" \
  --controls "touch=Hold the left or right side of the screen to run, up=Jump, hold up=Pause, start=Fire, back=Grenade, down=Swap weapon"
```

Dash has six flames of health and three lives. Falling down a hole costs a flame and puts him back where he last stood. Kills in quick succession raise a multiplier, up to 8. The five-round rifle never runs out, and the other four weapons are picked up along the way: a spreadsheet (spread gun), a laser pointer, a hot take (flamethrower) and push notifications (rockets). Finishing a level pays extra for time, health and taking no hits. The eight best scores keep their initials.

| Mission | Where | How you travel | Boss |
| --- | --- | --- | --- |
| Pier Pressure | Pier, loading dock, foundry, tank yard | Over containers and catwalks | Terms & Conditions, a tank on legs |
| Track & Trace | A night train in the snow | Along the roofs, over the gaps between wagons | Next Day Air, a cargo hexacopter |
| Temple Runtime | A jungle temple full of servers | Down flooded stairs and across a waterfall | Python, a very large python |
| Elevator Pitch | A skyscraper in the rain | Straight up, by lift and ledge | Streak Free, a window-cleaning spider |
| Head in the Cloud | M.U.M.'s floating depot | On a stolen drone, then on foot | M.U.M., in five moods |

Free the interns. Spare the cat.

Leave the title alone and the game plays itself. On the title, DOWN starts a demo and UP moves on to the next mission's.

## Replays

The game records each level you play. **Replays** in the menu plays the last run of each level back, START fast-forwards at four times the speed, and BACK stops.

A tape holds the inputs, not the pictures. A frame is one byte, its length in milliseconds, plus a second byte when the buttons changed. The rules in `World.update` read only those bytes and one seeded random generator, so playing them back plays the level again. Smoke, sparks and scrap draw from a second generator, because how many appear depends on the frame rate. A two-minute level takes about 5 KB. Tapes are kept in `Application.Storage`, up to 24 KB a level.

To check it, a test build recorded the autopilot through all five levels in `mj` and played each tape back. The clock, score, position, health, lives and ammunition at the end were the same for every level.

## Normal maps out of palettes

A watch app can't run a shader, but it can change a bitmap's palette in one call. So each pixel's 8-bit index names a *material*: its colour at night, the firelight it reflects, and one of 32 directions its surface faces. `art/bake.py` picks the 255 materials for each set of art with k-means.

To light a bitmap from the left, `Book.palette` works out all 255 colours for a light on the left, and `setPalette` swaps them in. The palettes for 9 directions and 5 strengths are made while the loading bar is up. During play, relighting a 128 × 152 piece of level is one `setPalette`, however many pixels it has.

- **The level** is a grid of these pieces. Their edges are dithered into each other, so a lit piece doesn't end in a hard line.
- **Soldiers, drones, barrels and smoke** keep a buffer for each light, because several can share the screen with different lights. The hero and the bosses change palette instead.
- **Shadows** are soft bitmaps. Strong firelight picks one that stretches away from it.
- The lowest bits of each palette colour hold its index. RGB565 drops them, but they keep any two colours from being equal, which would merge their materials.

## Camera zoom

Each mission opens close on Dash and pulls back. The camera jumps in when a boss blows up, and closes on Dash when the level ends. While it is close, the frame is drawn into a full-screen 16-bit buffer and `drawBitmap2` scales that onto the screen. The buffer takes 436 KB of the graphics pool, so it exists only during a zoom. If it doesn't fit, the game skips the zoom.

## Keeping it quick

`mj` predicts these times for the release build on the fēnix 9 Pro 51 mm, firmware 8.26, over 200 frames of the autopilot's run. They haven't been checked on the watch. On the title, `press up` once for each mission after the first, then `press down; wait N; frames 200`.

| Scene | Script | fps | p50 | p95 |
| --- | --- | --- | --- | --- |
| Loading dock | mission 1, 14s | 29.5 | 31.9 ms | 48.5 ms |
| Foundry | mission 1, 24s | 23.6 | 39.8 ms | 60.1 ms |
| Train, rear wagons | mission 2, 16s | 28.3 | 33.2 ms | 64.1 ms |
| Train, further on | mission 2, 24s | 23.8 | 38.1 ms | 76.0 ms |
| Temple, server hall | mission 3, 16s | 42.8 | 23.3 ms | 24.0 ms |
| Temple, the gorge | mission 3, 52s | 42.7 | 22.7 ms | 26.3 ms |
| Tower, floor 13 | mission 4, 30s | 36.0 | 28.3 ms | 29.8 ms |
| Cloud, drone ride | mission 5, 16s | 28.4 | 32.5 ms | 55.3 ms |
| M.U.M., furious | mission 5, 75s | 29.4 | 32.4 ms | 46.9 ms |

- The scenery is drawn before the game logic runs, followed by 13 tiny circles. The circles fill the GPU's command list, so the GPU starts on the scenery while the code is still busy (`Stage.submit`). In `mj` this costs 2 ms and saves 8. **It is untested on the watch.**
- Smoke, sparks and scrap are never moved. Each remembers where, when and how fast it started, and drawing works out where it is now. When frames get long, fewer are made.
- A bullet knows its target and arrival time when it is fired, so bullets in flight are never tested against enemies.
- The level is relit every other frame.
- A level and its enemies are loaded when it starts and released before the next full-screen picture. The art locked in the 8 MB graphics pool stays at 82% or less, because a watch restarted when 85% was locked.
- A silent clip plays when nothing else has for 1.5 seconds. Starting a sound after a longer silence froze a frame for 267 ms in `mj`.

## Build

```sh
bun src/cli.ts build demos/flashpoint --release
bun src/cli.ts record demos/flashpoint/bin/release/Flashpoint.prg out/flashpoint.mp4 "wait 5s; press down; wait 60s" --frames 4000 --from 9s
```

The art and sounds are checked in. To change a level, edit its model in `art/levels/` or its script in `art/missions.py`, then rebuild it with Blender 5.3 and [uv](https://docs.astral.sh/uv/). A change to the script alone needs only the second command. `bake.py` caches what it learned about each set in `out/flashpoint-raw`, so a fresh checkout has to render and bake every level once, and the sprite sets need the generated sheets, which aren't in the repo.

```sh
blender -b --factory-startup --python demos/flashpoint/art/levels/pier.py -- out/flashpoint-raw
uv run demos/flashpoint/art/bake.py pier
uv run demos/flashpoint/art/music.py title
uv run demos/flashpoint/art/sfx.py goose
```
