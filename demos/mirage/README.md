# MJ Mirage

> **Tech demo.** **Purpose:** Show that painted pictures, bent and layered by the watch, can make four kinds of game scene: a flight, an adventure game, a world map with a room to enter, and a small stage. **Goal:** Keep each scene looking painted while it moves and answers you, at about 30 frames a second.

The artwork is image-generated. The sprite, affine-strip and blend-mode techniques come from [WATCH-PERF.md](../../WATCH-PERF.md).

![A red seaplane flying at a gold ring by a lighthouse, a detective outside a lit shop in the rain, a glowing astrolabe in a domed chamber, and a hooded mage casting a rune circle in front of a chapel](../../assets/demos/mirage.webp)

## Scenes

1. **Cloudwing Mode 7** — Vintage red seaplane flying over a painted Mediterranean archipelago rendered with 18 horizontal affine/shear perspective strips, banked horizon roll, distance-haze tinting, `BLEND_MODE_MULTIPLY` cloud shadows, depth-sorted lighthouse and golden sky rings, and `BLEND_MODE_ADDITIVE` sun and boost glow.
2. **Lantern & Glass (Broken Sword++)** — Wide panoramic hand-painted Parisian alley with 1.26× parallax walk-behind streetlamp and railing masks, free `drawBitmap2` wind-shear swinging sign, volumetric `BLEND_MODE_ADDITIVE` window light shaft, sweeping `BLEND_MODE_MULTIPLY` lantern darkness map, light-zone character `:tintColor`, rain streaks, and a bezel-hugging radial UI with circular dialogue portrait.
3. **Astrolabe Hybrid** — Seamless iris transition between a Mode 7 golden cloud-sea airship overworld and a hand-painted Celestial Astrolabe Chamber featuring counter-rotating `BLEND_MODE_ADDITIVE` star-orrery rings and ambient `BLEND_MODE_MULTIPLY` lighting.
4. **Candlekeep HD-2D** — Orbiting snowglobe diorama combining a 14-strip perspective cobblestone floor, a perspective-skewed gothic chapel facade, flickering `BLEND_MODE_ADDITIVE` stained-glass and brazier blooms, an expanding arcane rune burst, grounded `BLEND_MODE_MULTIPLY` contact shadow, and circular tilt-shift framing.

## Controls

- **UP / DOWN**, **Swipe Left / Right**, **Hold UP (MENU)**, or **Tap top quarter**: Switch between the 4 scenes (top dots show active scene `1/4`–`4/4`).
- **Tap left / right middle**: Steer plane/airship, walk detective, or orbit the diorama.
- **START** or **Tap center**: Trigger each scene's signature effect (turbo boost, radial inventory & portrait, land/takeoff iris transition, or arcane rune burst).
- **BACK**: Exit.

## See how it works

The **How it works** tab in DevTools shows the trick of the open scene. For a flight or the diorama, that is the ground picture with the camera and the strips cut from it. For the alley and the chamber, it is the layers one by one. Run `mj web demos/mirage out/mirage.html --build --debug`, open the page and press **DevTools**.

## Artwork

The painted art is AI-generated: every image `bake.ts` loads from `out/mirage-raw/*.jpg` (the Cloudwing map, plane and lighthouse; the noir room, foreground, detective and portrait; the astrolabe sea, airship and shrine; the diorama floor, wall and hero). `bake.ts` resizes and keys those, and draws the glows, shadows, skies, rings and masks itself. `bake.ts` makes the two flying scenes' ground 224 pixels wide, which blurs up close. [`detail.py`](detail.py) makes a copy three times as wide, filling in fine detail from similar parts of the same picture. The watch uses that copy for the nearer strips. Run `uv run demos/mirage/detail.py` after `bake.ts`.

The source JPGs aren't in the repo, only the baked PNGs, so `bake.ts` reruns only where they exist.

## Build and record

From the repository root:

```sh
bun demos/mirage/build.ts            # debug + release PRGs
bun demos/mirage/build.ts release    # bin/release/Mirage.prg only
```

The debug PRG (`MJ Mirage Debug`) writes to `demos/mirage/bin/MirageDebug.prg` and logs `#M` frame stats. The release PRG (`MJ Mirage`) writes to `demos/mirage/bin/release/Mirage.prg` with diagnostics stripped.
