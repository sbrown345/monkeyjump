# How the fenix 9 Pro spends time drawing

**Measured on:** fenix 9 Pro 51 mm (`fenix9pro51mm`), firmware 8.26, Connect IQ 6.0.4, MJ Probe build 979894c390, December 2026. That holds for every figure in sections 1 to 8 unless the line says otherwise. Other watches, and other firmware, can differ.

The fenix 9 Pro doesn't behave like a 486, a console or a phone. Monkey C is
slow, but the drawing calls behind it are fast native code with odd costs of
their own. This page names the patterns and keeps the test results behind them.
The live numbers are in `profiles/fenix9pro51mm.json`
([what its fields mean](profiles/README.md)) and in `bun src/cli.ts profile`. If
one disagrees with this page, the profile is right.

How to read the figures:

- **A bare number is µs per pass of a test loop.** It includes the loop itself, about 3 µs, and fetching the call's arguments. The profile holds the cost with those taken out.
- **A loop of big shapes also waits for the GPU**, so its figure is what a screen full of them costs, not what one call keeps the app. [The GPU draws behind the app](#the-gpu-draws-behind-the-app) separates the two.
- **Sections titled "Settled by" are dated records.** Each names the firmware it ran on. Sections 1 to 8 are newer and win where they disagree.
- **Firmware 6.74 and 7.22 cost nearly the same.** 678 loop tests ran on both. The median changed by 0%, the middle 80% by 5% at most, and 12 by more than 15%. Among those, `loadResource` fell from 8.8 to 1.8 ms, `getDeviceSettings` rose from 18 to 27 ms, and a 233×233 or 311×311 buffer scaled to the full screen rose from 350 µs to 1.5 and 1.9 ms.
- **Firmware 7.22 and 8.26 cost nearly the same too.** 697 loop tests ran on both (build 979894c390 on 8.26, a6e56f44b3 on 7.22). The median changed by 0%, and 11 by more than 15%. A 156×156 or 311×311 buffer scaled to the full screen fell back from 1.6 and 1.9 ms to 350 µs, `getDeviceSettings` fell from 27 to 22 ms, a 16-pixel-wide texture strip from 519 to 373 µs, and `format` rose from 46 to 56 µs. Two rose alone while their neighbours held still, a 64-pixel polygon into a 233×233 buffer (826 to 1,195 µs) and a half arc at r230 (1,136 to 1,585 µs): one run each, so not confirmed. The frame floor went from 22.0 to 21.7 ms and the push from 3.0 to 3.2 ms (MJ Speed).

| Runs | Firmware |
|---|---|
| MJ Probe builds up to f51d88cf3d, MJ Risk, MJ Persist, MJ Hold (to 2026-11-23) | 6.74 |
| MJ Probe builds 849d5007e1 and a6e56f44b3, MJ Size, MJ Drag, MJ Film, MJ Pool, MJ Speed, MJ Finger (from 2026-11-24) | 7.22 |
| MJ Probe build 979894c390, MJ Film, MJ Speed (from 2026-12-21) | 8.26 |

mj checks an app against these patterns as it runs: `mj perf` and `--trace` list
findings (identical frames, buffers redrawn to the same pixels, dropped timer
ticks, input waiting on long frames, text redrawn every frame, watchdog
headroom), each with the fact below that it rests on. When a probe run changes
one of those facts, update its detector in `src/sim/findings.ts` too.

## 1. Calls have a fixed cost

- **One simple bytecode costs about 0.7 µs** (`op.simple`). An array access costs 9, a field access 12 and a string concatenation 49. One line of Monkey C is several of them: `x = x + 1` in a loop takes 6.
- **A function call costs about 20 µs**, as much as 30 simple bytecodes: `bc.callBc` 24, and `bc.callModule` 59 through a module.
- On screen, every draw call has a floor of about 100 µs:
  - `drawPoint` costs 105 and a 1×1 `fillRectangle` 124.
  - A 128×32 rectangle costs the same, 124.
- **A solid fill is inexpensive.** Clearing or filling the whole 466×466 screen keeps the app about 1.2 ms per call in a loop. The GPU needs 2.4 ms for it, about 10 ns per pixel, mostly while the app goes on ([section 5](#the-gpu-draws-behind-the-app)).
- **So:** one large call beats many small ones, and computing a pixel in Monkey C is out. A one-pixel draw costs about 10,000× more per pixel than a full-screen fill.

## 2. Rows are cheap, columns are not

| Shape | Cost |
|---|---|
| `fillRectangle` 466×1 | 124 |
| `fillRectangle` 1×466 | 193 |
| `fillRectangle` 32×466 | 315 |
| `fillRectangle` 128×466 | 608 |
| `fillRectangle` 466×128 | 513 |
| `fillEllipse` 8×200 (tall) | 941 |
| `fillEllipse` 200×8 (wide) | 225 |
| Horizontal line, any length up to 440 px | about 132 |
| Vertical line, 440 px | 228 |
| Diagonal line, 440 px | 627 |

Each row a shape covers costs a fixed amount, much like a span-based rasterizer. The cheapest shapes are wide and short.

## 3. Outlines cost more than fills

| Shape | Outline | Fill |
|---|---|---|
| Full-screen rectangle | 1,675 | 1,184 |
| Circle, r100 | 1,066 | 667 |
| Circle, r230 | 2,790 | 1,777 |

`drawArc` grows with the length of the arc: a full circle at r230 costs 2,803, and a 45° arc at r32 costs 176.

Pen width barely matters. A 200 px line costs 214 with pen 1, 216 with pen 3 and 231 with pen 8.

## 4. Anti-aliasing can be cheaper

A 4-corner polygon of radius 230 costs 2,679 without anti-aliasing and 1,020 with it (`Dc.fillPolygon.v4big` against `v4bigAA`). A 440 px line costs 627 without it and 629 with it. Don't assume anti-aliasing costs more; time it.

## 5. Drawing into buffers and presenting them

**Drawing into a BufferedBitmap costs a lot:**
- `setColor` on a buffer's Dc costs 78 at 32×32 and about 286 at 96×96 and up, even when the colour is already set. On screen it costs 45.
- Every shape drawn into a buffer bigger than 64×64 pays about 200 more, with no colour set.
- Once a colour is set, draws cost 2–6× their on-screen cost and grow with size. It is the colour that costs, whatever it is, and not a transparent background:

  | Draw | Into a buffer | On screen |
  |---|---|---|
  | Small quad | 1,007 | about 400 |
  | Rectangle 32×32 | 701 | 124 |
  | Diagonal line, 200 px | 1,103 | 214 |
  | Circle, r100 | 2,206 | 667 |

  With no colour set, the quad costs 658 and the rectangle 322 (`Buf.colour.*`).
- `clear()` on a buffer costs 106 at 32×32, 514 at 96×96 and 1,854 at 233×233.

**Small buffered images are cheap to draw.** Large layers also take [GPU time](#the-gpu-draws-behind-the-app), which shows up after the callback.

- `drawBitmap` of a 64×64 buffer costs 123. A 32×32 resource costs about 700 in the probe and about 1,000 in MJ Speed, so 200 of them take the whole frame: 225 ms.
- A `drawBitmap2` slice costs 388 from a buffer, and about 860 to 970 from a 256×104 resource atlas whatever the slice size.
- **So:** render something once into a buffer, then draw it many times. Copy resources into buffers when the app loads.

### The GPU draws behind the app

A draw to the screen has two prices: the call, which the app pays at once, and the GPU's time, which runs behind it. The watch records draws into command lists. The GPU starts on a list when it is full or `onUpdate` has returned. Two lists can wait or run at once, and an app that fills a third waits for the first. So:

- **Time after the callback is the GPU finishing.** Eight full-screen rectangles take 19 ms of callback and 25 ms after it. Those are the pixels, not the calls.
- **A long callback hides it.** 200 small sprites take 225 ms of callback and 4.6 ms after it, because the GPU kept up.
- **Too much GPU work comes back into the callback.** 50 to 60 anti-aliased circles of r90 took twice as long as mj used to say, all of it waiting for room.

| What the GPU draws | Per pixel | Per row | Draws a list holds |
|---|---:|---:|---:|
| Rectangle, clear | 9.8 ns | 0.5 µs | 41 |
| Filled circle, ellipse | 9.9 ns | 2.3 µs | 28 |
| Filled circle, anti-aliased | 33 ns | 4.5 µs | 11 |
| Polygon | 12.8 ns | 2.2 µs | 5.6 |
| Polygon, anti-aliased | 4.1 ns | 1.2 µs | 31 |
| Circle, arc or ellipse outline | 19 ns | 3.2 µs | 19 |
| Bitmap from a resource | 7.1 ns | | 143 |
| Bitmap from a buffer | 11.8 ns | | 143 |
| Palette bitmap from a resource | 16.3 ns | | 143 |
| Turned bitmap, added | up to 39 ns, by the sine of the angle | | |
| Bilinear filter on a scaled or turned bitmap | 17.6 ns, combined with the rest as √(a² + b²) | | |

- **The pixels are the whole bounding box**, clipped to the screen and the clip rectangle. Transparent pixels cost as much as the others, and so does the empty inside of an outline.
- **Scaled and turned resources aren't free.** Four half-size resources scaled to the screen with bilinear filtering leave 25 ms after the callback, and turned 30° as well, 34.
- A textured fill costs one more buffer image over its bounding box (MJ Probe's texture loops).

The live numbers are the `Gpu.*` costs in `bun src/cli.ts profile`. `mj perf` shows `Gpu.wait` (the app waiting for a list) and `Gpu.afterUpdate` (the GPU finishing after `onUpdate`).

## 6. Scaling costs inside the draw call

- `drawScaledBitmap` of a 32×32 resource keeps the app about 650 whatever the output size: 16×16, 466×466, 400×16 or 16×400.
- A 1×64 gradient in a buffer stretched to the full screen costs 1,107.
- The GPU pays for every pixel on the screen besides, more with bilinear filtering ([table above](#the-gpu-draws-behind-the-app)).
- `drawBitmap2` with rotation costs about 720 from a resource.

## 7. Text

- System FONT_SMALL costs about 170 µs per character on top of 350 per call. The font size barely matters: "Score 99" costs 1.7–1.8 ms in every system text font.
- Number fonts cost per digit: MILD about 180, HOT about 330 and THAI_HOT about 420.
- `drawText` takes a whole multi-line string in one call. A custom font whose glyphs are 16 px tiles costs about 60 µs a tile, so a full screen of 841 tiles in one call takes 50 ms.
- With a custom font, a call costs about 1 ms before its first glyph, each further line in it 0.18 ms and each glyph 0.055 ms, whether the glyphs are 8 or 16 px (firmware 8.26; the fit is within 10% on ten probe loops). Put many short lines in one call. A font held with `.get()` hasn't been timed.
- In Garmin's simulator a font takes room in the graphics pool. A four-level glyph up to 32 px wide takes 8 bytes a row, rounded up to 64, so 8 rows cost half of what 12 do.

## 8. Limits around a frame

- The SDK lists 240,000 bytecodes per callback. [MJ Risk](docs/accuracy.md#what-the-probe-runs-found) put the watchdog between 195,000 and 260,000 on firmware 6.74.
- The SDK lists 786,432 bytes (768 KiB) for a watch app. MJ Probe saw 781,976 bytes (about 764 KiB) in `System.getSystemStats().totalMemory`. Bitmap pixels live in a separate graphics pool.
- The minimum interval between updates is 21.7 ms on firmware 8.26 (22.0 on 7.22), about 46 fps. A busy frame takes its callback time, the GPU's time still left when it returns, and a push of 3.2 ms. With one clear that is about 7.4 ms after the callback.
- The shortest timer period is 50 ms.

### Graphics memory

Garmin's desktop simulator with SDK 9.3.0 fits 21 default 192×192 buffers on the 51 mm fēnix 9 Pro profile. It fits 42 with partial alpha. Adding one pixel to the width lowers those counts to 19 and 36. The watch itself has a larger pool, 8 MB against the simulator's 3 MB ("Settled by MJ Film and MJ Pool").

The desktop results fit 136 bytes per surface plus each row rounded up to a multiple of 64 bytes. By default a full-alpha surface uses 32 bits per pixel on the 16-bit displays tested. Explicit 16-bit depth or partial alpha uses 16. Explicit full alpha overrides the depth. The fēnix 7X profile uses 8 bits by default. For indexed buffers, the fitted palette cost is twice the larger of the used and unused index counts, rounded up to four bytes. The [capacity tests](test/sim.test.ts) include narrow rows, palettes and an 8-bit display.

Loading an image alone consumed no measurable pixel storage in a test with 64-byte resolution. Drawing a 70×44 translucent PNG to the screen needed about 14.2 KB, even when drawn twice from separate handles. Drawing a second image in the same frame added its own allocation. A copy into a buffer only needed the source during the draw.

In Starwake the old estimate put a failing Nose start at 2.62 MB. The revised estimate reached 3,154,096 bytes against a 3,145,728-byte pool. Garmin's simulator failed at that load. An initial workaround released 18 chase angles. Cropping transparent margins on 89 rival images subsequently saved 245,760 bytes across both camera sets under the same row-alignment model.

### Bitmap presentation and music

Starwake Debug v3 on the 51 mm fēnix 9 Pro, firmware 7.22, recorded the time from the end of each draw to the next update. It drove the same section at a fixed 70 ms of game time per frame. Each pass had 192 frames. Excluding the first three blocks of 16 removed the grid and launch, leaving 144 comparable intervals per pass.

| Pass | Watch | MJ before | MJ after |
| --- | ---: | ---: | ---: |
| Music | 7,376 ms | 3,872 ms | 7,067 ms |
| Silent | 6,017 ms | 3,655 ms | 5,871 ms |
| Point sampling | 5,362 ms | 3,641 ms | 5,215 ms |
| 192×192 clip plus clear | 4,452 ms | 3,803 ms | 4,267 ms |

The three silent passes supplied 432 frames for the fit. After drawing, the watch spent 21.5 ms per frame on the full scene, 17.4 ms with point sampling and 11.6 ms with the clip. A constant push missed the cost of large layers. The "MJ after" column charged that to buffered pixels only, fitted on these three passes. MJ Speed replaced it with [GPU times](#the-gpu-draws-behind-the-app) for everything drawn. On these passes those leave 3.8 ms a frame unexplained, part of it the screen clear and transparent pixels, which the archive doesn't count.

`mj lab read cadence --from FILE` fits the JPEG and Opus costs below from the [archived measurements](profiles/samples/fenix9pro51mm-cadence.json). It leaves presentation to MJ Speed. The archive's `frames` rows, totals per block of frame count, buffered, bilinear and rotation-weighted pixels and milliseconds after drawing, remain as a check on it. Fits stay separate by device and firmware.

The optional `opus.workMs` pairs give callback work in milliseconds for matching silent and music blocks. They exclude the sound calls themselves and the wait for the next frame. Across nine pairs, Opus raised the median ratio of callback time by 14.1%. MJ uses that extra time for code and drawing while an Opus clip plays. WAV playback keeps the separate probe rates.

In the sound stage, the median was 122.5 ms across eight blocks with a music change (`opus.switchMs`) and 8 ms across two uninterrupted blocks (`opus.steadyMs`). MJ subtracts the normal seek price from the difference and charges the rest for replacing an active Opus clip with a seek into a different track. The estimate also applies if the app stops the first clip and seeks before the stop callback. For a new track at offset zero MJ uses the warm Opus surcharge. Neither an explicit stop before seeking nor starting another track at zero has a separate watch measurement. The original music run had nine intervals above 100 ms. MJ predicted zero before calibration and seven after it.

A [second run](profiles/samples/fenix9pro51mm-cadence-check.json) of the revised racer exposed the need to account for ongoing Opus playback. All coefficients come from the first run. The same 144 frames with music took 6,182 ms on the watch. MJ predicted 3,836 ms before calibration, 5,679 ms after fitting presentation and switching, and 5,895 ms with the playback cost included. That last estimate is 4.6% short. Two frames exceeded 100 ms on the watch and one in MJ. Mean presentation time was 19.34 ms on the watch and 18.72 ms in MJ. On the small clipped pass those times were 10.90 ms and 9.1 ms. This comparison covers two versions of one app on one watch.

The optional `jpeg` sample separates loading from drawing. Sixteen different opaque 466×466 images took 3,336 ms end to end with audio off. Their first draws took 3,190 ms in all. MJ estimates the decode cost by subtracting the price of a warm bitmap draw and scaling by area. The same 16 updates took 3,328 ms in the calibrated simulator. These images were used in the fit.

## Open questions

None of these is settled. Where a line gives numbers, they are on firmware 7.22 unless it says otherwise.

- Why do default and palette bitmaps decode faster with music in Starwake's Film Lab (a 233×233 palette frame 25 ms with music, 36 silent, the same in two passes) when MJ Film's photo-like one doesn't (24 ms with music, 25 silent)? MJ Film draws one frame at a time from a resting app; Film Lab keeps the watch busy. mj charges MJ Film's numbers.
- What makes a resource draw cost 1.0 ms in MJ Speed, 0.7 in MJ Probe's loops, 0.85 in Sprite Lab and over 2 in MJ Film, on one firmware? Not the number of images or resources, their size, or their place in the PRG: MJ Speed varied those. mj charges 0.7 plus 0.3 (`Dc.drawBitmap.resource.inApp`).
- Why does Film Lab's preload decode slower than MJ Film? Holding 466×233 palette frames it took 53–55 ms each, and 233×233 16-bit ones 57–58, against 35 and 35–40 for a single frame in MJ Film (mj: 37 for both). MJ Pool's 512×256 bitmaps, drawn into a small buffer, took about 85 ms against mj's 75.
- How long is a tap, and how long until a hold? MJ Touch (firmware 7.22, 2026-12-17, half a run) settled what a press sends. A finger that doesn't move sends no `onDrag`: two presses sat still for 0.6 and 0.8 s after `onHold` without any. After `onHold` the finger had to move about 20 px before `onDrag` began. A touch of about 0.1 s sent `onSelect` and `onTap`. One of at least 0.25 s, which moved 5 px, sent drag events and then `onRelease`, with no tap and no hold, though Garmin's documentation says `onRelease` only follows `onHold`, and a longer one `onHold` and then `onRelease`. Only a `Selectable` reports the finger landing ([MJ Finger](#settled-by-mj-finger-firmware-722-2026-12-18)), and it then sends none of the three, so the limits between them aren't known: one `onHold` came at most 0.9 s after a press began. Several still presses also logged only `onRelease`, but their `onHold` could have come before the log opened. Starwake's race, steered by touch (same firmware and day), showed more: over half its touches sent a drag event before the hold or the release, and `onHold` came 444 ms after the first one in one touch and 96 ms after in another. Starwake can log every touch during a normal race. These limits haven't been measured. MJ Touch, which asked for 22 timed presses, is retired. mj's `drag` step still sends `onDrag` from the first moment, so test a still press on the watch.
- In what order does the graphics pool evict decoded bitmaps? Every long run (MJ Pool's 48 held bands, Film Lab's loops over 80 to 250 frames) came back all cold, which both least recently drawn and first drawn explain. In the one test that tells them apart, the single bitmap that survived had been drawn again, but so had one that didn't. mj evicts the least recently drawn, as an assumption (`src/sim/pool.ts`).
- At what size does a `compress="true"` bitmap start to crash the watch? One stored in 55% of its raw size drew and ones at 105% and 110% ended the app ("Settled by MJ Film and MJ Pool"). Nothing between was tested.
- Why did MJ Pool close during its fill, after the 11th load with 2.8 MB held? `CIQ_LOG` has no entry, so it was no exception, watchdog or Out Of Memory, and later phases held 10 MB. That build logged neither `onHide` nor `onStop`, so a press of BACK looks the same. Later builds log both, and run the fill once more without the load it stopped at.
- Does a suspended app's graphics memory count against the next app's? Tilewind 3D (firmware 8.26, 2026-12-22) closed unexpectedly while mj put its buffers at up to 88% of the pool, then opened to a black screen: `Graphics.OutOfGraphicsMemoryException` while loading. Its objects held each other in a circle, which Garmin's simulator never frees ([fixtures/leaks](fixtures/leaks/source/LeakApp.mc)), and it kept its buffers when covered. The first exit left no log, so neither cause is confirmed. The player was touching the screen and may have covered it: a palm over the screen [goes to the watch face](https://www8.garmin.com/manuals/webhelp/GUID-708A8F4D-9A78-49CF-9528-DE109BBCC472/EN-US/GUID-A4D40DF6-F774-41FF-9831-7ACCA2E1366F.html). Whether the app then gets `onHide` alone, or `onStop` too, isn't measured: run MJ Hold and cover the screen. MJ Hold's 0.9 MB left room for 2.2 MB more ("Opening another app suspends this one"), too little to tell.
- How full may locked buffers make the graphics pool before drawing a resource restarts the watch? Once, at 85% ("Settled by MJ Speed"). MJ Pool's close is probably related: it was filling the pool too.
- Why is a large anti-aliased polygon cheaper than one without anti-aliasing?
- Does turning your wrist away pause `onUpdate`? Not measured.
- Why are 4-bit buffers broken (white blocks with `drawBitmap2`, nothing with `drawBitmap`, build 97807b5287)? Seen on firmware 6.74, and not looked at again on 7.22. 16-bit buffers work and cost about the same, so nothing waits on it.
- Why did a buffer come out empty after a copy out, a clear and a copy back? A 3D game (firmware 8.26, 2026-12-23) moved its drawn ground by copying buffer A into B, clearing the part of A inside a clip and drawing B back into A, all in one callback. The watch's screenshot shows the near ground black. mj drew it whole, and gave the same black when the clear came before the first copy. That fits the watch doing the clear first, but one screenshot doesn't prove it. Two things on the same firmware worked: Tilewind 3D's copy out and back without a clear, and a buffer that is copied out and cleared but never drawn back into. mj warns (`hazard`) about all three steps in one callback.
- Can a burst of `Audio.Output.play` calls during heavy frames take the watch down? WristDoom's session of 2026-11-23 died right after three effects within about 700 ms during 150–200 ms frames, with nothing in CIQ_LOG and an "RTL Trap" (RTL error 0x028) in `GARMIN/Debug/err_log.bak`. MJ Probe's audioMusic run died once with no log after heavy graphics. `device crashes` now reads `GARMIN/Debug` as well as `GARMIN/Debug/Uploads/Error`. MJ Risk's `audioBurst` plays generated clips, or WristDoom's own when `MJ_RISK_AUDIO_DIR` names their folder, in 38 settings of 40 s: cut-in rate × same or different clip × `stop()` first or not, idle or under 150 ms of `drawBitmap2` per frame, music restarted at an offset, the silent keep-awake clip, and the state handler on or off. `mj lab read risky` names the setting that crashed and which clips it played, and lists the firmware trap code.
  Not planned (2026-12-22): `audioBurst` has never run on the watch, and the owner doesn't want to run it, so don't ask. MJ Risk was copied over on 2026-11-24 and 2026-11-25, but its log stops before `audioBurst`, and it was missing from the watch's app list. We don't know why. One lead: the watch logged the same 0x028 trap at the same program counter (`0x616d9d7b`, firmware 6.74) on 2026-11-19. We don't know which app was running then.
- How big a PRG does the watch install and run? WristDoom with all of episode 1 builds to 19.5 MB (E1M1 alone is 3.2 MB), and Garmin's compiler needs a 16 GB JVM heap for it. MJ Size (`mj lab push size`) installs 12 apps: 4, 8 and 11 MB of `(:extendedCode)` functions, 4 to 24 MB of audio resources, and 16, 20 and 24 MB of 11 MB code plus resources. Code stops at 11 MB because Garmin's compiler runs out of a 16 GB heap on 12 MB of extended code (1.4 million lines of 1,000-store functions), and the Mac that built it has 16 GB. WristDoom's 19.5 MB builds because most of it is resources. Each logs its launch (initialize to first frame), heap at `onStart`, and the first call into extended code near the start, the middle and the end of the PRG, or loads the first, middle and last resource. The person at the watch reports which apps never appear or refuse to open.

  Result (firmware 7.22, read back 2026-11-29 from the apps' logs): the size of one PRG is not the limit. Code 4, 8 and 11 MB, resources 4 MB and mix 16, 20 and 24 MB all launched and read their first, middle and last code and resources (a 25.2 MB PRG ran; a ~30 MB, mostly-bitmap app ran on the fenix 7X). Resources 8 to 24 MB never ran: their logs stayed empty. The seven that ran totalled 91.2 MB, and the next 8.4 MB didn't fit. That put the space available to MJ Size between about 91 MB and 100 MB. We didn't record how much space the other installed apps took. An app over the cap disappears without a word: the watch checks apps after unplugging, deletes the PRG from `GARMIN/Apps` as it does after every install, and logs nothing in `CIQ_LOG`, `GARMIN/Debug` or elsewhere. WristDoom Debug and WD Bench (10.3 MB each) vanished this way on 2026-11-28 while the MJ Size apps were installed; a 3.8 MB WD Bench fitted.

  The total sideload cap is still unknown. On 2026-12-17 the watch listed 25 installed apps with a PRG, 161 MB in all (`mj device installed`). Earlier in December 2026, with a 72 MB app installed, about 25 MB more of pushed apps did not show up until the user deleted some apps. Earlier an 81 MB app had installed beside others. Free space then was not recorded either time. `mj device push` warns if the new build increases the installed total beyond the largest observed total of 161 MB, or if the PRG alone exceeds 8 MB. `mj device installed` checks the installed list and reports whether the log changed.
- Why do some apps slow down much less than others while a finger drags? Rift Runner (about 11 fps, 90 ms frames) seems to slow less when you steer by dragging left and right than Starwake (40 ms frames) does, and MJ Drag's 22 ms frames went to 40–47 ms on the watch against 67–75 ms in mj. The same touch log in Starwake records the frames and drag events of each touch, so a normal race measures it at 40 ms. MJ Drag's third build (`mj lab push drag`) crosses frame length, draw kind, loop and finger, but it takes 65 prompts in 5 minutes, so it hasn't run and isn't in the default batch.
- What is the ~13 ms a frame that WristDoom's `onUpdate` spends on the watch outside its own render timing? WristDoom's `#F` line logs `work=` and `game=`, which split it, but no watch run has recorded them.

Settled: the screen keeps nothing between updates (build 75bafac48c, firmware 6.74). mj follows the profile's `facts.screenKeptBetweenUpdates`: it shows undrawn pixels as black and warns.

## Where mj still differs from the watch

- **Reading big `(:extendedCode)` tables:** mj charges only the bytecodes, 0.5 ms a frame for three lookups that took 8 ms on the watch ([Astra Test](#settled-by-astra-test-firmware-826-2026-12-23)).
- **Monkey C loops in some apps:** MJ Speed's work loop takes 40 µs a pass on the watch and 36 in mj, so its sweeps come out about 2 ms short in the callback. MJ Probe's own bytecode tests are within 5%.
- **Big triangles:** MJ Drag's heavy frame (12 of them, 466 px wide) leaves 17 ms after the callback on the watch and 10 in mj, so the 39 to 42 ms frame comes out at 36.
- **A tiny buffer scaled up with point sampling:** 64×64 drawn six times larger costs the watch's GPU under half of what mj charges per pixel.
- **Partial arcs** cost up to 1.7× too much in mj, which charges the whole box of the circle's outline.
- **The gap in MJ Film:** 17.8 ms after a cold frame's callback on the watch, 9.6 in mj.
- **Light frames under a drag**: on the watch a frame shorter than the frame floor leaves idle time, and drag events run in it. mj runs them after the floor, so a 22 ms frame dragging fast comes out at 67–75 ms in mj against 40–47 ms on the watch (MJ Drag's clear rows). Busy frames match ("Settled by MJ Drag").
- **A slow drag**: mj sends `drag.moveInterval` whenever the point moves, whatever its speed. Slow circles on the watch sent 49–80 events a second, not 92, so a slow drag in mj is the fast case.
- **Non-anti-aliased polygons with an alpha colour** (look page 15): the watch covers one more column and row than the vertices and blends the top and left edge pixels about twice; the far corners come out lighter than one blend. mj blends each pixel once. 888 of page 15's 52,080 cell pixels still differ, nearly all on those outlines; a textured polygon on page 18 shows the same.
- **Circle edges without anti-aliasing:** a few pixels per row along a circle's edge differ (33 in one cell on page 15).
- **Small text sits a few pixels off:** on the AA seam page (build 97807b5287), the `FONT_XTINY` label starts about 3 px further left on the watch. Not measured beyond that one line.
- **mj counts a big app's heap high:** MJ Probe f51d88cf3d reported 638,096 bytes used at launch on the watch and 681,727 in mj, 44 KB more. mj adds the PRG's code (281 KB) and data (135 KB), an 8 KB guess for the runtime, and 258 KB of objects. A small app is close: MJ Hold used 212,880 bytes on the watch and 216,718 in mj. One launch line can't say which part is too big, so mj may report Out Of Memory where the watch has room. That is why the audio tests run in MJ Audio rather than in MJ Probe.

## Old assumptions this watch turns upside down

These come from a pass over fabiensanglard.net, comparing classic engine tricks with the measurements above.

- **"Overdraw is the enemy."** A full-screen layer costs the GPU 1.5 to 2.5 ms, and nothing while the callback is longer. Clear the screen and paint back to front, as Another World did, but count full-screen layers.
- **"Lower the resolution to go faster."** The GPU pays for the pixels on the screen, not in the source. A small buffer saves nothing unless its contents are drawn once and reused.
- **"Render into RAM, then copy it out."** Drawing into a buffer is the slowest path. Keep buffers for content that persists across frames.
- **"Wireframe is the cheap mode."** Outlines cost 1.4–1.6× fills (section 3).
- **"Anti-aliasing is a luxury."** A big polygon costs 1.7 to 2 ms less with it (section 4).
- **"Small primitives are cheap."** A 1×1 rectangle costs about a tenth of a full-screen fill.
- **"Inlining is a minor gain."** A call costs as much as about 30 simple bytecodes, so inlining matters a lot here.

## Techniques tested

The [graphics guide](docs/graphics.md) shows where to see palette lighting, perspective strips, reflections and progressive loading in runnable demos.

Named by their probe test. Figures are from the run at the top of this page.

| Technique | Source | Result | Probe tests |
|---|---|---|---|
| Draw scenery once into a buffer, then draw the buffer | Another World's background page | Works: 304 for 233×233 at full size, 1,514 scaled to the screen | `Dc.baked.*` |
| Animate with palette swaps: water, fire, day/night, fades | Silpheed, CPS-1, Doom fire | Works: 399 to 475 for a swap and a 233×233 draw | `Dc.palette.cycle*` |
| Tile maps through custom fonts | Silpheed, Keen | Little gain: 60 µs a tile, and spaces cost more than tiles | `Dc.font.*` |
| Raycaster walls as wide slices rather than 1 px columns | Doom and Build spans | Works: about 140 a slice, whatever its width | `Dc.walls.*` |
| Build polygon points once, not per call | Another World's polygon store | Works: 29–36% less on small polygons | `Dc.polyPts.*` |
| Merge two shapes into one polygon | Another World's polygon store | Worse: 1,727 against 807 for two calls | `Dc.polyPts.twoQuads.*` |
| Batch draws by colour | Quake's texture chains | Small gain on screen (45 to 55 per `setColor`), 300 into a buffer | `Dc.batch.*`, `Buf.batch.*` |
| Anti-aliasing against none, by size | — | On for polygons, off for circles | `Dc.aa.*` |
| Transform vertices with `Math.FirFilter`: the stream `x, y, 1, …` through a new filter per frame and per row of a 2D rotation, every third output a coordinate | WristDoom and WristQuake | Not run on the watch (build 979894c390): time per vertex for 16, 64 and 256 vertices, filter against the same loop in Monkey C | `xformGrid`, `math.firNew3` |
| Depth-sort with `Array.sort(null)` on packed keys, `(z * 16).toNumber() << 10 \| i`, decoding the index with `& 1023` | WristQuake | Not run on the watch (build 979894c390): 8, 32 and 128 items, random and nearly sorted, against an insertion sort over three parallel arrays (`LiveRender.mc`), and a Comparator object at 32. A random insertion sort of 128 would take too many bytecodes for one callback, so that case sorts 64 | `sortGrid` |

No probe test covers these:
- Cache the HUD and text in a buffer and redraw it only when it changes (Build, fastDOOM).
- Scrolling and parallax as slices of a wider buffer, one band per layer (Keen, CPS-1).

## What others have found

From a web search of the Garmin forums, Garmin's docs and GitHub (November 2026). It comes from other watches, so treat each item as a lead for a probe test, not a fact, unless it says what the fenix 9 Pro does.

- **Buffers default to `ALPHA_BLENDING_FULL`.** `PARTIAL` guarantees only 1 bit of alpha, and the docs warn that pixels between opaque and transparent may differ between the watch and the simulator. `BLEND_MODE_SOURCE` is the same as `NO_BLEND`. ([Graphics API](https://developer.garmin.com/connect-iq/api-docs/Toybox/Graphics.html))
- **Angled and radial vector text don't draw into `FULL` buffers** (Epix Gen 2, SDK 6.4.1). They draw into `PARTIAL` ones, and horizontal `drawText` works in both. ([bug report](https://forums.garmin.com/developer/connect-iq/i/bug-reports/drawradialtext-drawangledtext-fail-to-draw-to-bufferedbitmap-with-alpha_blending_full))
- **`setFill()` takes precedence over `setColor()` for fills.**
- **Blend modes:** the docs mark `BLEND_MODE_ADDITIVE` and `BLEND_MODE_MULTIPLY` "Only supported on devices with GPU", and say `BLEND_MODE_NO_BLEND` "is only supported while drawing bitmaps". `drawBitmap2` lists no `:blendMode` option. The SDK's fenix 9 Pro device file sets `enhancedGraphicSupport` and `alphaBlendingSupport` to true, and a forum thread reads `enhancedGraphicSupport` as having a GPU, so by the docs this watch should support both. It does, through `drawBitmap` ("Settled by build 61ea85e59d"). No thread reports additive or multiply working on a watch; one reports `SOURCE_OVER` bitmaps that either replaced the screen or left it alone (status Acknowledged, no device named), and Garmin staff answered none of them. ([Graphics API](https://developer.garmin.com/connect-iq/api-docs/Toybox/Graphics.html), [bug report](https://forums.garmin.com/developer/connect-iq/i/bug-reports/setblendmode-graphics-blend_mode_source_over-not-working-with-drawbitmap-and-drawbitmap2), [vívoactive 5 thread](https://forums.garmin.com/developer/connect-iq/f/discussion/390848/is-it-possible-to-use-alpha-channel-on-vivoactive-5))
- **Reported to throw:**
  - a palette longer than 256 entries, or longer than the device's colour count
  - turning on anti-aliasing for a paletted buffer
  - drawing a buffer onto another whose palette doesn't match
- **Reported to crash:** a 1×1 two-colour buffer (FR255, fenix 7).
- **Paletted buffers:** `clear()` with a transparent colour gave black (fenix 8 Pro, SDK 9.2.0). Confirmed and measured on the fenix 9 Pro in [Settled by MJ PalTest](#settled-by-mj-paltest-firmware-722-2026-12-21): `COLOR_TRANSPARENT` (`-1`) maps to `0xFFFFFF` in both `clear()` and `fillRectangle()`.
- **Tile fonts:** a full screen of 6×6 custom-font tiles drew in about 275 ms on a vívoactive 4S. ([forum](https://forums.garmin.com/developer/connect-iq/f/discussion/339514/techniques-for-faster-pixel-level-drawing/1645945))
- **Watchdog limits by device:** 80,000 bytecodes on the fenix 3, 120,000 on the fenix 5, 240,000 on the Epix Gen 2. The usual workaround is to split the work into batches and continue on a one-shot 50 ms timer.
- **Not every device keeps the screen between updates.** Some newer devices (Venu, FR55) clear the screen on every `onUpdate`, unlike older ones and the simulator. The fenix 9 Pro clears it too ("Settled by build 75bafac48c"). ([bug report](https://forums.garmin.com/developer/connect-iq/i/bug-reports/bug-some-newer-devices-clear-the-screen-on-every-view-update-simulator-behaves-differently))
- **Repeated `requestUpdate()` calls may merge into one** (Garmin staff).
- **Turning the wrist away:** reports conflict on whether device apps dim when the wrist turns away. No report measured how often `onUpdate` runs meanwhile.
- **Resource packing:** the docs rank `default` packing fastest to load and PNG slowest, especially after the graphics pool has evicted a bitmap. On the fenix 9 Pro the automatic palette is faster and `compress="true"` is slowest on detailed images ("Settled by MJ Film and MJ Pool").

## Settled by build 1cbf3bd453 (firmware 6.74, 2026-11-22)

The probe ran to the end of both grids, then crashed at `audioMusic`. All figures are µs per call.

Build 91171bce14 repeated every test in this section, and the results hold. Comparing the two runs case by case, drawing tests differ by 1% at the median (the middle 80% of tests are within 3%), and the strip grid differs by 1%. Run 1cbf3bd453's first ten loop tests (the bytecode ones) ran 3.2–3.5× slow, while the drawing tests after them were normal. The watch was busy with something right after launch, so the probe now waits for a busy loop's count to settle before timing anything.

### Buffer format is the big lever, but don't use 4-bit

**4-bit buffers don't display correctly on this watch.** Its own screenshots show white blocks or nothing, and a photo showed stray vertical lines (build 97807b5287, firmware 6.74). The 4-bit timings here and in the next section are of draws that produce garbage. mj warns when an app creates one (profile `facts.brokenColorDepths`). Paletted buffers draw correctly with `drawBitmap`, but not as a `drawBitmap2` source.

**Drawing into a 16-colour palette buffer is 4–7× faster than into the default.**

| Draw into a 233×233 buffer | Default | 16-bit | 8-bit | 4-bit | 16-colour palette |
|---|---|---|---|---|---|
| 16×16 rectangle | 680 | 670 | 658 | 97 | 97 |
| 200×200 rectangle | 1,786 | 1,480 | 1,348 | 381 | 377 |
| Quad | 1,027 | 1,042 | 1,042 | 186 | 188 |
| Text | 2,484 | 2,391 | 2,359 | 652 | 591 |
| `clear()` | 1,962 | 1,573 | 1,325 | 528 | 528 |

- 1- and 2-bit buffers are faster still. 64- and 256-colour palettes sit in between: a 16×16 rectangle costs about 190, a quad about 290.
- 24- and 32-bit depths aren't accepted.
- Blending (`BLEND_MODE_SOURCE` against the default) and the background colour (black against transparent) make no difference.

**Drawing from a buffer to the screen:**

| From a 233×233 buffer | At full size | Scaled to 466 | `drawBitmap2` 32×32 slice |
|---|---|---|---|
| Default | 319 | 355 | 341 |
| 4-bit | 173 | 401 | 219 |
| 16-colour palette | 406 | 939 | throws |

**Setting the colour on a buffer:**
- `setFill` costs 65 on every buffer type.
- `setColor` costs 315 on the default buffer and 89–107 on 4-bit and 16-colour buffers.
- With a palette, filling after `setFill` alone is cheapest: a 200×200 rectangle costs 167.

### `drawBitmap2` strips (WristDoom's walls)

- **Direction doesn't matter.**
  - Tall strips (4×466, 16×300, 32×200) and a 60×60 square: 309–318.
  - The same pixels wide (466×4, 300×16, 200×32): 310–322, whether scaled from a horizontal slice or rotated 90°.
- **The source bitmap's whole size matters, even when only a slice is drawn.** A 64×128 source costs about 310, a 32×64 one about 168 and a 16×32 one about 163.
- **Other options:**
  - A slice and the whole chunk cost the same.
  - Shear costs little: up to 380 at a slope of 2 for 32×200, and 548 once for 60×60 at a slope of 0.5.
  - Tint adds about 3%.
  - `setClip` and anti-aliasing make no difference.

### Anti-aliasing: on for polygons, off for circles

| Shape | Anti-aliasing off | On |
|---|---|---|
| Polygon, r20 | 399 | 177 |
| Polygon, r80 | 670 | 276 |
| Polygon, r230 | 2,966 | 962 |
| Circle, r20 | 146 | 231 |
| Circle, r230 | 1,768 | 4,522 |

### Other results

**Custom tile fonts don't beat other draw calls by much:**
- About 50–60 per glyph, against 165 for FONT_SMALL. A full screen of 16 px tiles (841 glyphs) takes 50 ms.
- Rows are cheap: 29 glyphs cost 2.7 ms. A column of 29 with newlines costs 7.4 ms.
- Spaces aren't free: a grid 10% full costs more (72 ms) than a full one (50 ms).

**Gradients, cheapest first:**

| Full-screen gradient | Cost |
|---|---|
| A 1×64 or 64×1 buffer stretched with `drawScaledBitmap` | 1,113 |
| A gradient texture fill | 1,700 |
| 16 horizontal bands | 2,638 |
| 16 vertical bands | 5,233 |
| One line per row | 84,000 |

**Pattern fills:** a textured rectangle costs about the same as a plain one (1,270–1,740 full screen).

**Drawing a pre-drawn background:**
- A 233×233 default buffer scaled to the full screen costs 354.
- A 311×311 one costs 352 scaled.
- A 156×156 one costs 1,593, oddly. On firmware 7.22 all three cost 1,514 to 1,937.

**Palette animation:** `setPalette` plus drawing a 233×233 paletted buffer costs 397–481 at palette sizes 2–64.

**Raycaster walls of `fillRectangle` slices:** about 150 per slice, whatever the width. Across the screen:
- 16 px slices: 4.6 ms at 233 px tall
- 8 px slices: 8.6 ms
- 2 px slices: 32 ms

**Polygon points:**
- Building the points once saves 27–35% on small polygons (v4 r20: 556 → 408; v64: 5,923 → 3,850).
- Two quads merged into one polygon cost more (1,739) than two calls (781).

**Batching by colour:** 40 rectangles cost 5.0 ms in one colour and 7.1 ms in 40 colours. That's about 53 per `setColor` on screen.

**Vector fonts:**
- `drawRadialText` and `drawAngledText` cost about 1,400, and `drawText` with a vector font about 1,920. Font size doesn't matter.
- `getVectorFont` costs 383, so cache the font.

**Other calls:**
- `drawOffsetBitmap` from a buffer: 152 (987 from a resource).
- Upscaling with `drawBitmap2` at 6×: 267 with point filtering, 843 bilinear.
- `fitTextToArea`: 2,344.
- `getTextDimensions`: 286.
- Blend mode on screen: no difference.

## Settled by build 70d3aac900 (firmware 6.74, 2026-11-22)

All figures are µs per call. The run was complete, with no pauses.

### Source size: the jump is in bytes

The 4-bit columns only show that the cost follows bytes: 4-bit buffers don't display.

| Source | Default buffer, 4×466 strip | 4-bit buffer, 4×466 strip | Default, blit | 4-bit, blit |
|---|---|---|---|---|
| 8×16 | 161 | 159 | 128 | 126 |
| 16×32 | 159 | 162 | 129 | 129 |
| 32×64 | 167 | 163 | 135 | 130 |
| 64×128 | 316 | 171 | 275 | 136 |
| 128×256 | 325 | 175 | 280 | 145 |

A default source costs about 160 µs up to 32×64 (8 KB at 4 bytes a pixel), then about 320 from 64×128 (32 KB). A 4-bit source stays under 175 µs even at 128×256 (16 KB). The cost follows the source's size in bytes, not its size in pixels. Build c062f87fc6's `formatGrid` measures the sizes WristDoom uses: 64×64 (16 KB at default depth) and 64×32.

### Drawing into a buffer costs more as it grows

The 4-bit half is for comparison only: 4-bit buffers don't display.

| Side | `clear` default / 4-bit | `rect16` default / 4-bit | `poly100` default / 4-bit |
|---|---|---|---|
| 32 | 481 / 77 | 466 / 69 | 719 / 332 |
| 64 | 586 / 93 | 503 / 66 | 848 / 371 |
| 128 | 1049 / 141 | 680 / 73 | 1652 / 620 |
| 233 | 1949 / 536 | 676 / 97 | 3000 / 1172 |
| 466 | 5464 / 1705 | 682 / 190 | 3000 / 1218 |

Not explained: scaling a buffer up to 466 costs about 1,130 µs from a 32 or 64 default buffer, but 352 from a 128 one. A 128 4-bit buffer costs 1,053 µs against about 400 for the other 4-bit sizes.

### Anti-aliased polygons are faster at every size and vertex count

| Polygon | AA off | AA on |
|---|---|---|
| r40, 4 vertices | 408 | 178 |
| r160, 4 vertices | 1818 | 728 |
| r100, 3 vertices | 685 | 269 |
| r100, 8 vertices | 905 | 426 |
| r100, 16 vertices | 1110 | 497 |
| r100, 32 vertices | 2027 | 596 |

Anti-aliasing is 2.1–3.4× faster, and the gap grows with the number of vertices, so the non-AA polygon fill seems to take a slower path. Turn anti-aliasing on for `fillPolygon`, but not for `fillCircle` (see build 1cbf3bd453).

## Settled by build 849d5007e1 (firmware 7.22, 2026-11-24): table reads and branches

WristDoom's table and loop questions. Each loop reads a 64-entry table with a loop counter (`t[i & 63]; i++`), as a renderer does. The times are per read, with the counter included. Subtract the 9.2 µs the counter alone costs to get the read itself.

| Loop | µs |
|---|---|
| counter and index only | 9.2 |
| `Array` read | 19.8 |
| `ByteArray` read | 20.0 |
| one packed read, high half: `(w[i] >> 16) & 0xFFFF` | 22.4 |
| one packed read, both halves | 26.8 |
| two separate `Array` reads | 32.7 |
| 8-way if-chain | 28.1 |
| 8-case `switch` | 45.5 |

- **A ByteArray read costs the same as an Array read**, about 10.6 µs. A ByteArray saves memory, not time.
- **Packing two 16-bit values into one Number is cheaper than two tables:** 17.6 µs for both halves against 23.5 µs for two reads, 25% less. Unpacking (a shift and an AND) costs less than a second index.
- **`switch` is slower than an if-chain:** 45.5 µs against 28.1 for 8 cases spread evenly, 62% more. 

## Settled by build 61ea85e59d (2026-11-24, firmware not recorded)

The watch went from firmware 6.74 to 7.22 that day, and this run's log didn't say which it had.

### Blend modes apply to bitmap draws, in premultiplied colour (look page 21)

Red at alpha 0x80 was drawn in each mode four ways: filled into a green-striped buffer, drawn as a bitmap into that buffer, drawn as a bitmap onto the screen, and drawn with `drawBitmap2`'s `:blendMode` option (screenshot 2026-11-24-17-30-39).

- **Fills ignore the mode,** into a buffer as on the screen.
- **`drawBitmap` follows `setBlendMode`,** onto the screen and into a buffer. So additive and multiply work on this watch, as the docs promise for devices with a GPU.
- **`drawScaledBitmap` ignores `setBlendMode`** (measured on firmware 7.22, MJ Mirage screenshots `2026-12-09-20-25-50` to `-26-23`): additive and multiply bitmaps drawn with `drawScaledBitmap` come out plain source-over (opaque black/white boxes without alpha). Use `drawBitmap` for blend modes, or true 8-bit ARGB PNGs (`packingFormat="png"`) in `BLEND_MODE_DEFAULT` for scaled draws. mj now matches this and warns.
- **`drawBitmap2`'s `:blendMode` does nothing.** The docs don't list it, and mj warns about it. Whether `dc.setBlendMode(...)` before `drawBitmap2` also ignores the blend mode on the watch isn't measured.
- **The modes work on premultiplied colour:** red at alpha 0x80 counts as (128, 0, 0).
  - Source writes that as it is. The screen keeps no alpha, so it shows dark red, not red.
  - Multiply is S × D on every channel, alpha included, not the docs' formula with its (1 − alpha) terms. On the screen it gives (128, 0, 0) over white and black over blue. Into an opaque buffer it leaves alpha 0.5, so the screen shows through when the buffer is drawn.
  - Additive is S + D.
- **White drawn from a buffer stays full white** (565 0xFFFF), while white drawn directly is 0xFFDF.

Garmin's simulator gets fills, additive and `drawBitmap2` right, but draws source as full red and multiply by the docs' formula. mj now matches the watch on every pixel of the twelve cells, where 12,936 of 45,936 differed before. Its drawing of pages 9, 15–18 and 20 is unchanged.

## Settled by MJ Audio, MJ Mix and MJ Pages (firmware 6.74, 2026-11-23)

Lines that say 7.22 come from a second run.

### The audio output goes cold after about 2.3 s of silence

MJ Audio played its 0.4 s effect after silences of 1 to 10 s, each counted from `Audio.Output.stop()`. A play took 17–18 ms after up to 2,049 ms of silence and 218–222 ms after 2,546 ms or more, the same as a first play. So the threshold lies between 2.05 and 2.55 s, and the profile's `facts.audioColdAfterMs` is 2298, the midpoint. WristDoom's log had put it near 2.5 s. mj charges `Audio.play.first` again after that much silence.

The output is warm for the whole watch, not per app. MJ Audio's first play took 18 ms, and so did every beep of MJ Mix while the music player played. The likely reason for MJ Audio is the key tone of opening the app (the tones setting was on), but that is a guess. mj still treats each launch as cold.

### Opus resources

- **They play.** The state changes match the WAV's: playing about 12 ms later than WAV, stopped after the clip's length.
- **Each play costs about 12 ms more than WAV:** 29 ms at 24 kbps and 32 at 32 kbps, against 18–19 warm; 230–231 ms against 218 cold. mj charges `Audio.play.opus` on top of every Opus play. The 90 s track's cold play took 276 ms, 58 ms more than WAV's, which mj doesn't model.
- **Loading costs the same:** `loadResource` took 9–13 ms and 56–64 bytes of heap for every clip, WAV or Opus, short or 90 s. The heap holds a reference, not the sound.
- **Bytecode doesn't slow down measurably while the Opus track plays:** 5–6 µs per op playing against 5 silent, the loop's resolution.
- **`play(res, 30000)` took 8 ms**, but where it resumed is unknown: `getPosition` read 0 one second into the track, both from the start and after the resume.
- **Size:** the 90 s track is 275 KB at 25 kbps. The same length as 16 kHz WAV would be 2.9 MB.

So Opus is worth it for long tracks, where size matters, and costs about 12 ms a play for short effects.

**Playing the clip that is playing stops it.** MJ Audio's `audioReplay` (firmware 7.22) played its 8 s WAV and its 90 s Opus track, then called `play()` on the same resource 1.5 s in. Both stopped: the state read stopped 200 ms and 1 s later, and the only state change after the replay was to stopped. mj now does the same when the profile sets `facts.audioReplayStops`, and warns. MJ Audio's `audioRestart` (next batch) tries the alternatives WristDoom needs: `stop()` then `play(same)`, A then B then A, a second resource id made from the same WAV, a second `loadResource` of the same id, and a replay after the clip has ended.

**`getPosition()` always reads 0.** All 34 readings in MJ Audio's runs, on firmware 6.74 and 7.22, were 0, including 1.5 s into a playing WAV and Opus track. mj returns 0 when the profile sets `facts.audioPositionReadsZero`, and warns. A game that needs the music's position has to keep its own clock from when it called `play()`.

**On firmware 7.22 a warm play costs less soon after the last one.** The same 0.4 s WAV effect took 5 ms about 200 ms after the previous play had ended (`audioOpus`), and 16–18 ms after 1–2 s of silence (`audioCold`). On 6.74 both took 17–19 ms. Starting a clip while another plays cost 1–4 ms on both firmwares. Opus effects took 25–27 ms in the 200 ms case, 21 ms more than the WAV, and 1 ms to cut in. mj prices a warm play by the silence before it: `Audio.play.cutIn` over a playing clip, `Audio.play.soon` up to `facts.audioSoonUpToMs` of silence, `Audio.play` after that, and `Audio.play.opus` on top of an Opus play that doesn't cut in. Only silences near 200 ms and from 1 s up are measured, so `audioSoonUpToMs` is the longest fast one (224 ms). MJ Audio's `audioWarm` sweeps the silence from 50 ms to 1.5 s, for clips of 0.1, 0.4 and 1.5 s, then cuts in three times on each.

`audioMusic` replayed its playing music clip from 3000 ms in, and an effect 2 s later cost 4 ms, a cut-in's price. So that replay probably didn't stop the music. mj stops a replayed clip only when it starts from 0, and `audioRestart` has an `offset` case to check.

### The music player keeps playing over an app's sounds

MJ Mix beeped every second through `Audio.Output` while the watch's music player played a track, in two rounds. The person at the watch heard the music carry on throughout and never stop. The button answers were "kept playing" during the beeps and START afterwards, which they meant as "kept playing" too. Every beep cost 18–23 ms, a warm play.

### Extended code isn't charged to app memory (MJ Pages)

MJ Pages launched with 25,920 bytes of heap used, while mj (which leaves extended code out) counted 29,300: its 143 KB of `(:extendedCode)` doesn't count against the app's memory. Each part is a function that builds a 5 KB array. The first call into an extended part took 14.5 ms on average over 16 parts (11–17 ms), against 8.5 ms for normal code. Later calls took 8.9 ms, the same as normal code (9.1). After all 16 extended parts, calling the first again took 8 ms, against 17 ms the first time. mj charges 11.0 ms for every call, first or not.

## Settled by build f51d88cf3d (firmware 6.74, 2026-11-23)

### Opening another app suspends this one

WristDoom, opened from the apps shortcut, came back where it was after MJ Probe ran, though it saves no game state. MJ Hold measured why. It held 200 KB of heap and eight 233×233 buffers and ran a 1 s timer.

- **Opening another app over it** gave it `onHide` and nothing else: no `onStop`. Coming back gave it `onShow` and an update 53–89 ms later. `initialize`, `onStart` and `getInitialView` didn't run again. It was the same instance both times it came back, after 6.0 s and 5.0 s away.
- **Its timer kept firing while it was hidden:** 7 ticks in 7 s, then 21 in 21 s. **`onUpdate` didn't run** while it was hidden, though each tick called `requestUpdate`.
- **Its heap block and all eight buffers came back intact.**
- **The other app still got a full heap.** MJ Probe, launched while MJ Hold sat suspended, saw the usual 781,976 bytes, and all twenty of its 233×233 test buffers fit, 2.2 MB on top of MJ Hold's 0.9 MB. So a suspended app this size doesn't shrink a probe run's memory. WristDoom's 291 textures weren't tested, and `probe read` warns if a run ever starts with less.
- **Leaving with BACK** gave `onHide`, then `onStop`, and the next launch started fresh.
- `System.getTimer()` counts from the watch's start: about 115.8 million ms here. Both apps read the same clock.

mj's `suspend 5s` step does the same. `relaunch` quits and reopens, with `onHide` before `onStop` as on the watch. Not tested: whether a sound that was playing survives the switch.

### How the screen anti-aliases and blends

Look page 20 (white anti-aliased triangles at 16 angles, screenshot 2026-11-23-19-29-08) and the AA seam page of build 97807b5287 now match mj on every pixel.

- **8 samples per pixel.** An anti-aliased pixel is shaded by how many of 8 fixed points fall inside: (44,4) (12,12) (60,20) (4,32) (32,32) (32,44) (52,52) (20,60), in 64ths of a pixel from its top-left corner. `tools/aacoverage.ts` solves them from page 20 with no pixel off among 1,716 edge pixels, and they give all eight edge counts on the seam page, where an edge through a pixel's top-left corner covers 6 of 8 and its mirror through the top-right corner 5.
- **The blend works in 565.** Anti-aliased, the watch cuts the colour to 565, repeats its high bits back to 8, and blends it over the screen's 565 pixel shifted up with zeros, then cuts the result. Shared edges of two polygons depend on that: mj expanding the pixel underneath by repeating bits left 94 seam pixels one step off.
- **White on the screen is 565 `0xFFDF`, not `0xFFFF`.** `clear`, text and polygons in `COLOR_WHITE` all come out at green 62 of 63. White copied from a buffer stays at 63 (MJ Hold's swatches).

Before, mj differed from the seam page in 1,619 of 147,844 pixels and from page 20 in 14,576 of 147,448. Both are now 0.

### Colour with alpha on the screen (look pages 15–18)

Each cell paints red at alpha 0x20, 0x80 and 0xE0 over blue and white stripes (screenshots 2026-11-23-18-49-23 to -38, build 985adcfb1f, whose pages are the same).

- **`setColor` ignores alpha.** An ARGB colour set with `setColor` fills solid at every alpha. That is why WristDoom's flashes covered the screen.
- **`setFill` (and so polygons, circles and rectangles) blends.** Its colour's top byte is the alpha: `setFill(0xFF0000)` is red at alpha 0 and draws nothing. mj warns when it sees one. `setStroke` takes colours the same way in mj; that half isn't measured.
- **ARGB buffers blend** through `drawBitmap`, `drawScaledBitmap` and `drawBitmap2`.
- **Fills ignore blend modes.** Additive, multiply and source fills all came out as a plain alpha blend. Bitmap draws do follow them (build 61ea85e59d, above).
- **Textures blend per texel,** and alpha-0 texels leave the screen as it was.
- **These blends also work in 565:** colour and screen pixel both cut to 565 and expanded by repeating bits, the result cut, not rounded.

mj does all of this now. At the 30 cell centres it matches the watch exactly. Over every cell pixel, pages 15–18 differed in 100,796 of 169,260 before and 1,803 after: the polygon outlines and circle edges above, and about 390 pixels under the column labels on pages 16–18, which sit a few pixels off like the other small text.

### `playTone` with the tones setting on

The run had the watch's tones setting on. A built-in tone then blocked the app 48–80 ms, and the run's first tone 253 ms. A three-note `ToneProfile` blocked it 21–24 ms. With tones off, every call took 10–14 ms. mj charges by the profile's `deviceSettings.tones` (`Attention.playTone`, `.audible`, `.audibleProfile`, `.audibleFirst`).

## Settled by MJ Film and MJ Pool (firmware 7.22, 2026-12-16)

One run each. MJ Film drew 72 frames, six packings at five sizes up to full screen, in four passes (the last, empty pool with music, stopped after the two smallest sizes). Its images are generated: a smooth gradient, a photo-like one and noise.

### What a first draw costs

A bitmap decodes at its first draw, not in `loadResource`, which takes about 2 ms more. The decode is a fixed part, plus the pixels, plus the bytes the PRG stores for it:

| Packing | Fixed | Per 1,000 pixels | Per 1,000 stored bytes | Mean error | Worst |
|---|---:|---:|---:|---:|---:|
| Default, 16-bit | 6.8 ms | 0.50 ms | – | 7% | 24% |
| Automatic palette, ≤256 colours | 7.1 ms | – | 0.24 ms | 7% | 14% |
| YUV | 4.3 ms | 0.21 ms | 0.59 ms | 9% | 24% |
| JPEG | 5.2 ms | 0.67 ms | 1.49 ms | 4% | 13% |
| PNG | 3.7 ms | 0.42 ms | 0.84 ms | 7% | 24% |
| `compress="true"` | 1.0 ms | 0.39 ms | 3.16 ms | 4% | 11% |

The last two columns compare the fit with the cells it was fitted on, the mean and the worst. **Content matters as much as size.** Without the stored bytes, the mean error is 48% for `compress="true"`, 53% for PNG and 31% for YUV. The default packing stores every bitmap of one size in the same bytes, so only the size counts.

- **The automatic palette loads fastest** from 233×233 up, and `compress="true"` slowest on detailed images: a photo-like full screen takes 64 ms as a palette and 730 compressed. At 117×117 YUV is level with the palette.
- **Each load has a fixed cost**, about 8–9 ms with `loadResource` for the default and palette packings. A few large resources beat many small pieces. Below about 50 pixels a side the fit is too high: MJ Probe's 16×16 sprites took 3–4 ms.
- **MJ Probe's own frames agree.** They weren't in the fit. Default-packed bitmaps of 13,456, 54,289 and 217,156 pixels took 14, 34 and 111 ms; mj says 13.5, 34.0 and 115.8.
- **Opus music slows most packings.** The median cell took 1.13 times as long for PNG, 1.10 for the default packing, 1.09 for `compress="true"`, 1.06 for JPEG and 1.04 for YUV, and no longer for the palette. Single cells scatter widely, so mj applies one factor per packing (`playingFactor`), to WAV playback too. MJ Probe's full-screen JPEG took 1.19 times as long.
- **Whole apps agree with music, less so without.** None of these runs were in the fit. Film Lab v5's five runs with music had median decodes of 17, 16, 23, 16 and 23 ms on the watch and 18, 17, 23, 18 and 24 in mj, with frame rates within 0.3%. In v4, rebuilt from its source with stand-in full-screen pictures, nine of ten music runs agree within 2 ms. The same runs silent take 2–14 ms longer on the watch than in mj (see the open questions).
- **A full pool doesn't slow decoding.** Film Lab v3 suggested it did. MJ Film's silent passes with an empty and a full pool differ by −1% to +3% in every packing.

### The graphics pool

- **The pool holds 8 MB** (8,388,608 bytes). 127 locked 16-bit 256×128 buffers fit and 63 at the default depth, which bounds it between 8,340,344 and 8,397,312 bytes. Film Lab's 70 frames of 233×233 in 16-bit or YUV, 137 in 8-bit and 69 of 466×233 in 8-bit fit the same size, with Garmin's simulator's 136 bytes a surface and 64-byte rows.
- **An 8-bit palette bitmap takes 1 byte a pixel** there, a default or YUV one 2, a default-depth buffer 4. `compress="true"` saves room in the PRG only: it takes at least 1.6 bytes a pixel in the pool. mj charges PNG and JPEG 2 as well. JPEG wasn't counted, and for PNG the watch only shows less than 3.2 (48 frames of 233×233 stayed).
- **A dropped bitmap stays decoded.** Loaded again while it is there, its first draw takes 4–13 ms whatever its size.
- **A held bitmap isn't safe.** Locked buffers took all 8 MB while the app held 2 MB of bitmaps, and those then took 74–88 ms each to draw. A held loop of 24 half-screen bands (5 MB) drew in 1–5 ms each the second time round. With 48 (10 MB), every draw decoded again.
- **The buffer that doesn't fit throws** `Graphics.OutOfGraphicsMemoryException`, "The requested memory could not be allocated from the graphics memory pool". It can be caught. 24 unlocked `BufferedBitmapReference`s of 512×256 (12.6 MB) all stayed alive without one.

mj follows this: the profile's `limits.graphicsPool` is the size, buffers evict decoded bitmaps, an evicted one pays its decode again at the next draw and a `perf` warning says so.

### `compress="true"` noise ends the app

Each `compress="true"` noise bitmap that MJ Film drew ended the app, 8 times out of 8, at 117×117 and 233×233. `CIQ_LOG` says "Invalid Value" at the first `drawBitmap`, inside a `try`/`catch` that didn't catch it. Those bitmaps took 105% and 110% of their raw size in the PRG. The largest that drew took 55%. mj warns (`hazard`) when an app loads one stored in as many bytes as its raw pixels or more. MJ Film leaves those cells out from now on.

### Monkey Motion

Sixteen frames, `play()` to the complete event, silent and with Opus music. It stretches a clip it can't keep up with.

| Clip | Encoded | Silent | Music |
|---|---:|---:|---:|
| 234×234 | 10 fps | 10.5 | 10.5 |
| 234×234 | 30 fps | 30.8 | 26.7 |
| 466×466 | 10 fps | 10.3 | 10.3 |
| 466×466 | 30 fps | 17.9 | 16.7 |

### The same batch: MJ Pages, Track Lab and FontSheet

- **Extended code is not charged to app memory** (MJ Pages, two runs): 25,920 bytes at launch on the watch, 29,316 in mj, with 143,360 bytes of extended code in neither. A first call into an extended function takes 15.2 ms against 8.5 for a normal one, then 9.1 against 9.3. mj has 12.0 for both first calls and 11.2–11.3 after.
- **Track Lab:** 48 cached draws a frame take 46.7 ms (Cargo) and 45.3 ms (Solar), the race 58.3 ms at 36 segments. Drawn with textured polygons each frame, one Cargo segment takes 92.9 ms. Over the 27 rows mj's frame time is off by 6.4% on average. The race and the rows with 8 or 24 cached draws are 10–14% too long in mj, though the race's work in `onUpdate` is within 3%: mj charges too much for the push there.
- **FontSheet:** no line matches mj exactly. mj's text widths are 1–3% off, and most small system and glance fonts are 1 px taller in mj.

## Settled by MJ Speed (firmware 7.22, 2026-12-17)

Build 3a679043, 615 of 704 cells. 22 scenes ran twice, and their frame times differ by 0.8% on average. The costs were fitted on the sweeps and the 120 scenes with even seeds. The 120 with odd seeds were only used to judge them. Mean error of the frame time, with the callback and the gap after it in ms:

| Cells | Frame before | Frame after | Callback | Gap |
|---|---:|---:|---:|---:|
| 120 scenes, held out | 20.4% | 4.1% | 13.5 → 2.4 | 6.5 → 2.0 |
| 120 scenes, fitted | 16.6% | 4.0% | 11.3 → 2.3 | 5.6 → 1.3 |
| Presentation | 16.0% | 5.4% | 1.7 → 2.1 | 5.4 → 0.7 |
| Sprites | 19.0% | 2.7% | 19.8 → 2.1 | 2.7 → 0.8 |
| Transparency | 18.1% | 5.0% | 6.8 → 2.0 | 2.5 → 0.3 |
| Layers | 11.5% | 8.9% | 1.4 → 2.0 | 2.1 → 0.8 |
| Calls | 10.5% | 6.0% | 3.1 → 2.2 | 1.1 → 0.4 |

Logs that had no part in that fit:

| Check | Before | After |
|---|---:|---:|
| MJ Probe, 443 drawing loops, mean error | 34% | 17% |
| MJ Probe, chained frames with 80 draws (watch 57.9 ms) | 63.2 ms | 57.9 ms |
| 3D mesh, 48 / 96 / 192 faces (watch 55.1 / 99.0 / 185.7 ms) | 58.9 / 103.2 / 191.9 | 54.0 / 98.3 / 186.8 |
| RayCrawl, 156 / 117 / 78 / 59 columns (watch 94.1 / 78.0 / 55.6 / 45.1 ms) | 97.7 / 78.5 / 57.7 / 47.9 | 89.7 / 74.8 / 53.8 / 43.8 |

- **The gap after the callback is the GPU's work**, whatever the source ([section 5](#the-gpu-draws-behind-the-app)).
- **A resource draw costs about 1 ms, however small.** 50 sprites of 64 px take 55 ms from resources. From buffers they cost 0.1 to 0.3 ms each.
- **`drawRadialText` and `drawAngledText` cost 135 µs per glyph.** `setStroke` costs what `setFill` does.
- **`createBufferedBitmap` costs 1.3 ms plus 6.8 ns per byte**, so a full-screen one takes about 7 ms.
- **First draws of bitmaps under about 40 px take 4 to 7 ms**, less than the larger ones' fixed cost suggested (`Resource.decodeSmall`).

**With music playing** (build 6ce8ea89, 45 scenes, not used for the fit), frames average 86.1 ms on the watch and 82.1 in mj, 6.0% off on average and 14.0% at the 90th percentile. Three repeated scenes took 33.4, 92.3 and 93.1 ms with music and 29.9, 81.0 and 76.5 without (mj: 31.1, 88.8 and 87.3 against 28.5, 80.8 and 76.9). The median gap after the callback with music is 11.2 ms on the watch and 10.5 in mj, though the watch's varies more: the 90th percentile is 13.4 against 10.8. mj charges the GPU the same with and without music, so music adds little GPU time, if any.

### A nearly full graphics pool restarts the watch

The run ended at cell 615. It held eight full-screen buffers at the default depth with `.get()`, 7.2 of the pool's 8.4 MB, then loaded and drew three resource bitmaps. The watch restarted: `err_log` says "RTL Trap", error 0x00f. That is the whole watch, not only the app, so `try`/`catch` doesn't help. It happened once. Nothing between 85% and an empty pool has been tried, and MJ Pool's locked buffers were always dropped before it drew again. mj warns (`hazard`) from 85% on. MJ Speed no longer has those cells.

## Settled by MJ Drag (firmware 7.22, 2026-12-14 and 2026-12-15)

Starwake's frame rate drops on the watch while you steer by dragging. MJ Drag (`mj lab push drag`) timed frames with the finger off, dragging slowly, dragging fast and held still, under each delegate, with a light frame (22 ms) and a busy one (40 ms).

**Every drag event costs the watch 6–9 ms outside the app, whatever the delegate does with it.** A `BehaviorDelegate` with no `onDrag`, an `InputDelegate` with none, one returning `true` and one that reads the event all slowed the same way, and Track Lab's Heliostat, which has no touch handling at all, slows too. A moving finger sends 60–93 events a second, so dragging takes most of the CPU. A 40 ms frame went to 81–118 ms dragging slowly and 131–163 ms dragging fast (second run; the first run's 145–173 ms is the same effect). A light 22 ms frame (about 4 ms in `onUpdate`) went to 26–40 ms slow and 40–47 ms fast, and the first run's to 44–64. In that run a 29 ms frame (11 ms in `onUpdate`) went to 104–128, so the drop is steep between the two. Explore Scheria's panorama, which the user scrolls by finger, looks smooth to them. MJ Feel (`mj lab push feel`) slides a picture with 0, 3, 6 and 10 ms of extra work to find where it stops being smooth. A finger held still sends about 10 events a second and costs 0–3 ms a frame. No delegate can avoid this: an app that has to stay smooth needs controls that don't move a finger across the screen, such as buttons or a finger held still.

`mj lab read drag` fits three costs from the busy rows and writes them to the profile: `drag.event` (the firmware time per event, `(frame ms dragging - frame ms off) / events in a frame`), `drag.moveInterval` (the fast rows' event rate) and `drag.stillInterval` (the still rows'). mj's `drag` step sends events at those intervals and charges `drag.event` for each one, between frames like other input. Replaying each phase's measured event rate, mj against the watch for the 40 ms frame (second run):

| Delegate | Off | Slow | Fast | Still |
|---|---|---|---|---|
| `BehaviorDelegate` | 38.1 / 41.5 | 98.2 / 118.0 | 128.6 / 138.9 | 41.6 / 42.4 |
| `InputDelegate` | 38.3 / 41.9 | 99.6 / 87.1 | 128.8 / 131.6 | 41.7 / 41.2 |
| `onDrag` returning `true` | 38.3 / 39.5 | 101.9 / 117.5 | 136.5 / 141.8 | 41.8 / 43.2 |
| `onDrag` reading the event | 38.3 / 39.3 | 71.8 / 81.1 | 145.4 / 162.5 | 41.9 / 42.1 |

Frame ms, mj / watch. mj is within 17% on every busy row. Light frames come out slower in mj than on the watch, because part of a light frame is display wait (see "Where mj still differs from the watch"). `mj lint` warns an app that handles `onDrag` (`drag-cost`).

## Settled by MJ Finger (firmware 7.22, 2026-12-18)

Can an app read continuous input without paying `drag.event` for every move of a finger? One complete run (`mj lab push finger`) and the first seven parts of another, with a finger drawing circles unless the row says otherwise. How fast the finger moved differs from part to part, so compare parts by the size of the effect, not by a few ms.

**A `Selectable` is the only thing that hears a finger land.** It goes to `:stateHighlighted` (`onSelectable`) on landing, then to `:stateSelected` and `:stateDefault` when the finger lifts: 15 ms to 1.6 s later in the run, over still presses that sent no drag events. The touch then sends no `onSelect`, `onTap`, `onHold` or `onRelease`. A finger that slides sends its drag events as usual, and lights no other Selectable on the way. Garmin's simulator behaves the same, and adds that a disabled Selectable swallows the touch, a `Button` calls its `:behavior` in place of the selected event, and `setLayout([])` brings ordinary taps back. So a row of invisible Selectables is a press-and-hold slider that costs nothing while the finger rests (`fixtures/zones`).

**A touch on the left edge of a Selectable misses it.** In a Starwake race on the same firmware, over 19 columns that touched each other, 5 presses reported an x exactly equal to a column's `locX`. None of them lit a column: they came as an ordinary tap, hold or release. Upper and lower edges weren't tested.

| Input | Result |
|---|---|
| Drag, a `requestUpdate` loop | 47 and 61 ms a frame, against 31.5 with touch off |
| Drag, `Selectable` zones | 58 and 62 ms |
| Drag, the loop driven by a 50 ms timer | 61 ms |
| Drag, the loop driven by `WatchUi.animate` | 100 ms |
| Drag, no delegate | 30 and 43 ms, but the app hears nothing |
| Compass, `Activity.getActivityInfo().currentHeading` | 1.1 ms a read, about 25 new values a second, at most 114 ms between two |
| Compass, `Position.getInfo().heading` | 0.3 ms a read, about 21 new values a second, at most 111 ms between two |
| `Sensor.getInfo()`, alone or with the accelerometer, gyroscope or magnetometer listening | 96–102 ms a read |
| `registerSensorDataListener` | one batch a second, whatever the options, even when registered again every 150 ms (no batch at all) |
| Microphone, `Audio.Capture` windows of 50 ms | 20 a second, 3.1 ms each to find the level with one sample in 16; first after 268 ms. Mean level 200 in quiet, 9,470 blowing on the watch |
| A hidden native `CustomMenu` as the slider, 97 rows of 16 px | 202–254 ms a frame |
| Sampling the finger with `WatchUi.configureTouchEvents` | Switching touch off is free and on costs `touch.switchOn`. A finger still down wasn't heard again |

- **The time per drag event is mostly work, not waiting.** With 5 ms of app code in every third `onDrag`, the next event came 11.9 ms after it instead of 8.1, so the app can hide only about 1 ms of its own work there.
- **Not redrawing doesn't help.** With no `requestUpdate` the events still came 8.5 ms apart.
- **What the inputs feel like** (MJ Feel, same firmware and day). One panorama picture ran at 22–23 ms a frame with no finger, 43–62 ms with a finger sliding and 0–10 ms of added work, and 119 ms reading the accelerometer with `Sensor.getInfo()`. Holding a side of the screen to turn the view felt best. The compass and the microphone update about 20 times a second, so a view that jumps to each reading looks slow at 44 fps too.
- **A busy app or music doesn't freeze the compass.** In 6 s each, MJ Feel got 34 new headings with 30 ms of work a frame and music (the first after 1.2 s, from cold), 80 with the work alone, 128 with music alone and 115 idle.
- **What's unknown:** why the compass froze once. In one Starwake session `currentHeading` gave -2.239 in all 129 log lines. In the next, with the same call, it was live from the start. Whether a new touch is heard straight after touch is switched back on also isn't clear from this run.

## Settled by Astra Test (firmware 8.26, 2026-12-23)

Astra Test was Atelier Astra turning its camera by itself, with timers around its tables. The first app ran twice, the second once.

- **Loading a `jsonData` table takes 4.4 ms plus 3.1 µs for each number.** 100 numbers took 5–6 ms, 2,124 took 8–15 and 8,000 took 29–30. mj used to charge every size 1.8 ms. A load at the end of a camera turn took longer, 15–19 ms for 2,124 numbers.
- **Loading the same table again straight away is cheaper**, 1.5 ms plus 2.1 µs a number. An app that moves through many tables never saw that price: 17 tables in turn took 12–14 ms each. So mj always charges the first load.
- **A load holds up its frame.** With a table of 2,124 numbers at each of 16 views, a camera turn's frames averaged 43.0 ms (p95 62), against 26.8 (p95 41) with the loads switched off.

- **Tables in `(:extendedCode)` functions cost more to read than to load.** A second app compared both kinds over 16 turns each. Three lookups a frame, in functions of nested `if`s holding 708 numbers per view, took a median 8 ms while the view changed every frame, and the turn's frames averaged 37.6 ms. One JSON table for the whole turn averaged 30.5, and no table at all 28.9. mj predicts 0.5 ms for the lookups. A likely cause is the watch fetching code it hasn't just run, as in [MJ Pages](#extended-code-isnt-charged-to-app-memory-mj-pages), but this test doesn't prove it.

The [raw loads](profiles/samples/fenix9pro51mm-json-loads.json) are archived. `mj lab read loads --from FILE` fits `Resource.json` from them.

## Settled by build 75bafac48c (firmware 6.74, 2026-11-22)

All figures are µs per call, from a complete run. The probe's own loop overhead is about 3.3 µs per operation, so subtract it from the bytecode figures.

### The screen keeps nothing between updates

MJ Persist asked four questions, and the user answered all four the same way. Stripes drawn once, followed by updates that drew only a small box, were gone. A moving square drawn with `setClip` left no trail. The result was the same after a button press and after the screen dimmed. **Every `onUpdate` must redraw the whole screen.** Dirty rectangles, interlaced drawing and redrawing only the status bar don't work on this watch.

### Frame timing

| Measure | Result |
|---|---|
| Frame interval | max(about 22 ms, `onUpdate` time + about 5 ms) |
| Steps (vsync-like quanta) | None: 15 ms of work gives 21–22 ms, 20 ms gives 26–27, 25 ms gives 30, 40 ms gives 45, 100 ms gives 105, 250 ms gives 255 |
| Where `requestUpdate` is called (start, end, twice) | Makes no difference |
| What a frame draws (nothing, a 16×16 clear, a full clear, one clipped strip, a 466×80 status bar) | Every frame still takes about 22 ms. The push doesn't depend on what changed. |

A light frame leaves idle time. With 5 ms of work in `onUpdate`, a 50 ms timer doing 10 ms of work per tick added its full throughput: 972 + 939 work units a second running alone, 1,864 together, with no lost frames (45 fps). With 40 ms of work in `onUpdate`, the same timer added only 2% in total and cut the frame rate from 21.8 to 18.1 fps. Work moved into a timer is free only while `onUpdate` takes less than about 17 ms.

### Timers and input

- **Timer ticks don't queue.** A 50 ms timer fires at most once in the gap after each frame. During 100 ms frames it fired 21 times in 2.5 s instead of 50, and during 250 ms frames 7 times. Missed ticks are dropped.
- **Three timers at once** fire in creation order within 1–2 ms. A fourth crashes the app (MJ Risk).
- **A 50 ms one-shot started at the end of a frame** fired 59–67 ms later, just before the next frame.
- **A button press during a long frame** is delivered about 5 ms after that frame ends, before the next one. Input waits for the frame.

### `drawBitmap2` by source format, at WristDoom's chunk sizes

Each draw is an 8-pixel-wide slice. The three columns are no transform, scaled to 200 tall, and sheared.

| Source | 64×64 | 64×32 | 32×32 |
|---|---|---|---|
| Default buffer | 158 / 173 / 174 | 149 / 167 / 166 | 143 / 162 / 162 |
| 16-bit | 147 / 168 / 166 | 144 / 161 / 162 | 141 / 160 / 161 |
| 8-bit | 145 / 161 / 162 | 140 / 159 / 159 | 142 / 158 / 160 |
| 4-bit | 146 / 161 / 163 | 142 / 160 / 161 | 143 / 160 / 160 |
| The bitmap resource itself | 676 / 708 / 701 | 682 / 701 / 701 | 664 / 701 / 701 |
| Paletted buffer (16, 64, 256 entries) | Throws | Throws | Throws |

- **Source format makes little difference at these sizes:** a 4-bit 64×64 chunk saves about 12 µs (8%).
- **A transform adds 15–20 µs,** and shearing costs nothing beyond scaling.
- **Tint adds 5–8 µs.**
- **A resource drawn directly costs 4.5× more than a buffer copy of it.**
- **Paletted buffers are unusable here.** They won't accept a full-colour resource ("Bitmap Palette cannot be larger than the target palette"), and `drawBitmap2` won't take them as a source.
- **Creating and filling a chunk buffer** takes 2.1–3.1 ms, against 9.6–9.8 ms for `loadResource`.
- **A buffer costs 135–153 bytes of app heap.** The pixels live elsewhere.

### Colours each buffer keeps

From photos of the colour charts:
- **16-bit and default buffers** look the same as drawing straight to the screen.
- **8-bit buffers** reduce the hue sweep to about 16 blocks and map most of the Doom-like swatches to the wrong colours.
- **4-bit buffers drawn with `drawBitmap2` come out as scattered vertical lines,** so they're unusable (build 97807b5287 confirmed it).
- **Paletted buffers drawn with `drawBitmap`** snap each colour to the nearest one in the palette, as expected.

### Anti-aliased polygons that share edges

Faint dark seams show along slanted shared edges, but not along horizontal ones. mj draws seams along both.

### Polygons running off screen

| Quad | Inside | Just off | Far off in x | Far off in x and y | Clipped in code | Corners clamped |
|---|---|---|---|---|---|---|
| Floor, AA off | 1013 | 1087 | 1214 | 1195 | 1206 | 1192 |
| Floor, AA on | 523 | 609 | 701 | 611 | 640 | 587 |
| Wall, AA off | 728 | 1368 | 1829 | 1930 | 2105 | 1923 |
| Wall, AA on | 364 | 750 | 933 | 950 | 988 | 900 |

Anti-aliasing halves the cost everywhere. Clipping the polygon to the screen in your own code makes it no cheaper, and adds corners. The off-screen wall costs more mostly because its visible area grows.

### Clipping, calls and other small costs

- **Clipping:** `setClip` 50 µs, `clearClip` 52 µs. An 8×200 strip costs 188 µs, 237 with `setClip` before it, and the same 234 when the clip cuts it to 40 rows. The cut saves nothing.
- **Calls:** 0 arguments 25.6 µs, 4 arguments 27.6, 8 arguments 29.1, 18 arguments 35.6.
- **Passing 18 values to a function that sums them:** as arguments 82 µs, through fields 487, through a reused array 395. Arguments are the cheapest by far.
- **Reads:** a local 4.4 µs, a field 16.5, an array element 14.7.
- **Maths:** `Math.sqrt` 14.8 µs, `Float.toNumber` 10.9, `Number.toNumber` 11.1.
- **A 466×80 status bar:** 277 µs from a default buffer.

## Settled by build 97807b5287 (firmware 6.74, 2026-11-22): the look pages, with watch screenshots

- **4-bit buffers are broken.** At widths 128, 192 and 256, `drawBitmap2` drew solid white blocks and `drawBitmap` drew nothing. The 4-bit colour chart came out blank in the screenshot and as stray lines in a photo taken earlier. Don't use `:colorDepth => 4` on this watch.
- **8-bit buffers** reduce the hue sweep to about 16 blocks and map most of the Doom-like swatches to the wrong colours.
- **Palettes of 16, 64 and 256** snap each colour to the nearest entry, drawn with `drawBitmap`.
- **16-bit and default buffers** match drawing straight to the screen.
- **The screen keeps nothing between updates.** The screenshot of page 8 shows only the counter: the stripes are gone.
- **Anti-aliased seams:** the watch draws faint seams along slanted shared edges and none along horizontal ones. Its pixels show why: anti-aliased, a polygon's corners sit on pixel corners, so an edge at a whole-number y lies between two rows and a top edge is hard. mj now does the same, and draws the whole page as the watch does (see build f51d88cf3d).
- **Input under load.** No press was lost. Input runs only between frames: a press arrives about 3 ms after the frame it came during. Everything queued runs in that gap (one gap between 250 ms frames delivered pressed, released, pressed), so a fast tapper's presses are late but not spread out. mj does the same.
- **The watch's own screenshots** (BACK + LIGHT) save the whole 466×466 square, corners included, at 16 bits per pixel, in `GARMIN/ScreenShot`.

## Settled by MJ PalTest (firmware 7.22, 2026-12-21)

Atelier Astra drew a solid 107×107 black square behind its palette-relit explorer on the watch (`2026-12-21-10-25-26.BMP`) where mj showed transparency. Two 12-cell watch screenshots (`2026-12-21-10-45-17.BMP` and `2026-12-21-10-54-17.BMP`) tested paletted `BufferedBitmap` transparency across palette sizes (4, 16, 64, 196, 255 and 256 entries), clear/fill paths and both `drawBitmap` and `drawScaledBitmap`:

- **`clear()` and `fillRectangle()` with `COLOR_TRANSPARENT` (`-1` = `0xFFFFFFFF`) on a paletted buffer write `0xFFFFFF` (white), not transparent.** Even with `BLEND_MODE_NO_BLEND`, `setColor(COLOR_TRANSPARENT, COLOR_TRANSPARENT)` followed by `clear()` or `fillRectangle()` matched the palette's white entry (`0xFFFFFF`). In Atelier Astra, `CANONICAL[255]` is `0xFFFFFF` and `livePalette()[255]` is `0x070307`, which truncates to pure black in RGB565.
- **A fresh paletted buffer starts at palette index 0.** With `COLOR_TRANSPARENT` at index 0 and no `clear()`, both `drawBitmap` and `drawScaledBitmap` draw the untouched pixels transparently at 4, 196, 255 and 256 colours.
- **Clearing to an opaque index-0 colour and swapping index 0 to `COLOR_TRANSPARENT` with `setPalette()` works.** Clearing a dirty buffer with `0x000000` (index 0), drawing opaque pixels, and calling `setPalette([COLOR_TRANSPARENT, ...])` rendered transparently with both `drawBitmap` and `drawScaledBitmap` across 4, 16, 64, 196, 255 and 256-entry palettes.
- **Drawing a transparent paletted resource onto an opaque-palette buffer** (256-entry palette with `0x000000` at index 0, `drawBitmap` of a `disableTransparency="false"` resource, then `setPalette([COLOR_TRANSPARENT, ...])`) still produced opaque background pixels. Bake the source with opaque `0x000000` (`disableTransparency="true"`) when using the index-0 swap.

mj now initializes paletted buffers to `palette[0]`, snaps `COLOR_TRANSPARENT` clears and `fillRectangle` calls on paletted buffers to `0xFFFFFF`, and emits a `hazard` warning naming the source line and workaround.
