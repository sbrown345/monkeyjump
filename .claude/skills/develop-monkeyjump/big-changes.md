# Before landing a big change

A change is big if it adds or changes a command, a step, a default, a file format, setup, or the page `mj web` makes, or if it touches many files. Answer these before you land it, and report what you ran and what you didn't:

1. **Can a newcomer still use it?** Clone the commit into an empty folder with an empty `HOME`, then run the README and `docs/` commands the change touches exactly as written. Your own checkout hides missing builds, caches and links.
2. **Can people still make it their own?** Run `mj new <dir> --from <demo>`, change something, build it, and export it with `mj web`. For a change to the tool, ask whether someone could find where to add to it from [CONTRIBUTING.md](../../../CONTRIBUTING.md) alone.
3. **Does it work for someone else?** Look for anything that assumes the owner's watch, computer, paths, accounts or private repos. Try a second device. Open links without being signed in.
4. **What do existing apps and forks lose?** Try an app, `web.json` or saved report made before the change. Say what breaks and how to update it.
5. **Does it fail clearly?** Do the step wrong once: no build, wrong name, missing SDK. The error has to say what to do next, and nothing may fall back silently.
6. **Does it leak anything?** Look inside release builds and exported pages for source, symbol names, local paths and keys.
7. **Do all the places that describe it agree?** Help, README, `docs/`, `skills/monkeyjump/`, CONTRIBUTING.md and the verification map.
8. **Does the full suite pass in that fresh clone?** Run it with `bun run test`, then in one process with `bun test --timeout 30000`. Some failures only appear in another file order.

For a change to how people start, share or extend mj, give question 1 or 2 to a fresh agent that has only the clone and the docs. Ask it for every place it got stuck, then reproduce its main findings yourself.
