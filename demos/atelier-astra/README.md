# Atelier Astra

> **Tech demo.** **Purpose:** Prove that a detailed 3D scene made in Blender can stay alive on a watch while you walk through it. **Goal:** Let you walk, turn the camera and change the light in three worlds, with 95% of frames under 50 ms.

<p>
  <img src="../../assets/graphics/cathedral-rain.png" width="32%" alt="Rain falling beside the cathedral window">
  <img src="../../assets/graphics/astrolabe-sun.png" width="32%" alt="Sunset at the astrolabe sanctuary">
  <img src="../../assets/graphics/pagoda-seal.png" width="32%" alt="The pagoda and lake from above">
</p>

Explore the Sunken Cathedral, Golden Astrolabe Sanctuary and Moonlit Lantern Pagoda on a fēnix 9 Pro 51 mm.

**What runs live?** The watch moves and relights the explorer, animates sunlight, shadows, water and weather, and loads the next view in strips while you play. Blender prepared the scenery, reflection detail, depth and lighting samples ahead of time. Each world has 64 views on a fixed orbit, including four full-resolution stops. You can choose where to walk, but a camera position outside that orbit needs a new render on the computer.

**Try this first.** Tap across the cathedral court, then swipe up twice while the explorer is walking. Watch the gold ring mark the destination, the explorer pass behind pillars and the shadow become rounder overhead. Press UP to light the floor, then ENTER for blue rain.

## Controls

On the watch, **START** is **ENTER** in Monkeyjump. For continuous camera placement within the cathedral, try [Astra Camera](../astra-camera/README.md). The [graphics guide](../../docs/graphics.md) compares the two camera systems.

For the first seven seconds the screen shows the two swipes that turn the camera and change the world.

| Gesture or button | Action |
| --- | --- |
| Tap anywhere | Walk to the gold ring and stop. Tap again while moving to change destination. |
| Swipe up or down | Move forward or back through the front, side, overhead and low reverse cameras. |
| Swipe left or press DOWN | Enter the next world. |
| Swipe right | Return to the previous world. |
| Press UP | Toggle the floor inlay. Each world remembers its own setting. |
| Press ENTER | Cycle through warm light, blue rain and crimson light. |
| Press BACK | Exit. |

You can walk around the paved court and onto the near end of each of the four bridges. Tapping a wall, water or sky picks the closest visible walking spot on screen. Try tapping one side of the court, then the opposite side. The explorer curves around the centre. Each world opens at the front, keeping the explorer’s position and any walk in progress.

## See how it works

Run `mj web demos/atelier-astra out/atelier-astra.html --build --debug`, open the page and press **DevTools**. The **Court** tab shows the court from above: the explorer's route, the sun, the 64 camera views and the floor the current one can see. The **Layers of light** tab shows each picture that makes up the screen, and its strips as they load. The first build is [slow](#build-and-verify).

## Graphics effects in this build

