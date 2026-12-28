# MJ Vitrine

> **Tech demo.** **Purpose:** Prove that a watch can draw textured 3D models live, face by face, with correct perspective. **Goal:** Show eight models turning under a moving light, and let you switch to the cheaper drawing modes to see what correct perspective adds.

The turntable starts with a wooden treasure chest, followed by seven CC0 models by drummyfish (crystal, barrel, hammer, potion, axe, well and house; see [Models](#models)). Every face is perspective-correct and texture-mapped, lit by a light that circles the model.

- Swipe left for the next model and right for the previous one, wrapping round. The model's name shows for 1.5 s. A slow drag still orbits: a swipe puts the camera back where its drag started.
- START opens and closes the chest's lid. It does nothing on the other models.
- UP and DOWN move the camera closer and farther.
- Drag to orbit and tilt. The turntable waits 3 s after a drag, and the app stops redrawing until it turns again.
- Hold UP (MENU) to cycle Perspective, Affine and Flat. The mode's name shows for 1.5 s.
- Tap the screen to turn outlines on or off. They box every bitmap draw (each cell, and each strip where a cell was split) or each flat face, in any mode. A START press is told apart from a tap because only the button sends `onKeyPressed` first.
- BACK exits.

The debug build (`MJ Vitrine Debug`) prints a `#V frame= work= quads= draws= mode= lid= model=` line every 3 s and shows fps and work time at the top of the screen. The release build (`MJ Vitrine`) does neither.

## See its faces

Run `mj web demos/vitrine out/vitrine.html --build --debug`, open the page and press **DevTools**. The **Faces** tab pulls the model apart, shows from behind which faces the watch leaves out, and lists every picture the model is made of. After a rebake, run `bun demos/vitrine/faces.ts` to copy the new faces into `devtools.js`.

## Build and record

From the repository root:

```sh
bun demos/vitrine/build.ts            # both builds
bun demos/vitrine/build.ts release    # bin/release/Vitrine.prg only
```

The debug PRG goes to `demos/vitrine/bin/VitrineDebug.prg`. Time and record the release one:

```sh
bun src/cli.ts perf demos/vitrine/bin/release/Vitrine.prg "press enter; wait 4s" --budget 40
bun src/cli.ts record demos/vitrine/bin/release/Vitrine.prg out/vitrine/turntable-lid.png \
  "wait 3s; press enter; wait 3s; press enter; wait 2s"
```

With the lid open the app misses 30 fps (33.3 ms a frame): `perf` predicts a p95 of 34.4 ms on firmware 8.26. The budget of 40 ms catches a change that makes it slower.

Swipe through every model with the turntable going (`--frames` lifts the recorder's 600-frame cap):

```sh
bun src/cli.ts record demos/vitrine/bin/release/Vitrine.prg out/vitrine-models/models.mp4 --frames 2000 \
  "wait 2500ms; swipe left; wait 3500ms; swipe left; wait 3500ms; swipe left; wait 3500ms; swipe left; wait 3500ms; swipe left; wait 3500ms; swipe left; wait 3500ms; swipe left; wait 3500ms; swipe left; wait 3500ms"
```

`call view.pose YAW PITCH` holds the camera at an angle for a screenshot, for example `"press enter; wait 1500ms; call view.pose 0.75 0.5; wait 700ms; shot out/vitrine/open.png"`.

## How it draws

- **Faces and cells.** The chest is 18 planar quads: four body sides, a lid of six curved segments with two end caps and a flat underside, and the cavity (coins and four inner walls). The interior is drawn only while the lid is open. Each quad's texture is split into cells of at most 8192 pixels including a one-texel gutter, so bilinear filtering at a cell's edge reads its real neighbour. Each cell is copied into its own 16-bit BufferedBitmap at startup, and the end caps keep an alpha channel.
- **Error-bounded perspective.** For each cell the engine takes the exact projection's Jacobian at the cell centre and bounds what one affine draw would get wrong in screen pixels: the curvature along u and along v, and the twist between them. If the bound is under the tolerance, the cell is one `drawBitmap2` with a transform. Otherwise it is cut into equal strips along the axis with more depth change, each with its own Jacobian, as WristDoom draws wall columns. The strip count comes from solving the bound for the strip width, up to 5 strips a cell. The tolerance is 4 px for the planks and iron, 12 px for the lid's dark underside and the coins, and 8 px for the inner walls.
- **Lighting.** A Lambert term per quad picks one of 32 tint colours (ambient plus a warm key light), set once per quad as `:tintColor`. The coins never drop below a glow level.
- **Order.** `bake.ts` writes each face's back-face test and projection into `ChestMesh` as code with the face's numbers as constants. Within the body, inner faces go before outer ones, and opposite outer faces share one test. The lid's segments go far to near by which side of the lid the eye is on. The lid is its own frame: its hinge rotation folds into a second camera matrix, and the eye and light are rotated into the lid's space to cull and light it. The plane halfway between the body's top and the open lid separates the two. From the lid's side the whole body goes first. From the body's side the cavity goes first, then the lid, then the body's outside, so the lid's underside keeps its edge at the hinge.
- **Ground.** A gradient dithered to 16-bit colour, so it shows no bands, a baked pedestal with antialiased edges, and a soft shadow blob offset away from the light. The pedestal and the shadow are one transformed bitmap each.

The other modes show what the strips buy. Affine draws each cell with the Jacobian at the face's centre, so faces tear apart up close. Flat fills each face with its average texture colour under the same light (a model face's own triangles, not its rectangle).

## The OBJ bake

`bake.ts` turns any OBJ with one texture into the same kind of mesh as the chest: planar textured rectangles drawn with the cell renderer above. Each model gets a generated class in `source/Models.mc` with the chest's entry points, and only the current model's cells are in memory.

- **Patches.** The model is centred on its bounding box and scaled so its farthest vertex is at radius 1, about the chest's size. Edge-adjacent triangles whose normals agree to within 0.999 and whose planes are within 1e-3 merge into planar patches.
- **Rectangles.** Each patch becomes one quad: the minimum-area rectangle around its convex hull (rotating calipers), oriented so the engine sees its front.
- **Texels.** The source texture is sampled through the triangles' UVs, bilinear and 2×2 supersampled, at the source's own density or the model's budget, whichever is lower. Texels outside the patch are transparent, except a one-texel rim that takes the colour across each border edge, so neighbouring patches meet without cracks. Beyond that, a two-texel ring at alpha 16 carries the edge colour: the resource compiler stores colour premultiplied (`x * alpha >> 7`), so a lower alpha decodes as black and bilinear filtering paints a dark line along every seam. The bake lowers the model's density until its cells fit in 600 KB, then cuts them into cells and packs 256-pixel atlases as for the chest.
- **Two-sided parts.** A patch whose back side mostly sees out of the model (rays cast from it escape) is a thin single plane (two on the house, one on the well). It is drawn from both sides, each lit from its own side.
- **Draw order.** Back-face culling isn't enough for a concave model, so the bake renders the model with a z-buffer from a grid of views and records which patch covers which wherever both are visible. Views are binned by yaw (8 bins, then 16, then a pitch split, until one works). One base order is emitted once, made by breaking cycles with a small feedback set of patches. Each feedback patch is drawn again at the slots that each bin needs, behind a bin-mask test. The bake then checks the painter's order against a z-buffer over 300 random views and prints how many pixels it gets wrong. Every model is 0, except the well at 14 pixels of 9.4 million, where parts of the mesh interpenetrate (5317 pixels of cyclic overlap that no painter's order can resolve).
- **Code.** Each face is a culling test plus an inlined draw with its constants. A face that the order draws more than once becomes a method instead, which keeps app memory near 440 KB of 764 KB with all seven models compiled in. A model's faces are split into parts of 32, each a class with its own `draw`. In one function each, Garmin's compiler took 58 s for the release build instead of 26 s (side by side on a busy computer), and the calls add 0.2 to 1.4 ms a frame. The engine calls each part itself: one more function in between took the stack to 267 slots of the watch's 246 with outlines on in Affine. It now peaks at 241.
- **Lighting and ground.** The same tint table as the chest. The crystal never drops below glow level 14. The pedestal is scaled to the model's width and the shadow to its footprint (the bottom fifth of its height).

## Numbers

mj's predictions for the release build on the fenix 9 Pro's measured costs, firmware 8.26, last 60 frames of each run:

| View | Script | Frame p50 / p95 (ms) |
|---|---|---|
| Default, shut | `wait 4s` | 27.5 / 27.7 |
| Default, open | `press enter; wait 4s` | 32.1 / 34.4 |
| Closest, open | `press enter; press up ×4; wait 4s` | 42.5 / 48.3 |
| Affine | hold UP once | 21.7 / 21.7 |
| Flat | hold UP twice | 21.7 / 21.7 |
| Outlines, open | `press enter; tap 233 233; wait 4s` | 40.8 / 46.1 |

A frame can't be shorter than 21.7 ms. In the open view the app's work is 18.2 ms a frame (`mj prof --frames 60`): `cells1` 9.3 and `cells` 5.8 (error bounds, strips and their draws), the generated `ChestMesh.drawBody` and `drawLid` 1.3 together, `draw` 0.8 and the ground 0.7. After `onUpdate` returns, the GPU needs about another 10 ms and the push to the screen 3.2 ms.

An earlier version of this page gave 27.5 ms p95 for the open view. The app didn't slow down: mj's predictions changed. Once watch logs showed what a frame drawn through a buffer costs after `onUpdate`, the same build went from 27.6 to 38.3 ms. The later [GPU model](../../WATCH-PERF.md#the-gpu-draws-behind-the-app) brought it to 36.7 ms, and the refit for firmware 8.26 to 36.6 ms. Drawing the backdrop at its own size, not stretched, then took it to 34.4 ms.

About 75 µs of each draw is the source-size charge. The probe measured it at 4096 pixels (12 µs) and 9216 pixels (139 µs), and these cells (6400 to 8100 pixels with gutters) fall between, where mj interpolates. The watch could be up to 2 ms a frame faster or slower than predicted until a probe test measures sizes in that gap.

### Models

Release build, mj on the fenix 9 Pro's measured costs, firmware 8.26. The script swipes to the model (`wait 300ms`, then `swipe left; wait 1500ms` for each model up to it), then `wait 4s` with the turntable going. Frame times are the last 60 frames. Faces and draws are per frame, from the debug build's `#V` line. Load is the time the switch frame spends in `load`, which the app covers with a loading frame that shows the name. Cells is the bake's count of cell bytes.

| Model | Patches | Frame p50 / p95 (ms) | 30 fps | Faces / draws | Ops per frame | Load (ms) | Cells (KB) |
|---|---|---|---|---|---|---|---|
| Chest | 18 quads | 27.5 / 27.7 | yes | 7 / 24 | 7,539 | 174 | 375 |
| Crystal | 50 | 34.0 / 37.5 | no | 26 / 39 | 13,818 | 275 | 580 |
| Barrel | 56 | 36.3 / 38.6 | no | 29 / 37 | 15,481 | 285 | 574 |
| Hammer | 68 | 32.1 / 33.2 | yes | 30 / 33 | 14,440 | 275 | 300 |
| Potion | 112 | 56.4 / 60.5 | no | 69 / 75 | 29,690 | 473 | 586 |
| Axe | 91 | 42.4 / 44.2 | no | 44 / 44 | 20,380 | 343 | 358 |
| Well | 123 | 62.9 / 68.3 | no | 60 / 81 | 30,940 | 491 | 590 |
| House | 139 | 64.9 / 67.3 | no | 67 / 79 | 33,787 | 536 | 586 |

The slowest switch (the house) runs 49,194 bytecode ops in one frame, against the watchdog's 240,000. App memory stays near 440 KB of 764 KB, and the graphics pool peaks at 1.7 MB of 8 MB after all eight models. Only the shut chest and the hammer hold 30 fps. The slowest models draw 44 to 69 faces a frame, against the chest's 7 to 26. In the house's frame, `cells1` costs 32.3 ms (19.0 ms of it bytecode: about 0.28 ms for each face's error bound and transform) and the house's generated parts 7.5 ms for its 288 culling tests. Each of those models' runs also shows an `inputLatency` finding: a swipe's drag events wait for the long frame to end.

## Rebake

```sh
bun demos/vitrine/bake.ts                  # chest and every model, about 1.5 min
bun demos/vitrine/bake.ts --models house   # the chest plus only the models named
```

The bake draws every texture procedurally (wood, iron bands, rivets, brass, coins and gems), builds the quads, splits and packs the cells into 256-pixel-wide atlases, and writes `resources/drawables/` and `source/Chest.mc`. It then bakes each model in `models/` (see [The OBJ bake](#the-obj-bake)) into `<model>-atlas<i>.png` and `source/Models.mc`, printing one line per model with its patches, cells, density, draw blocks and the order check. It's deterministic, and its output is committed. `--cell-px N` changes the cell size limit. `--models` is for trying one model quickly. Rebake them all before committing, because `Models.mc` holds only the models baked.

## Perf ledger

Release build, p50 / p95 ms for shut, open and closest-open. mj predicted these before it counted that extra time after `onUpdate`, so compare a row's before and after, not these figures with the ones above.

| Idea | Before | After | Kept |
|---|---|---|---|
| `bake.ts` generates each face's culling, a fixed draw order per view octant and its projection as code with the face data as constants (`ChestMesh`), replacing the per-frame cull and sort over arrays; `cells1` for single-cell faces; strip counts from threshold checks instead of `Math.sqrt`; the coins' glow tint baked into their texture; lid strips that fall off screen skipped | 27.9/28.0, 31.9/34.5, 41.0/47.6 | 22.3/22.3, 25.8/27.5, 28.7/35.4 | Yes |
| Strips cut along the axis with the larger error bound (`eu >= ev`) instead of the one with more depth change across the cell, part of the first row | 28.7/35.4 closest | 28.6/34.9 closest | No: the lid's underside cracked open to the background up close and its plank seams stepped at strip edges. The old test is back |
| Body drawn whole after the lid from the body's side of the hinge, part of the first row | 25.8/27.5 open | 25.8/27.5 open | No: the inner back wall overdrew the lid underside's hinge band. Cavity, lid, then the body's outside costs nothing measurable |
| Every cell shrunk to 4096 px (gutters included), where the probe measured a cheap source-size charge | 22.2/22.2, 25.7/27.4, 28.6/34.9 | 21.7/21.7, 25.4/25.4, 26.5/31.9 | No: textures lose about 30% of their texels on each axis (blurrier coins and planks), and the gain rests on mj's interpolation between the 4096 and 9216 px probe points |
| Name label no longer forces a redraw every frame while it shows; a timer wakes the app when it expires. The turntable pauses only once a drag moves, and the first frame after an idle spell advances one 33 ms step. | Tap for outlines after a drag: 34 identical frames (`unchangedFrames`) | No identical frames; shut, open and closest-open unchanged | Yes |
| Seven OBJ models with their own cells, loaded on swipe | — | Chest views unchanged: 22.3/22.3, 25.8/27.5, 31.4/35.0; models in the table above | Yes |

# Models

Each model is an OBJ and its hand-painted texture by drummyfish, released under CC0 1.0 (public domain) on OpenGameArt. They are in `models/`, with their sources in [models/SOURCES.md](models/SOURCES.md).

| Model | Source |
|---|---|
| Crystal, barrel | [RPG item collection 2](https://opengameart.org/content/rpg-item-collection-2) |
| Hammer, potion, axe | [RPG item collection 1](https://opengameart.org/content/rpg-item-collection-1) |
| Well, house | [RPG item collection 3](https://opengameart.org/content/rpg-item-collection-3) |
