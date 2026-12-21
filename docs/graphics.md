# Watch graphics by example

Pick one detail in each picture and follow it across the row. These are frames from four Monkey C apps running in Monkeyjump. Each app includes the artwork it needs. You can try them without Blender or a connected watch.

| What do you want to do? | Start here | Main tradeoff |
| --- | --- | --- |
| Move light across a painting, coin or carved door | [Sunflower](#light-a-painted-surface) | You need a map of the ridges. |
| Move the camera while the player walks | [Astra Camera](#move-the-camera) | You can move within one view of the room. |
| Walk around a detailed scene with water and weather | [Atelier Astra](#walk-through-a-scene) | The view follows a prepared path. |
| Give an existing illustration some motion | [Atelier Lab](#animate-an-illustration) | A small movement hides gaps between layers. |

On the watch, **START** corresponds to `press enter` in a replay. Each demo link below opens its controls and build commands. Follow the [setup instructions](../README.md#quick-start) first.

## Light a painted surface

<p>
  <img src="../assets/graphics/flat.png" width="32%" alt="Flat sunflower with orange petals and a green leaf">
  <img src="../assets/graphics/left.png" width="32%" alt="Light from the upper left catches the petals on the left">
  <img src="../assets/graphics/right.png" width="32%" alt="Light from the lower right reveals ridges along the leaf">
</p>

**Follow the green leaf at the bottom right.** In [Sunflower](../demos/sunflower/README.md), tap the top left, then the bottom right. The leaf stays put. Fine lines of light appear along its ridges. Press **START** to take the light away.

Imagine running a finger across thick oil paint. The side of a ridge that faces the lamp catches light. The other side falls into shade. The computer saves the paint colour and the direction each part of the surface faces. The watch changes how bright each direction looks.

Use this when the shape stays still and the light moves. For a gold seal on a book, give the raised lettering a steep edge and leave the paper nearly flat. The letters will catch the light as it passes. The technique cannot reveal the back of the seal or cast its shadow onto the page.

## Move the camera

<p>
  <img src="../assets/graphics/front.png" width="32%" alt="Astra Camera starts at the front of the cathedral">
  <img src="../assets/graphics/high.png" width="32%" alt="A higher view from the right shows more paving between the pillars">
  <img src="../assets/graphics/low.png" width="32%" alt="A lower view from the left shows the front lamps against the pillars">
</p>

**Watch the two lamps at the end of the bridge.** In [Astra Camera](../demos/astra-camera/README.md), press **START** once. Tap high on the right, then low on the left. The lamps move across the distant window. Press **START** again and tap the paving to walk during the camera move.

The computer renders the room in layers. The watch moves nearby objects farther across the screen than distant ones. This difference is called *parallax*. The floor spans many distances, so the watch projects it in 26 strips. That keeps the circular paving under the explorer as the angle changes.

Use this for a room you can lean into or a camera that follows a character across a stage. The view always faces the window. At the edges of the camera range, look for stretched gates and seams in the paving. To look down from above or see the opposite side, try the next demo.

## Walk through a scene

<p>
  <img src="../assets/graphics/cathedral-rain.png" width="32%" alt="Rain and coloured light beside the cathedral window">
  <img src="../assets/graphics/astrolabe-sun.png" width="32%" alt="The explorer and lantern beside the sunlit astrolabe">
  <img src="../assets/graphics/pagoda-seal.png" width="32%" alt="Overhead view of the pagoda and ripples around the island">
</p>

**Tap across the court and swipe up while the explorer walks.** [Atelier Astra](../demos/atelier-astra/README.md) shows a small preview during the turn. At the next stop it fills in the scenery and lighting a strip at a time. The explorer keeps walking while the image sharpens.

The cathedral, sanctuary and pagoda each have four detailed camera stops. Swipe vertically to change the angle. Press **DOWN** to change worlds. Try these experiments from a fresh launch.

| Look for | Try it | What to borrow |
| --- | --- | --- |
| A post hides the lantern | Tap beyond a gate. Watch which parts of the explorer disappear. | [Depth masks](../demos/atelier-astra/README.md#visibility-reflections-and-palette-integrity) let a sprite pass behind parts of a picture. Thin edges can look stepped. |
| A shadow stays on the paving | Swipe up twice, then once more. Compare the footprint overhead and from a low angle. | [Project and clip the shadow](../demos/atelier-astra/README.md#contact-shadow) so it flattens with perspective and leaves the lamps bright. |
| Moving water | Look down at the island, then switch to a side view. Follow a reflection beneath a bridge. | [Cycle water colours and shift strips](../demos/atelier-astra/README.md#ripples-and-reflections) inside the water mask. The stone edge stays still. |
| Light on glass, cloth and stone | Watch the floor under the rose window. Walk into shade and follow the visor and lantern. | [Precompute sunlight](../demos/atelier-astra/README.md#scenery-and-moving-shadows) for the room and [relight the moving figure](../demos/atelier-astra/README.md#the-explorer) separately. |
| Rain bends a pillar | Press **START** once. Watch a drop cross a straight edge. Tilt the watch to steer the rim highlight. | [Offset the scenery inside the drop](../demos/atelier-astra/README.md#rain-lenses-and-wrist-movement). The explorer draws on top. Replays use a gentle drift. |
| A switch lights nearby stone | Press **UP** in the cathedral. Press it again to restore the floor. | [Replace a small patch](../demos/atelier-astra/README.md#lighting-a-floor-inlay) that includes both the glowing pattern and its reflected light. |

For the coloured beams, see [light shafts](../demos/atelier-astra/README.md#coloured-light-shafts). For sparks, glints and falling petals, see [small moving highlights](../demos/atelier-astra/README.md#glows-glints-and-particles).

## Animate an illustration

<p>
  <img src="../assets/graphics/layers.png" width="32%" alt="Pink branches cross the pagoda roof">
  <img src="../assets/graphics/paint.png" width="32%" alt="The original courtyard on the left and the painted version on the right">
  <img src="../assets/graphics/strokes.png" width="32%" alt="Magnified stone arch beside isolated brush highlights">
</p>

**Follow the pink branches against the roof.** Tap either side in [Atelier Lab](../demos/atelier-lab/README.md). The tree moves farther than the roof. Four layers suffice for a swaying title screen. Larger moves expose the filled edges behind the tree.

Press **START**, tap **3x detail**, then tap **Oil paint**. The pale marks on the dark side are the highlights alone. The watch draws 6,400 marks with a bitmap font. Marks facing similar directions share one of eight brightness settings.

This works when you want a little shimmer on an existing picture. Choose [Sunflower](#light-a-painted-surface) when the shape of each ridge matters. It lights both sides of a brushstroke and lets you position the lamp.

## Try the technique in a game

Start with one object. Give it a visible edge, move the light or camera across that edge, and compare two frames. Then add the player and repeat the action. For a target of 20 fps, [profile the whole interaction](../skills/monkeyjump/perf.md) against a 50 ms frame budget. Include loading, taps and turns. Check on the watch before relying on the estimate.

For other uses of the same techniques, see [Afterglow](../demos/afterglow/README.md) for flowing tentacles and orbiting gas, [Mirage](../demos/mirage/README.md) for a banked horizon, and [Mirage 2](../demos/mirage2/README.md) for a reflected shrine and a waterfall.
