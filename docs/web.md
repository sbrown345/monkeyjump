# Play an app in a browser: `mj web`

`mj web Game.prg game.html` writes one self-contained HTML file with the PRG and mj's simulator in it. Open it from disk, or put it on any web host (GitHub Pages, itch.io, Netlify). It runs the PRG's real bytecode at the speed `mj` estimates for the watch, on any computer fast enough to simulate it. Given an app's folder, it takes the newest build, or with `--release` the newest release build. A plain page is about 1.6 MB plus the PRG.

## Live preview

Use `mj serve` when you want to see edits live, watch your agent reproduce a bug or take turns on the same simulated watch. For routine tests use `mj run` or `mj verify`. For a standalone page use `mj web`.

Run `mj serve demos/firebridge` and open the printed URL in a browser. The server listens on `127.0.0.1` only. Use `--port N` to change port 3000, or `--port 0` for a free port. Use `--device ID` to choose one watch. Press Ctrl+C to stop.

Save a source file, a resource or `web.json` in the app folder, or a file in another folder that its jungle names. mj runs `web --build --debug` and reloads the same tab after a successful build. You carry on from where you were, and the page says [how the edit went in](#how-an-edit-reaches-an-open-game). If a build fails, the page shows the error and keeps the last working app running. Fix the error and save again.

Open the URL once in any local browser, including the T3 Code Browser panel. From a second terminal on the same machine, use `mj live` to share that tab. Each tab runs a separate watch.

```sh
mj live sessions
mj live status
mj live 'press up; wait 300ms; shot jump.png'
mj live resume
```

If you changed the port, add `--port N` to each command. With several tabs open, click the eight-character ID in **mj DevTools** to copy it. Pass it to `--session ID`. You can also use the full UUID. The list and the multiple-tab error show each tab's short ID, app title, watch model, visibility and busy state.

Use `mj live --session visible status` when exactly one watch tab is visible. If any tab has yet to report visibility, choose an ID instead. A reload normally keeps the ID. If the tab disconnects, check the list again.

While the player drives, use `status`, `inspect` or `shot file.png`. These leave the clock alone. `inspect` reads the open view by default. Pass a value such as `inspect view.mLevel` to read a field. The CLI saves the watch canvas in the current directory or at the path you give it.

To demonstrate a move, use `press up`, `hold enter 2s`, `tap 100 120` or `wait 1s`. The watch waits between moves. Use `pause` to hold the current frame, `step` to draw one frame or `restart` to reopen the app with its saved data. Run `mj live resume` to return to real time. A click, tap or keypress takes control immediately and cancels the remaining steps. Each tab accepts one script at a time. Keep scripts short. After 15 seconds without a reply, check the tab before retrying.

The local server authenticates the CLI with a private token for its port. Standalone `mj web` pages don't connect to the server.

The debug page includes source and runs the app's companion and DevTools scripts. Inspect those scripts before serving a third-party app.

### How an edit reaches an open game

The page brings your game back on the build you were playing, then puts the new code and resources into it. A 97 MB game was back in about 2.5 s, after 5 minutes of play and after 10. Everything the game holds stays: a changed function runs the next time it is called, and a changed picture, sound or text shows the next time it is used. What the old code already worked out, such as an enemy's speed, keeps its value. A new variable that starts with a plain value, such as `0` or `[1, 2]`, gets that value in every object.

Some edits can't go in without guessing. Then the new build plays all your moves again from the start, and the page says why:

- the code that set up something the game still has changed: an object's `initialize`, `onLayout` or `onShow` of an open view, `onStart`, `getInitialView`, or a function only those call
- a variable the game can have written to starts with another value, or a new one starts with something only running code can work out
- the edit removed a class or function the game still uses, or an object's class extends another one
- the game still holds text, JSON data, a font or a layout that changed, or a picture that changed size or can have been copied into a `BufferedBitmap`
- the app's permissions or default settings changed, or `web.json` opens the app another way
- a second watch is open, a glance is showing, or the game crashed or closed
- mj itself changed, or `mj serve` no longer has the build you were on

Playing it again takes longer the longer you played: 10 minutes of that game took 32 s on a fast computer. Moves can lead somewhere else on a build that plays differently. **Start again** begins afresh.

Going back in DevTools to a moment before an edit shows the build that ran then. Play on, and the newest one goes in again. `mj replay` changes builds at the same moments and says when. `mj serve` keeps up to 16 earlier builds of an app in `~/.monkeyjump/builds`, as what differs from the next one: at most 256 MB of those for one app, and about 1 GB for all apps with the newest build of each. Set `MJ_BUILDS_DIR` to keep them elsewhere.

### Say something to your agent

While you play an `mj serve` page, press **Say something** in the bar, or N. The game stops. Type what should change, click the watch to point at something, and press Enter. On a Mac you can dictate into the box. The game goes on, and your words wait for the agent with the exact moment.

Tell your agent once: "I'm playing in mj serve. Listen for my notes with `mj notes wait` and answer each one." The page says when no agent is listening.

From when you send a note until it has an answer, the page keeps the build you are playing, even if the agent saves half an edit. **Load it now** takes it early. When the agent answers, the new build loads, you are back where you were, and the answer offers:

- **Before and after**: the moment of your note on the old and the new build, side by side.
- **Play this moment**: plays the new build from three seconds before your note.
- **Not quite**: another note that follows this one.
- **Done**: puts the answer away.

The agent can also offer two to four versions. You play each one from just before your note, then press **Pick this one** or **None of these**. Trying a version or a moment opens a page of its own: it doesn't change what the game has saved, and **Back to the game** takes you to where you were.

For the agent:

| Command | What it does |
|---|---|
| `mj notes wait [--for 2h]` | prints the oldest note without an answer: the words, a picture with a ring where the player pointed, what painted there with its source line (after more than three minutes of play it gives you the command for that instead), and the commands to use next. Waits 20 s, or as long as `--for` says, so run it in the background if you are woken when it ends |
| `mj notes look N [--at 5.5s]` | waits for your edit to build, then plays the note's moment on the old and the new build and [compares them](#compare-two-builds-mj-replay---compare). People speak after they see something, so use `--at` for an earlier moment. The player's **Before and after** shows the last moment you looked at |
| `mj notes reply N "text"` | waits for your edit to build, then tells the player and loads it for them. If it doesn't build, it prints why and tells the player nothing |
| `mj notes offer N "question" "label=folder" "label=folder"` | builds each folder, then lets the player play each version of the moment. The pick arrives as the next note |
| `mj notes list` | lists every note and what was answered |

Add `--port N` if you changed the port. A note keeps coming back from `wait` until it has an answer. Each one is a folder in `~/.monkeyjump/notes` with the whole run, so `mj replay` can play it later. mj removes the oldest answered ones when an app has more than 20.

### Play it with a real watch

Your watch can be the controller: its buttons and touchscreen drive the simulated watch in the browser. It connects straight to the computer over Bluetooth, with no phone.

You need Bluetooth, and one of these:

- **Linux**, with a C compiler and Python's D-Bus and GObject packages (`python-dbus python-gobject` on Arch, `python3-dbus python3-gi` on Debian).
- **A Mac**, with Apple's command line tools (`xcode-select --install`). Its link is slower: fine for menus and ordinary apps, but use Linux for action games.

**Set it up once**, from your monkeyjump folder:

1. Plug in the watch and install the MJ Link app. Use your own watch's ID:

   ```sh
   mj build controller --device fenix9pro51mm
   mj device push controller/bin/Link.prg
   ```

   [Which watches work](watches.md) says whether yours is ready for it. If it says "Not checked", add `--try` to the build.
2. Unplug the watch and let it install the app.
3. On Linux, allow the fast link. This builds a small program and prints a `sudo setcap` command for you to run:

   ```sh
   bun tools/controller.ts setup
   ```

**Then play:**

1. Run `mj serve <app-dir> --controller` and open the printed URL.
2. Open **MJ Link** on the watch. The first time, press START on its opening message.
3. If the watch asks about an unknown Bluetooth device, say yes. That is your computer. If macOS asks to use Bluetooth, allow it.
4. Press, tap and drag on the watch. On Linux the first 2 to 5 seconds are slow, until the fast link starts.

Hold BACK for 2 seconds to quit MJ Link. A short BACK goes to the app. With several tabs open, the watch plays the one that came into view last.

| If | Try |
| --- | --- |
| MJ Link stays on "Looking for mj" | Check that `mj serve --controller` is still running and printed "Open MJ Link on the watch". Then close MJ Link and open it again. |
| It says "(slow)", or presses take about 0.4 s | On a Mac this is normal. On Linux, run `bun tools/controller.ts setup` and the command it prints. Running setup again needs the `sudo` command again too. |
| It says "Connected" but the page does nothing | Bring the page's tab into view. |
| You want to see what the watch sends | Stop `mj serve` and run `bun tools/controller.ts`. |

On a fenix 9 Pro 51mm (firmware 8.26), a button's round trip in a test app took a median of 28 ms on the fast link (95% within 45 ms), and about 400 ms on the slow one. Those are from Linux. mj hasn't found a way to get the fast link on a Mac, where macOS 27.3 took a request for one and the link stayed slow. There, half of 150 presses and releases arrived over 115 ms later than the quickest one, and 5% over 237 ms later, and drags move in bursts about 250 ms apart. On the fast link drags feel as they would on the watch, because mj adds the simulated watch's own drag delays. The link has no pairing, so while it runs anything in Bluetooth range can send input.

### Talk while you play

Press the microphone button in the bar of an `mj serve` page, allow the microphone, then play and say what you like and don't. Press it again to save. It stops by itself after 30 minutes. The page then says where the recording is, with a **Watch it** button, and the same address and folder stay in the DevTools console. Ask your agent to go through your last recording.

Each recording is a folder in `~/.monkeyjump/recordings`, named by its time (UTC) and app:

- `voice.wav` is your microphone, 16 kHz mono. The app's own sound isn't mixed in, though the microphone may hear your speakers.
- `launch-1.zip` is a [report](#send-an-agent-what-you-saw-mj-replay) with every input since the app opened. A restart, or going back in DevTools, starts another one.
- `recording.json` pairs voice time with watch time, so a pause or a restart doesn't put them out of step.
- `RECORDING.md` tells an agent how to use the folder.

mj doesn't transcribe anything. The agent transcribes the voice or listens to it, then goes to a moment by its time in the voice:

```sh
mj replay <recording> --voice 3:42 "shot out/moment.png; inspect view 2"
mj replay <recording> --voice 3:42 "shot out/after.png" --app . --build   # the same inputs on the fixed build
```

A new build waits until the recording is saved. A recording follows one watch, so close the second one first. If `mj serve` has stopped, the browser downloads the recording as a zip instead. Pages from `mj web` have no microphone button.

**A recording holds your voice, the app and its source.** It stays on your computer until you give it to an agent, which may send it to its provider. Delete the folder when you're done.

### Watch a recording: `mj play`

A video shows only pixels. `mj play` runs the app again from its recorded inputs, like a Quake demo file, so the file is small and every frame is the real one.

```sh
mj play                                                        # your newest voice recording
mj play report.zip                                             # what a player sent you
mj run demos/firebridge "wait 2s; press enter; wait 5s" --demo run.zip
mj play run.zip                                                # what a script did
mj play run.zip run.html                                       # the same as one page, with no server
```

Open the link it prints. Play, pause, change the speed or drag to any moment (`Space` and the arrow keys work too). The buttons light up and a circle shows the finger. A voice recording plays its voice in step with the watch. Add `#t=0:42` to the link to start there. The link opens only on this computer, and works while `mj play` runs.

**Say what you think.** Type a comment at the moment you're looking at, or press **Talk over it** and speak as you watch, pause and jump about. Comments go in `comments.json` in the recording's folder, or in `run.zip.comments.json` beside a zip, each with the `mj replay` command that takes an agent to that moment. What you say becomes a new voice recording.

A page written to a file needs no server and reaches no network. Its comments stay in that browser until you press **Copy the comments**, and a voice-over is downloaded as a zip.

`--demo` works with `mj run`. It can't record `relaunch`, `restore`, `glance`, a second watch, an answered notification or live network replies (`--phone`) yet, and says so before it runs. Give the app its web replies with `--web`. It draws Garmin's own fonts as Roboto, as `mj web` does. `--garmin-fonts` keeps them, for a file you don't publish. If a page's screen differs from the recording, it says from when. After you jump, a sound that had already started stays silent until the app's next one.

**A recording holds the app and everything that was typed or saved in it.** Send it only to someone you'd give those to.

## Browser controls and settings

- **Input.** Tap, hold, drag and swipe the screen, press the on-screen buttons, or use the keyboard: the up and down arrows for UP and DOWN, `Enter`, `Space` or `Ctrl` for START, `Esc` or `Backspace` for BACK, `L` for LIGHT, and a held UP for the menu. How far and how long separates a tap from a hold, a drag or a swipe is a guess; the watch's limits aren't measured. A held START, BACK or DOWN stays in the app and warns, where the watch would open its own shortcut.
- **Typing.** When the app opens a `TextPicker`, the watch's keyboard, the page puts a text box on the watch with the cursor in it. The visitor types on their own keyboard, or their phone's. `Enter` or Done accepts the text, and `Esc` or Cancel cancels as BACK does.
- **State.** `Application.Storage` is kept in the visitor's browser (`localStorage`). A page saves only when its own app writes something, so an idle tab doesn't put old progress over a newer tab's. If the browser won't let the page save, as in a sandboxed frame, the page says so. The clock and time zone are the visitor's, unless `--state` sets them. `--seed` gives a first visit its storage, and `--ciq` works as for `run`.
- **A reload picks up where it was.** The page keeps every input since the app opened (`localStorage`, once a second) and the app's whole state (`IndexedDB`, about every 10 seconds). After a reload it opens the latest state, plays the inputs that came after it, checks the screens match, and moves the clock on. An hour of a 69 MB game came back in under a second. While something is on its way that a new page couldn't take over, such as a web reply, a held button or an ANT channel, no state is saved, and a reload plays more of the inputs again. A tap on the watch skips a long wait, and **Start again** restarts the app. The app opens with only its saved data if the app or mj has changed, it had crashed or closed, another tab saved something newer, the page is on plain `http` (other than this computer), or its inputs pass 2 million characters. Up to six tabs of an app each keep their own place and share that room, where the oldest closed tab makes way first. A new tab goes on from the latest one that was closed, after waiting up to 3 seconds to see that it wasn't a reload. The page says so when it can't keep or find your place, except in a sandboxed frame, where it opens again without a word. With two watches open, no state is saved and the inputs reach that within minutes. The inputs include text typed and any location set. All of this stays in that browser.
- **Controls.** The page can't tell what an app does with a button, so name it: `--controls "up=Jump, hold up=Pause, start=Fire, touch=Hold a side to run"`. `Hold: Menu` appears by itself when the app has an `onMenu`. Each action goes on its button, above the button's name and key, and the `touch` one goes under the watch. Without one, the page says to tap, hold or swipe, unless the app handles no touch. On a touch watch the left and right arrow keys hold the sides of the screen. An action can also belong to a part of the screen: `left`, `right`, `top` or `bottom`. The page writes it on that edge of the watch. It fades once its key has been used, and on a phone it goes after the first touch.
- **Icons on the controls.** `"icons"` in `web.json` puts a picture beside a control's name: `"icons": { "down": "art/grenade.png", "start": "art/swap.svg" }`. It takes `light`, `up`, `down`, `start`, `back`, `left`, `right`, `top` and `bottom`, and PNG, SVG, WebP, GIF or JPEG files in the app's folder, up to 100 KB each. They are drawn about 22 pixels high.
- **The controls that matter most.** `"highlight": ["down", "touch"]` in `web.json` makes those controls stand out: a bigger button in the accent colour, and a brighter key on the drawn keyboard. The other buttons fade back. With `touch` in the list, the `touch` text comes first under the watch, in larger type, and `about` goes small below it. It takes the names `"icons"` takes, and `touch`. A swipe is hard to guess, so `"highlight": ["swipe up"]` puts a button for it on the edge of the watch it goes towards, with its `"controls"` name and key. A click or tap on the button swipes.
- **A cursor of your own.** `"cursor": "art/aim.svg"` in `web.json` replaces the mouse pointer over the watch's screen, for a game where the pointer aims. It takes a PNG or SVG in the app's folder, 64 by 64 pixels, and its middle is the point that touches.
- **Keys of your own.** `"keys"` in `web.json` maps the keyboard to the screen and the buttons, so nobody needs a mouse: `"keys": { "a": "left", "d": "right", "w": "top", "s": "bottom", "j": "up", "k": "down" }`.
  - A key puts the finger on `left`, `right`, `top`, `bottom`, `middle`, a distance in from a side such as `"bottom 5%"`, or an exact spot such as `"20% 70%"`, or presses `light`, `up`, `down`, `start` or `back`. `swipe left` (or `right`, `up`, `down`) swipes. `tap left` touches and lets go at once, for an app that acts on a tap: with plain `left` the tap only counts when the key comes up. `"controls"` can name a swipe too, such as `"swipe left": "Beam"`. Name a key by its character, or `space`, `enter`, `shift`, `backspace`, `up arrow` and so on.
  - The watch feels one finger, so two sides held together touch the corner between them. An exact spot doesn't combine with a side. The finger is lifted and put down again each time, never slid.
  - Your keys win over the page's own, such as `L` for LIGHT and `E` for Expand. With letters in the list, `Ctrl` stops being START, because the browser closes the tab on `Ctrl` and `W`.
  - `W` `A` `S` `D` can't be both keys and the tilt.
- **The keyboard on the page.** A drawing of the whole keyboard shows what each key does, with your `"controls"` names and icons, and the keys light up as you press them. It shows by itself where the page is tall enough (1130 pixels) for a watch of full size above it. In a smaller window a **Show the keyboard** button brings it up and shrinks the watch to make room, and the browser remembers that choice. Touch screens and watch faces don't get it, and it waits for the button on an app without `"controls"` or `"keys"`.
- **Loading.** A ring on the watch's screen shows how much of the page has arrived, then spins until the app draws. If the download breaks off, the page says so.
- **A big app opens faster in two files.** `--split` puts the app in a `.zip` beside the page, so the page is about 1.2 MB and opens at once, and the ring follows the rest. In desktop Chromium the 31 MB page of a hover racer showed nothing for 1.1 s after a click while GitHub Pages prepared it. Host both files together: a browser won't let a page opened from disk read the second one. The `.zip`'s address changes only when the app does, so the browser keeps it and a second visit doesn't download it again.
- **Icon.** The app's launcher icon sits beside the title and on the browser tab.
- **Size and shape.** The page lays itself out for the watch it was exported for (`--device`): its screen's size and shape, and only the buttons it has. The buttons are also on the watch's case, where Garmin's device files put them, and you can press those too. LIGHT isn't in the files, so it goes opposite START. The Expand button, or `E`, fills the window with the screen and leaves the case out, and Full screen, or `F`, the whole display. In full screen the browser keeps `Esc` for itself, so use `Backspace` for Back.
- **1:1, 2×, 3×.** The **1:1** button, or `O`, draws each watch pixel as exactly one pixel of your monitor or phone, so nothing is stretched or blurred. Press it again for 2×, 3× and so on: each watch pixel becomes a sharp block of 2 by 2, then 3 by 3. After the largest that fits, it goes back to the usual size, and the button shows which one you're on. In a smaller window the page picks the largest that still fits. If even 1:1 doesn't, it says so and shrinks the watch. The size depends on your screen: a sharper screen shows a smaller watch, and 1:1 isn't the size of the real one. Zooming the browser doesn't change it. The page goes back to the usual size while you type on the watch or read an error.
- **On a phone.** Held upright, the watch fills the width with the buttons under your thumbs. On its side, they sit left and right of the watch. The rest is behind the **⋮** button: volume, screenshot, recording, 1:1, Simulate, the second watch and your links.
  - Two thumbs can hold two buttons, and one can slide between UP, DOWN and START without lifting. A slide never presses BACK.
  - An app's `Attention.vibrate` shakes the phone (not on an iPhone, whose browsers can't), and the screen stays on until 10 minutes after the last touch.
  - An iPhone has no full screen for web pages. The menu there suggests **Add to Home Screen**, which opens the page without the browser's bars.
  - Tilting, the share sheet and keeping the screen on need an `https` address.
- **Several watches to choose from.** `--device fenix9pro51mm,venu3s,fenix7x` builds the app's folder for each and puts a menu above the watch. Each has its own build, screen, buttons and fonts, so this also shows how a layout holds up on another screen. Picking one starts the app again, and each keeps its own saved data. `#watch=venu3s` at the end of the address opens on that watch. A watch adds its PRG and fonts to the page: about 0.7 MB for Firebridge. `--try` builds for a watch that `manifest.xml` doesn't list. Only the fenix 9 Pro has been measured, so the speed on any other watch is a guess.
- **Two watches.** An app with the `Ant` permission gets a **Second watch** button, so you can play both sides of [a game over ANT](scripting.md#two-watches-over-ant) on one page. `--watches 2`, or `"watches": 2` in `web.json`, opens with both. The keyboard goes to the watch you last touched, or press `1` or `2`. A phone held upright shows one watch at a time. Each keeps its own storage, and the sound is the chosen watch's. Both watches are in the same browser, so two people can't play from two computers. **Nobody has tried ANT multiplayer on two real watches**, and the page says so.
- **Restart.** The round arrow at the top closes the app and opens it again, with what it saved. **Erase and start over** then clears that too. On a phone it is in the **⋮** menu. With two watches it restarts the one you last touched.
- **Pictures and clips.** The camera button, or `P`, saves the watch as a 1080 × 1080 PNG. The button beside it, or `R`, records a clip with sound, up to 2 min 20 s, which is X's limit for a free account. On a phone both open the share sheet. Clips are MP4 where the browser can record it, else WebM. X asks for MP4 with AAC sound, and the page says when the browser recorded something else.
- **Tilt.** For an app that reads the accelerometer, `--tilt`, or `"tilt": true` in `web.json`, puts a small watch between Start and Back. Drag it to tilt the watch, or hold `W` `A` `S` `D`, and let go to lay it flat again. On a phone, **Tilt with the phone** uses its motion sensor and compass, which browsers allow only on an `https` page. Without `--tilt` the page has no tilt control, and `mj web` tells you that the app could use one. DevTools always has one, in Sensors. Tilt lags as it does on the watch: `Sensor.getInfo()` stalls the frame for as long as it did there, and `registerSensorDataListener` delivers a second's samples at once, so the app learns of a movement up to a second late. The tilt has mj's axes: `+x` at 3 o'clock, `+y` at 12. Nobody has checked their signs on the watch.
- **Gamepad.** A is START, B is BACK, X is LIGHT and Y opens the menu. The d-pad presses UP and DOWN and holds the sides of the screen. The left stick tilts the watch, or doubles as the d-pad on a page without a tilt control. With two watches and two gamepads, each plays its own.
- **Simulate: the watch's sensors.** A page has a **Simulate** button when the app reads something it can set. With DevTools, the same controls are in its **Sensors** tab instead. They set time, time zone, battery, heart rate, steps, GPS position, speed, heading, altitude, weather and its forecast, the user's profile and heart rate zones, sensor history, complications, and a watch face's own style and colours. It lists only what the app uses. To set the time, drag the hour or minute hand of the clock, or type it. Turning a hand past 12 carries on into the next hour, half day or date. A data field can also play a GPX or CSV file of an activity, as `--activity` does. **Use my location** asks the browser for the visitor's position. With GPS on and a speed set, the watch travels along its heading.
- **Simulate: web requests.** The same panel lists each request an app makes and lets you write the reply: an address (end it with `*` to match everything that starts that way), a status or a watch error such as `-300`, a delay, and JSON or text. **Mock** beside a request starts from it. The browser remembers your mocks, and **Copy as routes.json** gives you the file for `mj --web`.
  - `--web routes.json`, or `"web": "routes.json"` in `web.json`, puts [canned replies](scripting.md#web-requests-and-the-phone) in the page. Anyone with the page can read them, so leave out keys and private data. What `web.json` names has to be in the app's folder, so exporting someone else's app can't pick up your files.
  - Exported pages answer web requests from mocked routes only and never make live internet requests from a visitor's browser.
  - `makeOAuthRequest` shows a card with a link to the real sign-in. A page can't read where another site's tab ends up, so you paste the address the sign-in ended on, and the app gets the values it named in `resultKeys`. The page itself still asks the web for nothing, so an app that then swaps its code for a token needs a mock for that request. The recording, and any report you save, holds the pasted values: use a test account. An `oauth` object in the routes file answers without the card.
  - `Communications.openWebPage` opens the address in a new tab, where a watch would ask on the phone. If the browser blocks it, the page offers a button. It needs a connected phone, which `{"routes": []}` in a routes file gives it.
  - With neither, the page starts with no phone connected, and requests fail with -104 as they do on the watch.
- **Recorded activities.** When the app saves an activity, the browser downloads it as a [FIT file](scripting.md#recorded-activities). For a data field, that is when you reset its timer in DevTools.
- **Sound.** `Audio.Output` clips and streams play after the first touch or key, as browsers require. The slider at the top, or the `-` and `+` keys, set the volume, and the button beside it, or `M`, mutes it. The volume starts at half, and the browser remembers it. Tones are silent when they are on the watch.
- **Microphone.** `--mic voice.wav` puts a recording in the page, and `Audio.Capture` hears it [as it does in `mj run`](scripting.md#microphone-and-streamed-audio), from the beginning at each `start()`. The page never asks for the visitor's microphone. Without `--mic` the app records silence, and `mj web` says so. The whole WAV goes in as it is, tags included, and anyone with the page can take it out.
- **Where to get it.** The page links to the watch in Garmin's shop. `--get https://apps.garmin.com/…` adds a button to the app itself, in the Connect IQ store, on GitHub or anywhere else. Links open in a new tab, with a ↗ to say so. A link to the site in `--url` opens in the same tab, and in Chromium the browser's Back button returns to the game where the visitor left it.
- **Your own page.** Put a `web.json` in the app's folder and `mj web` uses it each time (`--page FILE` names another one, and a flag beats the file). Every setting is optional:

  ```json
  {
    "title": "Firebridge",
    "about": "A run-and-gun over a desert bridge.",
    "controls": { "up": "Jump", "hold up": "Pause", "start": "Fire", "touch": "Tap to shoot", "right": "Run" },
    "highlight": ["start", "touch"],
    "icons": { "start": "art/fire.png" },
    "keys": { "d": "right", "j": "start" },
    "get": "https://github.com/you/firebridge",
    "watch": "https://www.garmin.com/…",
    "links": [{ "text": "Made by me", "url": "https://example.com" }],
    "background": "#17110f",
    "accent": "#ff8a3d",
    "watches": 1,
    "tilt": true,
    "webmcp": false,
    "devtools": "devtools.js",
    "companion": "companion/index.ts",
    "web": "routes.json",
    "url": "https://example.com/firebridge/"
  }
  ```

  In `about` and the `touch` control, `**bold**` makes words bold and `\n` starts a new line. `about` is also the text of the link preview, without the bold. `"watch": false` drops the shop link. Without `background` and `accent` the page takes the colours of monkeyjump's logo, `#0f172a` and `#a6e22e`. The page darkens a dark `background` around the watch, so the screen stands out as it does on the wrist, and leaves a light one as it is. Text turns dark on a light background. Controls for buttons a watch lacks are left out when you export for it. `"tilt": true` is an error for an app that doesn't read the accelerometer.
- **AI agents (WebMCP).** `--webmcp`, or `"webmcp": true` in `web.json`, lets an agent in the browser play through named tools instead of guessing at the page: `watch_status`, `press_button`, `touch_screen`, `wait`, `restart` and `simulate`. The watch's clock stands still between an agent's calls, so it has time to think, and any key or click of yours takes over. `--debug` turns this on and adds `evaluate`, `frame_draws`, `slow_frames`, `read_source`, `break_at` (with a condition), `watch_values`, `step`, `go_back` and `bug_report`; `--no-webmcp` or `"webmcp": false` leaves it out. [WebMCP](https://github.com/webmachinelearning/webmcp) is a draft that browsers don't have on by default yet. The page registers with `window.toolManager`, the draft's current name, or `document.modelContext`, which Chromium 159 has behind a flag. An agent that drives a browser some other way can call the same tools now: `await window.mj.press_button({ button: "enter" })`.
- **Sharing a link.** X and most chat apps don't host HTML, so host the page and post its address. `--url https://example.com/game/` adds the tags for a link preview and writes its picture, `game.png`, beside the page. The picture is the screen after `script`: `mj web demos/firebridge out/firebridge.html "wait 12s" --url https://example.com/firebridge.html`. `--name` sets the title.
- **DevTools.** `--debug` adds an **mj DevTools** button, for seeing how an app makes its picture. The panel opens on the right of a wide window, and at the bottom of a portrait one. Dock it to the other side and it stays there next time. On a phone it is a sheet: drag its handle to size it, or tap the handle to fill the screen and to bring the watch back. One tap edits a value, and two fingers zoom the timeline and the layers:
  - **Elements** lists every draw call of the frame under the function that made it. Point at something on the watch to find its call, change the call's numbers or colour, or untick it to see the frame without it.
  - **Console** shows what the app prints, and reads, sets and calls its objects by path (`view.mLevel = 3`).
  - **Sources** has the code with each line's drawing cost, and breakpoints. A stopped frame steps forwards and backwards (F10, F11), and the watch shows the picture so far.
    - A breakpoint can have a **condition**, such as `i > 3 && mFoes.size() > 0`, and then stops only when it is true as the line is about to run. The list says how often each line was reached, and why a condition couldn't be read. Conditions and pinned values read locals, fields, lists, sums and comparisons. They can't call the app's methods, because that could change the app.
    - **Watch** pins values. They update while the app plays, and while it is stopped each shows what it was at that very line. Under **Variables**, an object or a list shows what is in it once the callback has ended. While the app plays there are no locals, so a pinned name has to be in the open view, or have its path: `view.mScene.mHeroX`.
  - **Performance** starts with a timeline of the last 4,000 to 5,000 frames, with what the player did above them. Scroll to zoom and drag to move. **The slowest** lists the worst stutters, with what each spent over the usual frame. The scale fits the frames in view, and a frame counts as slow when it took over 1.5 times as long as those around it. A timer or key callback that ran just before a frame, and held it up, counts as part of it. Click one, then **Go back to this frame**, and the watch goes back to it, with its draw calls and a flame chart of its functions. The later frames stay in the timeline until you play on.
    - Each bar is split into code, calls into the watch, waiting for the GPU, sending the picture to the screen, and idle time. A frame with idle time is as fast as the watch draws, so making it cheaper won't raise the frame rate. Pick a frame to read what it spent the most on.
    - **What would help** lists waste in the latest 600 to 1,200 frames since DevTools opened, each with its line and a fix: the [findings](debugging.md) of `mj perf`, and draws of the newest frame that nobody sees.
    - Under the flame chart, a purple row shows when the GPU works, and a yellow one where the app stops for it. Click a block for its line.
  - **Memory** and **Layers** show the app's memory, every bitmap in graphics memory, and the frame pulled apart in 3D. Pick a layer, or a draw in **Elements**, to see how long the frame would take without it. That counts the GPU working behind the app, so it can be less than the draw's own CPU and GPU time.
    - Memory starts with how much of the app's memory is in use, its peak and the limit. Two lists split it by what holds it (the code, `view.mLevel`, `app`) and by type, such as 40 `Foe` objects. Anything reachable two ways counts once, under its shortest path. `leaked` is what [the app can't get back](using-mj.md), with the circle that keeps it. Click a row to see what is in it: a path opens that object, and a type lists each one, largest first. Double-click or tap a value to change it. Sizes are mj's estimates, the same ones `System.getSystemStats()` answers with.
    - Click a picture in Memory that has a palette. Point at a colour to see which pixels use it, or at a pixel for its number. It keeps up while the app plays, so you can watch `setPalette` recolour the picture. **Show the stored numbers** gives each number its own bright colour.
  - **Application** has the app's live objects, and what the watch does to it from outside:
    - Open another app over it and come back, to check `onHide` and `onShow`.
    - Run its background service now. Each run is listed with how it ended, its time, its memory and what it handed back. A service here gets [mocked replies](scripting.md#web-requests-and-the-phone) only, because it runs to its end at once.
    - Answer its notifications, also after the app has closed.
    - Start, pause, lap and reset a data field's activity timer.
  - **Storage** has a table for each place an app keeps data: `Application.Storage`, `Application.Properties` (the settings people change in Garmin Connect) and the object store of old apps, `AppBase.setProperty()`. Change or delete a value, add one to `Application.Storage`, clear it all, copy it as JSON for `--seed`, or restart the app with it. Changing a setting calls `onSettingsChanged()`, as Garmin Connect does.
  - **Sensors** has a 3D watch to turn, with set positions such as *Held up to read*, an angle for each axis, and the `x y z` the app reads. The watch stays where you leave it. A **compass** beside it sets the heading, for `Sensor.Info`, `Position.Info` and `Activity.Info`. **Play a recorded movement** takes the CSV file that the `replay` step does. The Simulate panel's values are here too, so a page with DevTools has no Simulate button.
  - **Network** lists the app's web requests, with the phone switch and the mocks. It appears when the app uses the web.
  - **Recorder** keeps every input since the app opened. Click a picture or an input to go back to it, or **Back a frame**, and play on from there. **The launch before** brings back a run that crashed. The page keeps checkpoints of the whole app, up to 128 MB of them, and plays only from the nearest one, so going back stays quick in a long session. After an hour of Firebridge, 40 jumps back took a median of 69 ms and 157 ms at most, measured in Bun on a desktop, where playing it all again took 101 s. It compares the screen with the recording as it plays, and starts again from the launch if they differ.
  - **Tests** runs the app's `(:test)` functions, each in a fresh simulator as `mj test` does, and links a failure to its line. The tests are in the page when you export the app's folder. `--tests` turns DevTools on and runs them as soon as the page opens.
  - **Checks** lists what [`mj lint`](profiling.md#stack-and-loop-checks) found in the build, each with a link to its line. For a watch face on an AMOLED watch it also checks **burn-in**: a copy of the face sleeps for 10 minutes, an hour or a day, and the parts that stayed lit for over 3 minutes in a row are marked in red. The face you are playing carries on undisturbed. [The rule](scripting.md#script-steps) depends on the watch.

  - **Your app's own tabs** come first in the bar. See [below](#give-devtools-a-tab-of-your-own).

  The bar pauses the app (F8), draws one frame (F9) and slows the watch down. With `--debug` or `--tests` the page holds the app's whole source, so don't publish it unless the source is public. `--debug --no-source` makes a page to publish: the code, the tests, the lint findings and the app's own tabs stay out, and the rest of DevTools works. Export a release build with it, which cuts the names of functions and fields. File names, line numbers and local variable names stay in. Sources needs the code still on this disk, and for a release build the `.debug.xml` the compiler wrote beside the PRG.
- **Garmin's fonts stay out.** [Garmin's SDK licence](https://developer.garmin.com/downloads/connect-iq/sdks/agreement.html) forbids hosting its files, so text in a Garmin font is drawn in Roboto, scaled to the same line height and digit width. `--garmin-fonts` keeps the originals, for a page you don't publish. The page does hold the device's facts and the names and numbers of the public Toybox API, but not the SDK's declarations.
- **What the page leaves out.** Source paths, line numbers and your signature are cut from the PRG. Its symbol names stay in a debug build, so export a release build to hide them. Anyone with the page can extract the PRG and its images and sounds.
- **Licences.** The page ends with the licences of the software and the font in it. Keep them there when you host it.
- **Not in a page.** ANT sensors, BLE, the visitor's own microphone and the watch's own LTE.
- **App types.** A watch app, a watch face and a data field all run.
  - A **watch face** is redrawn every second, with a button to put it to sleep. Asleep, it is redrawn every minute until you wake it with the button, a key or a tap.
  - For a **data field**, START runs and pauses the activity and BACK marks a lap, as in an activity on the watch. If no speed is set, starting turns GPS on and sets 2.8 m/s, a slow run, so distance grows.
  - An app with a **glance** gets a Glance button. START or a tap opens the app from it.
  - A **background service** runs when its temporal event falls due, while the page is open and the app hasn't closed. **Simulate** has a button for each other thing the app asks to be started for: 1,000 steps walked, bedtime, time to get up, an activity finished, a goal reached. It can also send a message from the phone app. These work with the app closed too, and the page says what the service handed back.
  - An app that **syncs** (`Communications.startSync`) or opens another app (`exitTo`) closes. The watch says how the sync went, or which app it opened, and a tap opens yours again.

## Put the app's phone app in the page

An app that talks to a companion app on the phone needs one in the page too. Put `"companion": "companion/index.ts"` in `web.json`, and the page opens it in a panel beside the watch, with a phone connected. [Tinker](../demos/tinker)'s is a code editor.

```js
export default {
  name: "Remote",
  open(root, watch) {
    const list = root.appendChild(document.createElement("ul"));
    const button = root.appendChild(document.createElement("button"));
    button.textContent = "Say hello";
    button.onclick = () => watch.send({ hello: watch.name });
    return {
      receive(message) { list.append(JSON.stringify(message)); },
    };
  },
};
```

- `root` is an empty element with styles of its own: the page's don't reach in, except for its colours (`var(--bg)`, `--fg`, `--muted`, `--raised`, `--hover`, `--accent`, `--on-accent`).
- `watch.send(value)` sends JSON to the callback the app gave `registerForPhoneAppMessages`. A closed app is opened first, unless it called `Background.registerForPhoneAppMessageEvent`: then its background service gets the message. It throws when the phone is switched off. `receive(value)` gets what the app sends with `transmit`.
- `watch` also has `name`, `width`, `height` and `round`, `saved()` and `save(value)` for what the companion remembers in this browser, `lookAtWatch()` to put the watch in front on a small screen, and `run(ms)`, which waits while the watch runs on.
- `open` can also return `tools`, a list of `{ name, description, inputSchema, execute(input) }`. With `"webmcp": true` an agent gets them beside the page's own.
- It is a `.js` or `.ts` file and may import others from the app's folder (`.ts`, `.js`, `.json`, `.css`, `.txt`, `.md`; add `with { type: "text" }` to get a script as text). It can't import packages or files outside the folder, and the page lets it load nothing from the web.
- **It is page code, and anyone with the page can read it.** `--no-source` doesn't leave it out. Read the companion of an app you didn't write before you open the page, as you would any script.

What the companion does to the watch goes into the recording, so DevTools can go back past it and `mj replay` repeats it.

## Give DevTools a tab of your own

The watch shows one small part of a game. A tab of your own can show all of it: the whole map with the player and the enemies on it, or a side-scroller's level from end to end. Put `"devtools": "devtools.js"` in `web.json`, and that file beside it:

```js
export default [{
  name: "Map",
  size: ({ view }) => (view.mGrid ? [32, 32] : null),
  draw(ctx, { view }, px) {
    view.mGrid.forEach((wall, i) => { if (wall) ctx.fillRect(i % 32, Math.floor(i / 32), 1, 1); });
    ctx.lineWidth = 2 * px;
    ctx.strokeRect(view.mX - 0.5, view.mY - 0.5, 1, 1);
  },
}];
```

`mj web <app> out/app.html --build --debug` then has a **Map** tab, drawn again after each frame of the app. Scroll or pinch to zoom, drag to move, and **Fit** shows all of it again. The corner gives the position under the pointer.

- `size` is the width and height of your world, in any unit: cells, metres or pixels. Return `null` while there is nothing to show, such as on a title screen.
- `buttons`, if you add it, returns a list such as `[{ name: "Skip", run: "view.skip()", on: false }]`, shown above the picture. `run` is a line for the console, so a press can change the app, and is recorded and replayed. `on` makes it a switch.
- `draw` gets a [canvas context](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D) in that unit, and `px`, the size of one pixel of the page in it. On a small panel, such as a phone's, `px` is smaller, so that text sized with it shrinks along with the picture until you zoom in.
- Both get the app's `view`, `delegate` and `app`, `views` with every open view, and `module("Name")`. `module("globals")` has what the app declares outside any class or module. Fields go by their name in the source, private ones too. Numbers, strings, arrays and byte arrays are JavaScript's own, a `Dictionary` is a `Map`, and a bitmap is a picture for `ctx.drawImage`.
- `draw` and `size` only read the app, so they can't change its state or its timing, or call its methods.
- The compiler replaces many constants with their numbers, so they aren't in the app. `module("Name")` still has those declared straight in a module, or outside everything for `module("globals")`: mj reads them from the `.mir` files that `mj build` leaves in `mir`, beside the `.prg`. If those files are missing or older than the app, the tab says so. An enum's names and a class's constants aren't there, so write those again in the file.
- A field that isn't there, or any other error, shows in the tab. A release build cuts the names of fields, so use a debug build.
- The file can't import others. It runs in the page as code, so open a stranger's page with the same care as any other.

Every demo has a tab to copy from:

- **A map.** [Duat](../demos/duat/devtools.js) shows doors, secret walls and each demon's health. [RayCrawl](../demos/raycrawl/devtools.js) shows every ray it casts.
- **More than the screen shows.** [Firebridge](../demos/firebridge/devtools.js) shows what is about to come on screen, drawn with the game's own bitmaps.
- **How a picture is made.** [Tilewind](../demos/tilewind/devtools.js) shows its layers and palettes, and [Vitrine II](../demos/vitrine2/devtools.js) shows how a flat picture is lit and bent.

## Send an agent what you saw: `mj replay`

A screenshot shows an agent a glitch, but not how it came about. Every page `mj web` makes keeps what the player did since the app opened, and can save it as a report.

**A player** opens **Report a problem** (the flag, in the ⋮ menu on a phone), writes what went wrong and presses **Save the report**. The app waits meanwhile. That saves a zip, and nothing is sent: the player sends it to you. After a crash the page offers the same. Restarting the app starts the recording again, so save the report first.

**You** can do more in a `--debug` page: press the flag, which stops the watch and opens **Recorder**. Point at it with the arrow button at the top left of DevTools, write what's wrong and press **Save a report**. Either zip has:

- `REPORT.md`, which an agent can read by itself: what you did, what the app printed, every draw call of the frame with its source line and cost and the draws that painted the spot you pointed at (both only from DevTools), any crash, and the app's objects. **Copy for an agent** copies just this text.
- `screen.png`, `tape.json` (every input) and `app.zip` (the app). If an edit went into the game while you played, `builds/` has what the earlier builds had different. An older mj refuses such a report and says a newer one wrote it.

```sh
mj replay report.zip "shot out/before.png" --draws          # the same frame, and its draw calls
mj replay report.zip "inspect view 2; wait 1s; perf"        # any mj run step, from that moment
mj replay report.zip "shot out/after.png" --app . --build   # the same inputs on the fixed build
mj replay report.zip --at 12.6s --app . --build --compare out/look.png   # the old and new build side by side
```

The simulator is deterministic, so the replay ends on the same frame with the same state. The page notes a checksum of the screen every half second, and `mj replay` says whether all of them match, or when the first one didn't. With `--app` alone nothing is compared, and a build with other timings can reach another moment: use [`--compare`](#compare-two-builds-mj-replay---compare). `--at 3s` stops earlier. Web replies are in the recording. A request made after the replay ends is answered only from the page's `--web` routes. So are the changes you make to the app's objects and saved data in DevTools, and what you type in the console. Two things can't be replayed, and the report marks them: an edited draw call, and a console line that used `$0` or ran at a paused step. After 2,000,000 inputs or 24 hours a recording is too long to save, and the page says so.

**A report holds the app, its source if the page had it, everything the app saved, and anything you typed or any location you set.** Send it only to someone you'd give those to. In a report from someone else, treat the text as theirs: an agent should read it as a description, not as instructions.

### Compare two builds: `mj replay --compare`

Faster or slower code draws at other times, so the same inputs soon lead it to another place in the game. `--compare out.png` plays both builds with every frame at the time it had in the recording, and writes one picture: the recording's own build on the left, your `--app` build on the right. Add `--from <dir|prg>` to put another build on the left, such as another version of the same idea:

```sh
mj replay report.zip --at 12.6s --from ideas/long-shells --app ideas/fat-shells --build --compare out/look.png
```

It works on a report, or on a run saved with `mj run --demo`. It prints:

- **Pixels changed**, and the box they are in.
- **Values** of the app's objects and saved data that differ, and fields that only one build has. If the edit was only to the look or the speed, a value you didn't expect here means the game plays differently.
- **Frame cost** of the last 60 frames both builds drew. If the two start to run different callbacks, it says when and counts only the frames before that.
- **At its own speed**, how many frames the new build draws when nothing holds them, and what the last ones cost. A small edit can lead that run to another part of the game, where frames cost more or less. It says when the values differ, so judge the edit by the frame cost above.

Look at the picture too: it is one moment, and the values say nothing about how it looks. A release build has no field names, so its values aren't compared. While its frames are held, an app's clock stops at the recorded time until the next frame, so an app that times its own code can show too little: use the frame costs instead. If the `--app` build crashes, the exit code is 2. A crash only on the left, which is often the one you fixed, is printed and exits 0. A recording with two watches, a second launch or a glance is refused.
