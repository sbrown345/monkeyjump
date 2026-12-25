# RayCrawl

> **Tech demo.** **Purpose:** Find out how fast a first-person view drawn in columns can run on the watch. **Goal:** Time a walk through a maze at four column widths and show the frames per second each one gets.

A grid raycaster for the fēnix 9 Pro, written around what the watch measured as cheap and expensive. Use it as a starting point for any first-person view drawn in columns. [Duat](../duat) builds a whole game on the same renderer.

![The same brick corner drawn in columns 3 and 8 pixels wide, and the final table: 10.2, 12.9, 17.9 and 21.9 frames per second at 3, 4, 6 and 8 pixels](../../assets/demos/raycrawl.webp)

## What to read

Everything is in [`source/RayCrawl.mc`](source/RayCrawl.mc), and its header lists the choices:

- **One `drawBitmap2` per screen column.** Each call draws a 1-pixel-wide slice of a 32×32 wall texture, scaled by one reused `AffineTransform` (`setToScale`). The column width (3, 4, 6 or 8 pixels) trades detail for frame time.
- **Textures are `BufferedBitmap`s made at start.** Drawing from a bitmap resource costs several times more per call than drawing from a buffered bitmap.
- **Straight to the screen.** Drawing into an off-screen buffer adds a fixed cost to every call, and a raycaster makes over a hundred calls a frame.
- **One options dictionary for every call.** Only `:bitmapX` (and the slice rows for close walls) changes per column, so nothing is allocated per frame.

## Run it

```sh
mj build demos/raycrawl
mj shot demos/raycrawl out/raycrawl.png "wait 500ms"
mj perf demos/raycrawl "wait 3s"
mj record demos/raycrawl out/raycrawl-walk.png "wait 1s; press enter; wait 1s; press down; wait 1s"
```

The app starts in a demo walk that times each column width in turn, which takes about 75 seconds. The top line shows the width being timed and its frames per second so far, and at the end a table compares all four. It also prints `#B w=… cols=… frame=… work=…` lines. UP, DOWN or START takes over: UP and DOWN walk, START and BACK turn, and MENU goes back to the demo walk. During the demo walk, MENU cycles the column width and BACK exits.

To see how it works, run `mj web demos/raycrawl out/raycrawl.html --build --debug` and open DevTools. The **Rays** tab ([`devtools.js`](devtools.js)) shows the maze from above with every ray of the frame and the wall it hits. One ray is yellow, with the column and the slice of wall picture it leads to.

## How it compares with the watch

MJ Probe runs the same benchmark on the watch (`raycrawl` in [`src/lab/benches.ts`](../../src/lab/benches.ts)). The watch's frame time at each column width, next to mj's prediction, is in [WATCH-PERF.md](../../WATCH-PERF.md) (search for "RayCrawl").
