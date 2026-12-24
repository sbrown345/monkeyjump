# Sunflower

> **Tech demo.** **Purpose:** Teach how to light a still picture so that its surface looks raised. **Goal:** Let you move a lamp around a painting, see each brushstroke catch the light, and switch to flat paint to compare.

A light moves across a still painting. Look at the green leaf on the right. The bright lines change sides as the light passes. This effect suits raised lettering, an engraved coin or a painting lit by a moving lantern.

![The same lamp circles a flat print and the raised paint. Only the raised paint glints.](../../assets/graphics/light-compare.webp)

## Try it

The first view shows flat colour. Wait for the light to appear. Tap near an edge to bring the light there. It pauses, then resumes its orbit. **UP** and **DOWN** select opposite corners. **START** switches between flat colour and raised paint. **BACK** exits.

Run these commands from the repository root. The build includes the finished artwork. The replay saves the three views above and checks that **START** restores flat colour.

```sh
bun src/cli.ts build demos/sunflower --release --typecheck 3
mkdir -p out/graphics
bun src/cli.ts run demos/sunflower/bin/release/Impasto.prg \
  'until view.ready == true 5s; frames 1; shot out/graphics/flat.png; until view.flat == false 3s; tap 76 115; frames 32; shot out/graphics/left.png; tap 406 329; frames 32; shot out/graphics/right.png; press enter; expect view.flat == true'
```

## How the brushstrokes catch light

![A side view of paint ridges. The bright slope changes sides as the lamp passes.](../../assets/graphics/light-ridges.webp)

[The artwork generator](bake.py) draws each stroke twice in memory. One array holds the colour. The other holds the height of the paint. The change in height across neighbouring pixels tells us which way that patch faces. This direction is called a *surface normal*.

The generator groups the normals into 16 directions around the canvas and 16 slopes from flat to steep. Each pixel stores one byte identifying its group. The watch can update all pixels with the same orientation by changing a single colour in a palette.

[Painting.illuminate](source/ImpastoApp.mc#L126) uses the lamp angle to look up two values per group. Follow the draw calls in order.

1. Draw the original pigment.
2. Multiply it by a brightness map. Ridges facing away from the lamp darken.
3. Add narrow highlights where light reflects towards the viewer.
4. Shift a soft circle of light across the picture so the far side gets darker.

To watch the four steps, run `mj web demos/sunflower out/sunflower.html --build --debug`, open the page and press **DevTools**. The **Light** tab shows each picture by itself, and two wheels with the 256 colours the lamp picks.

The last pass alone would look like a torch moving over a print. The middle passes let adjacent brushstrokes catch the light at different times. The outline of the flower never changes.

## Reuse the effect

For a carved door, supply a colour image and a matching height map. Keep the boards level and raise the lettering. In [bake.py](bake.py), replace the painting steps that fill `canvas` and `height` before `np.gradient`. The example uses a 466 by 466 RGB array with values from 0 to 255 and a floating point height per pixel. A constant height gives a useful control image with no ridges.

To regenerate the included artwork, run `python3 demos/sunflower/bake.py` with NumPy, SciPy and Pillow installed. This rewrites the [bitmap resources](resources/) and [lookup tables](source/Art.mc). Rebuild the app afterwards.

For a lighter treatment of an existing illustration, compare [Atelier Lab](../atelier-lab/README.md#paint-catching-the-light). The [graphics guide](../../docs/graphics.md) compares the lighting and camera techniques.
