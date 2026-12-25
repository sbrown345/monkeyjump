# Duat

> **Game / tech demo.** **Purpose:** Prove that the [RayCrawl](../raycrawl) way of drawing textured 3D walls can carry a whole first-person game on a watch. **Goal:** Keep a tomb full of doors, secret walls and demons quick enough to fight through, from the title screen to the exit.

The tomb has keyed seals, sliding walls, pickups and three kinds of demon with their own attacks. Around it are a HUD and title, pause, death and stats screens. All art is drawn in code when the game loads, so it needs no image files. The pause menu turns sound and vibration on or off.

![The golden treasure vault, a mummy up close, a jar with a face in front of a wall of painted eyes, and a burning brazier beside a wall of jackals](../../assets/demos/duat.webp)

## What to read

| File | What it shows |
| --- | --- |
| [`source/Duat.mc`](source/Duat.mc) | The view: walls found a whole face at a time, then drawn as column slices, or as one picture when seen head-on (`drawWalls`), sprites clipped against a per-column depth buffer (`drawSprites`), the weapon and HUD, and detail levels that change the column width (`setDetail`). |
| [`source/Art.mc`](source/Art.mc) | Every texture and sprite drawn into `BufferedBitmap`s, one piece per frame (`step`), so loading never runs long enough to trip the watchdog. |
| [`source/World.mc`](source/World.mc) | Movement, collision, doors, secret walls, demons and pickups, also loaded a step at a time. |
| [`source/Sound.mc`](source/Sound.mc) | One effect at a time: the most important one of each frame, and a silent clip that keeps the audio output awake between them, because the first sound after about two seconds of quiet stalls the watch. |
| [`sounds.ts`](sounds.ts) | Makes the WAV files in `resources/audio`: `bun demos/duat/sounds.ts`. |
| [`source/Level.mc`](source/Level.mc) | The level as rows of characters. |
| [`source/Controls.mc`](source/Controls.mc) | Control presets saved in app storage. |
| [`devtools.js`](devtools.js) | A **Map** tab for the DevTools of `mj web demos/duat out/duat.html --debug`: the whole level, with you, every demon and every door on it. |

On a touch watch, UP walks forward, DOWN walks back, START strikes, and BACK or holding UP pauses. Tap a side to turn or the middle to strike. Without a touchscreen, START and BACK turn and striking is automatic. You can change what each button and tap does in the game.

## Check and play it from the command line

```sh
mj build demos/duat
bun tools/duat-level.ts [map.png]
bun tools/duat-play.ts [prg] [outDir]
```

- `duat-level.ts` checks the level: equal row widths, a solid border, walls beside every door, an exit reachable without secrets, room for every secret wall to slide, and every item and demon reachable. It prints the level's counts and can draw the map.
- `duat-play.ts` plays the whole level on Pharaoh, the default difficulty, with button presses only, reading the game's state with `inspect`. It fights, collects health and ammo before the two big rooms, opens the secret vault, fetches both keys and walks into the exit, saving screenshots and `log.txt` to `out/visuals/duat-play`. It exits 0 only on a win. `DUAT_DIFF_PRESSES=2` plays Mortal, the easiest difficulty. With `1` it plays Damned, the hardest, which it doesn't beat. `DUAT_RECORD=1` writes an animated PNG, and `DUAT_TRACE=100-150` saves a frame every 3 s in that window.

Use them as a pattern for testing your own game: a static check of the level data, plus a scripted run that has to reach the end.
