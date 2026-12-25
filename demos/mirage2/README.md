# MJ Mirage 2

> **Tech demo.** **Purpose:** Prove that six old console graphics tricks, such as stacked sprites and a jointed boss, run smoothly on a fēnix 9 Pro. **Goal:** Show one trick in each scene, clearly enough to see what it does, moving smoothly and answering the buttons and touch.

![The six scenes: a race track on an island, a ship between a sea of land and a neon ceiling, a red shrine gate mirrored in water, a car on a sunset road, a clockwork dragon, and a blue waterfall between torches](../../assets/demos/mirage2.webp)

## Scenes

1. **Island 3D** — Playable five-story 3D stacked island race circuit with terraced cliffs, cottages, pines, a central tower, and a stone-arch overpass bridge that an 8-slice 3D sprite-stacked rally car drives *underneath* (`Layer 0 -> Layer 1 -> Car -> Layer 2 Bridge -> Layers 3-4`). Press **START** to cycle **Chase 3D**, **High Overview**, and **Exploded X-Ray** views.
2. **Sky Trench** — Double-plane Mode 7 with 10 ocean/cloud floor strips below and 10 inverted neon-grid ceiling strips above, banking starfighter, and 1:1 `BLEND_MODE_ADDITIVE` twin plasma bolts (**START**).
3. **Kyoto Mirror** — Twilight Japanese Torii shrine, pagoda, full moon, and lantern boat reflected upside-down in real time across 10 wave-sheared horizontal water strips with sakura petals and additive lantern glints (**START** triggers a ripple surge).
4. **Sunset Drift** — OutRun-style pseudo-3D curved and hilly highway using anti-aliased `fillPolygon` strips, parallax synthwave sun & mountains, passing palms, and a 6-slice 3D sprite-stacked car with additive tail-lights & turbo nitro (**START**).
5. **Clockwork Wyrm** — 12-part articulated brass-and-obsidian dragon with free `drawBitmap2` wing-billow shear, sine-chain tail, snapping jaw, and 1:1 `BLEND_MODE_ADDITIVE` fire breath + screen shake (**START**).
6. **Loom Cavern** — Hardware `setPalette` color-cycled 32-color waterfall between two rune pillars, spreading pool rings, flickering torches, and pulsing runes overlaid with a sweeping 8-bit ARGB darkness mask and additive torch bloom (**START** cycles Moonlight / Magma / Aurora themes).

## Controls

- **DOWN / UP**, **Swipe Left / Right**, **Hold UP (MENU)**, or **Tap top quarter**: Switch between all 6 scenes (`• ◦ ◦ ◦ ◦ ◦` dots at top).
- **Tap left / right middle**: Orbit, steer, row boat, lean dragon, or sweep torch.
- **START** or **Tap center**: Trigger each scene's signature effect.
- **BACK**: Exit.

## See how each scene works

Run `mj web demos/mirage2 out/mirage2.html --build --debug`, open the page and press **DevTools**. The tab called **The trick** takes the scene on the watch apart: the island's five pictures, the strips that make a floor and a mirror, the bent road from above, the dragon's joints, and the 32 colours that make the waterfall run.

## Artwork

`bake.ts` draws most of it in code, and [`loom.ts`](loom.ts) draws the cavern. [`wyrm.py`](wyrm.py) models the dragon's parts in Blender and renders them. Three images reuse MJ Mirage's AI-generated art: the Sky Trench floor (Mirage's astrolabe sea), the Sky Trench ship (Mirage's Cloudwing plane) and the Clockwork Wyrm backdrop (Mirage's diorama wall).

## Build

```sh
bun demos/mirage2/build.ts            # debug + release PRGs
bun demos/mirage2/build.ts release    # bin/release/Mirage2.prg only
bun demos/mirage2/loom.ts             # draw the cavern again
blender -b --factory-startup --python-exit-code 1 -P demos/mirage2/wyrm.py    # render the dragon again
```
