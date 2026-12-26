# Scripting a run

Press buttons, set what the watch reports, and stand in for the phone, the web and a second watch.

## Script steps

Run them with `mj run app "<steps>"`, with `--json` for machine output.

```
wait 2s                 press enter|up|down|back|light [ms]     hold up 1s (UP held = menu)
tap 233 233             swipe left|right|up|down                drag x0 y0 x1 y1 … [ms]
tilt ax ay az           heading 1.57                            replay accel.csv   (t_ms,ax,ay,az[,heading])
frames 30               until /regex/ [10s]                     shot out.png
menu                    select Run benchmark                    relaunch [1s]
perf                    log                                     storage
suspend [5s]            type what's the weather         sheet out.png [columns]
expect view.mScore == 3 expect [no] [log|storage|notification|complication|warning] /regex/
background              glance [out.png] [1s]           close | open [1s]
sleep | wake            burnin [10m]                    timer start|pause|resume|stop|lap|reset
overdraw 5s [heat.png]   state battery 12        state time 2026-03-29T00:59
```

**Burn-in.** After `sleep`, `burnin 10m` looks at a watch face once a minute and checks the rule in Garmin's AMOLED FAQ, past which the watch turns its screen off. Since the Venu 2 the sleeping face must use less than 10% of the screen's luminance. On the original Venu at most 10% of the pixels may be lit, and none for over 3 minutes. `rule` says which one applied, and `maxConsecutiveMinutes` is reported either way, because a pixel that never changes wears the most. Garmin doesn't publish how it measures luminance: mj averages the weighted sRGB values, which isn't compared with a watch.

<a id="overdraw"></a>**Overdraw.** `overdraw 5s [heat.png]` runs the app for that long and reports, for the screen and each buffer size, how many draw calls had no pixel left in the finished picture, what those calls cost, and the source lines they came from. `depth` is how many times the average visible pixel was painted. `nearlyHidden` counts draws with fewer than 32 pixels left. `heat.png` colours each pixel of the pass that painted the most by how often it was painted (black 0, then blue, green, yellow, red, white 9 or more).

- A pass on the screen is one `onUpdate`. A pass on a buffer runs from one unclipped `dc.clear()` to the next, so a picture built over several callbacks counts as one. A buffer that is never cleared isn't reported.
- On a round watch, the corners of the screen and of screen-sized buffers count as unseen.
- A see-through draw hides nothing and is never counted as hidden.
- The times are the draw calls' own. The bytecode that set them up (transforming vertices, sorting) is extra, so skipping a hidden draw saves more than the report says.

`type TEXT` answers the TextPicker on screen as if the user typed TEXT on the watch's keyboard and accepted it: the picker pops and its delegate gets `onTextEntered(TEXT, changed)`. BACK on a TextPicker pops it and calls `onCancel`. The keyboard itself is the firmware's, so mj draws a placeholder.
`drag` through more than two points is one touch that passes each point in turn (one start, moves, one stop), each leg taking the same share of the time. Events come at the watch's cadence: every `drag.moveInterval` while the point moves, and every `drag.stillInterval` while two points in a row are equal (a finger held still). Each event costs `drag.event` of firmware time, whether or not the app handles `onDrag`, and `perf` lists it under that name. On the fenix 9 Pro that makes a busy frame about 3x longer while the finger moves (WATCH-PERF.md, "Settled by MJ Drag"). `mj lint` warns an app that handles `onDrag` on a touch watch (`drag-cost`).

A `tap` or `drag` that lands on a `Selectable` in the view's layout sends `onSelectable` as the finger lands and lifts, and no `onSelect` or `onTap`, as on the watch. After `WatchUi.configureTouchEvents` switches touch off, a finger already down stays unheard until it lands again.



