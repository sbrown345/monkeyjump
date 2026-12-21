# Bellwake

Walk a fox through a seaside orchard on the 51 mm fēnix 9 Pro. Tap the sun on the hilltop to climb the steps. Tap above the ridge to walk down the far side. A gold arrow marks the fox when the hill hides it. Swipe sideways twice to see around the hill.

Tap anywhere on the ground to walk. You can climb the grass and wade in the stream. Press START to jump, including while moving. Use UP and DOWN to turn 15° or swipe sideways to turn 45°. BACK exits.

## Run it

Run these commands from the repository root. The images are checked in.

```sh
bun src/cli.ts build demos/bellwake --typecheck 3
bun src/cli.ts build demos/bellwake --release --typecheck 3
bun demos/bellwake/verify.ts
```

The [replay](verify.ts) checks the climb, landings on the summit and in the stream, and how the ridge hides a jump. It also checks the timing of a swipe, all 24 stopping angles, a walk behind the left tree, a restart and a full turn with overlapping swipes. Compare `summit.png`, `far-side.png`, `peek.png` and `around.png` in `out/visuals/bellwake/`.

To record the walk and turn, run the release build through Monkeyjump.

```sh
bun src/cli.ts record demos/bellwake/bin/release/Bellwake.prg out/visuals/bellwake.png \
  "wait 450ms; tap 233 180; wait 1500ms; press enter; wait 800ms; tap 233 215; wait 1350ms; press enter; wait 750ms; swipe left; wait 480ms; swipe left; wait 1s"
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

The baker writes the [terrain dimensions](source/Hill.mc) for the watch. The watch uses the same center, radii and height to place the fox and its shadow on the slope. For each tap it follows the viewing ray down from summit height to find the first patch of ground it hits. The stone steps follow a continuous slope. Wading hides the fox's feet and replaces the shadow with a ripple.

The watch clips each sprite at the ridge height visible through its center. This approximation can cut straight across a sprite near a sloping edge. Walking behind an orange tree puts the fox earlier in the draw order, so the leaves hide it. The watch models one circular hill with a flat summit. The village and sea are scenery.

## Rebuild the artwork

The baker uses Bun and resvg. Its dependencies are local to the demo.

```sh
cd demos/bellwake
bun install --frozen-lockfile
bun bake.ts
```
