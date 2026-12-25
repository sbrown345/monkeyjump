# MJ Firebridge

> **Tech demo.** **Purpose:** Prove that a sprite-heavy run-and-gun with sound files can run on the watch. **Goal:** Keep soldiers, a tank boss, layered explosions and gunfire moving smoothly together, in code small enough to copy.

A side-scrolling run-and-gun for the Garmin fēnix 9 Pro (`466×466` round OLED). The commando runs by itself and you tap to shoot. The pixel-art sprites are generated, in a 16-bit arcade style. [Play it](https://sbrown345.github.io/watch-games/firebridge/) or [watch the clip](../../assets/firebridge.mp4).

![The commando blows up a barrel among soldiers, a row of explosions as the tank arrives, and a helicopter bursting into flames above the tank](../../assets/demos/firebridge.webp)

Firebridge was the proof of concept for [Sorry We Missed You](https://sbrown345.github.io/watch-games/sorry-we-missed-you/), a full run-and-gun with five missions. You can't win or lose: when the tank blows up, the run goes on.

## Gameplay & Controls

- **Auto-run**: the commando runs continuously along a scrolling riveted bridge over a desert warzone sunset panorama, auto-vaulting low obstacles and ground shells.
- **Tap anywhere on screen**: locks a crosshair reticle onto the tapped point (with generous touch-aim magnetism onto enemies, barrels, crates, incoming shells, and the boss) and fires a directed 3-round tracer burst — automatically switching to diagonal 45° aim-up for aerial targets like the attack gunship.
  - **Tap red fuel barrels** to trigger chain-reaction explosions that clear nearby soldiers.
  - **Tap wooden ammo crates** to smash them for a temporary 5-round rapid-fire boost.
  - **Tap the attack helicopter** overhead to blast it out of the sky.
  - **Tap incoming shells** to shoot them down mid-air.
  - **Tap the commando** (or press **UP**) to jump manually.
- **START**: auto-targets the nearest threat (for button-only play).
- **DOWN**: lob a high-arc grenade.
- **BACK**: exit.

## Watch Architecture

- Every dynamic sprite is **≤ 64×64** in `ALPHA_BLENDING_PARTIAL` (16-bit) `BufferedBitmap`s to stay below the 64×64 `Dc.bitmapSource` cliff.
- Ground characters & props (`Hero`, `Soldier`, `Barrel`, `Crate`) draw 1:1 with `drawBitmap` (zero transform cost); scaled targets (`Heli`, 4-part articulated `BossTank`, `Debris`, and 4-frame `Plume0..3`) share a single reused `AffineTransform` and 6-tuple matrix with `FILTER_MODE_POINT`.
- Boss meltdown layers non-AA `fillCircle` smoke, 2×–2.7× scaled pixel-art plumes, overlapping 1:1 `BLEND_MODE_ADDITIVE` OLED fire cores, an expanding 16-point AA `fillPolygon` shockwave, `setFill` screen flash, 2-frame hitstop, colour-batched sparks, and all 4 boss parts detaching and flying off-screen.
- Watch-safe prioritized 16 kHz WAV SFX via `Audio.Output` with A/B ping-pong clips for gunfire and explosions (avoids the fēnix 9 Pro `audioReplayStops` quirk where replaying the active clip stops it).

## Build & Profile

The packed sprites and 16 kHz WAV clips are already checked into `resources/`, so you can build and profile straight away (use `bun demos/firebridge/bake.ts` only when repacking raw sprite sheets in `out/firebridge-raw/`, which aren't in the repo):

```sh
bun demos/firebridge/build.ts
bun src/cli.ts perf demos/firebridge/bin/release/Firebridge.prg "wait 0.35s; tap 330 280; wait 0.28s; tap 320 134; wait 0.18s; tap 315 134; wait 1.7s; tap 330 245; wait 0.16s; tap 330 245; wait 0.16s; tap 330 245; wait 0.16s; tap 330 245; wait 0.16s; tap 330 245; wait 0.16s; tap 330 245; wait 1.4s"
```
