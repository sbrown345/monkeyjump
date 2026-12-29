# Before landing a big change

A change is big if it adds or changes a command, a step, a default, a file format, setup, or the page `mj web` makes. Before you land it, answer the questions the change could affect, once, and report what you ran and what you skipped:

1. **Can a newcomer still use it?** Clone the commit into an empty folder with an empty `HOME`, then run the README and `docs/` commands the change touches exactly as written. Your own checkout hides missing builds, caches and links.
2. **Can people still make it their own?** Run `mj new <dir> --from <demo>`, change something, build it, and export it with `mj web`. For a change to the tool, ask whether someone could find where to add to it from [CONTRIBUTING.md](../../../CONTRIBUTING.md) alone.
3. **Does it work for someone else?** Look for anything that assumes the owner's watch, computer, paths, accounts or private repos. Try a second device. Open links without being signed in.
4. **What do existing apps and forks lose?** Try an app, `web.json` or saved report made before the change. Say what breaks and how to update it.
5. **Does it fail clearly?** Do the step wrong once: no build, wrong name, missing SDK. The error has to say what to do next, and nothing may fall back silently.
6. **Does it leak anything?** Look inside release builds and exported pages for source, symbol names, local paths and keys.
7. **Do all the places that describe it agree?** Help, README, `docs/`, `skills/monkeyjump/`, CONTRIBUTING.md and the verification map.
8. **Does the full suite pass in that fresh clone?** Run `bun run test` there. It counts as the final run AGENTS.md asks for. If the change adds tests or state that tests share, also run `bun test --timeout 900000`, which uses one process: some failures only appear in another file order.

For a change to how people start, share or extend mj, give question 1 or 2 to a fresh agent that has only the clone and the docs. Ask it for every place it got stuck, then reproduce its main findings yourself.

## The changelog

[CHANGELOG.md](../../../CHANGELOG.md) is for people who use `mj`. Add to it in the same commit as the change, before landing.

- **Add an entry** for a new command, or something new that people can do with one. Also for a changed default, step or file format, a removed feature, a newly measured watch or firmware, a new demo, and a speed-up people would notice.
- **Leave out** fixes, refactors, tests, docs, small accuracy corrections and work on mj itself. The commit message is enough. If you're unsure, ask whether someone who pulls after a month would want to know. If not, leave it out.
- **Write one bullet** under today's date, newest date first: what someone can now do, in bold, then a sentence at most and a link to its docs. Start it with **Update:** if existing apps, scripts or setups have to change, and say how.
- **One feature, one bullet.** Edit the day's entry when later commits extend it. Claim only what you checked.
