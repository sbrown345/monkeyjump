import { DEFAULT_DEVICE } from "./sim/profile.ts";

type Topic = {
  group: "Start" | "Simulate" | "Check" | "Measure" | "Watch" | "Reference";
  summary: string;
  usage: string;
  details?: string;
  takesIds?: boolean;
  examples?: string[];
  related?: string[];
};

const runOptions = `A directory uses the newest .prg in bin/. Run mj build again after edits, or pass --build.

Run options
  --for 3s            run this long after the script: 3s, 500ms, 2m or plain seconds (default 1s with no script)
  --ciq 5.2.0         emulate older watch firmware (API level); missing APIs vanish
  --storage s.json    persist Application.Storage across runs (catches crash-on-relaunch);
                      a script's end doesn't close the app: finish with close to test saving on exit
  --seed s.json       start with this Application.Storage; the file is only read
  --full-pool-at N    graphics memory has no room for the Nth BufferedBitmap the app makes
  --build             compile the app directory first (mj warns when its .prg is older than its sources)
  --glance            run the app's glance instead of the app: the screen is the glance's box
  --background        run the app's background service instead of the app
  --phone             a phone is connected: web requests reach the network (real HTTP)
  --web routes.json   a phone is connected and answers from this file; with --phone too,
                      URLs the file doesn't cover go to the network
  --lte               the watch has its own LTE modem: once the app calls enableConnection,
                      web requests reach the network over it (with --web, the file first)
  --allow-http        let plain http:// through (Garmin's simulator and the phone want https)
  --mic voice.wav     Audio.Capture records this file (any rate, mono or stereo); silence without it
  --activity run.gpx  feed a CSV or GPX run into Activity.Info, a data field's 1 Hz compute() and a recorded activity
  --ble strap.json    simulate a BluetoothLowEnergy peripheral (and optional Sensor heartBeatIntervals)
  --wall-clock        hold watch time to the wall clock, and stream all logs for live servers
  --state 'time=2026-03-29T00:59;location=51.5,-0.12;battery=12'
                      start the watch in this state (repeatable); the state step changes it
                      during a run. Keys: docs/scripting.md "Watch state"
  --peer APP          run another watch beside this one (repeatable), sharing its ANT radio;
                      "2: press enter" sends a step to it, and shot puts the watches side by side
  --no-log-file       time println as a released app does (no LOGS/<APP>.TXT): ~2 ms, not ~6
  --timeline t.jsonl  record the run's timeline (as timeline on) and write it as JSON lines
  --trace t.json      export a Chrome trace: every frame, callback and input, plus calls,
                      draws and screenshots for the slowest 24 frames, and the findings
  --demo FILE.zip     (mj run) save the run for mj play, so someone can watch it in a
                      browser. It draws Garmin's own fonts as Roboto, as mj web does
  --trace-frames N    set how many frames --trace keeps
  --trace-from 3s     ignore frames that started before this watch time
  --assume 'Fn=1ms,Other=0'
                      what-if: each call to Fn (its whole subtree) costs 1 ms of watch time;
                      it still runs. Names as mj prof --by fn prints them. Repeatable
  --json              machine-readable output
  --quiet             no log echo
  --device ID         device profile (default: the app manifest's ${DEFAULT_DEVICE} if listed, else its first watch)
  --boost 'cpu=4,mem=4M,pool=8M'
                      what-if: a faster, bigger watch. cpu divides compute and drawing costs,
                      mem sets app memory, pool the graphics pool, watchdog the bytecodes per
                      callback (default the device's × cpu). Also MJ_BOOST; any command
  --release           with --build, compile the release
  --full              show every log entry, trace path and finding

Exit 1 for a failed step or budget, 2 for an app crash and 4 for an API missing in mj.`;