`storage` prints `Application.Storage`, `storage KEY` one value, and `storage set KEY JSON` and `storage delete KEY` change it from outside the app, as a different process of the app would (`storage set mode "dark"`, `storage set last {"at": 12, "ok": true}`): the app isn't told. A `--storage` or `--seed` file is the same JSON, and can be written and read by hand: a dictionary keyed by ordinary strings is a plain object. Other dictionaries (number keys, number-like strings, keys starting with `$`) are `{"$dict": [[key, value], …]}`, and a Float, Double, Long or Char is boxed as `{"$f": 1.5}`, `{"$d": …}`, `{"$l": "…"}` or `{"$c": …}`.

`sheet out.png [columns]` puts every screenshot the run has taken so far into one picture, each over its file's name, so one image shows a whole flow.

`expect` stops the run with exit code 1 unless something holds, and says what it found instead. `expect view.mScore == 3` compares a value by its path ([Debugging an app](debugging.md)). `expect /regex/` wants a log line that matches, `expect no /regex/` wants none, and `log` can be `storage` (lines of `key=value`), `notification` (`title: subtitle / body`) or `warning`. A script with `expect` steps is a test that needs no code around it.

`relaunch` quits the app (onHide, then onStop) and opens it again with its storage. `suspend` opens another app over it for that long and comes back, as the fenix 9 Pro does when you open an app from the apps shortcut: the view gets onHide and no onStop, timers keep firing but onUpdate doesn't run, and the same instance comes back with onShow, its heap and buffers intact (MJ Hold, probe build f51d88cf3d).

Crashes print in Garmin's format (`Error:`, `Details:`, `Stack:` with file:line), and `mj` exits with code 2.

### Watch state

`state KEY VALUE` changes what the watch reports from then on, and `state` alone prints all of it. `--state 'key=value;key=value'` sets the same keys before launch (repeat the flag, or separate pairs with `;`). Until a run changes them, the values are Garmin's simulator's, so a fixture still matches it.

| Key | Value | Read by |
|---|---|---|
| `time` | `2026-03-29T00:59` (watch-local), `…Z` or `…+02:00`, or epoch seconds | `Time.now`, `today`, `getClockTime`, everything dated. Timers keep counting in watch time |
| `timezone` | an IANA zone, like `Europe/London`; default `UTC` | `getClockTime` (with DST), `Gregorian.info`, `today`, the date complications |
| `is24Hour` | `on` / `off` (default on) | `DeviceSettings.is24Hour` |
| `display` | `high` (default), `low` or `off` | `System.getDisplayMode`; a change calls `AppBase.onDisplayModeChanged` |
| `location` | `lat,lon` in degrees; also sets `timezone` from it | Weather, sunrise and sunset complications, the GPS fix |
| `gps` | `on` / `off` (default off) | `Position.getInfo`, `enableLocationEvents` (a fix each second), `Activity.Info.currentLocation` |
| `battery`, `batteryInDays`, `charging` | number, number, `on` / `off` | `getSystemStats`, the battery complication |
| `heartRate`, `altitude`, `pressure`, `temperature`, `speed` | numbers (m, Pa, °C, m/s) | `Sensor.Info`, `Activity.Info`, their complications |
| `steps`, `calories`, `floorsClimbed`, `stress`, `respirationRate` | numbers | `ActivityMonitor.Info`, their complications |
| `notifications`, `bodyBattery` | numbers | `DeviceSettings.notificationCount`, their complications |
| `weather` | `on` / `off` (default on); off is a watch with no weather data | every `Weather` call returns null, and so do the weather complications |
| `weather.FIELD` | a number for any `CurrentConditions` field, like `weather.temperature -3` | `getCurrentConditions`, the weather complications |
| `hourly.N.FIELD`, `daily.N.FIELD` | a number for one forecast row (12 hours from the next whole hour, 5 days from today), or `hourly.FIELD` for every row | `getHourlyForecast`, `getDailyForecast`, the forecast and high/low complications |
| `profile.FIELD` | a number for any `UserProfile.Profile` field (`weight` in g, `height` in cm, step lengths in mm), `sleepTime` / `wakeTime` as `23:15` or seconds (`upcomingSleepTime` and `upcomingWakeTime` follow from them, the same every day), and `currentSport` | `UserProfile.getProfile`, `getCurrentSport`, the VO2 max complications |
| `heartRateZones` | six numbers, like `90,110,130,150,170,185` | `UserProfile.getHeartRateZones` |
| `history.SENSOR` | samples newest first, two minutes apart, as `150,140,120`, a `.csv` or `.txt` file of numbers, or `none`. SENSOR is `heartRate`, `stress`, `bodyBattery`, `temperature`, `elevation`, `pressure` or `oxygenSaturation` | that `SensorHistory.get…History` |
| `complication.NAME` | any value, for a complication by type number or label without spaces (`complication.sleepScore 80`) | that complication |
| `watchFace.styleId`, `watchFace.accentColor`, `watchFace.complicationColor`, `watchFace.complication.N` | a style id, a colour (`0xFF0000`) or a complication id, checked against the PRG's watch face table | `WatchFaceConfig.getSettings`; the watch face's delegate gets `onWatchFaceConfigEdited` |

