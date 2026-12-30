# Accuracy and measurements

What mj models, how close it gets, and how to measure a real watch.

## What it does

**Runs the real bytecode.** The loader reads Garmin's `.prg` format and runs all 77 opcodes. Release builds work too: names come from `<app>.prg.debug.xml`, plus an API symbol table taken from a debug build once per SDK. The basic fixture's output matches Garmin's simulator line for line (`fixtures/basic/expected-garmin.txt`).

**Watch time, not computer time.** Each callback advances a virtual clock by weighted bytecodes plus the cost of every native call. Costs live in `src/sim/profile.ts`, and each one says whether it was measured on the watch or is an estimate. `perf` prints frame times, a per-API breakdown, the slowest source lines, and what share of the frame rests on estimates.

**Watch limits.** 466x466 round RGB565 screen. 240,000-bytecode watchdog per callback, the number from the device's `simulator.json`. On the watch (firmware 8.26) a loop of about 234,000 ran and one of about 241,000 was stopped. Seconds spent inside Garmin's functions didn't add to that. 768 KiB SDK watch app limit (the [watch profile](../profiles/fenix9pro51mm.json) reports 781,968 bytes available), 50 ms fastest timer, 3 timers, one sensor listener that delivers at most once a second, one sound source, and any WAV playing (an effect, music or a silent clip) slowing code by about 2% and native calls by 9%. For Opus mj estimates about 14%. Missing APIs follow `api.mir` `minSdk` at the chosen `--ciq` level, so `has` checks answer the way an older watch would.

