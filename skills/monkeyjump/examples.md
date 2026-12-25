# Example apps to start from

monkeyjump's `demos/` folder holds complete apps, each written around what the fēnix 9 Pro measured as cheap and expensive. Before writing a new kind of view, find the closest one below, read the file it names, and copy its approach rather than guessing. Each demo's README says what to read and how to run it.

`mj version` prints mj's source folder, so with a checkout the demos are in its `demos/`. Otherwise read them on GitHub.

To start from a whole demo, run `mj new <dir> --from <folder in demos/>`. It makes a copy that builds outside monkeyjump, with its own name and app IDs.

| You want | Start from | Read |
| --- | --- | --- |
| An analog watch face that scales to the screen, with a dim low-power mode that shrinks and grows around a fixed centre and rests alternate rows against AMOLED burn-in | [Station](https://github.com/sbrown345/monkeyjump/tree/main/demos/station) | `source/StationView.mc` (`drawSleep`, `sleepRadius`, `restRows`) |
| An app with a glance in the watch's glance list | [Steps](https://github.com/sbrown345/monkeyjump/tree/main/demos/steps) | `source/StepsGlance.mc`, and the `(:glance)` marks in `source/StepsApp.mc` |
| A first-person view drawn in columns (walls, mazes, corridors) | [RayCrawl](https://github.com/sbrown345/monkeyjump/tree/main/demos/raycrawl) | `source/RayCrawl.mc` |
| A whole game on that: sprites behind walls, enemies, doors, a HUD, art drawn in code, and a script that plays it to the end | [Duat](https://github.com/sbrown345/monkeyjump/tree/main/demos/duat) | `source/Duat.mc`, `source/Art.mc`, the README's `duat-play.ts` |
| A 3D scene too slow to draw in one frame, built in slices behind a double buffer | [Lantern Camera](https://github.com/sbrown345/monkeyjump/tree/main/demos/lantern-camera) | `source/Lantern.mc` (`recenter`, `renderSlice`) |
| Tap to walk through a pre-rendered 3D world with live water, light and shadows | [Atelier Astra](https://github.com/sbrown345/monkeyjump/tree/main/demos/atelier-astra) | `source/Walker.mc` and the README's guide to all three scenes |
| Move the camera continuously through a limited range using layers and 26 floor strips | [Astra Camera](https://github.com/sbrown345/monkeyjump/tree/main/demos/astra-camera) | `source/Camera.mc` |
| Move a lamp over painted ridges using a palette | [Sunflower](https://github.com/sbrown345/monkeyjump/tree/main/demos/sunflower) | `source/ImpastoApp.mc` |
| Add parallax to a painting or draw highlights with a bitmap font | [Atelier Lab](https://github.com/sbrown345/monkeyjump/tree/main/demos/atelier-lab) | `source/AtelierLabApp.mc` and the [illustrated comparison](https://github.com/sbrown345/monkeyjump/blob/main/docs/graphics.md) |
| Tap to walk a character over a hill that hides it, with a camera that turns through pre-rendered pictures | [Bellwake](https://github.com/sbrown345/monkeyjump/tree/main/demos/bellwake) | `source/Bellwake.mc` (`drawHill`, `clipAtHill`), `source/Meadow.mc` |
| A first-person level from pre-rendered wall pictures, with a baked far-to-near list for each square, a ramp and two floor heights, a sky, and coloured light that catches relief | [MJ Kitbash](https://github.com/sbrown345/monkeyjump/tree/main/demos/kitbash) | its README, then `source/Walls.mc`, `source/Ground.mc`, `source/Lights.mc`, `art/bake.py` and `art/relief.py` |
| A dungeon you walk in fixed steps, lit by a lantern that moves, with creatures rendered from many angles | [MJ Undercroft](https://github.com/sbrown345/monkeyjump/tree/main/demos/undercroft) | its README, then `source/` and `art/` |
| Textured 3D models, perspective-correct or affine, on a turntable | [Vitrine](https://github.com/sbrown345/monkeyjump/tree/main/demos/vitrine) | `source/Engine.mc`, and `bake.ts` for turning `.obj` models into Monkey C |
| Detailed objects from Blender in one scene you can turn, tilt and relight: impostor pictures bent between views, palettes for each lamp direction, a lamp placed with a tap, a debug menu | [MJ Vitrine II](https://github.com/sbrown345/monkeyjump/tree/main/demos/vitrine2) | its README, then `source/Prop.mc`, `source/Scene.mc` and `art/bake.py` |
| Palette animation, sheared strips, depth-sorted spheres, a tunnel | [Afterglow](https://github.com/sbrown345/monkeyjump/tree/main/demos/afterglow) | its README's table names the scene for each |
| Mode 7 floors, blend-mode lighting, painted backdrops | [MJ Mirage](https://github.com/sbrown345/monkeyjump/tree/main/demos/mirage) | its README |
| Corridors, depth, rain, burning away and traffic from palettes alone; a turning tower, a rolling village, ridge cards, a tiny planet, an isometric city, houses that turn to face you | [MJ Curios](https://github.com/sbrown345/monkeyjump/tree/main/demos/curios) | [which to use and what each costs](https://github.com/sbrown345/monkeyjump/blob/main/docs/prerendered-worlds.md), then `source/Kit.mc` and `art/bake.py` |
| Sprite stacking, Mode 7 floor and ceiling, wave reflections, road hills, a jointed boss, palette-cycled water | [MJ Mirage 2](https://github.com/sbrown345/monkeyjump/tree/main/demos/mirage2) | its README |
| A small sprite game with sound files: a side-scrolling run-and-gun with ≤64×64 partial-alpha sprites, tap-to-shoot, layered explosions and A/B ping-pong WAV SFX | [MJ Firebridge](https://github.com/sbrown345/monkeyjump/tree/main/demos/firebridge) | `source/FirebridgeScene.mc`, `bake.ts` |
| Music that answers the player, though the watch plays one sound at a time: a rhythm game that cuts between clips of the finished mix | [The Second Hands](https://github.com/sbrown345/monkeyjump/tree/main/demos/second-hands) | its README, then `bake-songs.ts` and `source/Speaker.mc` |
| Walking and flying through a Blender level from pre-rendered keyframes: a tile library kept as a font, a colour layer relit by its palette, zooming and sliding between pictures | [MJ Tilewind](https://github.com/sbrown345/monkeyjump/tree/main/demos/tilewind) | its README, then `source/Stage.mc` and `art/codec.py` |
| Walking freely through a pre-rendered 3D place: a 360° panorama per spot, bent by a depth mesh to hide the change from one to the next | [MJ Tilewind Town](https://github.com/sbrown345/monkeyjump/tree/main/demos/tilewind-town) | its README, then `source/Stage.mc` and `source/Ring.mc` |
| Real-time textured 3D, no panoramas: walls as pairs of sheared bitmap triangles, a floor in strips, paint and baked light multiplied on the watch, drawing first so the GPU overlaps the logic | [MJ Tilewind 3D](https://github.com/sbrown345/monkeyjump/tree/main/demos/tilewind-3d) | its README, then `source/Town.mc`, `source/Floor.mc` and `source/Shop.mc` |
| Two watches playing a game over ANT (simulated only, never tried on two real watches) | [Tic-tac-toe](https://github.com/sbrown345/monkeyjump/tree/main/demos/tictactoe) | `source/GameChannel.mc`, `source/TicTacToeView.mc` and the README’s `--peer` replay |
| Scripts inside an app: an interpreter as a barrel, a desktop of small apps, and an editor in the web page that sends them as a phone app would | [Tinker](https://github.com/sbrown345/monkeyjump/tree/main/demos/tinker) | its README, then `barrel/source/Vm.mc` and `companion/` |

These demos lay out for the 466×466 fēnix 9 Pro. When you copy from one, take sizes and the centre from the `Dc` or the device as Station does, not from the demo's constants.
