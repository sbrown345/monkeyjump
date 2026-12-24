# Atelier Lab

> **Tech demo.** **Purpose:** Teach two ways to bring a finished picture to life: layers that slide, and paint that catches the light. **Goal:** Let you see depth when the pagoda's four layers slide, and compare the painted picture with the original side by side.

![The pagoda picture separates into four layers.](../../assets/graphics/lab-layers.webp)

![The original picture, a painted version, the moving highlights alone and the combined result.](../../assets/graphics/lab-paint.webp)

For a first look at paint catching light, try [Sunflower](../sunflower/README.md). This lab shows how to add highlights to an existing picture. The [graphics guide](../../docs/graphics.md) compares the results.

Two studies use the same artwork as [Atelier Astra](../atelier-astra/README.md). Press **START** on the watch or **ENTER** in Monkeyjump to switch studies. **BACK** exits.

## Pagoda parallax

Watch the near tree move against the roofline. Tap either side to steer for 1.5 seconds, then let the view drift. UP steers right and DOWN steers left. Tap the centre to open the painting.

The bake separates one view into four layers using the depth of each pixel. The watch slides them at different speeds, smoothing fractional steps between pixels. This suits a small camera sway on a title screen. Larger movements would reveal stretched edge colours behind objects.

## Paint catching the light

Look at the green arch below the orange tree on the right. The stone stays still while short ridges of paint brighten and fade as if a lamp were turning above it.

1. Tap anywhere across the middle of the picture. The gold line slides to your tap. The left side keeps the original artwork and the right side shows oil paint.
2. Tap **3x detail** or press UP to magnify the arch on both sides. Tap the same spot to zoom back out.
3. Tap the upper right **Oil paint** label or press DOWN to hide the pigment. The remaining **Strokes** show which ridges are catching light. Tap again to put the colour back.
4. Tap the upper left or press ENTER to return to the pagoda.

The bake follows edges in the image to choose a direction for each brush mark. It mixes colours along the strokes and shades their raised edges. A custom bitmap font stores 16 curved marks ([see it typed](../../docs/graphics.md#5-type-with-brush-marks)). The watch stamps them into a reusable buffer in 80 staggered rows. The 6,400 marks share eight lighting groups. Turning the light changes just eight palette entries. This works best for small highlights on a map, embossed lettering or a painted illustration.

The close-up combines the pigment and highlights in a small buffer before scaling. On the fēnix 9 Pro, scaling directly onto the picture ignores additive blending and leaves dark streaks.

## See how it works

Run `mj web demos/atelier-lab out/atelier-lab.html --build --debug`, open the page and press **DevTools**. The **How it works** tab pulls the pagoda's four cut-outs apart and shows how far each one slides. In the painting it shows the 8 groups of brush strokes and which of them the light is catching.

## Reproduce the recording

Run from the repository root with FFmpeg on PATH. The compiled release is 1,416,956 bytes. A 230-frame sample including the wipe, zoom and isolated strokes averaged 39.98 fps with 30.84 ms at p95 in Monkeyjump using the fēnix 9 Pro 51 mm profile for firmware 7.22. Watch performance is unverified.

```sh
bun src/cli.ts build demos/atelier-lab --release --typecheck 3
mkdir -p out/visuals/atelier-astra
bun src/cli.ts record demos/atelier-lab/bin/release/AtelierLab.prg out/visuals/atelier-astra/atelier-lab-new.mp4 \
  'frames 75; tap 86 249; wait 1600ms; tap 373 251; wait 1800ms; press enter; until view.rows == 80 8s; wait 1400ms; tap 370 240; wait 1100ms; tap 80 240; wait 1400ms; tap 233 230; wait 700ms; tap 233 395; wait 1700ms; tap 315 70; wait 2350ms; tap 315 70; wait 1650ms; tap 233 395; wait 1400ms' \
  --from 2000ms --frames 1050 --fps 60
```

To regenerate the art, first build the Astra Cycles cache and run its colour grading step. Run `out/astra/venv/bin/python demos/atelier-lab/bake.py` with NumPy, SciPy and Pillow installed. The inputs are `base144.png`, `view144.npz` and `base80.png` under `out/astra/`. Rebuild the PRG after changing the resources. Run `bun test test/embedded-font.test.ts` to compare the compiled brush glyphs with the original atlas.
