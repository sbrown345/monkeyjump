# Bellwake

> **Tech demo.** **Purpose:** Prove that a few layers of flat pictures can make a scene you walk through and turn all the way round, without a full picture for every position. **Goal:** Climb the hill, go down its far side and circle it, with the trees, hill and village staying in their places.

Walk a fox through a seaside orchard on the 51 mm fēnix 9 Pro. Tap the sun on the hilltop to climb the steps. Tap above the ridge to walk down the far side. A gold arrow marks the fox when the hill hides it. Swipe sideways twice to see around the hill.

![The fox climbs the hill between orange trees, stands beyond the summit by the bell tower, and faces back with the hill behind it](../../assets/demos/bellwake.webp)

Tap anywhere on the ground to walk. The screen says so until you first do. You can climb the grass and wade in the stream. Press START to jump, including while moving. Use UP and DOWN to turn 15° or swipe sideways to turn 45°. BACK exits.

## Run it

Run these commands from the repository root. The images are checked in.

```sh
bun src/cli.ts build demos/bellwake --typecheck 3
bun src/cli.ts build demos/bellwake --release --typecheck 3
bun demos/bellwake/verify.ts
```

The [replay](verify.ts) measures the gap between the orange trees on the bridge, on the summit and beyond the ridge. The gap grows as the camera advances. The replay also checks the climb, landings on the summit and in the stream, and how the ridge hides a jump. It also checks the timing of a swipe, all 24 stopping angles, a walk behind the left tree, a restart and a full turn with overlapping swipes. Compare `summit.png`, `far-side.png`, `peek.png` and `around.png` in `out/visuals/bellwake/`.

To record the walk and turn, run the release build through Monkeyjump.

```sh
bun src/cli.ts record demos/bellwake/bin/release/Bellwake.prg out/visuals/bellwake.png \
  "wait 450ms; tap 233 210; wait 1630ms; press enter; wait 800ms; tap 233 180; wait 1760ms; press enter; wait 920ms; swipe left; wait 850ms; swipe left; wait 1s"
```

To compare a first turn with a return through cached pictures, leave the fox still and swipe in both directions. The trace records the start of each frame. The pauses between gestures count toward the overall duration.

```sh
bun src/cli.ts run demos/bellwake/bin/release/Bellwake.prg \
  "wait 400ms; swipe left; wait 1100ms; swipe right; wait 1100ms; swipe right; wait 1100ms; swipe left; wait 1100ms; expect view.mIndex == 0; perf" \
  --trace out/turns.json
```

## How the camera works

The **Orchard** tab in DevTools is a map with the fox, its route, the camera and the strips of ground it draws. Beside it are the pictures picked for the village, the hill and the fox. Run `mj web demos/bellwake out/bellwake.html --build --debug`, open the page and press **DevTools**.

Run `bun demos/bellwake/guide.ts` from the repository root and open `out/visuals/bellwake-guide.html` in a browser. Hold ↑ or ↓ and steer with ← or →. Drag the fox on the map or click a yellow dot to turn. The page runs the debug build in Monkeyjump and shows each layer as the game draws it.

[Benj Edwards' BX3D](https://www.bxfoundry.com/bx3d/) inspired the experiment. The [camera](source/Bellwake.mc) follows 80% of the fox's movement across the orchard. It stays at a fixed height when the fox climbs or jumps. Swipes rotate it around the moving follow point. Watch the bridge pass under the fox and the trees move past the bell tower.

[The baker](bake.ts) separates the scene into layers:

- [The ground](source/Meadow.mc) comes from a single overhead map. The watch projects it in horizontal strips, with narrower strips near the horizon. Wider strips save time while turning. Straight edges can look stepped near the sides of the screen.
- The hill has 72 views. The watch picks one by the angle from the camera to the hill and fits it between the projected summit and base.
- The fox and trees each have their own position and scale. A nearby tree turns translucent when it crosses the fox.
- The distant village uses 24 detailed views and 72 smaller views for turns. Each smaller view covers two camera steps. The watch shifts the view horizontally for the intermediate step. The village moves as one layer, so walking sideways cannot reveal a new side of a house.

A single swipe advances 2.5° per redraw and stops after 45°. Repeated swipes can queue up to 90° of travel. The camera advances 5° per redraw while more than 60° remains. Reversing direction cancels the queued turns.

The baker writes the [terrain dimensions](source/Hill.mc) for the watch. The watch uses the same center, radii and height to place the fox and its shadow on the slope. For each tap it follows the viewing ray down from summit height to find the first patch of ground it hits. The stone steps follow a continuous slope. Wading hides the fox's feet and replaces the shadow with a ripple.

The watch clips each sprite at the ridge height visible through its center. This approximation can cut straight across a sprite near a sloping edge. The watch models one circular hill with a flat summit. The village and sea are scenery.

## Rebuild the artwork

The baker uses Bun and resvg. Its dependencies are local to the demo.

```sh
cd demos/bellwake
bun install --frozen-lockfile
bun bake.ts
```