| Effect | Where to see it | What the watch does |
| --- | --- | --- |
| [Moving sunlight and cast shadows](#scenery-and-moving-shadows) | In the sanctuary, swipe up once. Watch the rings’ shadows cross the paving for four seconds. | Blends 16 precomputed sun directions in a separate light layer over the full-colour scene. |
| [Coloured light shafts](#coloured-light-shafts) | Look below the cathedral’s rose window for moving pools of colour. | Adds a layer of coloured light in sync with the sun. The computer sampled the light through the air up to the first solid surface. |
| [Relit character and lantern](#the-explorer) | Walk towards the camera, then away. Look at the visor, gold stitching and cloak. | Chooses from 96 poses and lights the fabric using the sun direction, nearby shade and the lantern. The lantern glow follows the explorer. |
| [Walking behind scenery](#visibility-reflections-and-palette-integrity) | Walk past a gate. A post can hide the lantern while the hood stays visible. | Clips the figure using depth samples in four horizontal bands. Thin edges can look stepped. |
| [Contact shadow](#contact-shadow) | Compare the overhead and low reverse views beside a bridge lamp. | Projects a soft shadow underfoot and clips it to visible paving. It flattens at a low angle and stops at raised objects. |
| [Ripples and reflections](#ripples-and-reflections) | Look down at the rings spreading out from the island. Then watch the water below a bridge from the side. | Animates the water colours, shifts strips of reflected scenery and draws a separate rippling reflection of the explorer. |
| [Glows, glints and particles](#glows-glints-and-particles) | Compare the rising sparks in the cathedral with falling pink flecks at the pagoda. | Pulses halos at bright spots, flashes small highlights on water and draws drifting particles. |
| [Rain lenses](#rain-lenses-and-wrist-movement) | Press ENTER from warm light. Watch a straight pillar bend inside a falling drop. | Offsets the background inside two moving circles. The explorer stays undistorted. |
| [Wrist-controlled highlights](#rain-lenses-and-wrist-movement) | Tilt the watch and follow the rainbow highlight around the rim. | Uses the accelerometer to steer the sheen, glints and tint. A gentle drift takes over when still or without sensor data. |
| [Glowing floor inlay](#lighting-a-floor-inlay) | Press UP in the overhead view. Look for a star in the cathedral, twelve petals in the sanctuary and five in the pagoda. | Swaps just the centre of the scene in eight strips, including the glow on nearby stone. |
| [Progressive camera loading](#scenery-and-moving-shadows) | Swipe vertically during a walk. Watch the preview sharpen as the explorer keeps moving. | Streams small orbit images, then fills in the 466 × 466 scenery, light map and shafts in stages. |

### How this compares with the original experiments

**Astra uses versions of five of the seven follow-up ideas.** Wrist tilt steers highlights while the camera stays on its orbit. Coloured light shafts use precomputed samples. Rain lenses distort the scenery. Two other ideas have narrower uses here.

- **Smooth palette animation.** Blue-noise dithering breaks up visible bands in light and water. The watch cycles wave colours. The proposed BlendShift effects for waterfalls, fire and auroras are still ideas.
- **Local scene changes.** The floor switch replaces a prepared patch, so it can show a shrine lighting up. Rebuilding arbitrary edited tiles on the watch remains an experiment.

**The other two are in [Atelier Lab](../atelier-lab/README.md)**, a separate app. Its pagoda scene moves four depth layers at different speeds for a small camera sway. The astrolabe has a movable split between the original and oil paint. Tap **3x detail** and then **Oil paint** to see just the brush marks. The watch animates eight groups of highlights across 6,400 marks.

**Other ideas from the wider list remain separate.** An earlier prototype, which isn't in this repo, explored building a fresh view on the watch, a mirrored camera showing hidden scenery, shadows that climb walls, rising tides, soft 3D splats and live bloom. Astra uses prepared camera views, reflected scenery, floor-only contact shadows and bloom baked into the artwork. It also leaves out focus pulls, heat haze and simulated cloth.

## From Blender to the watch

### How a tap becomes a walk

`court.ts` lays out 708 possible destinations at quarter-unit intervals. The inner edge clears the pillars, trees and candles. Each bridge has a narrow approach between its posts. For each camera, `render.ts` projects those points onto the screen, checks for exposed paving underfoot and excludes destinations where foreground scenery would obscure the middle of the explorer’s upper body. The bake picks the nearest remaining point for every square in a 72 × 72 touch map at a camera stop or a 24 × 24 map during the turn. Three destination indices fit in one number.

`Walker.mc` starts each route at the explorer’s current position. It joins bridges to the court through their mouths and uses straight segments wherever possible. When the direct path would cross the centre, two tangents and a short series of chords take the explorer around it. The watch advances by elapsed time and projects the moving figure smoothly between grid points. Its nearest grid point selects the depth mask, shadow clip and light sample. Occlusion can still step at thin posts. The gold ring marks the chosen destination in the tapped view until arrival or a camera change.

### Scenery and moving shadows

![The view turns using small previews, then a sharp picture is painted from the top down.](../../assets/graphics/walk-loading.webp)

`bake.ts` exports the three courts, 320 sampling positions for sunlight and 64 camera positions per court. Each quarter of the orbit eases through 16 views. The overhead camera looks down at about 88°. Blender Cycles renders the four stops at 466 × 466 with 24 samples per pixel and the intervening views at 192 × 192 with five. The base pass includes indirect light, a fixed fill, the warm glow from the lamps, tinted transparent glass, bevelled paving, metal and rippled water. OpenImageDenoise cleans the render. `grade.py` adds a sky, depth haze and bloom before the final tone and colour adjustments.

At each stop, Cycles also renders the same geometry under a single moving sun with a diffuse material override. Sixteen directions span 127.5° at a constant elevation. A surface facing the light gets brighter as the light turns towards it. A pillar blocking the light leaves a moving shadow. These passes isolate both effects from the fixed reflections, emissions and indirect light in the base image.

Each pixel now has 16 brightness samples. The bake converts them to multipliers, reserves room for the brightest sample in the panorama and groups similar curves with k-means. One byte per pixel selects one of 112 curves for the scenery or a combination of shadow and wave phase for the water. The watch alternates between refreshing land and water. It interpolates the sunlight samples, applies the mood tint and calls `setPalette`. A fixed blue-noise pattern breaks up the boundaries between similar shades and wave phases without adding frame-to-frame sparkle. The light crosses the court in 3.84 seconds and returns in another 3.84 seconds.

During an orbit, the app streams one 160 × 160 preview per update. At the destination it paints 12 strips of full-colour scenery over the preview, then loads 12 strips of indices into a reusable 8-bit light map. Reflections start moving as soon as the scenery is complete. The map darkens the panorama using a 1:1 multiply blend. The app holds the last lighting palette while decoding the remaining effects, leaving time for movement and input.

### Coloured light shafts

Use this for stained glass, illuminated mist or light falling through screens. For 16 sun directions, `shafts.py` samples the air along each camera ray until the first surface in Blender's depth pass. A pattern represents each building's light source. A soft pool of colour marks where the rays meet stone. Sampling the air on a 96 × 96 grid keeps the offline calculation small.

The bake groups pixels with similar colour changes into 127 classes. The app loads the class map in six strips and picks one of 46 palettes as the sun moves. A single additive draw lights the central 288 × 288 pixels. This trades memory for an effect that would otherwise require many calculations per pixel.

### Lighting a floor inlay

Use this for a switch that changes part of a room. Cycles renders the glowing geometry and its reflected light ahead of time. At each stop the app saves the original centre of the panorama. It paints the illuminated version in eight strips and restores the saved pixels in reverse order when switched off. Only the centre changes. The switch state survives camera and world changes within a session.

### Glows, glints and particles

Use this for small signs of motion in an otherwise still room. `render.ts` finds up to four bright spots and twelve candidate glints on open water per view. The watch draws every third glint. The `atmosphere` function in [AtelierAstraApp.mc](source/AtelierAstraApp.mc) varies the size of the halos and the width of the glints. Small additive marks rise like sparks, fall like rain or drift down like petals. The scene’s broad glow around bright objects comes from the offline bloom pass.

### Rain lenses and wrist movement

Two circles sample slightly displaced pieces of the panorama. A bright rim makes each look like a drop of water. The drops refract only the scenery, so the explorer will not bend inside them. Accelerometer samples arrive in one-second batches. The app smooths them to steer a rainbow highlight around the rim, shift glints and tint the lighting. A gentle drift keeps the effect moving when the watch is still or sensor data is unavailable. The tour uses that drift.

### Ripples and reflections

At each of the 12 stops, the Cycles material pass identifies the water down to the edges of the paving, bridge legs and lanterns. For each water pixel, `grade.py` casts a ray through the pixel centre onto the lake at `z = -0.55`. It combines two crossing wind waves with rings that travel out from the stone island. The ring strength falls with distance from the island. The same spacing in world coordinates produces narrow ripples in the distance and nearly circular rings in the overhead view.

The bake groups water pixels by their 16 sunlight samples and ripple contrast. Contrast drops where a single pixel covers much of a wavelength, so the horizon stays smooth. Each of the 11 groups has 13 wave phases in light map slots 113 through 255. The watch advances the phases on a 1.28-second cycle and modulates the interpolated sunlight with the wave height. Blue rain has deeper troughs. During a drag or a short button press the app holds the last palette and skips reflection displacement so it can process input sooner. It resumes at the current watch time.

As soon as the panorama is complete, the watch also shifts the reflections themselves. `render.ts` picks three patches of open water with strong horizontal contrast. Each patch contains three adjacent strips, with four pixels of clear water at either end. The watch draws the panorama, then uses `drawOffsetBitmap` to shift these strips by up to one, two or three pixels according to perspective. The strips sample the original panorama each frame. The light map darkens the result before the glints, the Explorer's reflection, ground shadow and figure are drawn.

### The Explorer

`explorer.py` builds an articulated model with a curved, piped hood, recessed visor, glowing eyes, folded cloak, separate scarf tails, boots and a brass lantern in the right hand. Cycles renders 96 poses at 256 × 256 with 24 samples per pixel. The camera takes eight headings at each of 9°, 39° and 72° above the horizon, with four phases of the walk at each heading. This keeps the lantern on the correct hand when the Explorer turns. In the overhead view the hood obscures much of the torso.

The bake halves each image to 128 × 128 and preserves the shaded colour, material ID, 3D surface normal and ambient occlusion. It groups pixels by material family and similar colour, direction and occlusion. The four phases share up to 194 swatches and 32 representative normal directions per heading and pitch. This keeps the fine gradients of the Cycles render within the cost of a small number of dot products.

The watch selects the pose from camera elevation, direction of travel and elapsed time. It rotates the same interpolated sun direction into the sprite's coordinates and evaluates the dot product with each normal. Three rays from different heights at the nearest of the 320 lighting samples give the fraction of sunlight reaching the Explorer for each sun angle. The watch interpolates this fraction, adds warm light from the moving lantern and adjusts the ambient tint. The view-dependent rim and occlusion are baked into each swatch. The eyes and lamp retain their emissive colours.

The image changes only when the pose changes. The watch updates the palette of the same transparent buffer, then scales the image with the default blend mode. During a swipe or a key press while loading, the app briefly reuses the current pose and lighting and defers new decodes so the firmware can process input.

### Contact shadow

Walk to the right past the first bridge lamp in the cathedral. Its cap should stay bright when the explorer passes behind it. From above, the shadow is nearly circular. At the low reverse angle it flattens against the paving.

The watch projects the footprint using the camera angle and distance. The bake converts Blender depth to height above the court and excludes water, raised objects and surfaces below the paving. For each view and grid point it saves the largest rectangle of exposed paving in reach of the moving shadow. The app clips one soft shadow to that rectangle. This can trim part of the shadow beside angled edges or narrow posts. It keeps a lamp or column from going dark as the explorer walks behind it.

### Tables as data

Every camera view has its own tables: which parts of the explorer show at each of the 708 walking spots, where the reflection and shadow go, and where a tap leads. That is 463,104 packed numbers, far more than the watch's app memory holds, so the app loads them in pieces as `jsonData` resources ([lookups.ts](lookups.ts)). Each of the 12 stops has one table for the whole court. The 15 views between two stops share a table for each block of 24 nearby spots.

**This is a trade.** The tables used to be branching functions marked `(:extendedCode)`, which take no app memory. Garmin's compiler was very slow on them:

| | Tables as `(:extendedCode)` | Tables as `jsonData` |
| --- | ---: | ---: |
| Release build from scratch | 7 min 42 s | 56 s |
| Compiler's memory | 13.2 GB | 10.3 GB |
| App memory in Monkeyjump | 604 KB of 782 | 613 KB of 782 |
| Frame p95 in Monkeyjump, walking and turning | 36.2 ms | 36.2 ms |
| Loading during a camera turn | none | two tables, plus one for each block the explorer walks into |
| Average frame of a camera turn, on the watch | 37.6 ms | 30.5 ms |
| Frame p95 of a camera turn, on the watch | 54 ms | 49 ms |

Both builds ran on a 32-core Linux computer that was busy with other work. The build was timed with one table per view. Sharing tables across a turn, as now, took as long: 136 s against 141 s side by side, while the computer was busier. The frame times use the fēnix 9 Pro profile for firmware 8.26.

**The pieces matter more than the format.** The first `jsonData` version had one table of 2,124 numbers for each view, so a turn loaded 16 of them. On the watch (firmware 8.26) its turning frames averaged 43 ms, against 27 ms with the loads switched off, and 29% of them took over 50 ms. Sharing one table across the turn leaves two loads. A second test ran 16 turns of each kind with the explorer standing still, and 16 more while walking, which averaged 31.7 ms. With nothing to look up or load, the average was 28.9 ms. The first frame of each turn wasn't logged, one old turn's single 333 ms frame is left out, and the old tables covered only the 17 views in the test.

**The old functions weren't free either.** Their three lookups took about 8 ms of each turning frame on the watch, where Monkeyjump predicts about half a millisecond.

[When a build takes minutes](../../skills/monkeyjump/perf.md#when-a-build-takes-minutes) covers the choice for other apps.

The smaller tables, such as the map of walking spots, are still `(:extendedCode)`. They build quickly and keep app memory free.

### Visibility, reflections and palette integrity

For each view and grid point, the bake compares the projected figure with Blender's depth pass and locates water in its material pass. It stores the longest visible span in each of four horizontal bands, with 15 cells across each band. A post can hide the lantern and leave the hood visible. Fine diagonals and gaps can look stepped. A second interval clips an inverted, dimmer copy of the current pose to the visible water. Its palette updates when the heading, pitch, light sample or mood changes. Its position ripples independently.

The shadow and explorer index buffers use a fixed 8 × 8 × 4 RGB grid for loading. The explorer sheets load with opaque black at index zero. On the fēnix 9 Pro with firmware 7.22, clearing a paletted buffer to transparent chooses a solid colour. That left a black square behind the explorer. The app clears the pose to opaque black, copies the sheet, then makes index zero transparent in the display palette. The resource XML lists the exact colours and disables dithering. Before drawing new indices the app restores the grid with `setPalette`. It uses plain `drawBitmap` for the copy and never calls `drawBitmap2` on these images.

Monkeyjump recovers each index from its previous RGB colour when replacing a palette. Two identical colours would merge. The generator stores the eight bits of each index in the low 3 red, 2 green and 3 blue bits discarded by RGB565. The simulator can recover every index, even when two shades look identical on the display. `check-palettes.ts` verifies all 24 source sheets after loading, checks palette uniqueness and compares 8,407,440 live buffer pixels to the source indices across 12 stops and three moods. It also checks that wave colours change and that all 108 reflection strips include the required water margins.

It also compares 995,328 light-shaft indices with their source pictures and checks that switching off the inlay restores every pixel of the panorama at all 12 stops.

## Release measurements

Monkeyjump used the fēnix 9 Pro 51 mm profile for firmware 8.26 and Connect IQ 6.0.4. These are simulator predictions. With the firmware 7.22 palette behaviour enabled, Monkeyjump reproduced the watch screenshot’s black square with the old build and showed clear space around the explorer with the new build. The new build hasn't been checked on a watch. The release PRG is 20,005,372 bytes. The palette test peaked at 613,135 of 781,968 bytes of app heap and 2,357,280 of 8,388,608 bytes of graphics memory.

Each full run includes startup, walking and four camera moves with a lighting change during each move. The final column comes from a separate 12-frame window while switching on the floor inlay in rain. Each script ran once per world. A p95 below 50 ms means at least 95% of the frames met the 20 fps budget.

| World | Frames | Mean fps | Median ms | p95 ms | Max ms | Inlay p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Cathedral | 386 | 29.25 | 34.77 | 41.07 | 48.12 | 38.85 |
| Sanctuary | 420 | 29.66 | 33.95 | 40.98 | 48.12 | 38.80 |
| Pagoda | 415 | 29.96 | 33.03 | 40.82 | 48.12 | 39.09 |

The separate swipe and ENTER test reached 41.55 ms at p95. The walking check followed 1,072 moving frames across all 12 stops and checked that the explorer reached each destination without crossing the centre or leaving the paving. The [companion lab](../atelier-lab/README.md) isolates two techniques for moving a still image and relighting painted brushstrokes.

## Build and verify

Run from the repository root. The checked-in resources, tables and generated Monkey C are enough to build and record the app.

**A clean build takes about a minute** (56 s on a busy 32-core Linux computer), most of it packing the 679 pictures. Garmin prints a warning for each table over 8 KB. They are expected.

The verification scripts write the commands, logs and pictures to `out/visuals/atelier-astra/`.

```sh
bun src/cli.ts build demos/atelier-astra --typecheck 3
bun src/cli.ts build demos/atelier-astra --release --typecheck 3
bun demos/atelier-astra/check-palettes.ts
bun demos/atelier-astra/check-walk.ts
bun demos/atelier-astra/verify.ts walk
bun src/cli.ts prof demos/atelier-astra/bin/release/AtelierAstra.prg "frames 56; tap 330 360" --frames 30 --by fn
bun demos/atelier-astra/verify.ts gesture
bun demos/atelier-astra/verify.ts 1
bun demos/atelier-astra/verify.ts transitions
bun demos/atelier-astra/verify.ts effects
bun demos/atelier-astra/verify.ts tour
bun demos/atelier-astra/verify.ts water
```

With FFmpeg on PATH, `walk` records `astra-tap-walk.mp4` with a mid-walk change of direction, a walk onto the bridge and a trip around the central structure. The `effects` command records `astra-effects.mp4` and saves four screenshots per world. Look for the suffixes `-sun`, `-rain`, `-seal` and `-reverse`. The older `tour` command saves 12 simulator screenshots, `astra-cycles-sheet.png` and `astra-cycles-tour.mp4`. The 16.3-second water recording, `astra-water-ripple.mp4`, cuts between the settled side and overhead views in each world. FFmpeg samples these recordings at 60 fps and preserves the duration of each app frame. To create the lighting sheet, use Python with Pillow and the supplemental Arial and Georgia fonts on macOS. The first row uses Monkeyjump screenshots. The lower rows enlarge the actual relit character buffer before scaling and foreground clipping. Left and right refer to the world as seen from the front.

```sh
python3 -m venv out/astra/venv
out/astra/venv/bin/pip install numpy==2.0.2 scipy==1.13.1 pillow==11.3.0
bun demos/atelier-astra/proof.ts
out/astra/venv/bin/python demos/atelier-astra/proof.py
```

## Rebuild the artwork

The editable 3D scenes live in code. [worlds.ts](worlds.ts) builds the cathedral and shared court. [scenery.ts](scenery.ts) builds the astrolabe sanctuary and pagoda. [explorer.py](explorer.py) models and poses the walker. [cycles.py](cycles.py) builds each Blender scene in memory, so there is no separate `.blend` file to download. [Astra Camera](../astra-camera/README.md#rebuild-the-camera-artwork) uses the same cathedral to make movable layers.

Run the following after changing the geometry, sunlight samples, camera or sprite model. Blender 5.3.1 runs headlessly with Cycles and OpenImageDenoise. It selects Metal when available. Set `ASTRA_CPU=1` to force CPU rendering. The intermediate render passes stay under `out/astra/`. The portrait sheet shows the original Cycles renders before palette compression.

```sh
bun demos/atelier-astra/bake.ts
for scene in 0 1 2 hero
do
  blender -b --factory-startup --python-exit-code 1 -P demos/atelier-astra/cycles.py -- "$scene"
done
out/astra/venv/bin/python demos/atelier-astra/grade.py
out/astra/venv/bin/python demos/atelier-astra/grade.py hero
for scene in 0 1 2
do
  blender -b --factory-startup --python-exit-code 1 -P demos/atelier-astra/cycles.py -- "$scene" awaken
done
out/astra/venv/bin/python -B demos/atelier-astra/shafts.py
bun demos/atelier-astra/tables.ts
out/astra/venv/bin/python demos/atelier-astra/portrait.py
```

Rebuild the PRG after regenerating the artwork. With the cached depth passes, run `bun demos/atelier-astra/check-shadow.ts` to compare matched frames with the shadow enabled and disabled at all 12 stops. The check fails if the shadow darkens a raised object or water.

With the cached Cycles passes, run `grade.py` and then `tables.ts` to regenerate the waves. Changes to the reflection bands or palette calculations only require `tables.ts` before rebuilding.
