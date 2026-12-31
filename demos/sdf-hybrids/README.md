# SDF Hybrids

> **Tech demo.** **Purpose:** Show five ways signed distance fields work on a Garmin watch despite having no fragment shaders or raw pixel writes. **Goal:** Compare four 46 fps palette and `ByteArray` SDF hybrids against a live 30-column fixed-point 3D sphere-tracer in one app.

Connect IQ apps have no shaders and cannot write raw pixel buffers (`Dc.drawPoint` costs about 79 µs per pixel on the fēnix 9 Pro). Instead, you can bake 2D or 3D-projected distance fields into 8-bit paletted bitmaps and drive them with `BufferedBitmap.setPalette` (0.45 ms for 256 colours), or keep a small `ByteArray` SDF on the CPU for collision and sparse rays.

## Controls

Tap anywhere on the screen, or press **START** or **DOWN**, to cycle through all five modes. Press **UP** to go back one mode and **BACK** to exit.

## Try it

Run these from the repository root. The repository includes the baked artwork.

```sh
bun src/cli.ts build demos/sdf-hybrids --release --typecheck 3
bun src/cli.ts run demos/sdf-hybrids/bin/release/SdfHybrids.prg \
  "until view.mReady == true 15s; wait 2s; press enter; wait 2s; press enter; wait 2s; press enter; wait 2s; press enter; wait 2s"
```

To export a standalone playable page (such as for `watch-games`):

```sh
bun src/cli.ts web demos/sdf-hybrids out/sdf-hybrids.html --build --release
```

## Five modes and what they cost

**These frame rates are predictions.** `mj` computes them for the release build from timings measured on a fēnix 9 Pro 51 mm with firmware 8.26 (Connect IQ 6.0.4, 0% estimated costs). The app has not run on a watch yet. The screen floor is 21.7 ms (46.08 fps). Peak memory across all five modes together is ~58 KB of 764 KB app RAM and 2.3 of 8.0 MB graphics pool.

| Mode | Technique | Predicted fps | Frame p50 / p95 | Bytecode | `Gpu.afterUpdate` | Limiter |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| **1. Morph Digits** | Split-palette 2-shape SDF morph (`80×120` tiles) + `BLEND_MODE_ADDITIVE` on a 16-bit dial | 45.9 | 21.7 / 21.7 ms | 2.14 ms | 7.48 ms | 21.7 ms frame floor |
| **2. Lit Bevel 16×16** | `16` distance bins × `16` normal azimuths packed in one 466×466 paletted buffer, 8-step sub-bin crossfade | 46.1 | 21.7 / 21.7 ms | 11.87 ms | 5.40 ms | 21.7 ms frame floor |
| **3. 3D SDF Wave** | Offline 3D-raymarched temple (16-bit) + 3D-projected spherical distance field (`BLEND_MODE_ADDITIVE`) | 46.1 | 21.7 / 21.7 ms | 8.24 ms | 7.75 ms | 21.7 ms frame floor |
| **4. ByteArray SDF** | 16-bit top-down arena + 4 KB (`64×64`) `ByteArray` SDF for O(1) sliding collision and 1-ray shadow check | 46.1 | 21.7 / 21.7 ms | 1.36 ms | 4.94 ms | 21.7 ms frame floor |
| **5. Lit 30-Col 3D** | 30-column Q8 fixed-point sphere-tracer with cylindrical normal lighting + Z-clipped additive sprite | 22.9 | 43.95 / 45.24 ms | 29.41 ms | 7.22 ms | Monkey C bytecode (35k ops/f) |

### 1. Morph Digits (`renderDigits`)

Stores the exact zero-crossing of `lerp(dA, dB, u) = 0` between each digit and the next in one 8-bit paletted `80×120` tile:

- `0`: always outside (`dA > 0 && dB > 0`)
- `1..126`: leaving shape A (`u_exit = -dA / (dB - dA)`)
- `127`: always inside (`dA <= 0 && dB <= 0`)
- `128..254`: entering shape B (`u_enter = dA / (dA - dB)`)

Eleven tiles (`0→1` through `9→0` plus `5→0` for `59 → 00`) cover every transition in ~170 KB of graphics memory. Dirty-range palette updates only rewrite the moving boundary band (~2.14 ms CPU). Static and morphing digits use separate buffers so no buffer changes palette twice in one frame.

### 2. Lit Bevel 16×16 (`renderBevel`)

Packs 16 distance rings (`2 px` per bin) × 16 surface-normal directions into `idx = distBin * 16 + angBin`. Precomputed 8-step crossfade tables (`mInnerBlend`, `mOuterBlend`) let a Q3 fixed-point threshold glide across distance bins without snapping while a 128-step cosine lookup orbits a directional light around the metallic rim.

### 3. 3D SDF Wave (`renderWave3d`)

[bake.ts](bake.ts) raymarches a 3D temple courtyard offline with soft shadows and ambient occlusion into a 16-bit image, and stores the exact 3D Euclidean distance from the floating crystal at each hit pixel in a companion 466×466 paletted buffer. Sweeping two dirty-range palette bands over `BLEND_MODE_ADDITIVE` sends perspective-correct 3D shockwaves across the dais, pillars, floor and rear arch.

### 4. ByteArray SDF (`renderArena`)

Decodes a baked `64×64` signed distance grid from hex chunks into a 4 KB `ByteArray` via `StringUtil.convertEncodedString`. Each frame takes 1.36 ms (850 bytecodes) to read O(1) distance to the nearest wall or curved barrier, compute a 4-tap finite-difference slide normal, draw the live clearance circle, and sphere-trace a single visibility ray from an orbiting torch to dim the player behind cover.

### 5. Lit 30-Col 3D (`renderTrace30`)

Marches 30 horizontal rays (16 px columns, max 12 steps) against a circular chamber, four quadrant-folded pillars and a pulsing central core using Q8 fixed-point `Number` arithmetic (`1.0 = 256`) and the octagonal distance approximation `(30 * max + 13 * min) >> 5` with a conservative `15/16` step factor. Each hit computes a 2D cylindrical normal once for smooth surface lighting, and an orbiting crystal sprite (`drawBitmap2` + reused `AffineTransform` + `dc.setBlendMode(Graphics.BLEND_MODE_ADDITIVE)`) is clipped per contiguous visible span against the 30-entry Z-buffer.

## Regenerating the artwork

```sh
bun demos/sdf-hybrids/bake.ts
```

This rewrites [resources/](resources/) and [source/Art.mc](source/Art.mc) in about a second with no external packages. Rebuild the app afterwards.

For the four foundational SDF building blocks and the before/after `Double` vs Q8 fixed-point measurements, see [SDF Lab](../sdf-lab/README.md).
