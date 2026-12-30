# Making an app for the fenix 7X

Everything here was measured on one fenix 7X 51 mm (firmware 22.06, Connect IQ 5.1.1) on 2026-12-25, unless it says otherwise. The 7X Pro is another device (`fenix7xpro`) and isn't measured: it borrows the fenix 9 Pro's costs.

Build with `--device fenix7x`, after adding `<iq:product id="fenix7x"/>` to `manifest.xml` (or with `mj build --try` first). mj then uses the 7X's screen, fonts, limits and own measured costs. `mj profile --device fenix7x` lists them.

## Limits to design for

| | fenix 7X | fenix 9 Pro 51 mm |
|---|---|---|
| Screen | 280x280 round MIP | 466x466 round AMOLED |
| Colours | 64: each channel is `00`, `55`, `AA` or `FF` | 65,536 |
| Shortest frame | 38.9 ms (25.7 fps) | 21.7 ms (46 fps) |
| Graphics pool | 1 MB, about 960 KB of it usable | 8 MB |
| Deepest `BufferedBitmap` | 8 bits | 16 bits |
| Connect IQ | 5.1.1: no API from 6.0.0 on | 6.0.4 |
| App sound | `Attention.playTone` only, no `Toybox.Audio` | `Toybox.Audio` too |
| App log kept | about 10 KB | 128 KB |

- **Aim for 25 fps at most.** A 30 fps budget can't pass. Move the game by elapsed time, not by frames.
- **Choose colours from the 64.** Others change to the nearest one, so gradients turn into bands, close shades merge and muted colours go grey. Bake the art for it: see [Keeping colour](#keeping-colour-on-64-colours).
- **A full-screen 8-bit buffer takes about 88 KB of the pool in mj.** Load art per level and free it: the 9 Pro's atlases won't fit.
- **Guard newer APIs** with `has`. `mj has --app <app dir> --device fenix7x` lists the ones it lacks.
- **Leave memory spare.** At launch MJ Probe used 661,912 bytes on the watch and 661,955 in mj. Late in its run it used 705,808 on the watch and 698,323 in mj, so keep at least 10 KB more free than mj says you need.

## Drawing

- **Never use `:colorDepth => 4`.** `drawBitmap2` draws nothing and `drawBitmap` draws greens and cyans. mj warns and shows the same. Leave `:colorDepth` out, or use 8.
- **Asking for 16 bits throws** `InvalidPaletteException`. Leave `:colorDepth` out in code both watches share.
- **An image with its own `<palette>` draws only with `drawBitmap`.** For `drawBitmap2`, leave the palette off.
- **Alpha has four steps in an image or buffer:** 0, 1/3, 2/3 and 1. Half-transparent red (`0x80`) over white shows as `FF5555` from a buffer and `FFAAAA` from `setFill`. mj draws both as the watch does.
- **See-through polygons get a darker top and left edge** without anti-aliasing, and cover one more pixel to the right and below. mj does the same on every edge, but only rectangles were measured.
- **Number fonts hold digits only.** A letter in one takes a space's width.
- **`packingFormat="png"` is ignored** by the compiler for this watch.

## Keeping colour on 64 colours

Art made for the 9 Pro comes out grey if you only round it to the nearest colour. The 64 are fixed, and 4 of them are greys (`000000`, `555555`, `AAAAAA`, `FFFFFF`), so any muted surface lands on one. What brought MJ Kitbash's colour back, compared by eye with the 9 Pro in `mj shot`:

1. **Strengthen the tint before rounding.** Keep each pixel's brightness and multiply its distance from grey by about 1.5. At 2 and over, brown floors turned to lava.
2. **Share the tint between neighbours**, about 2 pixels each way on a wall and 14 on a floor, and keep each pixel's own brightness. With its own tint, each pixel becomes a pink or cyan speck.
3. **Dither between two of the 64**, the pair whose mix comes nearest. Count it against a pair that its two colours are far apart, or that either has another hue than the original. Dithering red, green and blue apart makes confetti once a wall is close.
4. **Don't darken much with `:tintColor`.** It works on colours that are already rounded and rounds again, so half brightness turns `AA5500` into `550000` and the detail goes. Keep the brightest channel of a tint at half or more, and scale all three together to keep its hue. This is how mj draws it: tints haven't been compared with the watch.
5. **Give grey places a tone of their own.** Strengthening a tint can't add one that isn't there, so a grey floor on the 9 Pro stays plain grey and dominates the screen. Add a little of one hue to all of a place's bare stone, such as `[0.25, -0.1, -0.1]` of its brightness for a warm floor. Twice that looks like carpet, and a purple breaks into blue and pink specks. Leave metal grey.

`demos/kitbash/art/fenix7x/bake.ts` does steps 1 to 3 and 5 for any PNG: copy it and change its `Look` numbers and `TONES`. `shades` in `demos/kitbash/source/Level.mc` does step 4. Judge it with the same held view on both watches side by side, since a gun or an effect in the shot hides grey walls.

## Speed

- **App code takes about 1.4 times as long** as on the 9 Pro, and `drawBitmap` calls about 1.5 times. Polygon and rectangle calls cost about the same or slightly less.
- **The screen has 36% of the 9 Pro's pixels**, but the GPU takes longer over each one, so scenes with many polygons still run slower.
- **Avoid `drawScaledBitmap`**: 0.65 ms a call against 0.17 ms. Ship art at its drawn size.
- **Fill with big textures only.** `setFill` with a `BitmapTexture` draws every copy by itself, at about 0.06 ms each: 80 ms to cover the screen with an 8 px texture, 1.6 ms with a 128 px one. The 9 Pro takes under 2 ms for either.
- **`Graphics.fitTextToArea` takes 8.7 ms** for 43 characters, against 2.7 ms. Call it once and keep the result.
- **mj's frame times:** over 240 random scenes the watch averaged 80.5 ms and mj 78.6 ms, with an average error of 5.0% a scene. `mj perf` prints which costs are estimates.

## One app for both watches

Take sizes from `dc.getWidth()` and `dc.getHeight()`, and give each watch its own art in `resources-fenix7x/`. Run the same script for each with `--device`, and open both screenshots. For a heavy game, plan a smaller 7X version (fewer columns, fewer polygons) instead of shrinking the 9 Pro's.

## What mj doesn't know about it

- The pictures match closely: on 15 of MJ Probe's test pages at most 0.1% of pixels differ, nearly all on the rims of circles. What those pages don't draw is untested.
- `FONT_GLANCE` is up to 7% wider on the watch. The other 19 system fonts measure the same.
- Buttons, sensors, radio range and battery use need the real watch. In airplane mode ANT opens without an error and hears nothing, on any watch: tell the user.
