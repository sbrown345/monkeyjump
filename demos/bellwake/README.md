# Bellwake

Walk a fox through a seaside orchard on the 51 mm fēnix 9 Pro. Tap the ground to walk. Press START to jump, including while moving. Use UP and DOWN to turn 15° or swipe sideways to turn 45°. BACK exits.

## Run it

Run these commands from the repository root. The images are checked in.

```sh
bun src/cli.ts build demos/bellwake --typecheck 3
bun src/cli.ts build demos/bellwake --release --typecheck 3
bun demos/bellwake/verify.ts
```

The [replay](verify.ts) checks the number and timing of distinct frames during a swipe, all 24 stopping angles, a jump and landing, a walk behind the left tree, and a restart. It also checks that eight overlapping swipes return to the opening view. Compare `hidden.png` and `reveal.png` in `out/visuals/bellwake/` to check the tree overlap.

To record the walk and turn, run the release build through Monkeyjump.

```sh
bun src/cli.ts record demos/bellwake/bin/release/Bellwake.prg out/visuals/bellwake.png \
  "wait 600ms; tap 195 264; wait 500ms; press enter; wait 1200ms; tap 173 341; wait 800ms; swipe left; wait 1s"
```

To compare a first turn with a return through cached pictures, leave the fox still and swipe in both directions. The trace records the start of each frame. The pauses between gestures count toward the overall duration.

```sh
bun src/cli.ts run demos/bellwake/bin/release/Bellwake.prg \
  "wait 400ms; swipe left; wait 1100ms; swipe right; wait 1100ms; swipe right; wait 1100ms; swipe left; wait 1100ms; expect view.mIndex == 0; perf" \
  --trace out/turns.json
```

## How the camera works

[Benj Edwards' BX3D](https://www.bxfoundry.com/bx3d/) inspired the experiment. Bellwake draws the scenery with one scaled bitmap per frame. The fox, its shadow, and the two orange trees move independently of that picture.

[The baker](bake.ts) places the village, paths, and flowers in world coordinates. It renders 24 detailed views at 400 × 320 pixels and a second set of 144 smaller views at 190 × 152 pixels. The smaller pictures take less time to decode. Both sets cover the same 800 × 640 area on screen. The watch pans a screen-sized window over it to follow the fox, stopping at the picture edges.

A single swipe advances 2.5° per redraw. It shows 17 smaller pictures and finishes on the detailed view 45° from where it started. The fox and trees use the same angle as the background on every frame. The baker generates the [list of turn resources](source/TurnArt.mc) with the images.

Repeated swipes can queue up to 90° of travel. The camera advances 5° per redraw while more than 60° remains. Reversing direction cancels the queued turns.

The same perspective calculation gives the position and size of each sprite. A tap reverses that calculation where the viewing ray meets the ground. Walking behind an orange tree puts the fox earlier in the draw order, so the leaves hide it. Jumping lifts the fox above its shadow.

The walkable space is a flat clearing. The village and sea are scenery. The camera moves in steps, and panning within one picture cannot reveal the side of a building.

## Rebuild the artwork

The baker uses Bun and resvg. Its dependencies are local to the demo.

```sh
cd demos/bellwake
bun install --frozen-lockfile
bun bake.ts
```
