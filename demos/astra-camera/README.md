# Astra Camera

> **Tech demo.** **Purpose:** Prove that a stack of flat pictures can act like a 3D room with a camera you place yourself. **Goal:** Let you move the camera around the front of the cathedral, or let it fly, while the explorer walks in front of and behind the pillars.

Watch the foreground lamps shift against the rose window. The window stays in view throughout.

![The cathedral opens out into the seven groups of pictures it is made from.](../../assets/graphics/camera-layers.webp)

## Try it

Press **START** to cycle through the three modes. Each one says on the screen what it does. **BACK** exits.

| Mode | How to recognise it | Where a tap goes |
| --- | --- | --- |
| Walk | The camera holds still | The explorer walks around the paved ring. |
| Place the camera | A gold camera appears at the top | Tap left or right to move sideways. Tap high or low to change height. |
| Automatic flight | The camera moves on its own | The explorer walks while the camera moves. |

**UP** moves closer and **DOWN** moves back. Either button ends automatic flight. You can also drag to move the camera or start a vertical drag near the right rim to change distance. Taps let the camera glide without processing a continuous stream of drag events.

Run these commands from the repository root. The replay saves three views, starts automatic flight and sends the explorer across the court.

```sh
bun src/cli.ts build demos/astra-camera --release --typecheck 3
mkdir -p out/graphics
bun src/cli.ts run demos/astra-camera/bin/release/AstraCamera.prg \
  'until view.ready == true 10s; frames 2; shot out/graphics/front.png; press enter; press up; tap 369 133; frames 56; shot out/graphics/high.png; tap 83 327; frames 65; shot out/graphics/low.png; press enter; tap 95 310; frames 55; expect view.mode == 2'
```

## How the camera works

![Coloured trails show near and far objects sliding in opposite directions as the camera moves.](../../assets/graphics/camera-parallax.webp)

![Stripes mark the 26 floor strips beside the normal view.](../../assets/graphics/camera-floor.webp)

To see the layers standing apart, run `mj web demos/astra-camera out/astra-camera.html --build --debug`, open the page and press **DevTools**. The **Stage** tab shows every picture at its depth, the camera and what it sees, and where the explorer comes in the draw order.

The [artwork](resources/drawables/) contains separate pictures of the distant scenery, pillars, gates, floor and explorer. The watch loads these in pieces. Once loaded, the same images support many viewpoints.

| Part of the scene | What the watch does |
| --- | --- |
| [Pillars and gates](source/Camera.mc#L127) | Projects each layer according to its distance. The side gates also stretch and lean as the eye moves. |
| [Floor](source/Camera.mc#L140) | Splits the floor into 26 horizontal bands. Each band gets its own scale and sideways slant. The bottom of one band sets the top of the next. |
| [Walking](source/Camera.mc#L98) | Projects a tap onto the floor and limits the target to the paved ring. The explorer takes the shorter route around the centre. |
| [Explorer](source/Camera.mc#L168) | Chooses a pose from the viewing angle and walk cycle. The same projection places the lantern and contact shadow. |
| [Draw order](source/Camera.mc#L233) | Draws the explorer between the layers in front of and behind the character. |

Use this for a stage or a room with a limited camera range. Leave extra artwork behind foreground objects so sideways motion reveals a complete background. Test the highest and lowest angles first. Seams between floor bands and stretched gates are easiest to see there.

This demo uses one cathedral with fixed water and scenery lighting. It cannot turn around to show the backs of objects. [Atelier Astra](../atelier-astra/README.md) has a prepared orbit, overhead and reverse views, animated water and changing light. The [graphics guide](../../docs/graphics.md) compares both approaches.

## Rebuild the camera artwork

The build above uses the checked-in pictures. To change the architecture, start with the cathedral in [worlds.ts](../atelier-astra/worlds.ts). Its layer names tell [the Blender script](astra_layers.py) which surfaces to photograph together. One pass keeps the reflections of nearby buildings in the water. Another hides those buildings so the camera can reveal the water behind them.

From the repository root, use Blender and the [Python environment for Atelier Astra](../atelier-astra/README.md#build-and-verify). The hero step can be skipped if the explorer renders and lantern positions are already in `out/astra/`.

```sh
bun demos/atelier-astra/bake.ts
blender -b --factory-startup --python-exit-code 1 -P demos/atelier-astra/cycles.py -- camera
blender -b --factory-startup --python-exit-code 1 -P demos/atelier-astra/cycles.py -- hero
out/astra/venv/bin/python -B demos/astra-camera/prepare.py
```

[prepare.py](prepare.py) cuts the renders into watch-sized pieces and writes [Assets.mc](source/Assets.mc). It keeps the launcher icon, contact shadow and lantern glow from the checked-in artwork. If you move the buildings, check the crop rectangles and the layer positions in [Camera.mc](source/Camera.mc) before rebuilding the app.
