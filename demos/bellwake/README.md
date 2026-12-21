# Bellwake

Walk a fox through a seaside orchard on the 51 mm fēnix 9 Pro. Tap the ground to walk. Press START to jump, including while moving. Use UP and DOWN for a single camera step, or swipe sideways to turn farther. BACK exits.

## Run it

Run these commands from the repository root. The images are checked in.

```sh
bun src/cli.ts build demos/bellwake --typecheck 3
bun src/cli.ts build demos/bellwake --release --typecheck 3
bun demos/bellwake/verify.ts
```

The [replay](verify.ts) checks all 24 views, a jump and landing, a walk behind the left tree, a camera turn, and a restart. Compare `hidden.png` and `reveal.png` in `out/visuals/bellwake/` to check the overlap.

To record the walk and turn, run the release build through Monkeyjump.

```sh
bun src/cli.ts record demos/bellwake/bin/release/Bellwake.prg out/visuals/bellwake.png \
  "wait 600ms; tap 195 264; wait 500ms; press enter; wait 1200ms; tap 173 341; wait 800ms; swipe left; wait 650ms"
```

## How the camera works

[Benj Edwards' BX3D](https://www.bxfoundry.com/bx3d/) inspired the experiment. Bellwake draws the scenery with one scaled bitmap per frame. The fox, its shadow, and the two orange trees move independently of that picture.

[The baker](bake.ts) places the village, paths, and flowers in world coordinates. It projects them into 24 pictures taken 15° apart around the orchard. Each picture is 400 × 320 pixels. The watch doubles it and pans a screen-sized window over it to follow the fox. The window stops at the picture edges. Turning the camera changes the picture and the projection together.

The same perspective calculation gives the position and size of each sprite. A tap reverses that calculation where the viewing ray meets the ground. Walking behind an orange tree puts the fox earlier in the draw order, so the leaves hide it. Jumping lifts the fox above its shadow.

The walkable space is a flat clearing. The village and sea are scenery. The camera moves in steps, and panning within one picture cannot reveal the side of a building.

## Rebuild the artwork

The baker uses Bun and resvg. Its dependencies are local to the demo.

```sh
cd demos/bellwake
bun install --frozen-lockfile
bun bake.ts
```