export const topics: Record<string, Topic> = {
  "doctor": {
    group: "Start", summary: "Check the SDK, Java, signing key, devices, PATH, skill and app",
    usage: "mj doctor [app dir] [--json]",
    examples: ["mj doctor ."],
    related: ["new", "build"],
  },
  "new": {
    group: "Start", summary: "Create an app or copy a demo",
    usage: "mj new <dir> [--name Name] [--type watchapp|watchface|datafield|glance] [--device ID[,ID…]] [--json]",
    details: `mj new <dir> --from DEMO [--name Name]
A new project includes debug and release builds, a perf suite and AGENTS.md.
A demo copy gets a new name, class, app IDs and PRG. It keeps the demo’s type and watches.`,
    examples: ["mj new Trail", "mj new IceBridge --from firebridge"],
    related: ["build", "shot"],
  },
  "build": {
    group: "Start", summary: "Compile a project with monkeyc",
    usage: "mj build [dir] [--release] [--profile] [--device ID] [--try] [--cold] [--typecheck 0-3] [--jungle F.jungle] [--out F.prg] [--json]",
    details: `--cold starts a fresh compiler. Otherwise mj reuses a warm JVM.
Builds share a concurrency limit, which MJ_COMPILERS=N changes. MJ_RESOURCE_CACHE=0 disables packed resource sharing.
--profile has the watch itself time every function while the app runs.
mj device logs then copies what it wrote, <APP>.PRF.
--try builds for an installed device missing from manifest.xml.
--typecheck 0 accepts older projects that fail strict checks.`,
    examples: ["mj build Trail"],
    related: ["run", "shot", "perf"],
  },
  "export": {
    group: "Start", summary: "Package an app for Garmin's store, as a beta or the public app",
    usage: "mj export [dir] --setup [--name NAME] | --env beta|prod | --pictures DIR [--json]",
    details: `--setup, once per app, writes store.json: the prod app ID, a new beta ID and name
(--name, else the app's name and "Beta"), and a hash of the public signing key. Commit it.
--env builds a release .iq for every watch in the manifest and checks its app ID, key and
watches. It goes to bin/beta/ or bin/prod/, with the steps to upload it by hand.
--pictures, alone or with --env, checks the store page's pictures and stops if one is
too big or there are over 5 screenshots: screenshot*, icon* and hero* in DIR.
Signs with CIQ_KEY, else ~/.monkeyjump/developer_key.der, and never makes a key.
Back the key up: without it, Garmin takes no more updates to the app.`,
    examples: ["mj export Trail --setup", "mj export Trail --env beta", "mj export --pictures Trail/store"],
    related: ["build", "device push"],
  },
  "version": {
    group: "Start", summary: "Print the version, commit and source folder",
    usage: "mj version",
    examples: ["mj version"],
    related: ["update", "doctor"],
  },
  "update": {
    group: "Start", summary: "Bring this mj up to date with main",
    usage: "mj update",
    details: `Every command looks for new commits once an hour, and prints OLD MJ while this mj is behind.
MJ_NO_UPDATE_CHECK=1 turns that off. A copy of mj inside another repository needs an mj-copy.json.`,
    examples: ["mj update"],
    related: ["version", "doctor"],
  },
  "run": {
    group: "Simulate", summary: "Run a script in watch time",
    usage: "mj run <app.prg|dir> [script] [options]",
    details: runOptions,
    examples: ["mj run Trail \"wait 1s; press enter; wait 1s\""],
    related: ["script", "shot", "play"],
  },
  "shot": {
    group: "Simulate", summary: "Save the final screen as a PNG",
    usage: "mj shot <app.prg|dir> <out.png> [script] [run options]",
    details: `Put the output path before the script. Use --build to compile first. See mj help run for shared flags.`,
    examples: ["mj shot Trail trail.png \"wait 1s\""],
    related: ["run", "script", "record"],
  },
  "record": {
    group: "Simulate", summary: "Capture an animated PNG or MP4",
    usage: "mj record <app.prg|dir> <out.png|out.mp4> [script] [run options]",
    details: `  capture up to --frames N app frames (default 600)
  .mp4 with sound needs ffmpeg. --fps N sets the video
  frame rate (1 to 240, default 30).
  .png --audio adds a .wav and a .html page that
  plays the animation and sound together.
  --from 9s starts the recording at that watch time
  --sheet out.png also writes a contact sheet of frames
  --layers DIR also saves what each function draws as its own
  see-through PNGs (.mp4 only). --by line|draw splits it finer,
  --margin 100 keeps what is drawn up to 100 px off the screen,
  --values view.mX,view.mY notes those for every picture`,
    examples: ["mj record Trail trail.png \"wait 2s\" --sheet frames.png"],
    related: ["run", "script", "shot"],
  },
  "serve": {
    group: "Simulate", summary: "Rebuild and reload a local watch as you edit",
    usage: "mj serve <app-dir> [--port N] [--device ID] [--controller]",
    details: `  Open the printed loopback URL. Each successful build reloads
  the same tab with DevTools and the app's source. A failed
  build shows the error over the last working app.
  The microphone button records your voice as you play and saves
  it with every input in ~/.monkeyjump/recordings, where mj play
  shows it again.
  --controller lets a real watch that runs MJ Link press the
  buttons and touch the screen, over this computer's Bluetooth
  (Linux, or a slower link on a Mac).
  The default port is 3000. Use 0 for a free port. Ctrl+C stops it.`,
    examples: ["mj serve demos/firebridge"],
    related: ["notes", "live", "web", "replay"],
  },
  "notes": {
    group: "Simulate", summary: "Hear what the player says in an mj serve page, and answer it",
    usage: 'mj notes <wait [--for 30m]|look N [--at 5.5s]|list|reply N "text"|offer N "question" "label=folder"...> [--port N]',
    details: `  In the page, Say something (N) stops the game. The player types, and can
  click the watch to point. Each note keeps the run up to that moment.
  wait                  print the oldest note without an answer: the words,
                        a picture, what painted where they pointed, and the
                        commands to try your edit on that moment. Waits 20 s,
                        or as long as --for says
  look N                wait for your edit to build, play the note's moment
                        on the old and the new build, and put both in one
                        picture, with what changed in numbers. --at looks at
                        an earlier moment, and the player's Before and after
                        then shows that one
  reply N "text"        wait for your edit to build, then tell the player.
                        Their page loads the build and goes back to where
                        they were. If it doesn't build, says why instead
  offer N "question"    let the player play two to four versions, each from
                        a folder of its own, from just before the note. It
                        builds them first. Their pick arrives as the next note
  list                  every note, and what was answered
  A note comes back from wait until it has a reply or an offer.
  Notes stay on this computer, in ~/.monkeyjump/notes.`,
    examples: ["mj notes wait --for 2h", "mj notes look 3", "mj notes reply 3 'The door now stays open for 2 s'", "mj notes offer 4 'Which jump?' 'floaty=../jump-a' 'heavy=../jump-b'"],
    related: ["serve", "replay"],
  },
  "live": {
    group: "Simulate", summary: "Observe or drive a browser tab opened from mj serve",
    usage: "mj live <sessions|script> [--session ID] [--port N]",
    details: `  Use sessions to list tabs by app, watch, visibility and busy state.
  With several tabs, use --session ID with the short ID from mj DevTools
  or the full UUID. Use --session visible only when exactly one tab is
  visible and all tabs have reported visibility.
  Match the port printed by mj serve (default 3000).
  Observe with status, shot file.png or inspect [expression].
  Take control with pause, step (one frame), restart, press BUTTON,
  hold BUTTON 2s, tap X Y or wait [duration]. Use resume to hand back.
  A click, tap or keypress cancels the rest of the script.`,
    examples: ["mj live sessions", "mj live 'press up; wait 300ms; shot jump.png'", "mj live resume"],
    related: ["serve", "run"],
  },
  "web": {
    group: "Simulate", summary: "Export a playable web page",
    usage: "mj web <app.prg|dir> <out.html> [script] [--build --release]",
    details: `  Supports touch, keyboard and sound. --name sets its title. --controls
  "up=Jump, hold up=Pause, touch=Tap to aim" labels its
  buttons with what they do. --get URL links to where the
  app can be had. web.json in the app's folder, or --page FILE,
  keeps these with a description, links and colours. --url PAGE
  adds a link preview and writes its picture, the screen after
  script. --seed, --state, --mic and --ciq work as for run.
  Garmin's own fonts are drawn as Roboto; --garmin-fonts keeps
  them, for a page you don't publish. An app that uses ANT gets
  a button for a second watch, and --watches 2 opens with both.
  --tilt puts a tilt control beside the watch.
  --device ID,ID… builds the app for each of them and adds
  a menu to pick one (--try for one manifest.xml lacks).
  --web routes.json answers the app's web requests from that
  file (a page never uses the internet). --debug adds
  DevTools to the page, with the app's source and its
  (:test) functions in it; --tests also runs them at once,
  and --debug --no-source leaves both out.
  "devtools" in web.json adds the app's own tabs.
  "companion" adds the app's phone app beside the watch.
  --split puts the app in a file beside the page, so a big
  one opens at once and shows how far it has loaded
  --webmcp offers the page's controls to an AI agent as
  WebMCP tools (on with --debug; --no-webmcp leaves them out)`,
    examples: ["mj web Trail trail.html --build --release"],
    related: ["serve", "replay", "run"],
  },
  "play": {
    group: "Simulate", summary: "Watch a recording in a browser, and comment on it",
    usage: "mj play [recording|report.zip] [out.html] [--port N]",
    details: `  Takes a voice recording's folder, a report from a page or a
  file from mj run --demo. Without one it plays the newest
  recording in ~/.monkeyjump/recordings.
  Open the printed link, which works while mj play runs. Add
  #t=0:42 to it to start at that time. Comments go in
  comments.json in the folder, or beside the zip, and are printed
  here. Each has the mj replay command for its moment.
  With out.html it writes one page that needs no server.
  Comments made there stay in that browser until copied.`,
    examples: ["mj play", "mj play level2.zip", "mj play level2.zip level2.html"],
    related: ["run", "replay", "serve"],
  },
  "replay": {
    group: "Simulate", summary: "Replay a web report or voice recording and run steps there",
    usage: "mj replay <report.zip|recording> [script] [--app dir] [--at 3s] [--compare out.png [--from dir]] [--voice 3:42] [--draws] [--json] [--quiet] [--full]",
    details: `  --app <dir|prg> [--build]                    give the same inputs to this build, to check a fix
  --at 3s                                      stop there instead of at the end
  --compare out.png                            with --app: play both builds at the recorded frame times and
                                               write both screens at that moment, the recording's build on
                                               the left. Lists the values and frame costs that differ.
                                               Exit 2 if the --app build crashed
  --from <dir|prg>                             put this build on the left instead, to compare two versions
  --voice 3:42                                 stop where the game was at that time in the voice.
                                               Takes a folder from ~/.monkeyjump/recordings
  --draws                                      list every draw call of the last frame`,
    examples: ["mj replay report.zip --app Trail --build", "mj replay report.zip --at 12.6s --app Trail --build --compare out/look.png", "mj replay <recording> --voice 3:42 'shot out/moment.png'"],
    related: ["web", "script"],
  },
  "test": {
    group: "Check", summary: "Build and run each (:test) function in a fresh simulator",
    usage: "mj test [dir] [--filter re] [--jobs N] [--device ID,ID|all] [--prg FILE] [--typecheck 0-3] [--no-log-file] [--json]",
    details: `--device all tests every watch in the manifest. Exit 1 on failure.`,
    examples: ["mj test Trail"],
    related: ["verify", "lint"],
  },
  "lint": {
    group: "Check", summary: "Check for watch-only problems",
    usage: "mj lint <app.prg|dir> [--ciq X.Y.Z] [--json]",
    details: `  --stack-report                             show the deepest resolved stack path per entry
  --perf-baseline FILE                       fail if loop findings grow or cost more
  --write-perf-baseline                      write FILE (default perf-lint.json)`,
    examples: ["mj lint Trail --stack-report"],
    related: ["has", "perf"],
  },
  "check": {
    group: "Check", summary: "Build, lint, launch and test an app in one go",
    usage: "mj check [dir] [--full] [--spec FILE] [--secs N] [--jobs N] [--device ID] [--json]",
    details: `Builds the debug build, lints it, runs it for 5 s of watch time without input (--secs)
and runs its (:test) functions. --full also searches input orders for crashes (mj verify,
with your rules from --spec), builds the release, and compares the speeds in perf.json
with their baselines. "none" is a step with nothing to check, such as no tests or no
baseline. Exit 1 when a step fails. Warnings are listed and don't fail it.`,
    examples: ["mj check", "mj check Trail --full"],
    related: ["build", "lint", "test", "verify"],
  },
  "eval": {
    group: "Reference", summary: "Run a few lines of Monkey C and print the answer",
    usage: "mj eval '<Monkey C>' | - [--out shot.png] [--for 2s] [--typecheck 0-3] [--device ID] [--json]",
    details: `An expression prints its value. Statements print what they return. Both print what the
code took on the watch. Functions and classes can come first, imports and permissions
are added for you, and dc is the screen: --out saves what was drawn. - reads the code
from standard input. --for keeps the app open longer, for timers and callbacks.
Exit 1 when it doesn't compile, 2 when it crashes, 4 for an API mj lacks.`,
    examples: [`mj eval '"a,b".split(",", null)'`, `mj eval 'dc.fillCircle(200, 200, 50);' --out circle.png`],
    related: ["docs", "has"],
  },
  "docs": {
    group: "Reference", summary: "Look up an API or topic in Garmin's docs and mj's findings",
    usage: "mj docs <API | words | Guide/Page[#section]> [--device ID] [--full] [--json]",
    details: `An API's name prints what Garmin says, its cost on the watch and what we found about it.
Other words search mj's pages, Garmin's guides in the installed SDK, and the
Markdown notes in the repository you are in. --full prints every finding whole.
Exit 2 when nothing matches.`,
    examples: ["mj docs Dc.drawBitmap2", "mj docs partial update", "mj docs Core_Topics/Glances#best-practices"],
    related: ["has", "profile"],
  },
  "has": {
    group: "Check", summary: "Check an API against the SDK, watch and mj",
    usage: "mj has <Scope.member> | <Scope> [has] :member | --app <prg|dir> [--device ID] [--ciq X.Y.Z] [--json]",
    details: `--app checks every Toybox API the PRG calls. Exit 0 for yes or partial, 2 for unknown, 3 for unavailable on target and 4 for missing in mj.`,
    examples: ["mj has Graphics :createBufferedBitmap", "mj has --app Trail"],
    related: ["docs", "lint", "profile"],
  },
  "verify": {
    group: "Check", summary: "Search for crashes and broken invariants",
    usage: "mj verify <app.prg|dir> [--secs 30] [--depth N] [--walk 40] [--spec FILE] [--actions \"a;b\"]",
    details: `  [--saves a.json,b.json|DIR] [--full-pool]
  [--seed N] [--jobs N] [--state K=V] [--web routes.json] [--out FILE] [--json]
  look for a way to crash the app or break rules in --spec FILE:
  every input order up to a depth, then random walks. Prints the
  shortest script for each finding; exit 1 on a crash or broken invariant.
  --saves starts from saved games (Application.Storage as JSON), and
  --storage FILE from that one too. Neither is ever written.
  --full-pool then plays again to each place that makes a
  BufferedBitmap, with no graphics memory left for that one`,
    examples: ["mj verify Trail --secs 5"],
    related: ["test", "script"],
  },
  "diff": {
    group: "Check", summary: "Compare println output with Garmin’s simulator",
    usage: "mj diff <app.prg|dir> [script] [--secs 8] [--show] [--garmin-from FILE] [--json]",
    details: `--garmin-from compares saved output without launching Garmin. --show prints lines.`,
    examples: ["mj diff Trail --show"],
    related: ["run", "fuzz"],
  },
  "fuzz": {
    group: "Check", summary: "Compare random Monkey C cases with Garmin’s simulator",
    usage: "mj fuzz [--seed N] [--rounds 5] [--cases 250] [--fatal 1] [--secs 20] [--device ID]",
    examples: ["mj fuzz --rounds 1"],
    related: ["diff"],
  },
  "fuzz app": {
    group: "Check", summary: "Compare random view, timer and storage calls with Garmin’s simulator",
    usage: "mj fuzz app [--seed N] [--rounds 3] [--episodes 20] [--device ID]",
    details: "Each episode is a few steps, 250 ms apart. A difference is shrunk by dropping steps.",
    examples: ["mj fuzz app --rounds 1"],
    related: ["fuzz"],
  },
  "fuzz watch": {
    group: "Check", summary: "Build the probe fuzz stage with checksums from both simulators",
    usage: "mj fuzz watch [--fresh] [--device ID]",
    details: "--fresh recalibrates previously checked cases.",
  },
  "disasm": {
    group: "Check", summary: "Show app bytecode with source lines",
    usage: "mj disasm <app.prg|dir> [--fn name]",
    examples: ["mj disasm Trail --fn onUpdate"],
    related: ["prof"],
  },
  "perf": {
    group: "Measure", summary: "Report frame times, hotspots and findings",
    usage: "mj perf <app.prg|dir> [script] [--budget MS] [run options]",
    details: `Frame times measure drawing work. FPS measures how often the app draws, including idle time.
A static screen can draw just once. Try pressing a button to trigger another frame.
The watchdog limits bytecode operations per callback. Compare it with the busiest frame.

--budget exits 1 if frame p95 exceeds the budget in watch ms or no frames were drawn.
--trace FILE saves a Chrome trace. --full shows all findings and trace paths.
See mj help run for --trace-frames, --trace-from, --json and other run options.`,
    examples: ["mj perf Trail \"wait 2s\"", "mj perf Trail \"wait 1s; press enter; wait 1s\" --trace trace.json"],
    related: ["run", "prof", "perf-suite"],
  },
  "prof": {
    group: "Measure", summary: "Break down bytecode and native watch time per frame",
    usage: "mj prof <app.prg|dir> [script] [--by fn|line|op] [--top N] [--frames N | --measure STEPS] [--json]",
    details: `  [--compare FILE] [--ratchet FILE [--write-ratchet]]
  [--tolerance-pct N] [--tolerance-ms N] [--new-threshold-ms N] [--assume Fn=1ms]
  [--watch FILE.PRF]

--watch compares with the function times a watch recorded. Make the .prg with
the --profile flag of mj build, run it on the watch, then copy the file with
the device logs command. Profile the same .prg here, drawing the same screens.`,
    examples: ["mj prof Trail \"wait 2s\" --by line --top 10"],
    related: ["perf", "disasm"],
  },
  "perf-suite": {
    group: "Measure", summary: "Check scenarios in parallel against their baselines",
    usage: "mj perf-suite <suite.json> [--jobs N] [--only re] [--write] [--json]",
    details: `--write updates baselines. Exit 1 on a regression.`,
    examples: ["mj perf-suite Trail/perf.json"],
    related: ["prof", "perf"],
  },
  "profile": {
    group: "Watch", summary: "Show hardware, buttons, timing costs and sources",
    usage: "mj profile [--device ID] [--json]",
    examples: ["mj profile"],
    related: ["similar", "perf"],
  },
  "similar": {
    group: "Watch", summary: "Find installed watches closest to an uninstalled model",
    usage: "mj similar <deviceId> [--json]",
    related: ["profile", "build"],
  },
  "device": {
    group: "Watch", summary: "Access a watch over USB using MTP",
    usage: "mj device <command>",
    details: `Ask the watch owner before writing to the watch or deleting files.`,
    related: ["profile", "build"],
  },
  "device wait": {
    group: "Watch", summary: "Wait for the watch",
    usage: "mj device wait [seconds]",
    related: ["device"],
  },
  "device ls": {
    group: "Watch", summary: "List files",
    usage: "mj device ls [path]",
    related: ["device"],
  },
  "device push": {
    group: "Watch", summary: "Lint and install a PRG",
    usage: "mj device push <app.prg> [--new-signer] [--replace]",
    details: `Ask the watch owner before changing files on the watch.

Says whether it is the debug or the release build, which commit it is from, and
what else is waiting to install.

  --replace     push even if it takes the place of a release build that was pushed,
                or of another app still waiting to install under the same file name
  --new-signer  push a build signed with another key: the app loses its saved data`,
    related: ["device"],
  },
  "device installed": {
    group: "Watch", summary: "List installed apps",
    usage: "mj device installed",
    related: ["device"],
  },
  "device put": {
    group: "Watch", summary: "Copy a file to the watch",
    usage: "mj device put <file> <dir> [name]",
    details: `Ask the watch owner before changing files on the watch.`,
    related: ["device"],
  },
  "device pull": {
    group: "Watch", summary: "Copy a watch file to the computer",
    usage: "mj device pull <path> [local]",
    related: ["device"],
  },
  "device get": {
    group: "Watch", summary: "Alias for pull",
    usage: "mj device get <path> [local]",
    related: ["device"],
  },
  "device logs": {
    group: "Watch", summary: "Copy app logs",
    usage: "mj device logs <APP> [dir]",
    related: ["device"],
  },
  "device crashes": {
    group: "Watch", summary: "Copy crash reports",
    usage: "mj device crashes [dir]",
    related: ["device"],
  },
  "device touch": {
    group: "Watch", summary: "Create an empty file on the watch",
    usage: "mj device touch <dir> <name>",
    details: `Ask the watch owner before changing files on the watch.`,
    related: ["device"],
  },
  "device del": {
    group: "Watch", summary: "Delete a file from the watch",
    usage: "mj device del <path>",
    details: `Ask the watch owner before changing files on the watch.`,
    related: ["device"],
  },
  "probe": {
    group: "Watch", summary: "Measure real watch costs",
    usage: "mj probe <command>",
    related: ["lab", "profile"],
  },
  "probe build": {
    group: "Watch", summary: "Build MJ Probe",
    usage: "mj probe build [--device ID]",
    related: ["probe"],
  },
  "probe push": {
    group: "Watch", summary: "Install MJ Probe on the watch",
    usage: "mj probe push [--rebuild] [--device ID]",
    related: ["probe"],
  },
  "probe read": {
    group: "Watch", summary: "Read probe measurements",
    usage: "mj probe read [log] [--partial] [--device ID]",
    related: ["probe"],
  },
  "probe compare": {
    group: "Watch", summary: "Compare measurements with simulator costs",
    usage: "mj probe compare [log] [--prg FILE] [--device ID]",
    related: ["probe"],
  },
  "probe sim": {
    group: "Watch", summary: "Run the probe in mj",
    usage: "mj probe sim [--device ID]",
    related: ["probe"],
  },
  "probe cards": {
    group: "Watch", summary: "Generate probe cards",
    usage: "mj probe cards [--out DIR] [--device ID]",
    related: ["probe"],
  },
  "probe risky": {
    group: "Watch", summary: "Build or install deliberate crash tests",
    usage: "mj probe risky build|push [--device ID]",
    related: ["probe"],
  },
  "probe risky build": {
    group: "Watch", summary: "Build deliberate crash tests",
    usage: "mj probe risky build [--device ID]",
    related: ["probe"],
  },
  "probe risky push": {
    group: "Watch", summary: "Install deliberate crash tests only with explicit permission to crash the watch",
    usage: "mj probe risky push [--device ID]",
    related: ["probe"],
  },
  "probe read-risky": {
    group: "Watch", summary: "Read crash-test results",
    usage: "mj probe read-risky [log] [--device ID]",
    related: ["probe"],
  },
  "lab": {
    group: "Watch", summary: "Plan and run watch experiments",
    usage: "mj lab <command> [ids] [--device ID] [--crash]",
    related: ["probe", "profile"],
  },
  "lab plan": {
    group: "Watch", summary: "List watch experiments",
    usage: "mj lab plan [ids] [--device ID] [--crash]",
    details: `--crash adds MJ Risk. Get explicit permission to crash the watch before installing it.`,
    related: ["lab"],
  },
  "lab build": {
    group: "Watch", summary: "Build experiments without a watch",
    usage: "mj lab build [ids] [--device ID] [--crash]",
    details: `--crash adds MJ Risk. Get explicit permission to crash the watch before installing it.
For speed, --from PART skips earlier parts.`,
    related: ["lab"],
  },
  "lab push": {
    group: "Watch", summary: "Install experiments on a watch",
    usage: "mj lab push [ids] [--device ID] [--crash]",
    details: `--crash adds MJ Risk. Get explicit permission to crash the watch before installing it.
For speed, --from PART skips earlier parts.`,
    related: ["lab"],
  },
  "lab read": {
    group: "Watch", summary: "Read experiment results",
    takesIds: true,
    usage: "mj lab read [ids] [--device ID] [--crash] [--offline]",
    details: `--crash adds MJ Risk. Get explicit permission to crash the watch before installing it.
--offline reuses downloaded logs.`,
    related: ["lab"],
  },
  "lab read cadence": {
    group: "Watch", summary: "Fit JPEG and Opus costs from paired frame data",
    usage: "mj lab read cadence --from FILE [--write] [--device ID]",
    related: ["lab read"],
  },
  "lab read loads": {
    group: "Watch", summary: "Fit jsonData load costs by size",
    usage: "mj lab read loads --from FILE [--write] [--device ID]",
    related: ["lab read"],
  },
  "script": {
    group: "Reference", summary: "Drive inputs, inspect state and check results",
    usage: "mj run <app.prg|dir> \"step; step\"",
    details: `Separate steps with a semicolon or newline.
  wait 2s | press enter|up|down|back|light [ms] | tap X Y | swipe left|right|up|down
  hold up 1s                      hold a button down; holding UP opens the menu
  drag X0 Y0 X1 Y1 [X2 Y2 …] [ms] | tilt AX AY AZ | heading RAD
  gyro X Y Z | mag X Y Z          turning speed in degrees a second, and the magnetic field in milligauss
  replay accel.csv                rows of t_ms,ax,ay,az[,heading]
  menu | select LABEL | type TEXT | state KEY VALUE | phone on|off
  frames N | until /regex/ [10s] | shot out.png | perf | log | storage | relaunch [1s] | suspend [5s]
  storage KEY | storage set KEY JSON | storage delete KEY
                                  read or change one Application.Storage value: storage set mode "dark"
  sheet out.png [columns]         every screenshot so far in one picture, named
  overdraw 5s [heat.png]          run that long and report draw calls nobody sees (docs/scripting.md, "Overdraw")
  message app.json | message {"do": "list"}
                                  the companion phone app sends this JSON (needs --phone or --web)
  signin | signin ADDRESS         what the app's sign-in (makeOAuthRequest) would open; give the app
                                  the address it ended on: signin http://localhost?code=abc
  sleep | wake | burnin 10m       watch-face sleep/wake transitions and Garmin's always-on rule for AMOLED (<10% luminance)
  timer start|pause|resume|stop|lap|reset
                                  drive a data field's activity timer and callbacks;
                                  reset saves the activity as a FIT file
  expect PATH OP V | expect [no] [log|storage|notification|complication|warning] /regex/
                                  stop the run (exit 1) unless it holds: expect view.mScore == 3

the app's other processes (each loads only the code marked for it, in its own memory limit):
  background [EVENT]              run the background service now, until Background.exit or 30 s.
                                  EVENT: temporal (the default), steps, sleep, wake,
                                  activity [SPORT [SUBSPORT]], goal steps|floors|minutes, signin or
                                  message {"do": "list"}. Events the app registered for also start
                                  it by themselves, open or closed
  glance [out.png] [1s]           run the glance for that long and save what it drew
  close | open [1s]               leave the app (onHide, onStop) and stay out; launch it again
  sync stop [1s]                  the user cancels the app's next sync (Communications.startSync)
                                  that long after it starts: onStopSync
  notifications                   what the app showed with Notifications, and its wake requests
  notification select LABEL | notification dismiss
  notification open               its default action: a closed app starts with the notification's data

debugging steps (paths: app, view, delegate, $ for globals, or a module name,
then .field and [index], e.g. view.mScore, $.gTrace, Util.bump):
  timeline on [mem] | timeline off | timeline dump out.jsonl
                      record callbacks, frames, view changes, logs, crashes
                      (mem: app memory after each callback, slower)
  watch PATH | unwatch PATH       timeline entry each time the value changes
  inspect PATH [depth]            the value, objects one level deep by default
  call PATH [args]                run a method as a callback: call view.reset 3 "a" [1, 2]
  set PATH VALUE                  write a field or element; PATH[*] fills an array: set view.mSeen[*] 1
  until PATH OP V [10s]           run until a value compares true: until view.mMode == 1 60s
  checkpoint NAME [file.json]     save the launch storage and the steps since launch
  restore NAME|file.json          relaunch and replay a checkpoint to the same state
  break FILE:LINE [if PATH OP V]  log-point: stack and locals on the timeline
                                  (break alone lists them), e.g. break View.mc:42 if i > 3
  unbreak FILE:LINE | unbreak all
  until break [10s]               run until the next breakpoint hit`,
    examples: ["mj run Trail \"wait 1s; press enter; shot after.png\""],
    related: ["run", "record"],
  },
  "help": {
    group: "Reference", summary: "Show a command, script steps or the full reference",
    usage: "mj help [command [subcommand] | script | all]",
    details: `On invocation errors, --json prints code, message and hint on stdout.
Use the suggested help command to see valid arguments and examples.`,
    examples: ["mj help lab read cadence", "mj record --help", "mj help script"],
    related: ["run"],
  },
};

