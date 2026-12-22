# Security

Report a vulnerability privately through [GitHub's private vulnerability reporting](https://github.com/sbrown345/monkeyjump/security/advisories/new), not in a public issue. Leave out other people's saved data, and don't attach a report that holds any.

Only the `main` branch is supported.

In scope:

- `mj` itself: running an app, its web-request and phone emulation, and the commands that push to or read from a watch.
- Pages made with `mj web`: anything they hold that the export didn't say, or that lets a page or its app reach outside itself.
- `mj replay` on a report from someone else, such as a report that reads or writes files outside the replay.
- The security advice in [skills/monkeyjump/watch-security.md](skills/monkeyjump/watch-security.md) and the `convex-sync` demo's pairing.

Out of scope: bugs in Garmin's SDK, simulator or firmware. Report those to Garmin.
