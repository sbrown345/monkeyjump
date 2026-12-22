# Station

A Swiss railway watch face: an ivory dial, faceted gilt hands, a red disc on the seconds hand, and the weekday, date and battery percentage. Use it as a starting point for an analog watch face.

## What to read

Everything is in [`source/StationView.mc`](source/StationView.mc):

- **Size from the screen, not from numbers.** `onLayout` takes the centre and radius from the `Dc`, sizes two vector fonts (`Graphics.getVectorFont`) from the radius, and builds the tick marks and hand facets as polygons once. Each `onUpdate` only rotates the hands and fills polygons.
- **Faceted hands.** Each hand is a few `fillPolygon` calls in a light and a dark shade, which reads as metal without any bitmaps.
- **Low power.** `onEnterSleep` and `onExitSleep` switch to a dim palette and hollow hands and drop the seconds hand, then call `requestUpdate`.
- **Burn-in.** An always-on AMOLED screen wears where it stays lit, so on a watch that sets `requiresBurnInProtection` the sleeping dial never rests on the same pixels:
  - `moveCentre` moves the whole dial up to 9 pixels each way, to a new place every minute.
  - The date spends two minutes below the centre, then two above it. It is wide enough that a small move would leave most of it on itself.
  - The hands start a little way out, because everything overlaps at the hub.
  - `restRows` blacks out every other row and swaps the rows each minute, so no pixel is lit for two minutes in a row.

Over a simulated day asleep, the busiest pixel is lit 21% of the time. With a dial that stands still, the hour marks and the date are lit 100% of it. The face uses 0.5% of the screen's luminance, against Garmin's limit of 10%.

## Run it

```sh
mj run demos/station --build --state 'time=2026-03-29T10:09' "wait 1s; shot out/station.png; sleep; shot out/sleep.png; burnin 1h"
```

That shows the face at 10:09, enters sleep mode for the dim dial, and checks AMOLED burn-in over an hour. `maxConsecutiveMinutes` should be 1.
