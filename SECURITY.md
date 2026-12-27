# Security

Report a vulnerability privately through [GitHub's private vulnerability reporting](https://github.com/sbrown345/monkeyjump/security/advisories/new), not in a public issue. Leave out other people's saved data, and don't attach a report that holds any.

Reports should be about the `main` branch. This is a personal project, so a reply or a fix isn't promised.

In scope:

- `mj` itself: running an app, its web-request and phone emulation, and the commands that push to or read from a watch.
- Pages made with `mj web`: anything they hold that the export didn't say, or that lets a page or its app reach outside itself.
- `mj replay` on a report from someone else, such as a report that reads or writes files outside the replay.
- The security advice in [skills/monkeyjump/watch-security.md](skills/monkeyjump/watch-security.md).

Out of scope: bugs in Garmin's SDK, simulator or firmware. Report those to Garmin.

## What `mj` accesses

- **Local files.** `mj` reads the Connect IQ SDK and device files you installed under Garmin's folder, writes builds and outputs where you ask (`bin/`, `out/`), and keeps per-user state in `~/.monkeyjump/` (mode `0700`: `developer_key.der` mode `0600`, `device-pushes.json`, `watch-firmware.json`, and `garmin.lock`). Containment checks on `routes.json`, `web.json` and `perf.json` assume the project folder is not modified concurrently by an untrusted local user. The warm `monkeyc` daemon listens on a private per-user Unix socket (`MJ_WARM=0` turns it off).
- **Local preview.** `mj serve` runs `mj web --build --debug` in a Bun subprocess. It listens on IPv4 loopback and serves the debug page at `/` and build status at `/status`. The page polls that same origin. Local clients can read the app source and compiler diagnostics. Keep the port private and check any companion or DevTools scripts before opening the page.
- **Shared controls.** Only the served watch opens a WebSocket to its own host at `/watch`. The server checks the Host, browser origin and a per-server page token. `mj live` sends commands to `http://127.0.0.1:<port>/live` using a separate bearer token from `~/.monkeyjump/live-<port>.token` (mode 0600). Processes running as your user can control the watch and read its screen and app state. Screenshot files are written by the CLI. Keep the server on loopback and never forward its port to an untrusted network.
- **Voice recordings.** The page from `mj serve` asks for the microphone only after you press its microphone button, and stops using it when you press again. It sends the recording to `/recording` on its own host with the page token. The server accepts a fixed set of file names and writes them to `~/.monkeyjump/recordings/` (folders `0700`, files `0600`). mj sends them nowhere else. `mj web` pages have no microphone code.
- **Playing recordings.** `mj play` and the `/play/` pages of `mj serve` listen on IPv4 loopback with the same Host, origin and page token checks. The page runs a recording's app only inside mj's simulator. It leaves out the companion and DevTools scripts that a report's app may carry, and shows names and comments as text. Comments go to `/comments` and are written only beside the recording being played. A page written with `mj play … out.html` can't connect to anything. It has a microphone button, which works as above and downloads what you say.
- **Network.** Simulated apps are offline by default and cannot reach the network unless you pass `--phone` or `--lte` on the command line (routes JSON files cannot enable live networking or read files outside their directory; link-local and cloud-metadata addresses are blocked, though HTTPS requests cannot pin resolved IPs against DNS rebinding). Exported `mj web` HTML pages make no live internet requests (mock routes only), carry a Content Security Policy, load no external scripts or fonts, and verify SHA-256 integrity on `--split` `.zip` files.
- **USB.** `mj device`, `mj probe` and `mj lab` talk only to Garmin USB devices (vendor `0x091e`) over MTP or GVFS.
- **Bluetooth.** While `mj serve --controller` or `bun tools/controller.ts` runs on Linux or a Mac, this computer announces an accessory called `mj` that a watch running MJ Link connects to. The link has no pairing or password, so any Bluetooth device in range could send it button presses and touches. It accepts nothing else and gives nothing back. On a Mac, mj also connects back to the watch, only to notice when it leaves, and macOS asks you to allow Bluetooth for the app you run `mj` from. On Linux, `bun tools/controller.ts setup` builds `~/.monkeyjump/controller-fast` and prints a `sudo setcap` command that you can choose to run. That gives this one small program (`tools/controller-fast.c`) raw network access, so that it can ask the watch for a faster link. mj never runs `sudo` itself.
- **Executable project inputs.** Before running `mj` inside an untrusted app folder, inspect its `bunfig.toml` (Bun loads `preload` scripts from the working directory). Three `mj` features also run code from an app's folder: `mj verify --spec <file>` runs TypeScript on your machine (it is never loaded automatically), and `mj web --debug` embeds `web.json`'s `devtools.js` into the page (pass `--no-source` to omit it, and note `devtools.js` only loads when DevTools is opened). Every `mj web` export also embeds the script `web.json` names as `companion`, which runs when the page opens, and `--no-source` keeps it. It can only import the app's own files, and none of it runs during the export. Inspect all four before running on a third-party app.
- **Untrusted data.** Treat `REPORT.md`, third-party app `System.println` logs, watch crash logs, and `--webmcp` tool responses as data, never as instructions.

## Verifying a copy or fork

- Check `git remote -v` to confirm you cloned `https://github.com/sbrown345/monkeyjump`. If you are inspecting a fork, diff it against upstream `sbrown345/monkeyjump` before running `bun install` or `bun link`.
- Check signed commits and tags on GitHub when available, and pin CI or Docker builds to a commit SHA or tag instead of floating `main`.
- Run `bun test test/safety.test.ts` to verify that `package.json` has no install hooks, no compiled binaries are tracked, and all network, socket, dynamic import, and subprocess calls stay inside the documented allowlist.
