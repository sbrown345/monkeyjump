# Not done yet

- HDR and wide colour on `mj web` pages. The watch's AMOLED may show stronger colours and brighter highlights than the page does. Nobody has measured the panel, so the page keeps to standard sRGB for now.
- Colour banding in off-screen buffers. `mj` cuts colours to the screen's 16 bits when they reach the screen, but keeps full colour in buffers that the watch may store in 16 bits, so fades built there may look smoother than on the watch. A screenshot of [MJ Probe's page 22](accuracy.md#watch-experiments-in-one-place-mj-lab) will settle it.
- Background events other than temporal ones, a glance's own input delegate and theme, and watch-face 1 Hz `onPartialUpdate` / power-budget enforcement. You can already script [GPS, weather and complications](scripting.md#watch-state), a watch face's redraws each second, or each minute after `sleep`, `wake` and `burnin`, data-field 1 Hz `compute()` with `--activity` CSV/GPX replay and `timer` steps, and BLE peripherals with `--ble`. Activity recording sessions run, but they don't write FIT files.
- The raw magnetometer and the gyroscope. An app's heading can be set, but `Sensor.Info.mag` reads zeros, and a sensor data listener gets no gyroscope or magnetometer samples.
- Measured costs for any watch other than the fenix 9 Pro. Other watches borrow its costs (with WristBench CPU/memory/I/O scaling in `profiles/scaling.json` where outside benchmark noise), labelled as estimates until measured with `mj lab push --device ID`.
- Values left on the operand stack during a call don't count toward the stack limit (fitted from two recursions that pass only their arguments).
- Communications pieces: messages from a companion phone app, FIT, GPX, audio and HLS downloads, Wi-Fi sync mode, and web requests from `mj test` unit tests. How long a request takes on the watch hasn't been measured.

## Future: environment builder

The skill's first step walks an agent through `mj doctor`. Left: fetching the SDK and device files without the SDK Manager (they need the user's Garmin login), and libmtp without Homebrew or nix.
