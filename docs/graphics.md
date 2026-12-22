# Watch graphics by example

Four demos, each built around one trick. Every moving picture below was recorded from the real app in Monkeyjump, then labelled.

<table>
<tr>
<td align="center" width="25%"><a href="#move-a-light"><img src="../assets/graphics/thumb-light.webp" width="180" alt="Light circling a painted sunflower"><br><b>Move a light</b></a><br>Sunflower</td>
<td align="center" width="25%"><a href="#move-the-camera"><img src="../assets/graphics/thumb-camera.webp" width="180" alt="The view swaying around a cathedral"><br><b>Move the camera</b></a><br>Astra Camera</td>
<td align="center" width="25%"><a href="#walk-through-a-scene"><img src="../assets/graphics/thumb-walk.webp" width="180" alt="An explorer walking while the view turns"><br><b>Walk through a scene</b></a><br>Atelier Astra</td>
<td align="center" width="25%"><a href="#bring-a-picture-to-life"><img src="../assets/graphics/thumb-layers.webp" width="180" alt="Branches swaying in front of a pagoda"><br><b>Bring a picture to life</b></a><br>Atelier Lab</td>
</tr>
</table>

All four use the same bargain. **A computer does the slow work once, and the watch does a little work every frame.** To try one, follow the [setup instructions](../README.md#quick-start), then open the demo's own page for its controls and build command.

## Move a light

Watch the petals as the lamp goes round. On the left they only get lighter and darker. On the right each brushstroke catches the light.

![Two sunflowers under the same circling lamp. The flat print fades evenly. Ridges glint across the raised paint.](../assets/graphics/light-compare.webp)

**Why it looks solid.** Real oil paint has ridges. The side facing the lamp is bright and the other side is dark. When the lamp crosses over, they swap.

![A side view of five paint ridges. As the lamp moves from left to right, the bright slope changes sides. The same petals on the watch change with it.](../assets/graphics/light-ridges.webp)

**How the watch does it.** The painting is stored as two pictures. One holds the colours. The other records which way each dab of paint faces, shown here as a rainbow. Knowing where the lamp is, the watch darkens some directions and brightens others.

![Four steps: colour, the direction each dab faces, darkened slopes, then added glints.](../assets/graphics/light-recipe.webp)

The watch never works out the light pixel by pixel. All dabs facing the same way share one brightness, so it updates two lists of 256 values instead of 217,156 pixels.

- **Good for:** gold lettering, engraved coins, carved doors, a painting lit by a lantern.
- **Limit:** the shape itself never moves, and ridges cast no shadows on their neighbours.
- **Try it:** [Sunflower](../demos/sunflower/README.md). Tap to move the lamp. Press **START** to switch the ridges off and on.

## Move the camera

Lean left and right while looking out of a window. Things close to you rush past, and far things barely move. That is *parallax*. In this demo the camera always looks towards the round window, so the window stays put. The near lamp slides one way and the moon slides the other.

![On the left, coloured trails show the lamp and moon sliding in opposite directions across the watch while the window stays still. On the right, a map from above shows the camera moving sideways.](../assets/graphics/camera-parallax.webp)

**The room is a stack of pictures.** The watch draws them from back to front. For each one it works out how far to slide and how much to enlarge it.

![The cathedral separates into seven layers: sky and water, floor, far pillars, gates, window, explorer and near lamps.](../assets/graphics/camera-layers.webp)

**The floor needs a different trick.** It starts at your feet and runs into the distance, so no single slide distance suits it. The watch cuts it into 26 strips and moves each by its own amount. The stripes on the left are only there to show the cuts.

![Orange and blue stripes mark the floor strips on the left. The normal picture on the right moves with them.](../assets/graphics/camera-floor.webp)

- **Good for:** a room you can lean into, or a camera that follows someone across a stage.
- **Limit:** you can move around in front of the scene, but you can't turn to see behind it. At the far edges the gates stretch and floor seams show.
- **Try it:** [Astra Camera](../demos/astra-camera/README.md). Press **START** once, then tap to move the camera.

## Walk through a scene

Here the camera can swing right round, up to an overhead view. Those views are too detailed to draw live, so a computer prepared them. The problem is loading a new one without freezing the game.

**The watch turns first and sharpens later.** It flips through small, blurry views during the turn. Then it paints the sharp picture from the top down, one strip per frame. The explorer keeps walking throughout. This recording is slowed down so you can see each step.

![The view turns using blurry pictures, then a gold line moves down the screen leaving a sharp picture behind it. Progress bars show sunlight and coloured beams loading next.](../assets/graphics/walk-loading.webp)

A prepared picture is still a flat picture. These six effects make it feel like a place.

**Walk behind things.** The scene has no real pillars, so the explorer would be drawn on top of them. A saved list says which parts of the explorer to hide at each spot. [How depth masks work](../demos/atelier-astra/README.md#visibility-reflections-and-palette-integrity).

<img src="../assets/graphics/walk-depth.webp" width="620" alt="Without a depth mask the explorer walks over the pillars. With one, the explorer passes behind them.">

**Stand on the floor.** Look under the boots. A soft dark patch stops the explorer floating. It flattens at low camera angles and is trimmed so it never darkens a lamp. [How the shadow is placed](../demos/atelier-astra/README.md#contact-shadow).

<img src="../assets/graphics/walk-shadow.webp" width="620" alt="The explorer seems to float without a shadow and stands on the floor with one.">

**Move the sun.** The computer saved how bright each spot is with the sun in 16 positions. The watch blends from one to the next, so shadows sweep over the stone. [How the sunlight is stored](../demos/atelier-astra/README.md#scenery-and-moving-shadows).

<img src="../assets/graphics/walk-sun.webp" width="620" alt="Shadows sweep across the astrolabe court on the right and are missing on the left.">

**Ripple the water.** The watch cycles the water's colours to make waves. It also nudges thin strips of the reflections from side to side. [How the water moves](../demos/atelier-astra/README.md#ripples-and-reflections).

<img src="../assets/graphics/walk-water.webp" width="620" alt="A held frame of the lake beside the live version with drifting ripples.">

**Bend the view in a raindrop.** Each drop is a small circle showing the scenery from a few pixels away. With a bright rim, that is enough to look like water. [How the drops work](../demos/atelier-astra/README.md#rain-lenses-and-wrist-movement).

<img src="../assets/graphics/walk-rain.webp" width="620" alt="A gold square follows a falling raindrop. The enlarged view shows displaced scenery inside the drop.">

**Switch on a light.** The centre of the picture is swapped for a second version that already includes the glow on the stone around it. [How the floor lights up](../demos/atelier-astra/README.md#lighting-a-floor-inlay).

<img src="../assets/graphics/walk-seal.webp" width="620" alt="The cathedral floor with its star pattern off, then on, with cyan light on nearby stone.">

- **Good for:** adventure games with detailed places to explore.
- **Limit:** the camera follows a fixed path with four sharp stops.
- **Try it:** [Atelier Astra](../demos/atelier-astra/README.md). Tap to walk, swipe up to turn the camera, press **UP** for the floor light and **START** for rain.

## Bring a picture to life

You can do a lot with one finished illustration. [Atelier Lab](../demos/atelier-lab/README.md) shows two ways.

**Cut it into layers.** This picture is split by distance into four. Sliding them by different amounts gives it depth. The odd smears are filler. They sit behind the nearer layers, so a small slide uncovers paint instead of a hole.

![The pagoda picture separates into lake and sky, court, pagoda and branches.](../assets/graphics/lab-layers.webp)

**Add moving brush marks.** The watch lays 6,400 small strokes over a painted version of the picture. The strokes are characters in a custom font, so the watch can draw a whole row as text. Each belongs to one of eight groups, and the groups brighten in turn.

![The original picture, a painted version, the moving highlights alone and the combined result.](../assets/graphics/lab-paint.webp)

- **Good for:** title screens and story scenes.
- **Limit:** a big slide would show the smears. The brush marks shimmer, but you can't aim the light. Use [Sunflower](#move-a-light) for that.

## Which one should I use?

| I want to… | Use | You need to prepare |
| --- | --- | --- |
| Make a surface look raised | [Sunflower](#move-a-light) | A colour picture and a height for every pixel |
| Let the player lean into a room | [Astra Camera](#move-the-camera) | Each layer of the room, painted in full behind the others |
| Let the player explore a detailed place | [Atelier Astra](#walk-through-a-scene) | A 3D scene rendered from every camera stop |
| Add life to one illustration | [Atelier Lab](#bring-a-picture-to-life) | The picture and how far away each part is |

Start with one object and one effect. Then add the player and [profile the whole thing](../skills/monkeyjump/perf.md), including loading and taps. For 20 fps, each frame has 50 ms. Check on the watch before relying on the estimate.

For more, see [Afterglow](../demos/afterglow/README.md) for flowing tentacles and orbiting gas, [Mirage](../demos/mirage/README.md) for a banked horizon, and [Mirage 2](../demos/mirage2/README.md) for a reflected shrine and a waterfall.

## Remake these pictures

[graphics-capture.ts](../tools/graphics-capture.ts) runs the apps and switches off one ingredient at a time. [graphics-figures.py](../tools/graphics-figures.py) adds the labels and diagrams. It needs NumPy, Pillow and the Avenir Next font that comes with macOS. The captured frames take about 1.4 GB under `out/`.

```sh
for app in sunflower astra-camera atelier-lab atelier-astra
do
  bun src/cli.ts build demos/$app --release --typecheck 3
done
bun tools/graphics-capture.ts
python3 tools/graphics-figures.py
```
