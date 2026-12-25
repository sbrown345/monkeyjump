# Lantern Camera

> **Tech demo.** **Purpose:** Show how to draw a 3D room that takes several frames without the app stalling. **Goal:** Walk through two rooms while the camera follows, and never see a frozen or half-drawn picture.

A small 3D room you walk through: a lantern hall and a vault, drawn as flat-shaded polygons from a camera that follows the player.

![The lantern hall seen from an angle, the blue vault with its hooded keeper and the key, and the vault from a turned camera](../../assets/demos/lantern-camera.webp)

## What to read

[`source/Lantern.mc`](source/Lantern.mc):

- **Two half-size buffers.** `onLayout` makes two 233×233 `BufferedBitmap`s. `onUpdate` draws the front one scaled to full screen with one `drawBitmap2` and an `AffineTransform`, then draws the player, glows and prompts on top every frame.
- **Rendering in slices.** When the camera has to move, `recenter` works out the new camera and starts a timer. Each tick of `renderSlice` projects and fills about a sixth of the room's faces into the back buffer. When the last slice is done, the buffers swap and the new camera takes effect at the same moment, so the scenery and the characters drawn over it always agree.
- **Live or baked.** [`bake.py`](bake.py) renders three fixed views of the hall to bitmaps. The app can show those instead of the live render, and the benchmark times both.
- [`source/LanternFaces.mc`](source/LanternFaces.mc) holds the face lists (colour plus corner points) that `bake.py` writes.

Controls: tap a spot to walk there, UP and DOWN walk, swipe left or right to turn, swipe up to recentre the view, START picks up the key, asks the keeper for a clue or opens the gate when you are next to one, and otherwise recentres. Once you are through the gate, START takes you back to the first room.

## Run it

```sh
mj build demos/lantern-camera
mj shot demos/lantern-camera out/lantern.png "wait 2s"
mj perf demos/lantern-camera "wait 5s"
```

To see how it works, run `mj web demos/lantern-camera out/lantern.html --build --debug` and open DevTools. The **Room and slices** tab ([`devtools.js`](devtools.js)) shows the room from above with you, the camera and what it sees, and the six slices that paint its picture. Press START to watch the camera move and a new picture being painted.

MJ Probe runs it on the watch as the `lanterncamera` bench in [`src/lab/benches.ts`](../../src/lab/benches.ts), alternating live and baked views. The bench `lanterntrace` (in [`lab/lantern-trace`](../../lab/lantern-trace)) logs each slice's timing.

[Oddyssey](https://github.com/sbrown345/oddyssey) uses the same double-buffered, sliced rebuild for its outdoor scenery.

The barrel and chest models in [`art/`](art) are CC0, by Quaternius (see [art/README.md](art/README.md)).