A complication that a watch face subscribed to calls its change callback when a `state` step changes its value. A watch face shows a change at its next redraw: within a second while awake, within a minute after `sleep`. Follow a change with `wait 1s`, or `suspend 1s`, before a `shot`.

## Background services, glances and notifications

A watch app is up to three programs. Beside the app on screen, the watch starts a **background service** for a few seconds at a time and a **glance** in the glance list, each in a process of its own with its own small memory (64 KB each on the fenix 9 Pro, from the device's `compiler.json`) and only the code marked `(:background)` or `(:glance)`. mj runs them the same way: a second VM that loads the PRG up to the offset its header gives for that process, shares the app's `Application.Storage`, properties, phone and clock, and nothing else.

```
background                run the service now: onTemporalEvent, until Background.exit or 30 s
glance [out.png] [1s]     run the glance for that long and save what it drew (its content box)
close                     leave the app (onHide, onStop) and stay out      open [1s]   launch it again
notifications             what the app showed with Notifications, and its wake requests
notification select Open  press an action of the newest notification      notification dismiss
notification open         its default launch action: a closed app starts with the notification's data
```

```sh
mj run fixtures/processes "wait 2s; close; wait 10m; glance out/glance.png; open; expect /^data/"
mj run app --glance "wait 1s; shot out/glance.png; inspect view"   # the glance as the run's own process
mj run app --background "wait 5s; inspect app"                     # the service likewise
```

- **Temporal events fire by themselves.** `Background.registerForTemporalEvent` schedules the service in watch time, and it runs with the app open or closed (`wait 10m` after `close` runs what falls due). An interval under five minutes, or a moment within five minutes of the last event, throws `InvalidBackgroundTimeException`; a moment registered after the app starts is free of that until the next event runs, as the SDK says. The other events (sleep, wake, steps, activity, phone messages) are registered and never fire.
- **The service** gets `AppBase.initialize`, `onStart`, `getServiceDelegate` and `onTemporalEvent`, then runs until `Background.exit(data)` or 30 s, where mj stops it with a warning. Its `println` lines carry `[background]`. The data goes to `onBackgroundData` of the open app, or waits for the next launch and arrives after `onStart`. When it changed storage, the open app gets `onStorageChanged`. `Background.exit` with more than about 8 KB throws `ExitDataSizeLimitException`. A service gets nothing the SDK's `api.mir` marks `disableBackground` (`Toybox.Timer`, `Attention`, `Audio`, most of `WatchUi`): touching one stops it with `Symbol Not Found Error`. Run as the run's own process (`--background`) it is held to the same 30 s, and the run ends with a line saying how it went: `background service: Background.exit after 4784 ms, 13.1 KB of 64.0 KB`, `stopped at the 30 s limit`, or `still running when the script ended`.
- **The glance** gets `getGlanceView`, then `onLayout`, `onShow` and `onUpdate` with a Dc the size of the device's glance content area (`simulator.json`, 359x130 on the fenix 9 Pro). `requestUpdate` and timers work where the device updates glances live, and elsewhere the glance is drawn once. A `getGlanceView` that returns null is the watch's default glance (the app's name), which mj doesn't draw.
- **Code that isn't marked** stops that process with `Illegal Access (Out of Bounds)` and names what to mark. The app runs on, the crash prints under "In the app's background process", and `mj` exits 2.
- **Notifications.** `showNotification` is recorded with its title, sub-title, body, actions and data, and printed as a `notification` line. `notification select` and `notification dismiss` send a `NotificationMessage` to the callback the app gave `registerForNotificationMessages`, at once or when it registers. With the app closed, `notification select` and `notification open` (the launch action every notification has) start it with `{:launchedFromNotification => data}` in `onStart`: the action's data, or the notification's own.
- **Published complications.** `Complications.updateComplication` keeps each value by its id, prints a `complication` line when it changes, and `expect complication /^0: 1$/` checks it. mj doesn't check the id against the app's resources, and no watch face receives the value: a face is run by itself.
- **Storage is shared and copied.** All three processes read and write one `Application.Storage`, and each `getValue` and `setValue` copies, as serialising does: a dictionary changed after it was stored, or after it was read, isn't in storage until it is stored again.
- **Memory.** Each process has its own limit from the device (64 KB each on the fenix 9 Pro). The running checks sample, so a process's peak is checked once more when it ends. `Background.requestApplicationWake` prints a `wake request` line.

`fixtures/processes` (`test/processes.test.ts`) is one app as all three, with a storage setting for each way it can go wrong.

Not measured on the watch, nor against Garmin's simulator:

- The error for unmarked code is the one developers report from the watch. mj's detail line is its own.
- The first event of an interval comes as soon as five minutes since the last event allow, at once when there was none. The SDK docs don't say.
- The service's links are the app's: a connected phone, or LTE it has to bring up itself. Whether the watch lets a background service turn LTE on is unknown.
- Whether the watch calls `onStop` in a service or a glance (mj does), and whether choosing a notification's action starts an app that is already on screen again (mj starts only a closed one).
- A service runs to its end before the app's next event. On the watch the two run at the same time, so mj can't show a race between them over storage: an app that unpairs while the service's request is out, say. A `storage set` between two steps is the nearest thing.
- The error for something the SDK keeps out of the background. mj gives `Symbol Not Found Error`.
- A live request (`--phone`, `--lte`) takes as long in watch time as it took here, which says nothing about the watch's link.
- Costs are the app's. Nothing is known about how fast the service or the glance run.

## Web requests and the phone

Without a flag, the watch has no phone, as before: web requests answer -104 `BLE_CONNECTION_UNAVAILABLE` after 300 ms. Connect one with:

```
mj run app --phone                    # real HTTP: requests reach the network from your computer
mj run app --web routes.json          # answers from a file, nothing leaves your computer
mj run app --web routes.json --phone  # the file first, the network for the rest
mj run app --phone --allow-http       # let plain http:// through, e.g. a local dev server
mj run app --lte                      # no phone: the watch's own LTE modem, real HTTP once it's up
mj run app --lte --web routes.json    # over LTE, the file first, the network for the rest
```

In a script, `phone off` takes the phone away mid-run and `phone on` brings it back, as when its Bluetooth drops: `System.getDeviceSettings().phoneConnected` follows, nothing tells the app, and a request still on its way fails with -104. Each request prints a `web` line (method, URL, code, bytes, where the answer came from), goes on the timeline as a `web` entry and into `--json`'s `web` list.

A routes file is a list of routes, or an object with `routes` and `oauth` (`live` and `allowHttp` are CLI flags only: `--phone`, `--lte`, `--allow-http`):

```json
{
  "routes": [
    { "url": "https://api.example.com/items", "json": { "items": [1, 2] } },
    { "url": "https://api.example.com/img/*", "file": "tile.png", "contentType": "image/png" },
    { "url": "https://api.example.com/save", "method": "POST", "status": 201, "text": "ok", "delayMs": 500 }
  ],
  "oauth": { "code": "test-code" }
}
```

`url` matches exactly (with or without the query), or as a prefix when it ends in `*`. The body is `json`, `text`, `base64` or `file` (relative to the routes file). `fail` answers with a Garmin response code such as `-300` instead of a reply, as when the phone or LTE loses a request, and nothing reaches a server. `times` makes a route match only its first N requests, so `{ "url": "https://api.example.com/up", "fail": -300, "times": 2 }` before a route for the same URL fails twice and then answers. `oauth` holds the values the OAuth result page would carry: `makeOAuthRequest` passes them to the `registerForOAuthMessages` callback, renamed by its `resultKeys`.

What follows Garmin's simulator (`fixtures/web`, 69 lines that match it, run against `test/web-server.ts`; `bun test/web-server.ts` serves it while `mj diff fixtures/web/bin/Web.prg` runs):

- **Request encoding.** GET and DELETE put parameters in the query, POST and PUT in the body (URL-encoded unless `Content-Type` is `REQUEST_CONTENT_TYPE_JSON`). Numbers print in their shortest form (`1.0` as `1`), arrays as `[1, two]`, and strings in a JSON body go out unescaped. `encodeURL` follows RFC 3986.
- **Reply decoding.** JSON whole numbers become `Number`, or `Long` past 32 bits, and fractions `Float`. A 404 or 500 still passes its body. An unknown content type gives -400, and invalid JSON gives `null` with code 200.
- **Limits.** JSON, text and form replies over 16,385 bytes fail with -402. A fifth request while four are out fails with -101 *inside* the call and without `:context`, which stops the app if the callback takes three arguments. `cancelAllRequests` answers -1003 inside the call, including requests started from those callbacks.
- **Mistakes.** `options` set to `null` stops the app (Unexpected Type Error, not catchable), whatever the docs say. A header that isn't a String, or a `Content-Type` given as a String, gives -200. A string that isn't a URL gives -300. A server that can't be reached gives 404.
- **Raw-byte requests** (`:body`, or `HTTP_RESPONSE_CONTENT_TYPE_OCTET_STREAM`) follow different rules. Their reply type comes from the server's `Content-Type`, JSON numbers come back as `Float` or `Double`, there's no size limit, and parameters must be Strings (an exception otherwise).
- **HTTPS.** Plain `http://` fails with -1001, as through the phone and in Garmin's simulator by default. Garmin's simulator skips that check for raw-byte requests; mj doesn't.

`mj lint` catches the mistakes it can see in the bytecode: `null` options (`web-null-options`), a header that would give -200 (`web-header`), non-String parameters on a raw-byte request (`web-raw-params`), a callback that takes `:context` and would be called without it (`web-callback-context`), `http://` strings (`web-http`), and `makeImageRequest` going through Garmin's image service (`web-image-service`). It only sees literals at the call; values built elsewhere are left to the run. Replies over the size limit and more than 4 requests at once only show at run time, where mj warns.

What only mj checks, because Garmin's simulator can't:

- `makeImageRequest` downloads the image, shrinks it to `:maxWidth`/`:maxHeight` and reduces it to `:palette` (Floyd-Steinberg unless `IMAGE_DITHERING_NONE`) or to the screen's colours. mj decodes PNG and JPEG itself. Other formats need macOS, where it uses `sips`. Garmin's simulator sends image requests to Garmin's image service (`api.gcs.garmin.com`, after a Garmin sign-in), which can't reach a local address, so mj warns about one. For images from a private server, use `makeWebRequest` with `OCTET_STREAM`.
- `openWebPage` logs the page the phone would offer, `checkWifiConnection` answers "not available", and `DeviceSettings` shows the phone as connected.

**Messages to and from a phone app.** `message app.json`, or `message {"do": "list"}` with the JSON written out, sends the app what its companion phone app would send with Garmin's mobile SDK. The callback from `registerForPhoneAppMessages` gets it as `data`. A message that comes before the app has registered waits. What the app sends back with `transmit` is printed as `to the phone app: {…}`, and its `onComplete` runs. Both need `--phone` or `--web`. A message takes half of `web.roundTrip`, plus its bytes, which is a guess: nobody has timed one on a watch. In a page, [the app's own phone app](web.md#put-the-apps-phone-app-in-the-page) sends them.

When a reply arrives is an estimate (`web.roundTrip` in `mj profile`, 1 s per request plus 100 µs a byte), not a measurement from the watch.

### LTE

With `--lte` the watch has its own modem and no phone. LTE starts in standby: `checkLteConnection` answers `LTE_CONNECTION_STATUS_STANDBY` and requests fail with -104 until the app calls `Communications.enableConnection({:type => CONNECTION_TYPE_LTE, :updateCallback => …})`. The callback then hears `connected: false` with `LTE_CONNECTION_STATUS_SEARCHING` at once, and `connected: true` after `lte.connect` in `mj profile`. Requests go out over LTE from then on (their `web` lines say `over lte`), and each reply takes `web.roundTrip.lte`. `disableConnection` puts the modem back in standby, and so does five minutes without a web or image request, as the SDK docs say. Without `--lte`, `enableConnection` answers `LTE_CONNECTION_STATUS_OFF`, as before.

Guesses, not measured on the watch: `lte.connect`, `web.roundTrip.lte`, and that a connected phone wins over LTE when both are there.

## Microphone and streamed audio

`Audio.Capture` records from `--mic voice.wav` (any rate, mono or stereo PCM WAV, resampled to the format the app asks for). Without it the microphone hears silence and mj warns. Each `start()` plays the file from its beginning. `onData` gets a ByteArray each time `:windowSize` bytes have been heard, in watch time. With `WINDOW_FILLED_STOP` that first window ends the capture (`onData`, then `onComplete`); with `WINDOW_FILLED_CONTINUE` it carries on until `stop()`, which hands over what was heard since the last window and then calls `onComplete`. It needs the `AudioInput` permission, which `mj lint` checks.

Against a live server whose own delays are real (a bot that takes seconds to answer), add `--wall-clock`: watch time then never runs ahead of the wall clock, so a run lasts as long as it would on the watch and polls see the server's pace. Without it, watch time runs as fast as your computer allows and a slow server looks slower than it is. It also starts the watch's date and time (`Time.now`, `getClockTime`) at the real time, where runs otherwise start at a fixed date so they repeat. A server that checks timestamps, such as signed requests, needs that.

`Audio.Output.play` takes a `StreamingAudioSource` subclass or a `DynamicAudioSource` as well as a resource. A stream calls `onReadyForData(freeSpace)` when it starts and again each time its buffer falls to half, `append` takes what fits and returns how much, and playback drains the buffer at the format's byte rate (a WAV header in the first bytes counts as the format when there's no `:format`). It stops once `end()` was called and the buffer is empty, and waits, with a note, when it runs dry. `mj record --audio` plays both kinds.

`fixtures/voice` (`test/voice.test.ts`) does all of it in one run: LTE up, a recording uploaded window by window, the reply streamed and played, then played again as a `DynamicAudioSource`.

One recording is measured (8 kHz mono LPCM, `:windowSize` 8000, on a fenix 9 Pro): each `onData` is a WAV file of its own, a 44-byte header and then 16-bit little-endian PCM, and `:windowSize` counts the header, so a window holds 7956 bytes of sound. Strip the headers before joining windows. The rest isn't measured, and mj assumes:

- The same layout in other LPCM formats, and a default `:windowSize` of 1 s of audio.
- A stream's `:bufferSize` defaults to 32 KB.
- `isFormatSupported` says yes to LPCM in WAV and Opus in Ogg, and `getSupportedFilters` lists `FILTER_NREC`.
- Opus at run time (capture, streams, dynamic sources) is a gap: mj stops with an error that says so. Opus resources play as before.

## Two watches over ANT

[![White selects a queen move in Rooklight while Black waits on the other simulated watch.](../assets/rooklight-ant.png)](../assets/rooklight-ant.mp4)

[Watch Scholar’s mate on two watches (42-second MP4)](../assets/rooklight-ant.mp4). White hosts a table and Black joins it. Follow the taps and notation as each move reaches the other board. Both watches run the release build of Rooklight in `mj`.

> [!WARNING]
> Multiplayer has only ever run in the simulator. Nobody has tried it on two real watches, so expect surprises with pairing, range, dropped messages and timing.

`--peer APP` runs another watch beside the first, and the two share an ANT radio, so apps that talk over `Ant.GenericChannel` can be tested against each other. Repeat it for more watches. A step goes to the first watch unless it starts with the watch's number: `2: press down` presses DOWN on the second. `shot` puts every watch side by side, watch 1 on the left; `2: shot b.png` takes one watch alone. Each watch prints its log lines with its number, and the run fails if any watch crashes.

```sh
mj build demos/tictactoe
T=demos/tictactoe/bin/TicTacToe.prg
mj run $T --peer $T "wait 500ms; press enter; 2: press down; wait 1s; tap 232 243; wait 600ms; 2: tap 163 174; wait 600ms; shot out/ttt.png"
```

`mj record` with `--peer` puts the watches side by side in an animated PNG or MP4. A redraw on any watch adds a frame. Redraws at the same watch time share one frame and count once toward `--frames`. Sound comes from the first watch.

```sh
mj record $T out/ttt.mp4 --peer $T "wait 500ms; press enter; 2: press down; wait 1s; tap 232 243; wait 600ms; 2: tap 163 174; wait 600ms"
```

The watches take turns running 5 ms of watch time, always in the same order, so a run repeats exactly and a message reaches the other watch at most 5 ms late. The radio follows ANT's rules as Garmin documents them, not measurements:

- A master channel (`CHANNEL_TYPE_TX_NOT_RX`) sends once per `messagePeriod` (in 1/32768 s): an acknowledged message if one is queued, else its last broadcast. It then hears `EVENT_TX`, or `EVENT_TRANSFER_TX_COMPLETED` or `_FAILED` for an acknowledged one.
- A slave channel pairs with the first open master on the same network and frequency whose channel ID matches its own, where 0 matches anything. Then `getDeviceConfig` returns the master's ID. Its own messages go back in the master's next slot.
- A slave that finds no master within `searchTimeoutLowPriority` plus `searchTimeoutHighPriority` (units of 2.5 s; ANT's defaults, 2 and 10, when unset) hears `EVENT_RX_SEARCH_TIMEOUT` and then `EVENT_CHANNEL_CLOSED`. A paired slave that misses its master hears `EVENT_RX_FAIL`, and after 8 misses `EVENT_RX_FAIL_GO_TO_SEARCH`.
- A burst arrives whole in the next slot, with `onTransmitComplete`, or with `onTransmitFail` when no slave is listening.

On a real watch, airplane mode switches ANT off without telling the app: `open()` still returned true on a fenix 9 Pro (firmware 8.26), and then no event came, not even `EVENT_TX` or a search timeout. The simulator doesn't have airplane mode.

Without `--peer`, a channel reaches no one, and the simulator warns once. Real sensors, encryption and shared channels aren't simulated, and `relaunch`, `checkpoint` and `restore` don't work in a run with peers.
