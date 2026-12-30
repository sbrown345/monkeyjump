# Traps in Connect IQ

Mistakes that compile and then stop the app, or do something Garmin's docs don't say. `mj docs <API>` also lists the arguments Garmin's simulator refused for that call. These come from Garmin's simulator (SDK 9.3) unless a watch is named.

## No `catch` helps

- **`Dc.setPenWidth` needs 1 or more.** 0 or a negative width ends the app with `Invalid Value`.
- **`String.split` never returns when the separator is empty.** Read single letters with `toCharArray()`.
- **`Math.IirFilter.apply` hangs** when the filter has more `:coefficients_b` than `:coefficients_a`. Pad `:coefficients_a` with zeros.
- **`Application.Properties.getValue` ends the app** when the app declares no properties at all. With at least one declared, a wrong key throws and can be caught.
- **`WatchUi.animate` stops the app one draw later** when its object is `null` (`Null Reference Error`) or lacks the property (`Symbol Not Found Error`), so the stack doesn't show the call (mj's message names the line). `WatchUi.cancelAllAnimations` inside an animation's own callback stops it too (`Invalid Value`). All three were seen in Garmin's simulator (SDK 9.3.0). Its callback comes one redraw after the end on a fenix 9 Pro, so 1.1 s for a period of 1 s (firmware 8.26). It redraws every 100 ms there and on a fenix 9 Pro, so for anything faster call `WatchUi.requestUpdate` from `onUpdate`: the value is worked out again for each draw.
- **`ActivityRecording.createSession` saves the session before it** if that was started and not discarded, and the app freezes for about 3 s meanwhile (fenix 9 Pro, firmware 8.26). The SDK docs say it returns the first session. While that one still records, the call stops the app (`System Error`). So call `Session.discard` or `Session.save` first, and expect `save` to freeze the app as long. An app that crashes while it records leaves the activity running until its user leaves the crash screen, and the watch then saves it.
- **The watch runs `AppBase.onStart` and `onStop` once without opening the app** when the app has a background service: MJ System's log had both, with no view, 3 minutes before it was first opened (fenix 9 Pro, firmware 8.26). Garmin's simulator does so at each start. Don't count launches in `onStart`.
- **A data field can't call `Sensor` or `WatchUi.animate`**, even with the `Sensor` permission: `Permission Required`. Read `Activity.Info` in `compute` instead. In any app, every `Sensor` function needs the permission.
- **`instanceof` needs an object on its left.** A class there, such as `Graphics.BoundingBox instanceof Lang.Object`, ends the app.
- **`Graphics.createBufferedBitmap` accepts a size of 0 or less**, and the app ends later, when it uses the buffer. Check a computed size first.

## Drawing

- **Keep `Graphics.BitmapTexture` offsets inside the picture.** `:offsetX`, `:offsetY` and `setOffset` throw `InvalidValueException` below 0 or past the picture's size. Tilewind 3D crashed on a fenix 9 Pro (firmware 8.26) this way. Wrap the offset with `%`, and add the size if the result is negative.
- **Don't fill the whole screen with a tiny `BitmapTexture` every frame.** Sprite Lab did, with a 6x3 part-transparent PNG and a wide see-through `drawCircle` ring over it, and it hung a fenix 9 Pro until a reset (Nov 2026, firmware not recorded). Which of the two did it was never tested. Bake the effect into a bitmap.
- **Never call `Dc.setAntiAlias` on a buffer with a palette**, not even with `false`. It throws `InvalidPaletteException`, on the fenix 9 Pro (firmware 8.26) too.
- **`setAntiAlias(false)` doesn't give hard edges.** The fenix 9 Pro smooths curves, slanted lines and polygons anyway. For pixel art, use `fillRectangle` or a bitmap. A plain polygon also covers one more column and row than its corners span, and half of a thick outline falls outside the shape.
- **`Dc` calls drop fractions.** A position, size or pen width is cut to a whole pixel, towards zero: 120.75 draws at 120, also with `setAntiAlias(true)`, on the fenix 9 Pro (firmware 8.26) too. So `x` and `width` cut apart can leave a gap where `x + width` wouldn't. A `drawBitmap2` `:transform` keeps its fractions, though the picture's outer edge still moves in whole pixels.
- **Angles come in two units.** `Graphics.AffineTransform.rotate` and `setToRotation` take radians. `Dc.drawArc`, `Dc.drawAngledText` and `Dc.drawRadialText` take degrees, anticlockwise from 3 o'clock.
- **Text runs under the round edge.** `mj run`, `mj check` and `mj verify` warn (`[screen]`) when a line of `drawText` stays in one place for a second with part of it off the screen. They can't see turned text or words inside a picture, so look at a screenshot of those.

## Values

- **Garmin's compiler counts an `enum` wrongly after a computed value.** In `enum { A = SIX * 4, B }`, `B` is 0. Give `B` its own value. `mj build` warns.
- **Memory an app's values take**, rounded up to 8 bytes: an `Array` 23 + 5 per slot, a `ByteArray` 23 + 1 per byte, a `String` 17 + its UTF-8 bytes, a `Dictionary` 34 + 18 per place, a `Long` or `Double` 24. Use a `ByteArray` for big tables of small numbers.
- **`String.join` and `toString()` of a long list take seconds.** 1,000 strings join in 1.8 s and 100 in 21 ms, because the time grows with the square of the length. Printing a 1,000-entry dictionary takes 3.7 s, and mj charges a debug `println` of one the same, though that wasn't timed. Join short lists.
- **`Weather.getSunrise` and `Weather.getSunset` go by the UTC day.** 00:01 and 23:59 UTC give the same sunrise. For a place far from UTC, pass a `Moment` near local noon.

## Recipes people search for

- **Keep the screen on:** call `Attention.backlight(true)` every few seconds, in a `try`. An AMOLED watch throws `BacklightOnTooLongException` when that would pass a minute (after 45 s on the fenix 9 Pro). In the `catch`, call `backlight(false)` and then `backlight(true)`, and a new minute starts ([timed pictures](perf.md#video-and-other-timed-pictures)).
- **Sound after silence:** the first `Audio.Output.play`, and any after about 2.3 s of silence, blocks for about 0.2 s on the fenix 9 Pro. Play a silent WAV resource at a quiet moment, such as the title screen, and start effects while it still plays: `Audio.Output.play(Application.loadResource(Rez.Audios.quiet), null)`.
- **Test web requests with `--web routes.json`:** `{ "routes": [{ "url": "https://api.example.com/items", "json": { "items": [1, 2] }, "delayMs": 500 }] }`. [Every field](https://github.com/sbrown345/monkeyjump/blob/main/docs/scripting.md#web-requests-and-the-phone).
- **A web callback takes two arguments**, `(code as Number, data as Communications.ContentType or Null)`. If the request passed `:context`, it takes the context as a third, though a full queue or a cancelled request can still send two.
- **Music that carries on after an effect:** `Audio.Output` plays one sound at a time, so an effect stops the music. In Rift Runner on the watch (firmware not recorded), an Opus loop sometimes stayed silent after one until it came round again, and a WAV loop didn't.
- **Clear held buttons in `onHide`, and whenever play stops.** No event says a button came up while a shortcut or another app had the screen, so the hero walks on for ever. In WristWolf, letting go of BACK after a floor ended or the pause menu opened left the hero strafing.
- **Act on a button's release only on the screen its press began on.** In WristWolf, letting go of START at the lift skipped the floor's results, and on the last life skipped Game Over. Forget the press when the screen changes, or the next one is ignored.
