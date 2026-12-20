# Convex sync

A Convex backend any watch app can pair with and sync through, plus a small watch app that uses it.

- **Pairing.** The watch asks for a code and shows it as a QR code and as text (`ABCD-EFGH`). Scanning it opens a page on the Convex site; "Link this watch" ties the watch to your *space*, the browser's own random secret. The watch polls every 3 s, receives a device token and keeps it in `Application.Storage`.
- **Sync.** A space is a key/value store. The watch sends its token as `Authorization: Bearer …`, pulls what changed since its last version (`GET /api/sync?since=N`) and pushes with `POST /api/sync {"items": {"key": value}}`. A `null` value deletes a key. The site's front page shows the space and edits it. Add `?join=<secret>` to open the same space in another browser.
- **Watch app.** Shows the QR code until paired, then the synced items. SELECT adds 1 to `taps`, MENU unlinks.

## Run it locally

```
cd demos/convex-sync
bun install
bun run dev        # local Convex backend, no account: API on :3210, HTTP on :3211
bun run e2e        # in another shell, or alone: it starts the backend if needed
```

`e2e.ts` runs the watch app in monkeyjump with a live phone. It reads the QR code off the simulated screen, links it as the browser would, sets an item from the web, presses SELECT, and checks both sides. Screenshots land in `out/`.

To try it by hand: `bun src/cli.ts run demos/convex-sync/watch --phone --allow-http "wait 3s; shot out.png"` from the repo root, then open `http://127.0.0.1:3211/pair?code=…` with the code the watch printed.

## On a real watch

The phone can't reach your Mac's `127.0.0.1`, and it wants https. Deploy to Convex's cloud (`bunx convex deploy`), then set the watch app's **Server address** in Garmin Connect to the deployment's `https://<name>.convex.site`. Set `PUBLIC_SITE_URL` in the Convex dashboard only when the site lives at a different address, since it goes into the QR code.

## Limits the design follows

From monkeyjump's `fixtures/web`, checked against Garmin's simulator:

- A pull stays under 12,000 characters, because JSON replies over 16,385 bytes fail on the watch (-402). `more: true` asks for another pull.
- The watch sends JSON with `REQUEST_CONTENT_TYPE_JSON`, never a String `Content-Type`, and its options are never `null`.
- Garmin's JSON encoder doesn't escape strings, so a value with a `"` pushed from the watch arrives as broken JSON. Push numbers and plain text.
