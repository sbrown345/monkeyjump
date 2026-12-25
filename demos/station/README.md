# Station

> **Tech demo.** **Purpose:** Show how to build an analog watch face that is safe to leave on an AMOLED screen. **Goal:** Draw sharp hands at any screen size, and never light a pixel for two minutes in a row while asleep.

A Swiss railway watch face: a black dial with ivory marks, faceted gilt hands, a red disc on the seconds hand, and the weekday, date and battery percentage. Use it as a starting point for an analog watch face.

![The face awake at 10:09 with a red seconds hand, and asleep with dim, hollow hands](../../assets/demos/station.webp)

## What to read

Everything is in [`source/StationView.mc`](source/StationView.mc):

- **Size from the screen, not from numbers.** `onLayout` takes the centre and radius from the `Dc`, sizes two vector fonts (`Graphics.getVectorFont`) from the radius, and builds the tick marks and hand facets as polygons once. Each `onUpdate` only rotates the hands and fills polygons.
- **Faceted hands.** Each hand is a few `fillPolygon` calls in a light and a dark shade, which reads as metal without any bitmaps.
- **Low power.** `onEnterSleep` and `onExitSleep` switch to a dim palette and hollow hands and drop the seconds hand, then call `requestUpdate`.
- **Burn-in.** An always-on AMOLED screen wears where it stays lit, so on a watch that sets `requiresBurnInProtection` the sleeping dial never rests on the same pixels:
  - `sleepRadius` draws the dial a pixel smaller each minute until it is 12% smaller, then a pixel larger again. The centre stays where it is, so the hands point true and the time reads the same. Moving the whole dial sideways would spread the wear further, but the hands would no longer turn around the middle of the watch.
  - The hour marks are short, because they move along their own length and a long one would stay on itself.
  - The date is on the other side of the centre from the minute hand, so it changes places every half hour and that hand never crosses it.
  - The hands start a little way out, because everything overlaps at the hub.
  - `restRows` blacks out every other row and swaps the rows each minute, so no pixel is lit for two minutes in a row.

Over a simulated day asleep, the busiest pixel is lit 32% of the time. With a dial that stands still, the hour marks and the date are lit 100% of it. The face uses 0.5% of the screen's luminance, against Garmin's limit of 10%.

## Run it

```sh
mj run demos/station --build --state 'time=2026-03-29T10:09' "wait 1s; shot out/station.png; sleep; shot out/sleep.png; burnin 1h"
```

That shows the face at 10:09, enters sleep mode for the dim dial, and checks AMOLED burn-in over an hour. `maxConsecutiveMinutes` should be 1.

To see how it is built, run `mj web demos/station out/station.html --build --debug`, open the page and press **DevTools**. The **Dial** tab shows the ticks, the facets and the four points of the seconds hand. Press **Sleep** and it shows the three ways the sleeping face saves the screen.