export function children(path = ""): string[] {
  const prefix = path ? path + " " : "";
  return Object.keys(topics).filter((key) => key.startsWith(prefix) && !key.slice(prefix.length).includes(" "));
}

export const workflow = ["new", "build", "shot", "perf"].map((key) => topics[key]!.examples![0]!);

export function renderHelp(path = ""): string {
  if (path === "all") return [renderHelp(), ...Object.keys(topics).map(renderHelp)].join("\n\n");
  if (!path) {
    const groups = Object.groupBy(children(), (key) => topics[key]!.group);
    return [
      "mj - headless Connect IQ simulator",
      "",
      ...workflow.map((line) => "  " + line),
      "",
      ...Object.entries(groups).map(([group, keys]) => group.padEnd(12) + keys!.join("  ")),
      "",
      "mj help <command>  ·  mj record --help  ·  mj help script  ·  mj help all",
    ].join("\n");
  }
  const t = topics[path]!;
  const sub = children(path);
  return [
    `mj ${path === "script" ? "help script" : path} - ${t.summary}`,
    "Usage: " + t.usage,
    t.details,
    sub.length && sub.map((key) => `  ${key.padEnd(22)} ${topics[key]!.summary}`).join("\n"),
    t.examples && "Examples\n" + t.examples.map((line) => "  " + line).join("\n"),
    t.related && "See also: " + t.related.map((key) => "mj help " + key).join(", "),
  ].filter(Boolean).join("\n\n");
}
