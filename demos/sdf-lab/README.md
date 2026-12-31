# SDF Lab

> **Tech demo.** **Purpose:** Measure which signed distance field techniques run fast in Monkey C and where CPU raymarching hits its limit. **Goal:** Put three 466×466 palette-LUT 2D SDF shaders next to a live 58-column CPU sphere-tracer and compare their costs.

## Controls

Tap the screen or press **START** or **DOWN** for the next mode, **UP** for the previous mode, and **BACK** to exit.

## Try it

```sh
bun src/cli.ts build demos/sdf-lab --release --typecheck 3
bun src/cli.ts run demos/sdf-lab/bin/release/SdfLab.prg \
  "until view.mReady == true 10s; wait 1.5s; press enter; wait 2s; press enter; wait 1.5s; press enter; wait 1.5s"
```

## Modes and measured predictions

**These frame rates are predictions.** `mj` computes them for the release build from timings measured on a fēnix 9 Pro 51 mm with firmware 8.26 (Connect IQ 6.0.4, 0% estimated costs). Peak memory is ~26 KB of 764 KB app RAM and 1.3 of 8.0 MB graphics pool.

| Mode | What it does | Predicted fps | Frame p50 / p95 | Bytecode | Limiter |
| --- | --- | ---: | ---: | ---: | --- |
| **1. Neon SDF** | 466×466 CSG SDF (smooth-min star + moons − portal) with breathing threshold and flowing contour ripples | 46.1 | 21.7 / 21.7 ms | 11.77 ms | 21.7 ms frame floor |
| **2. SDF Morph** | Exact 2-shape topological morph (6-point star ↔ crescent + orb) in one split-palette 8-bit bitmap | 46.1 | 21.7 / 21.7 ms | 7.64 ms | 21.7 ms frame floor |
| **3. Additive SDF** | 16-bit engraved dial + paletted astrolabe SDF on `BLEND_MODE_ADDITIVE` with dirty-range shockwave | 46.1 | 21.7 / 21.7 ms | 4.63 ms | 21.7 ms frame floor |
| **4. Sphere-Trace** | Live 58-column Q8 fixed-point 2D SDF sphere-tracer (curved chamber, 4 folded pillars, pulsing core) | 15.4 | 68.15 / 72.22 ms | 53.05 ms | Monkey C bytecode (64k ops/f) |

### What profiling settled

- **Avoid 64-bit `Double` in hot loops.** Mode 4 originally ran in `Double` with `Math.sqrt`, hitting **293.16 ms p95 (~3.4 fps)** due to `op.wideArith`. Switching to Q8 fixed-point `Number` and an octagonal norm `(30 * max + 13 * min) >> 5` with a `15/16` conservative step factor cut frame time ~4× to **68.15 ms p50** and proved live CPU raymarching is ~88% VM-bytecode bound rather than draw-call bound (`49.5 ms` bytecode vs `6.5 ms` `fillRectangle` in `mj prof`).
- **Update only dirty palette ranges.** Mode 3 dropped from 15.33 ms to 4.63 ms bytecode by restoring and repainting only the 31 moving indices around the shockwave.

## Regenerating the artwork

```sh
bun demos/sdf-lab/bake.ts
```

For five follow-up hybrid techniques (morphing watch digits, lit `16×16` bevels, 3D-projected temple shockwaves, `ByteArray` SDF collision/shadows, and a faster 30-column normal-lit sphere-tracer with a Z-clipped sprite), see [SDF Hybrids](../sdf-hybrids/README.md).
