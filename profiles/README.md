# Measured watch profiles

Each `<device>.json` holds what one real watch was measured to do, on the firmware in its `measuredOn`. Times from another watch, or another firmware of the same watch, can differ.

| File | What it is |
|---|---|
| `fenix9pro51mm.json` | The current profile. The simulator uses it. |
| `fenix9pro51mm.firmware-6.74.json`, `fenix9pro51mm.firmware-7.22.json` | The same watch on earlier firmware, kept to compare. The simulator never reads them, and their numbers are out of date. |
| `scaling.json` | How much faster or slower other watches are in WristBench, for scaling borrowed costs. |
| `samples/` | Logs that single costs are fitted from. Each file names its device and firmware. |

`mj lab read` and `mj probe read` write the profiles. Don't edit the numbers by hand.

## Fields

- `measuredOn`: the firmware, the Connect IQ version and the MJ Probe build of the last full run. `updated` is when that run was read.
- `olderFirmware`: numbers in this file that the current firmware hasn't been measured for, listed under the firmware they come from.
- `costs`: what each native call or bytecode class takes. `mj profile` prints them all.
  - `us` is microseconds for one call, before the parts that grow with its size.
  - `perPixel`, `perRow`, `perVertex`, `perChar` and `perByte` are microseconds added for each one. `perPixel` counts the pixels drawn on the destination and stops growing at `maxPixels`.
  - `perList` is how many of these draws fill one of the GPU's command lists.
  - `curve` replaces `perPixel` where the time isn't a straight line: pairs of [pixels, microseconds].
  - `playingFactor` multiplies the cost while music plays.
  - `source` is `watch` (measured), `estimate` (a guess) or `sdk` (from Garmin's files).
  - `olderFirmware`, where present, is the firmware this one cost was last measured on.
  - `note` says which test it came from, and how well the fit matched.
  - `Gpu.*` is time the GPU needs behind the app, not time the call takes. [WATCH-PERF.md](../WATCH-PERF.md#the-gpu-draws-behind-the-app) explains it.
  - Some costs are negative: they are added to another cost, such as `Dc.fillPolygon.aa` to `Dc.fillPolygon`.
  - `op.*` are bytecode classes. `bytecode` is one average for opcodes without a class: a rough fallback, not the speed of Monkey C.
- `fontPx`: the pixel size of each system font, by its `Graphics.FONT_*` number.
- `memSizes`: bytes each kind of object takes on the app's heap.
- `limits`: bytecodes per callback before the watchdog stops the app, timers, stack slots, heap and graphics pool bytes.
- `facts`: other behaviour, such as whether the screen keeps its last frame. Three are written by hand from screenshots: `brokenColorDepths` (buffer depths that draw wrongly), `fourBitBuffers: "misread"` (mj draws them as wrongly as the watch does) and `missingLetter: "space"` (the width of a letter a font lacks). `limits.logFileKb` is the size at which the watch starts a new log file.
- `risky`: the last run of MJ Risk, which finds limits by crossing them.
- `raw`: the probe's own results that the rest is fitted from. `usPerUnit` is microseconds per pass of that test's loop, the loop itself included.