**Drawing.** All Dc calls, anti-aliasing, alpha, blend modes, `BufferedBitmap`, `BitmapTexture` anchored to the shape's bounding box, `AffineTransform` and `drawBitmap2` (sub-rects, tint, bilinear), app bitmaps in palette, RGB565, ARGB1555 and PNG packing, text in the SDK's own TTF and `.cft` bitmap system fonts plus custom `.fnt` font resources, and Garmin-matched `Graphics.fitTextToArea` / `TextArea`. `Menu2` (the size of its items' icons is a guess), `CheckboxMenu`, `ActionMenu` (with `View.setActionMenuIndicator` on the watches that have it: the Venu 4, Venu X1 and vívoactive 6, not the fēnix 9 Pro), and `CustomMenu` are drawn and driven like the firmware does it.

**12-25x faster than real time.** Two minutes of Rift Runner's benchmark simulate in under 5 s.

## How accurate is it

- **Language and API behaviour.** The basic fixture matches Garmin's simulator line for line. Run `mj diff` on your own app to check it.
- **Timing.** On the 51 mm fēnix 9 Pro with firmware 8.26, a frame takes at least 21.7 ms. Above that floor, add the callback, the GPU's time still left when it returns, and a 3.2 ms push. The [watch measurements](../WATCH-PERF.md#bitmap-presentation-and-music) distinguish draw time inside the app from the delay after it returns. MJ marks the music costs as estimates. Against [120 random scenes](../WATCH-PERF.md#settled-by-mj-speed-firmware-722-2026-12-17) that had no part in the fit, measured and fitted on firmware 7.22, mj's frame time was off by 4.1% on average. Nobody has repeated that test on 8.26. A short scene can miss stalls that dominate a longer run.
- **The backlight's limit.** On AMOLED watches each accepted `Attention.backlight(true)` keeps the light on for 15 s, and one that would take it past 60 s in all throws `BacklightOnTooLongException`. So an app that keeps calling is refused once more than 45 s have passed since its first call, until the light goes off, 15 s after the last call the watch accepted. The next call is then accepted and starts a new minute, as does `false`, or a relaunch. A refused call changes nothing. In [MJ Limits](#watch-experiments-in-one-place-mj-lab)' six patterns, mj accepts and refuses within a second of the fenix 9 Pro (firmware 8.26). The 15 s may follow the watch's own display settings, which weren't changed to check, and mj uses it for other watches too.
- **Memory.** Code, data and everything the app can still reach. The size of each kind of value comes from Garmin's simulator (SDK 9.3) where MJ Memory (`mj lab`) compares them one by one. The sizes MJ Probe logged on the fenix 9 Pro (firmware 6.74, 7.22 and 8.26) and the fenix 7X (22.06) are the same. Whole apps come out within 1 KB of the real figure when they open: MJ Hold 212,738 bytes against 212,880 on the fenix 9 Pro, MJ Probe 661,955 against 661,912 on the fenix 7X (a build about 200 bytes different). After running for a while mj is a few KB low (MJ Probe 698,323 against 705,808), largely because the watch keeps half-empty pieces of its object table. So mj warns once an app is within 2% of the limit. mj raises Out Of Memory during allocation like the watch. What a call works on stays in memory until the call returns, so `(new [n]b).slice(0, n)` needs room for both, as in Garmin's simulator. A value that grows (`Array.add`, `addAll`, string `+`, a Dictionary moving to a bigger table) needs room for its old and new copy at once in Garmin's simulator, and mj charges both. An object takes 43 bytes, 48 more for its class and for each parent class except `Object`, and 12 a field, rounded up to 8, so many small objects cost more than one array. A constant array is charged twice, as on the watch: in the PRG's data section from launch, and on the heap once its module or function first builds it. A `jsonData` resource is charged only on the heap, once `loadResource` returns it, so moving a big table into one halves its cost. Loading one needs the resource's bytes and the finished table at once: in Garmin's simulator a 40 KB table needed 72–82 KB free, an 80 KB one 197–207 KB and a 160 KB one 333–353 KB. mj raises Out Of Memory when the two don't fit and warns within 48 KB of that, so load a big table in parts. A kept `.get()` BufferedBitmap costs about 150 bytes of app memory and its reference about 450 (pixels live in the graphics pool). The [graphics pool estimate](../WATCH-PERF.md#graphics-memory) includes live buffers and the images needed to draw a frame. Loading a bitmap keeps a handle. Drawing it to the screen reserves its pixels through the end of the frame, once per image. The pool's size is the profile's `limits.graphicsPool`, measured by MJ Pool (8 MB on the fenix 9 Pro). A watch without one gets the SDK's `graphicsResourcePoolSize`, which Garmin's simulator uses (3 MB there). mj warns when live bitmaps exceed the size. A buffer that doesn't fit beside the buffers the app holds throws `Graphics.OutOfGraphicsMemoryException`. New buffers push decoded resource bitmaps out, held ones too, and one that was pushed out pays its decode again at its next draw, with a `perf` warning. `Simulator.graphicsPoolLive()` gives the current use and `graphicsPoolPeak` the highest. WD Bench, WristDoom's benchmark, uses 440,002 bytes in mj and 440,232 in Garmin's simulator at the same log line. Code marked `(:extendedCode)` (API 5.1) runs from the PRG's extended code section, 4 KB pages joined by `gotofar`, and app memory doesn't charge it: in Garmin's simulator a 16,000-number table written as assignments in 16 extended functions left the app at 6,112 bytes used against 148,288 as normal code. mj times it like normal code; MJ Pages (`mj lab`, `src/lab/pages.ts`) measures on the watch whether it's charged and what building a 1,000-number table costs from normal against extended code, cold and warm (`fixtures/extcode`). `Simulator.heapWalk(bytesByRoot)` splits the heap by root (module members, the view's fields down to `view.mGame.mSec`, timers, the stack).
- **Hidden members.** Reading, writing or calling another object's `hidden` (or `protected`) member from outside its class and subclasses stops the app with Symbol Not Found, as it stopped WD Bench on the fenix 9 Pro (the compiler only refuses it when it knows the object's class). mj's VM does the same, and `mj lint` reports it (`hidden-member`): an error when no class declares the name publicly, and one info line listing the names that are hidden in one class and public in another, since lint can't tell which object a read gets.
- **Which member a name finds.** Checked in Garmin's simulator only, not on a watch (`fixtures/initorder`). What counts is the object whose method is running, so a class's own static functions can't read its `hidden` members either. Where a subclass redeclares a public member as `protected`, code that can't see the new one gets the parent's, and the two hold separate values. Writing to a `const` through an untyped variable is Symbol Not Found. A static function called through a subclass can't find its own class's static variables by bare name.
- **Start-up order.** Global variables are set at launch. A module's are set when something first uses the module or a name search passes through it, and a class's static variables when a name is first looked for among them, which making an object doesn't do. An initialiser therefore costs its time in whichever callback uses the module first. This order is from Garmin's simulator (`fixtures/initorder`) and hasn't been checked on a watch.
- **Argument counts.** A Toybox function called with more or fewer arguments than the SDK declares stops the app with Too Many or Not Enough Arguments Error, even when the missing argument may be null. `Communications.disableConnection()` stopped an app this way on the fenix 9 Pro, and 18 such calls give the same error in Garmin's simulator, including `sort()`, `substring(1)`, `println()` and a three-argument `drawBitmap2`. The compiler refuses a wrong count only with type checking on. mj's VM raises the same error, and `mj lint` reports every call whose target it can tell (`arity`), including ones in code mj never runs, such as `onStop`. `test/api-match.test.ts` keeps mj's natives to the functions the SDK declares, each with its argument count.
- **Images in storage.** `Application.Storage` takes a loaded bitmap, alone or in an array or dictionary, and gives a `BitmapReference` back, also after a relaunch. It refuses every `BufferedBitmap`, even one made from a resource. The fenix 9 Pro (firmware 8.26) and Garmin's simulator (SDK 9.3) gave the same answers to all 13 cases in `fixtures/stored-images`, before and after a relaunch. Scan results and watch face config ids are taken because Garmin's docs list them. What an image takes of the storage limit is an assumption: its pixels, unpacked.
- **Permissions.** Calls to Sensor and Audio without the manifest permission crash, and `mj lint` reports the missing permission. The first expanded probe lacked `AudioOutput`, and Garmin's simulator crashed on it.
- **Other devices.** `--device ID` takes any SDK device id. Screen, colours, fonts (both TTF and `.cft` bitmap fonts) and memory come from the SDK's device folder. The [measured watches](../profiles/README.md) have their own costs. Every other device borrows the 9 Pro's, and the sim warns and labels `perf` (`costsFrom`). On the fenix 8 43mm, `mj diff` matches Garmin's simulator line for line on the semantics and basic fixtures. A 64-colour watch such as the fenix 7X refuses a `BufferedBitmap` deeper than 8 bits, in Garmin's simulator and here, and the compiler ignores `packingFormat="png"` for it with a warning. Images can still be see-through: a normal bitmap made from a PNG with alpha keeps four levels of it (0, 1/3, 2/3 and 1), and `drawBitmap2` draws it. An image given its own `<palette>` works only with `drawBitmap`. On 15 of MJ Probe's look pages, at most 0.1% of pixels differ from the fenix 7X's own screenshots (firmware 22.06).
- **Pixels.** Close but not identical. Text uses the same TTF fonts and runs their hinting programs, as the watch does, so flat tops and feet fill whole rows: nine "Seam"s in the three smallest fonts differ from the fenix 9 Pro (firmware 8.26) in 20 pixels together. On FontSheet's 8 pages, 52 texts in every system font, with accents and in 12 vector faces differ in 525 pixels together, none by more than 99 of 255. Latin letters in the Arabic, Hebrew and Armenian faces, and `BionicSemiBold`, need fonts that Garmin's files leave out, so they look different and are up to 10 px narrower over 19 letters. Right-to-left text follows the watch's order and joins Arabic letters, but in turned and curved text that isn't measured. Turned and curved text isn't hinted, on the watch or in mj. Font heights match Garmin's simulator within 1 px. The width of "SCORE 1234" is the same as on the fenix 9 Pro (firmware 8.26) in all 9 system fonts tried, to the pixel. `drawAngledText` and `drawRadialText` place each letter where the fenix 9 Pro does (firmware 8.26): on the 7 pages of MJ Turned Text (`mj lab`), 2 to 5% of the ink is in another 12-pixel square. Garmin's simulator (SDK 9.3) puts the letters in the same places on 12 pages, but shades them 10 to 23% heavier than the watch. Curved text with a radius of a few pixels, where the letters pile up, still differs from Garmin's simulator.

### Where the watch and Garmin's simulator differ

This simulator follows the watch. Where Garmin's simulator does something else, the case is listed here, and the simulator adds a `watch-vs-garmin` warning the first time an app hits it, saying where. `mj diff` and `mj fuzz` count these lines as known rather than as new differences.

| Case | Watch (and this simulator) | Garmin's simulator | Seen in |
|---|---|---|---|
| `pushView` then `popView` in one callback | the view underneath gets `onHide` and stays hidden: no `onUpdate` until the next transition | shows it again, twice | MJ Life |
| Number shifted by a count outside 0..31 (`x << 32`, `x << -7`) | the count's low byte is used: 32..255 shift everything out (0, or -1 for a negative `>>`) | the count is masked to 0..31 | fuzz stage |
| Long `<<` or `>>` by a count outside 0..63, firmware 8.26 | the count's low byte read as signed; a negative one shifts the other way, `<<` becoming `>>>` (`5l >> -1` is 10, `-5l << -1` is 0x7FFFFFFFFFFFFFFD, `5l << 255` is 2) | the count is masked to 0..63 | fuzz stage (58 results changed from 7.22) |
| Long `<<` by a count outside 0..63, firmware 7.22 and older | a 64-bit shift by the count's low byte (64..255 give 0, 256 shifts by 0) | the count is masked to 0..63 | fuzz stage (288 shifts) |
| Long `>>` by a count outside 0..63, firmware 7.22 and older | two 32-bit halves, a shortcut when the top half is 0, and a signed `n < 32` test (`Long.MIN >> -7` is -4294967296, `Long.MIN >> 256` is 0x80000000FFFFFFFF) | the count is masked to 0..63 | fuzz stage |
| A letter a number font doesn't have (`"M"` in `FONT_NUMBER_MILD`), fenix 7X | as wide as a space, 12 px | as wide as the font's empty box, 32 px | MJ Pages' font sheet |
| A line break in `drawAngledText` or `drawRadialText` | a space: the text stays on one line | no space in angled text, and uneven gaps in curved text | MJ Turned Text, firmware 8.26 |
| `Long.abs()` of a value of 2^31 or more | works on the low 32 bits only: `2147483648l.abs()` is -2147483648, `Long.MIN.abs()` 0, `(-Long.MAX).abs()` 1 | right | fuzz stage |
| A Double (or Float) to 64 bits: `toLong()`, `format("%d")`, `%x`, `%u` | an unsigned conversion of the size that saturates at 2^64 - 1, negated for a negative value: `1e19` is 1e19 - 2^64, `1e300` and `inf` are -1, `-inf` is 1 | saturates at the signed range | fuzz stage |
| A Float or Double of 2^31 or more to a Number: `toNumber()`, a Float's `format("%d")` | saturates: `1e10` is 2147483647 | the same on an ARM Mac; -2147483648 on an Intel or AMD computer | `fixtures/semantics` |
| NaN to a whole number, from a Float or a Double: `toNumber()`, `toLong()` and `format` with `%d`, `%x` or `%u` | 0 | on an Intel or AMD computer the lowest value: -2147483648, or -9223372036854775808 for `toLong()` | fuzz stage, firmware 8.26 |
| NaN as text, from `inf - inf`, `inf * 0.0`, `inf / inf`, `Math.sqrt(-2.5d)` or `Math.pow(-1.0, 3.14159)` | `nan` | `-nan` on an Intel or AMD computer | fuzz stage, firmware 8.26 |
| `hashCode()` of a NaN Float, from `Math.ln`, `Math.sqrt` or `Math.pow` of a negative number | 2143289344 | -4194304 on an Intel or AMD computer | fuzz stage, firmware 8.26 |
| A push, switch or pop in the `onHide`, `onLayout`, `onShow` or first `onUpdate` of another one | runs after the first `onUpdate`, or after a third if asked for in `onLayout`, and the view it shows gets three | waits for two `onUpdate`s, and the view it shows gets two | MJ Life, firmware 8.26 |
| `"0x"` and `"0x.8"` through `toNumberWithBase(16)` or `toLongWithBase(0)` | `null` | 0 | fuzz stage, firmware 8.26 |
| Base64 without its padding, with a space, or with `-` or `_`, through `StringUtil.convertEncodedString` | throws `InvalidValueException`, "Invalid base64 input" | reads what it can | fuzz stage, firmware 8.26 |
| A `format` more than 63 characters wide, such as `%080d` or `%080.3f` | all 80 characters | cut at 63 | fuzz stage and MJ Limits, firmware 8.26 |
| The last digit of `Math.atan`, `atan2`, `tan` and `asin`, in 4 of the 120 `Math` cases tried. mj follows Garmin's simulator for `atan` and `atan2` | one lower or higher | | fuzz stage, firmware 8.26 |
| The width of a letter in the number fonts, and of a few letters elsewhere | rounded to the nearest pixel | often 1 px wider or narrower | `fixtures/api-calls` |
| The order in which `Array.sort` calls a comparator | the same as Garmin's simulator on Linux, for one list of 8 | another order on macOS, with the same result | `fixtures/api-calls` and MJ Limits, firmware 8.26 |

### The view lifecycle

As MJ Life measured it on the watch (`src/sim/sim.ts`, `runTransitions`):

- **Queued:** `pushView`, `popView` and `switchToView` queue up during a callback and run together after it, in order.
- **Push or switch:** the view on screen gets `onHide` straight away, and the new view is marked to show. A switch replaces the top of the stack.
- **Pop:** the popped view gets `onHide` if it was on screen, and the view below is marked to show. Popping a view that was pushed but never shown just cancels it, so nothing is marked and the view underneath stays hidden.
- **Shown:** after the queue, only the marked view is shown. It gets `onLayout` if it is new to the stack (pushed or switched in), then `onShow`, then two `onUpdate`s. Views pushed and covered in the same callback get neither until they are uncovered.
- **Hidden views don't draw:** `requestUpdate` does nothing while no view is on screen.
- **Updates coalesce:** three `requestUpdate`s in one callback give one `onUpdate`.

`mj fuzz app` found these in Garmin's simulator, and MJ Life then measured them on the watch (firmware 8.26, build 58ee372958):

- **Covered before it was shown:** such a view gets its `onLayout` when the view above it is popped.
- **Asked for while showing:** `requestUpdate` in the `onHide`, `onLayout`, `onShow` or first `onUpdate` of a transition adds a third `onUpdate`. The first `onUpdate` case is from Garmin's simulator only. So is `requestUpdate` in the same callback as the `pushView`: it gave a third in 11 of 30 runs there, a race, and mj always gives two.
- **A transition inside a transition:** the watch and Garmin's simulator differ, see the table above.
- **After `System.exit()`** the app gets `onStop` and nothing else: no line after the call, no timer that was due, no view change it had asked for, and no `onHide` for the view on screen. The fenix 9 Pro (firmware 8.26) also ran `onStop` without the next line or an `onHide`. The timer and the view change are from Garmin's simulator (SDK 9.3).
- **An app's first view** gets one `onUpdate` on the watch. Garmin's simulator gives it two.

### Other people's apps

Running three of the author's larger projects (warpy-wamc, a WebAssembly interpreter; Ortho3D, a textured-quad 3D engine with six apps; monkey-react, React compiled to Monkey C, eleven apps) turned up simulator gaps, now fixed. The fixes:

- static functions on classes (`Foo.bar()`, and a static calling another by bare name)
- `new Method(obj, :name)`
- a bare `x = v` in a method writing an enclosing module's or global variable (the compiler emits `self.x = v`)
- growable ByteArrays (`add`, `addAll`, plus `reverse`, `equals`)
- `Toybox.StringUtil` (`convertEncodedString` for base64/hex/bytes, `encodeBase64`, `utf8ArrayToString`, `charArrayToString`)
- `BitmapTexture.setOffset`
- the `WatchUi.Bitmap`, `TextArea`, `Selectable` and `Button` drawables, with Drawable fields (`locX`, `width`...)
- `mj build --typecheck 0` for older projects

Resource bitmaps now count toward the graphics pool rather than the app heap, as on the watch. That stopped false Out Of Memory errors, and the probe's start-up memory came out at 105 KB here against 120 KB on the watch, down from 239 KB.

What they showed in November 2026, against a watch on firmware 6.74 and with the timings mj had then:

- wamc's FizzBuzz takes 21.7 s of watch time here and 22.9 s on the watch (0.95×). A quarter of it is one debug `println` left outside `if (TRACE)` in `do_call`.
- Ortho3D's PolygonBench, 25 to 150 triangles per frame: within 1–4% of the watch at every count (for example 27.0 against 27.5 ms at 50, and 81.1 against 80.2 ms at 150). These are predictions made before the watch ran it.
- Ortho3D's Sniper, TrisModels and udoom call `drawBitmap2` on 8-bit paletted resources, so the simulator predicted crashes. udoom crashed on the watch at the predicted line, UDoomView.mc:906, with the same three-frame stack. A paletted resource is fine as a `BitmapTexture`: the probe filled with one, and udoom built its sky texture from one.
- monkey-react's frames are 80–90% `println`.

`println` costs about 6 ms when the app's log file (`GARMIN/Apps/LOGS/<APP>.TXT`) exists (firmware 8.26), and about 2 ms when it doesn't (MJ Print, firmware 6.74). `mj device push` creates the log file, so the simulator assumes it; `--no-log-file` times a released app instead.

**API calls.** `fixtures/api-calls` holds about 1,900 calls to the functions mj supports, many with wrong arguments, and what Garmin's simulator answered to each (SDK 9.3, fenix 9 Pro). `bun tools/api-calls.ts` compares mj with them. Each answer that differs is listed there with the reason, and one that starts with "mj gap" is a mistake still to fix (none at the moment).

**Language edge cases.** `fixtures/semantics` runs edge cases, many taken from the Connect IQ docs, and compares each line with Garmin's simulator. Fixing the misses changed:

- `substring` with negative or reversed indices
- `toNumber` overflow (null)
- `toNumberWithBase` with base 0 (prefix detection) and 2–36
- `Number.equals` (type-strict)
- `sort` of mixed types (a catchable `UnexpectedTypeException`)
- `weak()` on Numbers and Strings (returns the value)
- `ByteArray.add` range and type checks
- `AffineTransform.invert`/`setMatrix` errors
- `drawBitmap2` source rectangles outside the bitmap (`InvalidValueException`)
- `Selectable.setState` with an unknown state

The test suite checks every line (356 in December 2026).

### The SDK's sample apps

`bun tools/sweep-samples.ts` builds every sample in the Connect IQ SDK (43), runs each for 4 s with a few button presses, and saves a screenshot to `out/visuals/sdk/`. `--root DIR` does the same for every project under DIR, building in place, with type checks off if the strict build fails.

- 41 build. AnimationWatchFace needs a Monkey Motion mapping for this part number. Attention names a device the SDK no longer knows.
- All 41 run without a crash (15 at first).
- The sweep fixed these gaps:
  - app property defaults from `properties.xml` (the PRG's SETTINGS section)
  - Storage keys of every allowed type
  - `Rez.Strings[:id]`
  - `Graphics.getVectorFont`, using the TTFs in the shared Fonts folder
  - `Drawable.isVisible`, `Bitmap.getDimensions`, `DeviceSettings.inputButtons`
  - stand-in classes for unsimulated APIs, so subclasses can call `Super.initialize()`
  - ActivityMonitor, UserProfile and SensorHistory with made-up data (warned) that a run can set ([watch state](scripting.md#watch-state))
- **Background** runs its service for temporal events, steps, bedtime, wake time, finished activities and phone messages.
  - Communications, with no phone unless `--phone` or `--web` connects one, and LTE with `--lte` (see "Web requests and the phone")
  - Audio.Capture from a WAV file, StreamingAudioSource and DynamicAudioSource (see "Microphone and streamed audio")
  - Cryptography's `Hash`, `HashBasedMessageAuthenticationCode`, AES `Cipher` (ECB and CBC) and `randomBytes`, matched line for line against Garmin's simulator in `fixtures/semantics`. A CBC `Cipher` starts from its IV on every `encrypt` and `decrypt` call. `Cipher` and `HashBasedMessageAuthenticationCode` copy their key and IV, and the second takes SHA-256 only. `randomBytes` is deterministic, so replays and checkpoints see the same bytes, except that each `--wall-clock` run gets its own random seed, so two such runs never repeat nonces. `KeyPair`, `createPublicKey` and `KeyAgreement` do ECDH on secp256r1 and secp224r1 with Garmin's byte order: every key and secret is little-endian, and a public key is X then Y. Their costs are estimates until MJ Probe's `crypto.*` tests run on the watch.
  - `ScanCode.createQrCodeImage`. The code scans, but its module size and quiet zone are mj's guess (warned).
  - `DeviceSettings.connectionInfo` (Bluetooth connected only with a phone, Wi-Fi never)
  - `Graphics.getFontAscent`/`getFontDescent` and `Duration.divide`/`multiply`
  - the default `View.onUpdate` clearing the screen before it draws the layout. Without the clear, pages drew on top of each other.
  - `Math.FirFilter` and `IirFilter`, matched against Garmin's simulator in `fixtures/semantics`, down to its crashes: the first `apply` passes its first taps−1 samples through, the output is a 32-bit Float, and a first call with fewer samples than that makes the next one fail. Long and Double samples crash Garmin's filter once they become history, so the simulator warns. Their costs are estimates until MJ Probe's `math.fir*` tests run on the watch. `Math.mean`, `variance` and `stdev` return Doubles, and `variance` and `stdev` divide by n−1, as Garmin's do.
  - `WatchUi.ViewLoop`, and `Picker` drawing itself when the app doesn't (title, one column per pattern entry, arrows round the focused one)
  - `WatchUi.Confirmation`, drawn as its message with Yes and No. Their places follow Garmin's device files; the look isn't compared with a watch.
  - `Application.WatchFaceConfig` from the PRG's watch face table, with Garmin's checks and messages; a run can edit the settings ([watch state](scripting.md#watch-state))
  - `ActivityRecording` sessions, laps, timer events and fields, whose [FIT file](scripting.md#recorded-activities) follows the one Garmin's simulator writes; `SensorLogging`, which only counts samples (warned); `DataField.createField` and `getBackgroundColor` (black)
  - ANT channels between the watches of one run ([two watches over ANT](scripting.md#two-watches-over-ant)). GenericChannelBurst, MO2Display and MoxyField start, but hear no sensor.

**The author's own projects (backup, 71 projects).** 36 build and 25 run without a crash. The rest are build problems in the projects themselves:
- launcher icons missing in unbuilt sources
- variables defined twice
- a Monkey Motion mapping
- library barrels that aren't apps

That sweep fixed these simulator gaps:
- static variable initialisers (`static var x = new Foo()`), which had never run
- Rez modules initialising before global variables that read resource ids
- a module member found in an enclosing module (`Gregorian.FORMAT_SHORT` is `Toybox.Time`'s)
- `Toybox.Lang` classes by bare name (`new Exception()`)
- every Toybox enum constant defined at run time with its value, from `api.mir`
- `ByteArray.decodeNumber`/`encodeNumber`
- `BitmapTexture` from a resource id, and `BufferedBitmapReference.getWidth`/`getHeight`

GameboyMC stops at its own check: its saved state is for a different ROM than the one in its resources.

### Fuzzing against Garmin's simulator: `mj fuzz`

`mj fuzz [--seed N] [--rounds R] [--cases C]` writes programs of random, mostly well-typed Monkey C expressions: numbers, Longs, Floats, Doubles, Chars, strings, arrays, dictionaries, conversions, random `format` specs over edge values, awkward text to numbers, `ByteArray`, `sort`, `StringUtil`, dates and times, `Lang.format` and `Math`. Each case prints `#i <type> <value>` or the exception it threw. The same PRG runs in Garmin's simulator and here, and every case is compared. Garmin's simulator is the reference for language behaviour, not timing. Cases this simulator finds fatal run one per program, where both sides must crash the same way. A mismatch is shrunk to the smallest part of the expression that still differs, and saved to `out/fuzz/<seed>/findings.json`. A round of 250 cases takes about 30 s, almost all of it in Garmin's simulator. A lock (`~/.monkeyjump/garmin.lock`, shared by every checkout and worktree) keeps `mj fuzz`, `mj diff` and `mj lab` from using Garmin's simulator at the same time.

What it found and fixed, each confirmed in Garmin's simulator (SDK 9.3):

- **Operators on the wrong types throw a catchable `UnexpectedTypeException`**, with a message such as "Expected Number/Float/Long/Double, given null/String". The two types are listed by Connect IQ's type number, not operand order. `+` and comparisons take Number/Float/Long/Double/Char, `-` `*` `/` take Number/Float/Long/Double, `%` `<<` `>>` `^` take Number/Long (so `Float % Float` and `true ^ true` throw), and `&` `|` `!` take Number/Boolean/Long. An index of the wrong type, `null[0]`, `new` on something that isn't a class and `new [null]` throw it too. `new [2.5]` has 2 elements, and `new [-1]` is a fatal Invalid Value.
- **A ByteArray element** takes a whole Number from -128 to 255 or a Char up to 127. `b[0] = 300` throws a `ValueOutOfBoundsException`, and `b[0] = 3.7` an `UnexpectedTypeException`.
- **A Char mixes only in `+`, with a Number or Long**: `'a' + 1` is a Char and `'a' + 'a'` is the String `"aa"`. A Char compares only with a Number or Char.
- **A negative Long as a variable's starting value reads back 2^32 too high.** `var x = -5l;` is 4294967291, in a module or a class. A `const` is right, and so is a value below -2^31. mj does the same as Garmin's simulator; no watch has been checked.
- **A Number with a Float** is rounded to a Float first, in `+ - * /` and every comparison, so above 2^24 it loses its last digits: `16777217 == 16777216.0` is true, and an epoch second minus a Float is up to 64 seconds out.
- **A Long with a Float gives a Double**, and compares as one. Dividing anything by any zero, `0.0` included, is a fatal Invalid Value.
- **NaN:** `NaN == NaN` is false, but `NaN <= x` and `NaN >= x` are true, and `NaN.equals(NaN)` is true.
- **Dictionary order** is Garmin's hash table:
  - a main table indexed by `(hash >>> 0) % size`, with colliding keys in an overflow area read after it, each in the lowest free spot and chained to its slot in arrival order
  - removing a slot's key moves the first key of its chain into the slot
  - sizes 5, 11, 19, 37, 67, 131, 283 and 521: `put` grows to the next size when one more key would pass 90% full, and `remove` shrinks to the one before when the table is at most 40% full, both before looking the key up (so `put` of a key already there, or `remove` of a missing one, can reorder)
  - a literal of k entries starts at the first size above k
- **A null Dictionary key** is a fatal Unexpected Type Error in `d[null]`, `get`, `hasKey`, `put` and `remove`.
- **Objects as Dictionary keys** are found by identity, unless their class has a public `hashCode` and a public `equals`, its own or inherited. Then Garmin calls `hashCode`, and the key asked for gets `equals` for each such key in the same slot. An equal key replaces the stored one. The two are called again when the table grows or shrinks and when the Dictionary is printed, so a key changed while it is stored gets lost. With `hashCode` alone, keys keep to identity but sit in that hash's order.
- **Hashes:** a String hashes as `h = h * 997 + byte` over its UTF-8 bytes read as signed chars, then `h + (h >>> 5)`. A Float's hash is its bits. Longs, Doubles, Arrays and Dictionaries hash by heap handle, so their order in a Dictionary isn't reproducible.
- **Number printing:**
  - `%f` rounds ties to even from the exact binary value (123456.789 as a Float prints `123456.789062`)
  - `-0.0` keeps its sign; `nan` and `inf` print in lowercase, or in capitals under `%G`/`%E`
  - `%g` is C's (`2.14748e+09`)
  - a Float converts through 32 bits and a Double through 64, saturating (`inf.format("%d")` is `2147483647`)
  - a Float's or Double's `format` and `toString` cut at 63 characters
- **`format`:**
  - `Number.format` rejects the `-`, space and `#` flags, `%s`, `%c`, `%%` and a bare `%`, all as a fatal Invalid Value
  - Numbers, Longs, Floats and Doubles take a lone conversion only (`"x%dy"` and `"%d "` are fatal)
  - every other value has a two-argument `format(fmt, params)`, so `'a'.format("%d")` is a Not Enough Arguments Error
  - `Lang.format` with a missing `$n$` is Array Out Of Bounds, `$$` prints a `$`, and any other `$` outside a `$n$` is a fatal Invalid Value
- **`||` on objects:** `a || b` skips `b` only when `a` is a true Boolean, Number or Long. For anything else, a Float, String or object included, `b` still runs, though `if (a)` counts as true.
- **Equality:** `method(:f) == method(:f)` is false, because each call makes a new Method. An Array's `indexOf`, `remove` and `removeAll` compare as `equals()` does, so `[65l].indexOf(65)` is -1, and they call the `equals()` of the object you look for. `'A' == 65` is true, `'A'.equals(65)` false. A Boolean compares by the 32 bits a value is stored in, so `true == 1` and `false == 0.0` are true, `true == 1.0` and `true == 1l` false.
- **Text to a Float or Double** reads hexadecimal too (`"0x1F".toFloat()` is 31), and a value too big for the type gives null. Only `toDouble()` accepts `inf` and `nan`.
- **`hashCode()`** of an Array, Dictionary, Long or Double belongs to that object, so two equal Longs have different ones. mj's numbers aren't Garmin's.
- **Weak references** expire as soon as nothing holds the object. A circle of objects never lets go, so weak references into one stay alive. mj works this out from what it can reach whenever an app asks.
- **`String.compareTo`** gives the difference between the first two bytes that differ, not just -1, 0 or 1.
- **`sort(null)`** compares with `compareTo`: Numbers, Longs, Floats, Doubles, Chars and Booleans mix, a Number and a Float compare as Floats, a Long and a Float as Doubles, and `nan` comes last. A String with anything else throws. A comparator sees the same pairs in the same order as in Garmin's simulator. Its answer is cut to a whole Number first, so `return a - b;` counts 1.2 and 1.9 as equal and leaves Floats less than 1 apart unsorted. An answer that isn't a number throws an `UnexpectedTypeException`. A class's own `compareTo` works the same way.
- **`Math`** gives a Double when any argument is a Long or a Double, and a Float otherwise. `floor`, `ceil` and `round` give a Number for a Number and a Long for a Long. `round` adds 0.5 in the value's own type and rounds down, so `-2.5` gives -2 and the Float 8388609 gives 8388610. `atan` and `atan2` match to the last digit. `cos`, `tan`, `asin` and `acos` were one last digit off in 9 of 240 random cases, and in 5 of 40 on the watch.
- **`encodeNumber` and `decodeNumber`** convert through 32 bits, or 64 for `NUMBER_FORMAT_UINT32`, and take Booleans but not Chars. A bad offset, endianness or format is an `InvalidValueException`.
- **`StringUtil`** rejects text that isn't UTF-8 with an `InvalidValueException`, and text stops at a zero byte. Garmin's simulator skips Base64 characters it doesn't know; the watch throws (see the table above).
- **`Gregorian.moment`** takes a missing part from `Time.today()`, as the docs say, and a date or time that doesn't exist, such as hour 24 or minute 60, is a fatal Invalid Value. Times are 32-bit: `utcInfo` reads them as unsigned, so 1 second before 1970 is in 2106. `Gregorian.duration` keeps a Float's fraction.
- **`object[:name]`** reads and writes a variable of an object or of one of the app's modules. Reading a function that way is a fatal Unexpected Type Error, and a class or a Toybox module throws an `UnexpectedTypeException`.
- **`null`:** `null has :x` is fatal, and a method call on `null` is a Null Reference Error.
- **Small ones:** `Long.abs()` of the minimum stays negative, `Float.toNumber()` saturates, only a Number has `toChar()`, `Symbol.toString()` is the name, `toUpper()` and `toLower()` turn one character into one, so `"straße"` becomes `"STRAẞE"`, and `Char 0` prints as nothing. A Char that isn't a Unicode character prints as `\ufffd`, and `StringUtil.charArrayToString` fails on one.

`mj fuzz app [--seed N] [--rounds R] [--episodes E]` does the same for what an app does over time: random runs of pushing, switching and popping views, starting and stopping timers, and reading and writing `Storage`, with everything the app saw compared line by line. It doesn't cover drawing calls, because Connect IQ can't read a pixel back. `fixtures/contracts` checks what the drawing calls accept.

**`==` on Strings compares references**, on the watch and in Garmin's simulator, and this simulator does the same (Monkey C Strings are boxed JS Strings here, so each has an identity):

- **A new String each time:** every run of a string literal (a `const` string too), every concatenation (`s + ""` included), `substring` (even of the whole string), `toUpper` and `toLower`, a number's `toString()`, `format` and `Lang.format`. So `"ab" == "ab"` is false, and so is `s == "ab"`.
- **The same String:** a copied variable, an element read back from an Array or Dictionary, `s.toString()`, a global, `keys()`, and two equal strings inside one constant array (`["ab", "ab"]`).
- **By text:** `.equals()`, `indexOf`, and Dictionary keys, so `{"ab" => 1}["ab"]` finds the entry.

When `==` is false for two Strings with the same text, the simulator warns that `.equals()` was probably meant.

## App size and the store

Newer watches give all apps from the Connect IQ store one fixed space, `maxPrgFilespace` in Garmin's device file: 64 MB on a fenix 9 Pro. What counts is the unpacked PRG, not the compressed `.iq` you upload.

- **`mj build`, `mj lint`, `mj check` and `mj device push`** report `store-size`: a warning when the build takes more than half of that space (32 MB on a fenix 9 Pro), and a stronger one when it is over it. Older watches list no size, so mj doesn't check them.
- **`mj device push` and `mj device installed`** add `storeSpace` when the apps on the watch total more than that. Copies over USB can go past the limit, and the store then has no room left.

On a fenix 9 Pro with firmware 8.26 and 210 MB copied on, the phone showed 0 MB available and store installs stayed queued. With all but two small apps deleted it showed 60 MB. That the store refuses a single app over 64 MB follows from the device file and hasn't been tried.

## Measuring the real watch: `mj probe`

The probe is a Connect IQ app generated from `src/probe/suites.ts`. It measures the watch and writes the results into `profiles/fenix9pro51mm.json`, which the simulator loads.

1. `mj probe push` builds MJ Probe, installs it over MTP, checks the copy byte for byte, and creates `LOGS/MJPROBE.TXT` so println output is kept.
2. On the watch, open **MJ Probe**. It starts by itself after 5 s and takes about two minutes. It beeps a few times, vibrates twice and ends with eight test cards.
3. Plug in and run `mj probe read`. `mj probe compare` then lists watch against simulator, test by test, and marks anything more than 1.5× off.

`probe read` only fits a run that reached `#I done` (`--partial` overrides) and ignores loop rows timed under 20 ms. After a firmware update it refuses `--partial` and lists the profile keys the run didn't measure again: they keep the old firmware's numbers, and the profile marks each with `olderFirmware` until a later run replaces it. [profiles/README.md](../profiles/README.md) explains every field. Without a log path it pulls `MJPROBE.TXT` from the watch and stops if that fails, rather than fitting an older copy. Each build prints a build id in its `#I start` line. `probe push` keeps a copy of what it pushed in `out/probe-pushed/`, and `read` fits against whichever local build matches the log (or `--prg <file>`). `probe build` compiles into `probe/bin/stage/` and only replaces `MJProbe.prg` once the build passes the simulator's watchdog check.

What it measures:

| Suite | Tests |
| --- | --- |
| Timing loops (about 700) | bytecode by opcode class (locals, fields, module vars, arrays, dicts, calls, `new`, string concat, Long/Double maths); every Dc call at several sizes, with and without anti-aliasing, alpha, textures, clipping and blend modes; resource vs buffered bitmaps; `drawBitmap2` with transform, tint, bilinear and sub-rects (sprite-stack slices); 2× and 3× upscales; cached text bitmaps vs `drawText`; drawing into a BufferedBitmap; system calls (sensors, storage, clock, `loadResource`, println) |
| One-off | memory per object, array slot, string, dict entry and Long; font heights and widths for every font; `getTimer` resolution; `Sensor.getInfo` with sensors on and off; tone and vibrate blocking, back-to-back tones; storage of large and non-serialisable values; number formatting edge cases |
| Async | 50 ms and 10 ms timers, a one-shot timer, timers while the CPU is busy, `requestUpdate` latency, chained-frame rate (empty and with drawing), sensor listener batches, period 0, a second listener; WAV effect start cost and state callbacks; music start, resume mid-file, how much playback slows bytecode, stop |
| Cards (8) | anti-aliasing, alpha, texture anchoring, `drawBitmap2` options, blend modes, fonts, shapes, clip and justification. `mj probe cards` renders the same cards here (`out/cards/`) to compare with a photo of the watch |

**Watchdog safety.** `mj probe build` runs the probe in monkeyjump first, counts bytecodes per loop pass, caps every loop at 60,000 bytecodes and rebuilds. It refuses to build if any callback goes over 40% of the 240,000 limit; the current worst is 27%. The probe also ran to completion in Garmin's simulator. Before each step the probe saves the step's name. If a step hangs or crashes the watch, the next launch logs `#X <step> CRASHED` and skips it.

**Crash tests, by hand: MJ Risk.** `mj probe risky push` installs a second app for tests that are meant to crash: the watchdog limit (growing loops, one per callback), the timer limit, stack depth, the memory ceiling, and `audioBurst`: about 25 minutes of sound effects, cut in at 2 to 20 a second, with and without `stop()` first and heavy `drawBitmap2` frames, plus music restarted at an offset and a silent keep-awake clip. The sounds are generated, so it needs no files. To chase a crash with an app's own sounds, set `MJ_RISK_AUDIO_DIR` to a folder with `ds*.wav` clips, `music.wav` and `silence.wav`, such as WristDoom's `gen/resources/audio` (they stay out of git). The log records which it played, and `read-risky` reports `generated` and `supplied` sounds separately, since surviving one doesn't clear the other. After a crash it carries on from the setting after the one that crashed. Run it only when a crash is fine. Each test starts on START and logs every step before taking it. After a crash, reopen MJ Risk; it records the crash and offers the next test. DOWN resets the list. Then `mj probe read-risky` turns the last good step into limits in the profile.

The fit (`src/probe/fit.ts`) separates bytecode cost by opcode class with a non-negative least-squares fit over the pure-bytecode tests, weighted by relative error. Each test's bytecodes are counted by running the same probe here, over the timed region only (first to last `getTimer()`), so setup and loop exit don't skew slow, few-pass tests. A draw call's native cost is what's left after subtracting its bytecode.

**Which watch and firmware.** Every timing mj prints names the watch and firmware it was measured on: `mj run`, `perf`, `prof`, `profile`, `doctor`, and `timingsFrom` in their JSON. Whenever `mj device` or `mj lab` reaches a watch, it also reads the firmware the watch has now and remembers it in `~/.monkeyjump/watch-firmware.json`. If that isn't the firmware the timings come from, those commands print `OLD TIMINGS` with the commands that measure again, until the new run is read. Pulled logs get a `watch.json` beside them with the device and firmware.

### What the probe runs found

Times are from MJ Probe build 979894c390 on firmware 8.26, December 2026, unless the line says otherwise. [WATCH-PERF.md](../WATCH-PERF.md) has the drawing results, and `mj profile` prints every cost.

- **Code.** One simple bytecode costs about 0.7 µs, an array access 9, a field access 12 and a string concatenation 49. A function call costs about 20 µs, and its arguments are nearly free. Long and Double arithmetic costs about 25 µs extra per operation. Float costs the same as Integer.
- **Array literals.** A constant literal such as `[100, 300]` copies a stored array and costs about 25 µs.
- **Slow calls.** `Sensor.getInfo()` takes 91 ms, `System.getDeviceSettings()` 22 ms, `Storage.setValue` 19 ms and `System.getSystemStats()` 4 ms. `Storage.getValue` takes 10 ms for a short string. `Attention.vibrate` takes 5 to 7 ms, though MJ Probe's two calls took 20 and 23. Joining byte arrays takes about 2 ms for each 40,000 bytes, and turning 40,000 bytes into Base64 4.6 ms. `Graphics.fitTextToArea` takes about 2.7 ms for 43 characters, and `getVectorFont` 0.32 ms.
- **Text from a long list takes seconds.** `String.join` of 1,000 strings takes 1.8 s, and `toString()` of 1,000 elements 1.8 s for an array, 1.2 s for a ByteArray and 3.7 s for a dictionary. The time grows with the square of the length: 100 strings join in about 21 ms. Until 2026-12-28 mj charged these as a plain call, 9 µs. Past 1,000 items mj carries the curve on and prints an `untimed` warning. It also charges a list that `println`, `+` or `Lang.format` turns into text, though the watch only timed `toString()` itself.
- **Data from the system.** `Weather.getCurrentConditions` takes 15 ms, the hourly forecast 11 and the daily 8. `UserProfile.getUserActivityHistory` takes 18 ms, `ActivityMonitor.getHistory` 3.5 and `ActivityMonitor.getInfo` 1.7. Read them when they change, not in each frame.
- **Measuring text costs per character.** `Dc.getTextWidthInPixels` and `getTextDimensions` take about 0.19 ms and 18 µs a character, so 0.4 ms for 10. On a buffer's `Dc` these two, `setColor`, `setClip`, `clearClip` and `setAntiAlias` each take about 0.24 ms more once the buffer is bigger than 64×64.
- **Sensor batches come early.** With a `:period` of 1 s, `Sensor.registerSensorDataListener` calls back every 978 ms with 25 samples at 25 Hz: 31 batches in 30.3 s, twice over. mj does the same.
- **How well MJ Calls' costs fit.** Of its 374 rows, mj is within 25% of the watch on 367, and half are within 2%. The worst are SHA-1 and SHA-256 of 1,024 bytes, where mj says 0.18 ms and the watch 0.28 to 0.29, and `fillCircle` into a buffer, 1.5 times too dear in that app.
- **One Storage value holds 32 KB.** `Storage.setValue` ends the app with Out Of Memory, which no `catch` stops, once a value takes more than 32,767 bytes as stored. A Number takes 5 bytes there, a Boolean 2, a Long 9, a ByteArray 5 more than its length, an array or dictionary 5 and what it holds, and a String 5 plus, once for each different text, its UTF-8 bytes and 3. So 6,550 Numbers fit. mj does the same: found in Garmin's simulator (SDK 9.3) to the byte, not tried on the watch. mj measures `Background.exit`'s data the same way and refuses more than Garmin's documented 8 KB, though Garmin's simulator took 22 KB.
- **Calls nobody has timed.** mj charges those as a plain call, about 9 µs. When one works through 1,000 items or more, such as a long string or list, mj prints an `untimed` warning, because the watch can take much longer. [MJ Calls](#watch-experiments-in-one-place-mj-lab) times the ones an app can loop.
- **Sound.** The first `Audio.Output.play` blocks for about 247 ms while the output starts. Later plays take about 14 ms. Two costs are from firmware 7.22: 5 ms for a play within about 0.2 s of the last, and 21 ms more for Opus.
- **Frames.** A frame lasts at least 22 ms, so an app can't go above about 45 fps.
- **`drawBitmap2` refuses paletted resources.** It throws `InvalidValueException: "Source must not use a color palette"`, on screen and into a buffer. The compiler palettes a bitmap by default, even one with many colours, and Garmin's docs don't mention it. `drawBitmap` draws the same resources, and `drawBitmap2` takes PNG-packed and 16-bit ones (`automaticPalette="false"`). mj throws the same exception and warns with the fix.
- **Edges are smooth without anti-aliasing too.** On the fenix 9 Pro (firmware 8.26) circles, ellipses, arcs, rounded corners, slanted lines and polygons have smooth edges with `setAntiAlias(false)`. A plain line is a square pen dragged from end to end, so its ends reach half a pen further and a slanted one is thicker. In a see-through colour or a texture it has flat ends and its own width, and an anti-aliased one thicker than 1 px has round ends. A plain polygon gets a 1 px outline over its fill, and an anti-aliased `fillCircle` a 2 px one, so they are bigger, and a see-through one has a brighter rim. A texture on a line or outline starts at the middle of the pen. Half of a thick outline falls outside the shape. `fixtures/fractions` and `fixtures/edges/watch` have the screenshots, and tests hold mj to them. On 64-colour watches such as the fenix 7X, plain shapes stay jagged, as in Garmin's simulator; no 7X has run MJ Edges yet.
- **Fractions of a pixel are dropped.** Every `Dc` drawing call, `setClip` and `setPenWidth` cut positions and sizes to whole pixels, towards zero, anti-aliased or not. On the fenix 9 Pro (firmware 8.26) all 377 fractional cells of MJ Fractions (`mj lab push fractions`) look exactly like the whole-number ones, on the screen and in a buffer, and Garmin's simulator does the same. The matrix of an `AffineTransform` keeps its fractions: the edge of a picture moved by one goes to the nearest pixel on the watch and in mj, where Garmin's simulator blends it.
- **A picture with no room to decode ends the app.** When locked `BufferedBitmap`s leave the graphics pool too little room for a file's bitmap that isn't decoded, `drawBitmap`, `drawBitmap2`, `drawScaledBitmap` and `drawOffsetBitmap` end the app with "Unhandled Exception", even inside a `catch`. `get()`, `getWidth()` and `getHeight()` on the reference throw `OutOfGraphicsMemoryException`, which can be caught, and the bitmap that `get()` gave stays decoded while the app holds it. The rules come from Garmin's simulator (`fixtures/pooldraw`, one way for each launch; `getHeight` is assumed to do what `getWidth` does). MJ Tern ended this way on the fenix 9 Pro (firmware 8.26), inside a `catch`, at the first draw in its run that mj says had no room.
- **A paletted buffer refuses foreign pictures.** `drawBitmap`, `drawScaledBitmap` and `drawOffsetBitmap` into a buffer with a palette throw `InvalidPaletteException` unless the picture has a palette of its own, no longer than the buffer's, whose every colour the buffer has. `drawBitmap2` into a buffer under 8 bits a pixel throws `InvalidValueException`. White counts as the same colour as `0xF8F8F8`, because the compiler stores it that way. The rules come from 145 combinations in Garmin's simulator (`fixtures/semantics`), and the fenix 9 Pro (firmware 8.26) stopped two apps that drew a picture without a palette. mj used to allow all of it.
- **A slice costs by the whole bitmap it comes from**, for resources and buffers. Cut a big sprite sheet into small bitmaps.
- **Sensor listener.** One with `:period => 0` does get callbacks on the watch. Garmin's simulator never calls back. One that enables no sensor gets none on the watch either (firmware 8.26).
- **User settings show through.** On this watch the app sees `isTouchScreen = false` and `fontScale = 0.85`.
- **Limits** (MJ Risk, 2026-11-18, firmware 6.74, not run again since):
  - The watchdog trips between about 195,000 and 260,000 bytecodes, consistent with the SDK device profile's 240,000. MJ Limits narrowed it to 234,000 to 241,000 on firmware 8.26.
  - An app gets 3 timers.
  - The watch limits stack memory, not frames: about 246 slots, and each frame takes 3 plus its locals. A recursion with 2 locals a frame failed at 49 frames and one with 17 at 14. The model then predicted that a function with 220 locals would run and one with 230 would overflow, and the watch did that.
  - Memory ran out between 773,728 and 813,960 bytes used, against the 781,976 total the app sees.

**Repeat runs.** When the log holds several complete runs of the same build, `probe read` takes each loop's fastest run (anything else the watch does only adds time) and lists loops whose runs disagree by more than 20%. Two runs of one build agree to about 5% per loop. Each build saves its loop list next to the PRG (`.loops.json`), so an older build on the watch is fitted against its own loops even after the source has gained new ones.

Garmin's simulator hung twice during development (pushes silently ignored, and a stall on vibrate). `mj diff` restarts it when it prints nothing.

The device commands assume what the earlier sessions found. Folder ids change between connections, so everything goes by path. The stock `mtp-sendfile` fails on this watch, so files are sent with libmtp directly and read back to verify. On macOS libmtp comes from Homebrew (`brew install libmtp`) or nix (`nix build nixpkgs#libmtp --no-link`). The commands talk only to a Garmin (USB vendor 0x091e) and refuse to run with two Garmin watches plugged in. MTP can't overwrite a file, so `push` copies the old one off the watch first and puts it back if the new one fails to send, reads back differently, or mj's time limit stops the copy. If it can't, the error says where the only copy is, and mj never deletes that one. `device touch` leaves an existing file alone, and `device del` removes one file, never a folder. If the Mac sees a Garmin USB device but no MTP, the error says to exit to the watch face and approve the "Allow accessory" prompt.

On Linux, GVFS (GNOME's file manager, or any automounter built on Gio) claims the watch's USB interface as soon as it appears, and libmtp then fails with "device is busy". So when a Garmin is mounted under `$XDG_RUNTIME_DIR/gvfs/mtp:host=091e_*`, `mj device` works on that mount instead (results say `"via": "gvfs"`): it copies with `gio copy`, because a plain write to GVFS's FUSE mount fails with ENOTSUP, and reads the file back to verify as before. The new file goes in as `mj-tmp-<name>`, and the old one is renamed to `mj-old-<name>` until the new one has its name. Fakes test both ways of putting the old file back, and nobody has seen it happen on a watch. Without a mount it uses the system libmtp (`pacman -S libmtp`, `apt install libmtp9`; `MJ_LIBMTP=/path/libmtp.so.9` picks another), and says so when another program holds the watch. `MJ_GVFS_ROOT` points mj at another GVFS folder (the tests use a fake one). The watch removes an accepted PRG from `GARMIN/Apps` after installation.

### Release the watch after copying

Finish the pending log reads and verified copies before releasing USB. Keep the
watch connected until the last transfer command exits.

- **macOS, mounted Garmin disk.** Identify the watch's external physical disk
  with `diskutil list external physical` and confirm its identity with
  `diskutil info /dev/diskN`. Eject the confirmed disk with
  `diskutil eject /dev/diskN`.
- **Linux, Garmin mass storage.** Identify the watch with
  `lsblk -o PATH,TRAN,VENDOR,MODEL,SERIAL,MOUNTPOINTS`. Unmount its mounted
  partitions with `udisksctl unmount -b <partition>`. Then run
  `udisksctl power-off -b <whole-disk>` for the confirmed watch disk.
- **MTP.** mj closes its libmtp session when the command finishes. If a Linux
  desktop mounted the watch through GVfs, use `gio mount -l` to find its
  exact MTP URI and `gio mount -u '<mtp-uri>'` to release that mount.
  An MTP-only watch has no disk for `diskutil` or `udisksctl` to eject.

After a software eject, check whether the watch starts its app or map scan
with the cable still attached. If the watch stays in USB mode or there is no applicable eject
command, unplug it after the batch. To verify installation, check for
the new app or map on the watch after the check finishes.

The watch deletes each PRG from `GARMIN/Apps` after processing it, so an empty folder says nothing about success. `mj device push` reports the launcher name (`label`) and warns about individual builds over 8 MB. When it can read `OUT.BIN`, it also adds this build and the ones still waiting to install to the installed total, counting a replaced app only once. If the total grows beyond [210 MB](../WATCH-PERF.md#open-questions), mj warns that the watch can silently drop apps. That's the largest installed total observed on the fēnix 9 Pro, not a known limit.

mj records each push in `~/.monkeyjump/device-pushes.json`, shared by every checkout, with the app's id, the key that signed it, whether it was a debug or release build, and the Git branch and commit it was built from. A build signed by a different key from the app's last push is refused, because the watch drops the app's storage when the signer changes; `--new-signer` pushes it anyway. A debug build is also refused when it would replace the release with the same app id, and any build when its file would replace a release or another app still waiting to install; `--replace` pushes it anyway. mj signs every build with `$CIQ_KEY`, else `~/.monkeyjump/developer_key.der`, made once per machine; copy the same key to each computer that pushes to the watch. At the next plug-in, `mj device installed` reads the watch's own list of installed apps (`GARMIN/Apps/OUT.BIN`). `pushed` says for each app mj pushed whether it is waiting (not unplugged since), installed as the build last pushed, installed as another build, or not installed, and `loggedSince` whether its log has changed since. `onWatch` lists every app with a PRG and its size, whoever installed it.

### Watch experiments in one place: `mj lab`

Every experiment that needs a real watch is registered in `src/lab/lab.ts`:

- `mj lab plan` prints the checklist.
- `mj lab build` builds the batch without the watch, so do it before plugging in. MJ Probe and MJ Speed are also run in mj from start to finish first, which takes a minute or more each. The files go to `out/lab/<device>/GARMIN/Apps`, laid out as on the watch, with the empty `LOGS/*.TXT` that make it keep each app's log. `mj lab push speed` installs a build of MJ Speed that passed, and builds it first if there isn't one. `--from PART` on both leaves out the parts before that one, to finish a run that stopped: `mj lab push speed --from music`.
- `--device ID` runs the batch on another watch. It leaves out apps that need a newer Connect IQ, tests of sound on a watch without `Toybox.Audio`, and the functions in MJ Calls that the watch lacks (6 on the fenix 7X). MJ Calls is in the batch until that watch's own profile has its costs. `mj lab plan` names the tests that only the fenix 9 Pro has run. A watch needs Connect IQ 4.0 or newer, and three of the apps need 5.0 or 5.1. `mj lab read` reads MJ Probe first, because that makes `profiles/<device>.json`, which the others add to. Garmin's simulator stops MJ Probe and MJ Speed with "Watchdog Tripped": both count loop turns for 100 ms, and a computer gets through too many. A watch is far slower.
- `mj lab push` builds and installs the batch.
- `mj lab read` pulls the logs and processes each one. Without a watch it stops; `--offline` reuses the logs pulled earlier and doesn't touch MTP. A log that fails to pull fails that experiment rather than reading an older copy, and an experiment is marked read only when its read (including MJ Probe's fit) succeeds. Simulating MJ Probe takes minutes, so `mj lab read probe` does it twice at most: once with the new costs to calibrate the frame push, and once more for the compare table and every bench together. A `# simulated …` line with the elapsed time marks each stage.
- `mj lab read cadence --from profiles/samples/fenix9pro51mm-cadence.json` refits the JPEG and Opus costs from [paired frame data](../WATCH-PERF.md#bitmap-presentation-and-music) offline. Review the output first. Adding `--write` updates the estimates in the matching device profile. It preserves direct probe measurements, including a multi-size JPEG curve.
- `mj lab read loads --from profiles/samples/fenix9pro51mm-json-loads.json` refits what loading a `jsonData` resource costs by its size, the same way.

`mj lab plan` lists the apps in the default batch. The main one is MJ Probe, which runs its tests, then the whole-app benches listed in `src/lab/benches.ts`, one after another, and logs everything to `LOGS/MJPROBE.TXT`. On a watch with a short log, such as the fenix 7X, MJ Probe and MJ Speed also draw their results as pages of dots to screenshot. `mj lab read` and `mj probe read` find those screenshots on the watch, and put the whole log back together. Each page carries its run's number, and so does the watch's own log, so pages of another run don't count. They name any page that is missing or damaged, look at the newest 100 screenshots, and leave them on the watch. [`tools/dots.ts`](../tools/dots.ts) joins screenshots you already have as files, without checking the run against the watch. Open it and leave it until the bottom says "fuzz done" (about 4 minutes). `--crash` adds MJ Risk, a separate app because it crashes the watch on purpose. Results go to `out/lab/<device>/`.

A bench is a View class whose source MJ Probe compiles in. It times itself, prints `#B key=value …` lines and `#B done`, then calls its `mOnDone` (a Method MJ Probe sets; null when the bench runs as its own app). MJ Probe prints `#B begin <id>` before each one. `read` compares the watch's last complete run with the same probe PRG run in the simulator. RayCrawl is one: in its demo walk it times each column width, and its walk advances per frame, so the watch and the simulator see the same views. It is also its own app in `demos/raycrawl`.

**MJ Calls** (`src/probe/calls.ts`, generated into `out/lab/calls-app`) is MJ Probe's second part, an app of its own because the probe leaves too little memory for it. A new watch needs both, and `mj lab push --device ID` installs both. It times each function in `TIMED_CALLS` for 50 ms at each size, once in a timer and once in `onUpdate`, and logs when 30 s of sensor batches arrive. `mj lab read calls` runs the same PRG in mj with those costs at zero, takes the difference from the watch as each call's cost, fixed and by size, writes them to the profile, and lists the rows still more than 25% apart. A test fails when mj gains a Toybox function that has no watch cost, isn't in `TIMED_CALLS`, and isn't in `src/probe/untimed.ts` with the reason.

**MJ Film** (`src/lab/film.ts`, generated into `out/lab/film-app`, about 11 MB) times film frames. One frame a cell, it loads a resource, draws it, draws it again and draws it after dropping and reloading it (`#F A12 load,first,warm,reload,redraw,gap`), for six packings (default, `compress="true"`, automatic palette, PNG, JPEG, YUV) × five sizes × smooth, photo-like and noise content. The frames are generated, not taken from a film. It runs the grid four times, crossing pool state with music: A with an empty pool, silent; B with a full pool and the 90 s Opus track; C full, silent; D empty, with music. An empty pass allocates 16-bit buffers until one fails before every cell, and logs the first one's room (`#F room`). A full pass first loads and drops 64 compressed screen-wide bands, more than the pool holds (`#F fill`), and its own dropped cells keep it full. B, C and D open with six never-loaded frames, to show whether the reused ones were cold. After A and during B it plays four Monkey Motion clips (two sizes × 10 and 30 fps, encoded by the SDK's `monkeym` from generated Y4M), timing `play()` to `ANIMATION_EVENT_COMPLETE` (`#M`). `mj lab read film` prints each cell's cold cost (load + first draw − warm draw) per pass for the watch and for mj, a mean per packing, and saves both to `out/lab/<device>/film.json`. Once both silent passes are complete it fits each packing's decode cost (fixed, per pixel and per stored byte, with its slowdown under music) and writes it to the profile. `mj lab read probe` then leaves those costs alone on the same firmware. `compress="true"` noise isn't drawn: it ended the app on the watch.

**MJ Speed** (`src/lab/speed.ts`, generated into `out/lab/speed-app`) compares mj's frame times with the watch's over 260 random scenes, and sweeps the drawing costs mj guesses. A cell is a list of things to draw. The app loads its bitmaps, draws it twice, then times 6 to 40 frames (`#C cell callback gap frame load:firsts hash`: total, median, 90th percentile and longest for the callback and for the gap until the next one, the three for the whole frame, and the first draw of each bitmap). A scene is a seed. The app makes the same scene from it on the watch and in mj, and the hash proves it.

`mj lab read speed` runs the same PRG in mj and prints how far mj is off in callback and gap, which ingredients the error goes with and how sure that is, the worst scenes, how much the watch disagrees with itself when a scene repeats, and every sweep. `speed.json` in `out/lab/<device>/` has each cell's contents, pixels and timings. The reader needs the PRG that was installed, so don't rebuild a changed MJ Speed between the run and the read.

It then refits the costs whose notes name MJ Speed: every `Gpu.*` one ([how the GPU draws](../WATCH-PERF.md#the-gpu-draws-behind-the-app)), `framePresent`, and a few calls (`SPEED_COSTS` in `src/lab/speedfit.ts`). It records what each frame draws in that one run and prices the recording again for each set of costs it tries, with the simulator's own GPU. The fit uses the sweeps, the even-seeded scenes and MJ Probe's drawing loops. The odd-seeded scenes judge it: the costs go to `profiles/<device>.json` only if those scenes come out no worse than with the costs already there, and both errors are printed. If they don't go in and the costs there are from an older firmware, they have just been checked on the new one: when every kind of scene comes out within 1 point of the refit, they lose their `olderFirmware` mark. After a firmware update, run `mj lab read probe` first, in the same checkout, because the refit uses the loops in the profile and the MJ Probe build that ran them. It refuses a log from another firmware than the profile's, and one with too few cells. The whole read takes about ten minutes.

The run needs nobody. When it is done the app closes itself after 10 seconds, and START in that time runs it again. A long run on a watch with a short log stays open instead and shows its dots. If the app closed early, `mj lab read speed` says so and in which cell. Opening it again then carries on: it skips a cell that crashed it, and repeats one it was closed in. Each part (`PARTS` in `src/lab/speedparts.ts`) lists its own cells and declares the time, PRG size and graphics pool it needs, and the build refuses a part that needs more than it says. `mj lab push speed --from <part>` runs that part and the ones after it. The last one, `buffers`, takes about a minute: shapes and text drawn into a buffer, number fonts, spaces and small textures, each a few times over so that one of them can be worked out from the difference. `mj lab read speed` compares its cells with mj, and sets the cost of number fonts and of spaces in angled and curved text from them. The other costs need the whole run.

**The watch's built-in tones.** Garmin doesn't publish what `Attention.TONE_*` sound like, so `mj record` plays stand-ins until the profile has measured ones. MJ Probe's look page 19 plays a marker, every tone 3 s apart and a closing marker. `bun tools/tones.ts record --write` records the Mac's microphone meanwhile (sox, so `nix shell nixpkgs#sox -c …`; `--mic NAME` picks a Core Audio input other than the default), finds the marker, measures each tone's notes (pitch and length; rests between them) and writes them to the profile's `facts.toneNotes`. `bun tools/tones.ts analyse <file.wav>` reruns the analysis on a saved recording.

**Opus clips.** MJ Audio (`src/probe/audioapp.ts`, generated into `lab/audio`) plays MJ Probe's effect and a 90 s track as Ogg Opus too (`src/probe/audio/`, committed). `nix shell nixpkgs#ffmpeg -c bun tools/opus-assets.ts` re-encodes them from the same generated samples as the WAV ones. mj reads an Opus resource's length from its last Ogg page, and `mj record` decodes it through ffmpeg when ffmpeg is on PATH; without it the clip is silent in the recording.

**What does the backlight allow, and what trips the watchdog?** MJ Limits (`src/lab/limits.ts`, `mj lab push limits`) needs one opening for its main question. For about a minute it draws, hashes, encrypts, joins and converts text for up to 4 s in one callback, with too few bytecodes to trip the watchdog by themselves, so a `Watchdog Tripped Error` there means that time inside Garmin's functions counts. Then it calls `System.exit()` and logs what still runs. Opened again, it grows a plain bytecode loop until the watchdog closes it, and holds the backlight on in six patterns to see when the watch refuses and when it accepts again. The same run logs the gyroscope's and magnetometer's data, wide number formats, the order of `Array.sort`'s calls, and what `Storage.getValue` and `Attention.vibrate` cost. `mj lab read limits` starts with how the run ended, and names the error from the watch's crash log. Two versions ran on the fenix 9 Pro with firmware 8.26 (2026-12-28) and answered these questions: [4 s of drawing, hashing, joining or converting, and 3 s of encrypting, didn't trip the watchdog](../WATCH-PERF.md#where-mj-still-differs-from-the-watch).

**What does the watch do around an app?** MJ System (`lab/system`, `src/lab/system.ts`, `mj lab push system`) needs one opening. It asks which apps are installed, in what order past activities come, how often `WatchUi.animate` redraws and what `cancelAllAnimations` leaves behind, and what a second `ActivityRecording.createSession` does to the first. Then `Communications.startSync2` closes it: the log says whether the watch opens it again in sync mode, in what order the callbacks run and whether the app comes back afterwards. It leaves an activity unsaved on purpose, and its background service, half a minute later, logs whether the watch saved it. `mj lab read system` starts with how the run ended and lists what mj does differently. It leaves out signing in, which needs a person and a phone, and what stops the app in Garmin's simulator (`animate` on `null`, `cancelAllAnimations` inside a callback). A second session during a recording stops it on the watch too, so that comes last.

On the fenix 9 Pro (2026-12-29, firmware 8.26) past activities came oldest first, an animation's callback came one redraw after its end, a second `createSession` saved the first session, and the activity running at the crash was recorded until the crash screen was left, 263 s later, and saved. mj had the last three wrong or unknown and now does the same, except that its file ends at the crash. The sync never began: the watch's user connected it to Wi-Fi, no phone was connected, and in the 23 s until the test's planned crash `getSyncDelegate` wasn't called and the app went on behind the watch's screen. A next test has to wait longer than that. So what a sync does once it runs, and whether the app comes back after it, still comes from Garmin's docs.

**Which pixels does a shape's edge cover?** MJ Edges (`fixtures/edges`, `mj lab push edges`) draws circles of many sizes, thick and slanted lines, thick outlines, see-through and textured shapes and small text, each in its own cell. Take a screenshot of each page, 3 on the fenix 9 Pro. `mj lab read edges` finds them on the watch, lists each shape that mj draws differently and keeps the pictures in `fixtures/edges/watch`, where a test compares them with mj from then on. A watch with pictures there isn't asked again; any other gets MJ Edges with its next `mj lab push --device ID`.

**Does every font look like the watch's?** FontSheet (`fixtures/fontsheet`, `mj lab push fontsheet`) logs the size of every system font and every `getVectorFont` face the watch has, then draws them: all sizes, number fonts, accents, other scripts, letters a font lacks, alignment and clipping. Take a screenshot of each page, 8 on the fenix 9 Pro. `mj lab read fontsheet` lists each size and each text that mj has differently and keeps the pictures in `fixtures/fontsheet/watch`. A watch with pictures there isn't asked again.

**What does a drawing call do with a fraction?** MJ Fractions (`fixtures/fractions`, `mj lab push fractions`) draws 30 calls at whole and fractional places, straight on the screen and through a buffer. Take a screenshot of each page, 3 on the fenix 9 Pro. `mj lab read fractions` finds them on the watch, and lists each cell that isn't like its whole-number one and each that mj draws differently.

**How much memory does each kind of value take?** MJ Memory (`src/lab/memory.ts`, `mj lab push memory`) measures arrays, strings, dictionaries, objects by field and class, constants and Garmin's own classes, then checks whether the watch closes the gaps that freed values leave. `mj lab read memory` lists every figure that differs between the watch, the saved run of Garmin's simulator (`lab/memory/expected-garmin.txt`) and mj. It has not run on a watch yet. The last test starts only when you press START and should crash the app: it grows an array without room for both copies.

**Does a small bright shape glow?** Some OLED panels drive a few lit pixels harder than a full bright screen. MJ Glow (`lab/glow`, `mj lab push glow`) tests that on any watch. START runs a 37 s sequence for a phone to film: a white disc whose size never changes, first at seven greys, then with 10% to 92% of the screen lit around it in white, then in red, green and blue. `mj lab plan glow` says how to set up the phone. `nix shell nixpkgs#ffmpeg -c bun tools/glow.ts FILM` finds the watch and the run in the film, and reads how bright the disc looks at each step against the greys. It refuses an overexposed film and flags one whose brightness drifted. UP and DOWN turn pages to judge by eye, including circles with and without a painted glow. mj's own screen never dims, so an `mj record` film of the app, darkened below the overexposure limit, reads 100% at every step.

**Checking a drawing against the watch.** The watch saves a screenshot on BACK + LIGHT (466×466, 16 bits per pixel, in `GARMIN/ScreenShot/`). `bun tools/seamcheck.ts [prg] [bmp]` opens MJ Probe's look pages in mj, goes to page 9 (anti-aliased polygons sharing edges) and counts the pixels on the round screen that differ from the watch's screenshot of it, inside the label's box and outside it. It stops if the screenshot isn't the size of mj's screen; `src/gfx/bmp.ts` reads those screenshots. `bun tools/aacoverage.ts <bmp|prg>` reads look page 20 (white anti-aliased triangles at 16 angles) from a watch screenshot, or from mj's own drawing of a probe PRG, turns each edge pixel into a count of samples on one side of a known line, and solves for the watch's 8 sample points on a 1/64-pixel grid.

**Dithering and alpha.** Open MJ Probe, press UP within five seconds for the look pages, then UP twice more to reach page 22. Save a BACK + LIGHT screenshot. Compare the original BMP with the same probe build in mj. You can also pass a native-size PNG from Garmin's simulator.

```sh
bun tools/dither.ts probe/bin/MJProbe.prg path/to/watch.bmp
```

Each strip has a grey ramp above a dark blue ramp. The last three repeat a white alpha fade over black. Read the strips from top to bottom.

| Rows | Drawing method |
| --- | --- |
| 1–4 | Screen fills, packed bitmap, RGB PNG, RGBA PNG |
| 5–6 | Same RGBA image through partial and full alpha buffers |
| 7–8 | Same palette with dithering off and Floyd–Steinberg on |
| 9 | Ordered dither baked into the source at the device's channel depths |
| 10–12 | White fade drawn directly, through partial alpha, through full alpha |

The reader counts the red, green and blue levels in the grey strip. It also counts columns that vary vertically within each half, where the input was constant. The ordered pattern is a positive control. A high count there confirms that a spatial pattern survived the draw. A screenshot cannot detect panel modulation over time. Compare the partial and full fades before relying on translucent effects in mj. Only a watch capture establishes what that firmware draws.

**Another watch.** Every experiment builds for `--device ID` (the SDK device id), and its profile is `profiles/<ID>.json`. The probe's test shapes are laid out for a 466×466 screen. The fit takes each test's pixel count from the simulator running the same PRG on that device's profile, so smaller screens still give exact per-pixel costs: shapes that run off the edge are counted at their visible size. Geometry that needs the full screen, such as clipped-rect discards and full-screen upscales, assumes it fits.

The benches, in order:

- **RayCrawl** (`demos/raycrawl`): frame time at four column widths, compared as numbers.
- **MJ Life** (`lab/lifecycle`): the view lifecycle. A timer runs scenarios (three `requestUpdate`s, `pushView`, `popView`, `switchToView`, two transitions in one callback, `requestUpdate` from `onUpdate`, and transitions and `requestUpdate`s from a new view's own callbacks) and prints a trace of callbacks per scenario, such as `T,AI,MH,AL,AS,AU` (A initialize, M hide, A layout, show, update). `read` compares the watch's traces with this simulator's and with Garmin's simulator running MJ Life on its own.
- **Fuzz** (`lab/fuzzwatch`, generated by `mj fuzz watch`): every operator on every pair of 20 edge values, 28 methods and 24 format strings on each value, then smaller tables for NaN, `Math`, text to numbers, `ByteArray` and random formats, and the order module variables and class statics are set in: about 8,500 cases. They run in chunks of 64 from a 50 ms timer. Each chunk prints a checksum, and its cases in full only when the checksum differs from Garmin's simulator's, which `mj fuzz watch` built in. Cases fatal on either simulator are left out. On a watch whose Connect IQ version lacks a function, such as `Math.abs` below 6.0.3, the cases that call it print `<nohas>`.
