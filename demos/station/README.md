# Station

A Swiss railway watch face: an ivory dial, faceted gilt hands, a red disc on the seconds hand, and the weekday, date and battery percentage. Use it as a starting point for an analog watch face.

## What to read

Everything is in [`source/StationView.mc`](source/StationView.mc):

- **Size from the screen, not from numbers.** `onLayout` takes the centre and radius from the `Dc`, sizes two vector fonts (`Graphics.getVectorFont`) from the radius, and builds the tick marks and hand facets as polygons once. Each `onUpdate` only rotates the hands and fills polygons.
- **Faceted hands.** Each hand is a few `fillPolygon` calls in a light and a dark shade, which reads as metal without any bitmaps.
- **Low power.** `onEnterSleep` and `onExitSleep` switch to a dim palette and drop the seconds hand, then call `requestUpdate`.

## Run it

```sh
mj run demos/station --build --state 'time=2026-03-29T10:09' "wait 1s; shot out/station.png; sleep; shot out/sleep.png; burnin 5m"
```

That shows the face at 10:09, enters sleep mode for the dim dial, and checks AMOLED burn-in over 5 minutes of minute ticks.
